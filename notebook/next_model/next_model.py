"""
When a pet is adopted, who should its family be asked to help next?

The site offers another pet from the same rescuer, and lets the long-wait model
choose which. This checks that choice on past listings: for every adopted pet, take
the rescuer's other listings, let each rule pick one, and see how often the pick
really was still listed after 100 days. The model never saw the rescuer it is
scored on. The data has no listing dates, so a rescuer's pets are treated as if
they were all waiting at once.

Fixed before any result: the site uses the model only if it beats a random pick
from the same rescuer with the whole 95% interval above zero, counting every
rescuer equally.

The features and trees are those of wait_model.py.
"""

import json
import os
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.decomposition import PCA, TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SEED = 42
rng = np.random.default_rng(SEED)
walk = [*os.walk("/kaggle/input"), *os.walk("/kaggle/working")]
root = next(Path(d) for d, dirs, _ in walk if "train_images" in dirs)
df = pd.read_csv(next(p for p in [root / "train/train.csv", root / "train.csv"] if p.exists()))
y = (df["AdoptionSpeed"] == 4).astype(int).to_numpy()
who = df["RescuerID"].to_numpy()
folds = list(GroupKFold(5).split(df, y, who))

# --- features -----------------------------------------------------------------
# The site trims stories the same way (LIMITS.story in src/lib/listing.ts).
story = df["Description"].fillna("").astype(str).str.replace(r"\s+", " ", regex=True).str.strip()
short = story.str.slice(0, 800)
LOCAL = [307, 264, 265, 266]  # mixed breed and the three domestic cat coats
is_dog = df["Type"] == 1
old = pd.DataFrame({
    "is_dog": is_dog, "is_mixed_dog": is_dog & ((df["Breed1"] == 307) | (df["Breed2"] > 0)),
    "is_black_coat": df["Color1"] == 1, "age_months": df["Age"].clip(0, 240),
    "age_log": np.log1p(df["Age"].clip(0, 240)), "is_senior": df["Age"] >= 60,
    "not_sterilized": df["Sterilized"] == 2, "not_vaccinated": df["Vaccinated"] == 2,
    "not_dewormed": df["Dewormed"] == 2, "has_health_issue": df["Health"] > 1,
    "fee_zero": df["Fee"] == 0, "photo_amt": df["PhotoAmt"].clip(0, 30),
    "desc_len_log": np.log1p(df["Description"].fillna("").astype(str).str.len()),
}).astype(float)

form = pd.DataFrame({
    "dog": is_dog, "ageMonths": df["Age"].clip(0, 240),
    "local": df["Breed1"].isin(LOCAL) | ((df["Breed2"] > 0) & (df["Breed2"] != df["Breed1"])),
    "female": df["Gender"] == 2, "sterilized": df["Sterilized"] == 1, "vaccinated": df["Vaccinated"] == 1,
    "dewormed": df["Dewormed"] == 1, "healthy": df["Health"] == 1, "feeRm": df["Fee"].clip(0, 5000),
    "photos": df["PhotoAmt"].clip(0, 30), "storyChars": short.str.len(), "storyWords": short.str.split().str.len(),
    "selangor": df["State"] == 41326, "kualaLumpur": df["State"] == 41401,
}).astype(float)
for code, colour in enumerate(["black", "brown", "golden", "yellow", "cream", "gray", "white"], 1):
    form[colour] = (df["Color1"] == code).astype(float)
form["pets"] = df["Quantity"].astype(float)

count = df["RescuerID"].map(df["RescuerID"].value_counts())
optional = pd.DataFrame({
    "fur": df["FurLength"].where(df["FurLength"] > 0), "size": df["MaturitySize"].where(df["MaturitySize"] > 0),
    # "How many pets have you listed?" 0: only this one, 1: 2 to 9, 2: 10 to 50, 3: more
    "rescuer": np.digitize(count, [2, 10, 51]),
}).astype(float)
OPTIONAL = list(optional.columns)
full = pd.concat([form, optional], axis=1)
FALLING = {"photos", "storyChars", "storyWords"}  # more should never raise the predicted wait


# --- models -------------------------------------------------------------------
def big(cols):
    return lgb.LGBMClassifier(n_estimators=450, learning_rate=0.025, num_leaves=20, min_child_samples=40,
                              colsample_bytree=0.6, subsample=0.8, subsample_freq=1, reg_lambda=8,
                              random_state=SEED, n_jobs=-1, verbose=-1)


def small(cols):
    return lgb.LGBMClassifier(n_estimators=220, learning_rate=0.05, num_leaves=10, min_child_samples=60,
                              colsample_bytree=0.6, subsample=0.8, subsample_freq=1, reg_lambda=8,
                              monotone_constraints=[-1 if c in FALLING else 0 for c in cols],
                              random_state=SEED, n_jobs=-1, verbose=-1)


def skip_some(x):
    """The same listings again with optional answers missing, so the trees cope when people skip them."""
    z = x.copy()
    for c in OPTIONAL:
        if c in z:
            z.loc[np.random.default_rng(len(c)).random(len(z)) < 0.6, c] = np.nan
    return z


def fit_small(x, t):
    return small(list(x)).fit(pd.concat([x, skip_some(x)]), np.r_[t, t])


def held_out(make):
    p = np.zeros(len(y))
    for tr, va in folds:
        p[va] = make(tr, va)
    return p


def plain(x, make):
    return held_out(lambda tr, va: make(list(x)).fit(x.iloc[tr], y[tr]).predict_proba(x.iloc[va])[:, 1])


groups = pd.factorize(who)[0]
members = [np.flatnonzero(groups == g) for g in range(groups.max() + 1)]
samples = [np.concatenate([members[g] for g in rng.integers(0, len(members), len(members))]) for _ in range(300)]


def interval(f):
    return [round(float(v), 4) for v in np.percentile([f(s) for s in samples], [2.5, 97.5])]


report, preds = {}, {}


def score(name, p):
    preds[name] = p
    r = {"auc": roc_auc_score(y, p), "auc95": interval(lambda s: roc_auc_score(y[s], p[s])),
         "brier": brier_score_loss(y, p)}
    report[name] = {k: v if isinstance(v, list) else round(float(v), 4) for k, v in r.items()}
    print(f"{name:<46} AUC {r['auc']:.4f} {report[name]['auc95']}  Brier {r['brier']:.4f}", flush=True)


logit = lambda cols: make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))  # noqa: E731


def with_words(tr, va):
    v = TfidfVectorizer(min_df=8, max_features=8000, ngram_range=(1, 2), sublinear_tf=True)
    svd = TruncatedSVD(40, random_state=SEED)
    a = svd.fit_transform(v.fit_transform(story.iloc[tr]))
    b = svd.transform(v.transform(story.iloc[va]))
    return big(None).fit(np.c_[full.iloc[tr], a], y[tr]).predict_proba(np.c_[full.iloc[va], b])[:, 1]



z = np.load(next(Path(d) / "photo_features.npz" for d, _, fs in walk if "photo_features.npz" in fs))
cover = z["k"] == 1
row = pd.Series(np.arange(len(df)), index=df["PetID"])
enc = np.full((len(df), z["enc"].shape[1]), np.nan, np.float32)
enc[row[z["pet"][cover]].to_numpy()] = z["enc"][cover]
has = ~np.isnan(enc[:, 0])


def components(tr, n):
    pipe = make_pipeline(StandardScaler(), PCA(n, random_state=SEED)).fit(enc[tr[has[tr]]])
    c = np.full((len(df), n), np.nan)
    c[has] = pipe.transform(enc[has])
    return c


def with_photo(tr, va):
    x = np.c_[full, components(tr, 40)]
    return big(None).fit(x[tr], y[tr]).predict_proba(x[va])[:, 1]



skipped = full.copy()
skipped[OPTIONAL] = np.nan
fitted = [fit_small(full.iloc[tr], y[tr]) for tr, _ in folds]
for name, x in {"site trees, all answered": full, "site trees, optional questions skipped": skipped,
                "site trees, only rescuer question answered": skipped.assign(rescuer=full["rescuer"])}.items():
    p = np.zeros(len(y))
    for m, (_, va) in zip(fitted, folds):
        p[va] = m.predict_proba(x.iloc[va])[:, 1]
    score(name, p)


# --- the cover photo, small enough for the site -------------------------------
def fit_head(t, strength):
    t = t[has[t]]
    return make_pipeline(StandardScaler(), LogisticRegression(C=strength, max_iter=3000)).fit(enc[t], y[t])


def photo_score(tr, strength):
    """Log odds from the photo alone. Training pets are scored by heads that never saw their rescuer."""
    s = np.full(len(df), np.nan)
    s[has] = fit_head(tr, strength).decision_function(enc[has])
    for a, b in GroupKFold(5).split(tr, groups=who[tr]):
        rest = tr[b][has[tr[b]]]
        s[rest] = fit_head(tr[a], strength).decision_function(enc[rest])
    return s


def best_head(tr):
    """The strength is picked inside the training rescuers only."""
    t = tr[has[tr]]
    tried = {c: photo_score(tr, c) for c in (0.0001, 0.0003, 0.001, 0.003)}
    c = max(tried, key=lambda k: roc_auc_score(y[t], tried[k][t]))
    return c, tried[c]


def fit_photo(x, t):
    """A missing photo score here always means a listing without a photo."""
    a = pd.concat([x, skip_some(x)])
    return small(list(x)).fit(a, np.r_[t, t])


alone = np.full(len(y), np.nan)
with_score = {"all answered": np.zeros(len(y)), "optional questions skipped": np.zeros(len(y))}
for tr, va in folds:
    c, s = best_head(tr)
    print("head strength", c, flush=True)
    alone[va] = s[va]
    x = full.assign(photoRisk=s)
    m = fit_photo(x.iloc[tr], y[tr])
    for view, v in {"all answered": x, "optional questions skipped": x.assign(**{k: np.nan for k in OPTIONAL})}.items():
        with_score[view][va] = m.predict_proba(v.iloc[va])[:, 1]

p = with_score["all answered"]
age, shots = df["Age"].to_numpy(), df["PhotoAmt"].to_numpy()
RULES = {"wait model": p, "oldest": age, "fewest photos": -shots}
rows = []
for g, m in enumerate(members):
    home = m[y[m] == 0]
    if len(m) < 3 or not len(home):
        continue  # needs an adopted pet and at least two others to choose between
    r = {"rescuer": g, "events": len(home)}
    left = [m[m != i] for i in home]
    r["random pick"] = np.mean([y[c].mean() for c in left])
    r["best possible"] = np.mean([y[c].max() for c in left])
    for name, v in RULES.items():  # ties share the credit
        r[name] = np.mean([y[c][v[c] == v[c].max()].mean() for c in left])
    rows.append(r)
t = pd.DataFrame(rows)
names = ["random pick", *RULES, "best possible"]
draw = np.random.default_rng(7).integers(0, len(t), (2000, len(t)))
result = {"rescuers": len(t), "adoptions": int(t["events"].sum()),
          "withAnotherListing": round(float(np.mean([len(members[g]) > 1 for g in groups[y == 0]])), 4)}
for view, w in {"eachRescuer": np.ones(len(t)), "eachAdoption": t["events"].to_numpy(float)}.items():
    a = t[names].to_numpy() * w[:, None]
    boot = a[draw].sum(1) / w[draw].sum(1)[:, None]
    result[view] = {n: {"longWait": round(float(a[:, i].sum() / w.sum()), 4),
                        "gain95": [round(float(q), 4) for q in np.percentile(boot[:, i] - boot[:, 0], [2.5, 97.5])]}
                    for i, n in enumerate(names)}
result["ship"] = result["eachRescuer"]["wait model"]["gain95"][0] > 0
print(json.dumps(result, indent=1))
Path("/kaggle/working/next_results.json").write_text(json.dumps(result, indent=1))
