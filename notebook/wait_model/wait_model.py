"""
Who will still be waiting after 100 days? Rebuilt so it knows how big the rescuer is.

Every score is on rescuers the model has never seen. Rules fixed before any result:
  * The site gets the small tree model ("site trees") only if its AUC beats the
    current logistic model with the whole 95% interval above zero, both when the
    rescuer answers the optional questions and when they skip them.
  * Photo and wording features are only worth a bigger download if they add at
    least 0.01 AUC on top of the form.

The cover photo passed that last rule in the first run (0.761 to 0.782). To bring
it to the site, the rules fixed beforehand were: at least 0.01 AUC more than the
site trees with every question answered; still a gain when the optional questions
are skipped (both 95% intervals above zero); and no more than 0.003 AUC lost for
a pet whose photo has not been read.

A first try put the photo in the same trees as one number, or as 16. One number
did better (0.786 against 0.781, from 0.763) but failed the last rule: pets with
an unread photo lost 0.011. So there are now two sets of trees. A pet whose photo
has not been read gets exactly the trees it got before, and the photo set is only
used after reading. That second design was chosen after seeing the first result.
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
score("site today: logistic, 13 answers", plain(old, logit))
score("boosting, same 13 answers", plain(old, big))
score("boosting, whole form", plain(form, big))
score("boosting, form + fur and size", plain(full.drop(columns="rescuer"), big))
score("boosting, form + fur, size, rescuer", plain(full, big))


def with_words(tr, va):
    v = TfidfVectorizer(min_df=8, max_features=8000, ngram_range=(1, 2), sublinear_tf=True)
    svd = TruncatedSVD(40, random_state=SEED)
    a = svd.fit_transform(v.fit_transform(story.iloc[tr]))
    b = svd.transform(v.transform(story.iloc[va]))
    return big(None).fit(np.c_[full.iloc[tr], a], y[tr]).predict_proba(np.c_[full.iloc[va], b])[:, 1]


score("  + wording of the story", held_out(with_words))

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


score("  + what the cover photo shows", held_out(with_photo))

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
photo_alone = round(float(roc_auc_score(y[has], alone[has])), 4)
print(f"the photo alone, pets with one: AUC {photo_alone}")
photo_gain = {}
for view, p in with_score.items():
    score(f"photo trees, {view}", p)
    b = preds[f"site trees, {view}"]
    photo_gain[view] = {"gain": round(float(roc_auc_score(y, p) - roc_auc_score(y, b)), 4),
                        "gain95": interval(lambda s: roc_auc_score(y[s], p[s]) - roc_auc_score(y[s], b[s]))}
    print("photo gain,", view, photo_gain[view])
photo_ship = bool(photo_gain["all answered"]["gain"] >= 0.01 and all(g["gain95"][0] > 0 for g in photo_gain.values()))
print("photo trees:", "SHIP" if photo_ship else "DO NOT SHIP")
which = "photo trees" if photo_ship else "site trees"  # everything below describes this set
ANSWERED, SKIPPED = f"{which}, all answered", f"{which}, optional questions skipped"

base = preds["site today: logistic, 13 answers"]
gains = {}
for name in [ANSWERED, SKIPPED]:
    p = preds[name]
    gains[name] = {"gain": round(float(roc_auc_score(y, p) - roc_auc_score(y, base)), 4),
                   "gain95": interval(lambda s: roc_auc_score(y[s], p[s]) - roc_auc_score(y[s], base[s]))}
    print("gain over today,", name, gains[name])
ship = bool(all(g["gain95"][0] > 0 for g in gains.values()))
print("SHIP" if ship else "DO NOT SHIP")

# --- where it is right and wrong ----------------------------------------------
parts = {"1 pet": count == 1, "2 to 9 pets": count.between(2, 9), "10 to 50 pets": count.between(10, 50),
         "more than 50 pets": count > 50, "dogs": is_dog, "cats": ~is_dog, "under 1 year": df["Age"] < 12,
         "5 years or older": df["Age"] >= 60, "no photo": df["PhotoAmt"] == 0}
segments = {}
print(f"\n{'':<20}{'pets':>7}{'real':>8}{'today':>8}{'new':>8}{'skipped':>9}{'AUC today':>11}{'AUC new':>9}")
for k, m in parts.items():
    m = np.asarray(m)
    a, b, c = (preds[n][m] for n in ["site today: logistic, 13 answers", *gains])
    s = {"pets": int(m.sum()), "real": y[m].mean(), "today": a.mean(), "new": b.mean(), "skipped": c.mean(),
         "aucToday": roc_auc_score(y[m], a), "aucNew": roc_auc_score(y[m], b)}
    segments[k] = {q: v if q == "pets" else round(float(v), 4) for q, v in s.items()}
    print(f"{k:<20}{s['pets']:>7,}{s['real']:>8.1%}{s['today']:>8.1%}{s['new']:>8.1%}{s['skipped']:>9.1%}"
          f"{s['aucToday']:>11.3f}{s['aucNew']:>9.3f}")

p = preds[ANSWERED]
tenth = pd.qcut(p, 10, labels=False)
calibration = [{"said": round(float(p[tenth == t].mean()), 4), "real": round(float(y[tenth == t].mean()), 4)} for t in range(10)]
print("\nsaid / real by tenth:", " ".join(f"{c['said']:.0%}/{c['real']:.0%}" for c in calibration))

# Do more photos and longer stories go with shorter waits for the SAME rescuer?
z1 = pd.DataFrame({"photos": np.minimum(df["PhotoAmt"], 10), "story100": short.str.len() / 100, "age": np.log1p(df["Age"]),
                   "dog": is_dog, "ster": df["Sterilized"] == 1, "vacc": df["Vaccinated"] == 1, "worm": df["Dewormed"] == 1,
                   "local": form["local"], "qty": df["Quantity"], "fee": np.log1p(df["Fee"]), "y": y}).astype(float)
within = z1 - z1.groupby(who).transform("mean")
fit = lambda t, s: np.linalg.lstsq(t.drop(columns="y").to_numpy()[s], t["y"].to_numpy()[s], rcond=None)[0][:2]  # noqa: E731
everyone = np.arange(len(y))
across_t = z1 - z1.mean()
same = {}
for name, t in {"across all rescuers": across_t, "within the same rescuer": within}.items():
    boots = np.array([fit(t, s) for s in samples])
    est = fit(t, everyone)
    same[name] = {k: {"change": round(float(est[i]), 4), "ci": [round(float(v), 4) for v in np.percentile(boots[:, i], [2.5, 97.5])]}
                  for i, k in enumerate(["perPhoto", "per100Chars"])}
    print(name, same[name])

# --- the files the site loads -------------------------------------------------
def flatten(node, out):
    i = len(out)
    out.append(None)
    if "leaf_value" in node:
        out[i] = [float(f"{node['leaf_value']:.6g}")]
        return i
    assert node["decision_type"] == "<="
    # A skipped answer follows the default side; where training saw none missing, LightGBM reads it as 0.
    left_if_missing = node["default_left"] if node["missing_type"] == "NaN" else 0 <= node["threshold"]
    a, b = flatten(node["left_child"], out), flatten(node["right_child"], out)
    out[i] = [node["split_feature"], float(f"{node['threshold']:.8g}"), a, b, int(left_if_missing)]
    return i


def run(trees, x):
    s = 0.0
    for nodes in trees:
        n = nodes[0]
        while len(n) > 1:
            v = x[n[0]]
            n = nodes[n[2] if (n[4] if v != v else v <= n[1]) else n[3]]
        s += n[0]
    return 1 / (1 + np.exp(-s))


# Made-up listings, so the files carry no competition rows.
made = pd.DataFrame({c: rng.integers(0, 2, 12).astype(float) for c in full})
made["ageMonths"], made["feeRm"] = rng.integers(1, 120, 12) * 1.0, rng.choice([0.0, 50, 200], 12)
made["photos"], made["storyChars"] = rng.integers(0, 12, 12) * 1.0, rng.integers(10, 800, 12) * 1.0
made["storyWords"], made["pets"] = made["storyChars"] // 6, 1.0
made["fur"], made["size"], made["rescuer"] = (rng.choice([np.nan, 0, 1, 2, 3], 12) for _ in range(3))


def export(name, model, x, examples):
    trees = []
    for t in model.booster_.dump_model()["tree_info"]:
        nodes = []
        flatten(t["tree_structure"], nodes)
        trees.append(nodes)
    for part in [examples, x.iloc[:300], x.iloc[:300].assign(**{k: np.nan for k in OPTIONAL})]:
        worst = np.abs(np.array([run(trees, r) for r in part.to_numpy()]) - model.predict_proba(part)[:, 1]).max()
        print(name, "export check, largest difference", worst)
        assert worst < 1e-4
    out = {"features": list(x), "trees": trees,
           "checks": [{"x": [None if v != v else v for v in r], "p": round(float(run(trees, r)), 6)} for r in examples.to_numpy()]}
    path = Path("/kaggle/working") / name
    path.write_text(json.dumps(out, separators=(",", ":")))
    gain = model.booster_.feature_importance("gain")
    share = dict(zip(x, (gain / gain.sum()).round(4).tolist()))
    print("file size", path.stat().st_size, "\nimportance", sorted(share.items(), key=lambda t: -t[1])[:12])
    return share


importance = {"site trees": export("waitTrees.json", fit_small(full, y), full, made)}
if photo_ship:
    strength, s = best_head(everyone)
    x = full.assign(photoRisk=s)
    importance["photo trees"] = export("waitPhotoTrees.json", fit_photo(x, y), x,
                                       made.assign(photoRisk=rng.choice([np.nan, -2, -1, 0, 1], 12)))
    scale, line = fit_head(everyone, strength)
    weights = np.array([float(f"{w:.5g}") for w in line.coef_[0] / scale.scale_])
    bias = float(line.intercept_[0] - line.coef_[0] / scale.scale_ @ scale.mean_)
    off = np.abs(enc[has] @ weights + bias - fit_head(everyone, strength).decision_function(enc[has])).max()
    print("photo head", strength, "rounding error", off)
    assert off < 1e-2
    Path("/kaggle/working/photoWait.json").write_text(json.dumps({"bias": bias, "weights": weights.tolist()}, separators=(",", ":")))
Path("/kaggle/working/wait_results.json").write_text(json.dumps(
    {"rows": len(y), "rate": round(float(y.mean()), 4), "ship": ship, "scores": report, "gains": gains,
     "photo": {"ship": photo_ship, "alone": photo_alone, "gains": photo_gain}, "described": which, "segments": segments,
     "calibration": calibration, "sameRescuer": same, "importance": importance}, indent=1))
