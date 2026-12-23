"""
Which rescue looks most like your pet? Rebuilt on the photo model and tested.

A listing says what the pet looks like: dog or cat, coat colours, fur length.
Rescuers typed those in, so they tell us whether two pets really look alike.
The test: show one photo, let each method choose from a line-up of pets from
other rescuers, and check the choice against those labels. Nothing used in the
test comes from a rescuer the method learned from.

Fixed before any result:
  * "Looks alike" means same species, same main coat colour and same fur length.
  * The site gets the method with the most look-alike picks from a line-up of 50,
    if it beats today's average-colour matching with the 95% interval above zero.
  * Pets with a longer expected wait may be favoured only as far as that costs
    at most 2 points of look-alike picks.

Decided after the first run, and stricter: that last rule allowed a weight of 6,
which would let the wait outvote the photo when only a few pets are waiting. The
site uses the largest weight at which look-alike picks are at their most common.
"""

import json
import os
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression, RidgeCV
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

SEED = 42
DIMS = 32
walk = [*os.walk("/kaggle/input"), *os.walk("/kaggle/working")]
root = next(Path(d) for d, dirs, _ in walk if "train_images" in dirs)
df = pd.read_csv(next(p for p in [root / "train/train.csv", root / "train.csv"] if p.exists()))
z = np.load(next(Path(d) / "photo_features.npz" for d, _, fs in walk if "photo_features.npz" in fs))
row = pd.Series(np.arange(len(df)), index=df["PetID"])
pet = row[z["pet"]].to_numpy()
keep = (df["Quantity"].to_numpy() == 1)[pet]
pet, shot = pet[keep], z["k"][keep]
enc, colours, palette = z["enc"][keep], z["colours"][keep], np.sqrt(z["palette"][keep])
bits = np.unpackbits(z["hash"][keep], axis=1)
who = df["RescuerID"].to_numpy()[pet]
species, main, fur = (df[c].to_numpy()[pet] for c in ["Type", "Color1", "FurLength"])
print(f"{len(pet):,} photos of {len(set(pet)):,} pets")

COLOURS = ["black", "brown", "golden", "yellow", "cream", "gray", "white"]
has = df[["Color1", "Color2", "Color3"]].to_numpy()[pet]
labels = np.column_stack(
    [species == 1] + [main == c for c in range(1, 8)] + [(has == c).any(1) for c in range(1, 8)]
    + [fur == 1, fur == 3, df["MaturitySize"].to_numpy()[pet] / 4]
).astype(np.float32)
NAMES = ["dog"] + [f"mostly {c}" for c in COLOURS] + [f"some {c}" for c in COLOURS] + ["short fur", "long fur", "size"]
alike_key = species * 100 + main * 10 + fur
x_all = np.hstack([enc, palette])


def risk_held_out():
    """Expected wait for every pet, from a model that never saw its rescuer."""
    x = df[["Type", "Age", "Breed1", "Gender", "Color1", "MaturitySize", "FurLength", "Vaccinated", "Dewormed",
            "Sterilized", "Health", "Fee", "PhotoAmt"]]
    t, p = (df["AdoptionSpeed"] == 4).astype(int), np.zeros(len(df))
    for tr, va in GroupKFold(5).split(x, t, df["RescuerID"]):
        m = lgb.LGBMClassifier(n_estimators=250, learning_rate=0.04, num_leaves=15, min_child_samples=40, verbose=-1)
        p[va] = m.fit(x.iloc[tr], t.iloc[tr]).predict_proba(x.iloc[va])[:, 1]
    return p


class Looks:
    """Reads species, colours, fur and size off a photo."""

    def __init__(self, x, t):
        self.mean, self.std = x.mean(0), x.std(0) + 1e-3
        m = RidgeCV(alphas=np.logspace(1, 5, 9)).fit((x - self.mean) / self.std, t)
        self.w = m.coef_ / self.std
        self.b = m.intercept_ - self.w @ self.mean

    def __call__(self, x):
        return x @ self.w.T + self.b


class SamePet:
    """Directions in which photos of one pet agree and photos of different pets differ."""

    def __init__(self, x, ids):
        self.mean = x.mean(0)
        self.std = x.std(0) + 1e-3
        a = (x - self.mean) / self.std
        ids = pd.factorize(ids)[0]
        n = np.bincount(ids)
        centre = np.stack([np.bincount(ids, a[:, j]) for j in range(a.shape[1])], 1) / n[:, None]
        inside = (a - centre[ids])[n[ids] > 1]
        cov = inside.T @ inside / len(inside)
        cov += np.eye(len(cov)) * np.trace(cov) / len(cov) * 0.3
        vals, vecs = np.linalg.eigh(cov)
        white = vecs / np.sqrt(vals)
        self.w = white @ PCA(DIMS, random_state=SEED).fit(centre @ white).components_.T / self.std[:, None]

    def __call__(self, x):
        v = (x - self.mean) @ self.w
        return v / np.linalg.norm(v, axis=1, keepdims=True)


def today(a, b):
    """colourSimilarity in src/lib/scoring.ts."""
    scale = np.array([1.5, 1, 1, np.sqrt(0.5)])
    a, b = a[:, [0, 3, 1, 2]] * scale, b[:, [0, 3, 1, 2]] * scale
    return np.exp(-((a**2).sum(1)[:, None] + (b**2).sum(1) - 2 * a @ b.T) / 0.12)


def unit(v):
    return v / np.linalg.norm(v, axis=1, keepdims=True)


def pair_inputs(la, sa, lb, sb):
    """For every pair: how far apart each look is, and the same-pet similarity."""
    return [np.abs(la[:, [j]] - lb[:, j]) for j in range(la.shape[1])] + [sa @ sb.T]


def learn_pairs(looks, same, key, group, seed):
    """Weighs those differences by how well they tell look-alikes from others."""
    g = np.random.default_rng(seed)
    order = pd.Series(np.arange(len(key))).groupby(key).indices
    a = g.integers(0, len(key), 120_000)
    mates = np.array([g.choice(order[key[i]]) for i in a])
    b = np.where(np.arange(len(a)) % 2, mates, g.integers(0, len(key), len(a)))
    ok = group[a] != group[b]
    a, b = a[ok], b[ok]
    f = np.column_stack([np.abs(looks[a] - looks[b]), (same[a] * same[b]).sum(1)])
    m = LogisticRegression(C=1.0, max_iter=2000).fit(f, key[a] == key[b])
    return m.coef_[0], float(m.intercept_[0])


risk = risk_held_out()[pet]
g = np.random.default_rng(SEED)
SIZES = [6, 50, 500]
WEIGHTS = [0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 6]
rows, same_rows, nudge_rows = [], [], []
read = np.zeros_like(labels)

for f, (tr, va) in enumerate(GroupKFold(5).split(x_all, groups=who)):
    looks_of, look_enc, same_of = Looks(x_all[tr], labels[tr]), Looks(enc[tr], labels[tr]), SamePet(enc[tr], pet[tr])
    read[va] = looks_of(x_all[va])
    coef, _ = learn_pairs(looks_of(x_all[tr]), same_of(enc[tr]), alike_key[tr], who[tr], f)
    centre, spread = enc[tr].mean(0), enc[tr].std(0) + 1e-3
    c = va[shot[va] == 1]
    L, S = looks_of(x_all[c]), same_of(enc[c])
    parts = pair_inputs(L, S, L, S)
    raw = unit((enc[c] - centre) / spread)
    flat = look_enc(enc[c])
    methods = {
        "random pick": g.random((len(c), len(c))),
        "average colour (site today)": today(colours[c], colours[c]),
        "photo model, untrained": raw @ raw.T,
        "same-pet training": parts[-1],
        "reads looks, no palette": -sum((flat[:, [j]] - flat[:, j]) ** 2 for j in range(flat.shape[1])),
        "reads looks": -sum(p**2 for p in parts[:-1]),
        "both, weighted": sum(w * p for w, p in zip(coef, parts)),
    }
    alike = alike_key[c][:, None] == alike_key[c]
    fine = who[c][:, None] != who[c]
    for size in SIZES:
        # The same line-ups for every method, drawn from other rescuers' pets.
        keys = np.where(fine, g.random((len(c), len(c))), 2)
        lineup = np.argpartition(keys, size, axis=1)[:, :size]
        at = np.arange(len(c))[:, None]
        for name, s in methods.items():
            pick = lineup[at[:, 0], s[at, lineup].argmax(1)]
            rows.append(pd.DataFrame({
                "method": name, "size": size, "who": who[c], "alike": alike[at[:, 0], pick],
                "species": species[c] == species[c][pick], "colour": main[c] == main[c][pick], "fur": fur[c] == fur[c][pick],
                "possible": alike[at, lineup].any(1)}))
        if size == 50:
            s = methods["both, weighted"][at, lineup]
            for w in WEIGHTS:
                pick = lineup[at[:, 0], (s + w * risk[c][lineup]).argmax(1)]
                nudge_rows.append(pd.DataFrame({"w": w, "alike": alike[at[:, 0], pick], "risk": risk[c][pick]}))

    # A second photo of the same pet hidden among 49 others. Labels play no part in this one.
    second = va[shot[va] == 2]
    first_at = pd.Series(np.arange(len(c)), index=pet[c])
    second = second[np.isin(pet[second], pet[c])]
    mine = first_at[pet[second]].to_numpy()
    differs = (bits[second] != bits[c[mine]]).sum(1) > 25  # not a crop or copy of the first
    second, mine = second[differs], mine[differs]
    L2, S2 = looks_of(x_all[second]), same_of(enc[second])
    parts2 = pair_inputs(L2, S2, L, S)
    raw2 = unit((enc[second] - centre) / spread)
    methods2 = {
        "random pick": g.random((len(second), len(c))),
        "average colour (site today)": today(colours[second], colours[c]),
        "photo model, untrained": raw2 @ raw.T, "same-pet training": parts2[-1],
        "reads looks": -sum(p**2 for p in parts2[:-1]), "both, weighted": sum(w * p for w, p in zip(coef, parts2)),
    }
    keys = np.where(who[second][:, None] != who[c], g.random((len(second), len(c))), 2)
    others = np.argpartition(keys, 49, axis=1)[:, :49]
    for name, s in methods2.items():
        own = s[np.arange(len(second)), mine]
        same_rows.append(pd.DataFrame({"method": name, "who": who[second],
                                       "found": own > s[np.arange(len(second))[:, None], others].max(1)}))
    print("fold", f, "done", flush=True)

rows, same_rows, nudge_rows = pd.concat(rows), pd.concat(same_rows), pd.concat(nudge_rows)


def boot(table, value, n=500):
    """95% interval, resampling whole rescuers."""
    t = table.groupby("who")[value].agg(["sum", "count"]).to_numpy(float)
    r = np.random.default_rng(1)
    s = np.array([t[r.integers(0, len(t), len(t))].sum(0) for _ in range(n)])
    return [round(float(v), 4) for v in np.percentile(s[:, 0] / s[:, 1], [2.5, 97.5])]


report = {}
for size in SIZES:
    t = rows[rows["size"] == size]
    print(f"\nLine-up of {size}: a look-alike was there {t['possible'].mean():.1%} of the time")
    print(f"{'':<30}{'alike':>8}{'when possible':>15}{'species':>9}{'colour':>8}{'fur':>7}")
    for name, m in t.groupby("method", sort=False):
        v = m[["alike", "species", "colour", "fur"]].mean()
        report.setdefault(name, {})[str(size)] = {k: round(float(q), 4) for k, q in v.items()} | {
            "whenPossible": round(float(m.loc[m["possible"], "alike"].mean()), 4), "alike95": boot(m, "alike")}
        print(f"{name:<30}{v['alike']:>8.1%}{report[name][str(size)]['whenPossible']:>15.1%}{v['species']:>9.1%}{v['colour']:>8.1%}{v['fur']:>7.1%}")
print("\nSecond photo of the same pet found first among 50")
for name, m in same_rows.groupby("method", sort=False):
    report[name]["samePet"] = {"found": round(float(m["found"].mean()), 4), "ci": boot(m, "found"), "photos": len(m)}
    print(f"{name:<30}{m['found'].mean():>8.1%} {report[name]['samePet']['ci']}")

fifty = rows[rows["size"] == 50]
alike50 = {k: m["alike"].to_numpy(float) for k, m in fifty.groupby("method", sort=False)}
best = max((k for k in alike50 if k != "random pick"), key=lambda k: alike50[k].mean())
gain = pd.DataFrame({"who": fifty[fifty["method"] == best]["who"].to_numpy(), "d": alike50[best] - alike50["average colour (site today)"]})
gain95 = boot(gain, "d")
print(f"\nBest: {best}. Gain over today {gain['d'].mean():.1%} {gain95}. {'SHIP' if gain95[0] > 0 else 'DO NOT SHIP'}")

nudge = nudge_rows.groupby("w").agg(alike=("alike", "mean"), risk=("risk", "mean"))
print("\nFavouring longer waits\n", nudge.round(4))
limit = nudge.index[nudge["alike"] >= nudge.loc[0, "alike"] - 0.02].max()
allowed = nudge.index[nudge["alike"].round(4) == nudge["alike"].round(4).max()].max()
print("largest weight within 2 points:", limit, " used:", allowed)

# What the site may say about a photo: only calls that were right at least 85% of the time.
say = {}
for j, n in enumerate(NAMES[:-1]):
    t, p = labels[:, j] > 0.5, read[:, j]
    order = np.argsort(-p)
    right = np.cumsum(t[order]) / np.arange(1, len(t) + 1)
    good = np.flatnonzero(right[200:] >= 0.85)
    k = good.max() + 200 if len(good) else None
    say[n] = {"auc": round(float(roc_auc_score(t, p)), 4), "cut": None if k is None else round(float(p[order[k]]), 4),
              "covers": 0 if k is None else round(float(t[order[: k + 1]].sum() / t.sum()), 4)}
    print(f"{n:<16} AUC {say[n]['auc']:.3f}  cut {say[n]['cut']}  covers {say[n]['covers']:.0%}")
cat = np.sort(read[species == 2, 0])
acc = ((read[:, 0] > 0.5) == (species == 1)).mean()
print(f"dog or cat right {acc:.2%}")

looks_of, same_of = Looks(x_all, labels), SamePet(enc, pet)
coef, bias = learn_pairs(looks_of(x_all), same_of(enc), alike_key, who, 99)
short = lambda a: [float(f"{v:.4g}") for v in np.asarray(a).ravel()]  # noqa: E731
r = np.random.default_rng(3)
fake = r.normal(size=(2, enc.shape[1])).astype(np.float32) * enc.std(0) + enc.mean(0)
fake_p = np.sqrt(r.dirichlet(np.ones(64), 2))
L, S = looks_of(np.hstack([fake, fake_p])), same_of(fake)
model = {
    "names": NAMES, "looks": {"weights": [short(w) for w in looks_of.w], "bias": short(looks_of.b)},
    "same": {"weights": [short(w) for w in same_of.w.T], "bias": short(-(same_of.mean @ same_of.w))},
    "pair": {"weights": short(coef), "bias": round(bias, 5)}, "waitWeight": float(allowed), "say": say,
}
Path("/kaggle/working/twinModel.json").write_text(json.dumps(model, separators=(",", ":")))
Path("/kaggle/working/twinCheck.json").write_text(json.dumps({  # made-up inputs, not photos
    "enc": [short(v) for v in fake], "palette": [short(v) for v in fake_p], "looks": [short(v) for v in L], "same": [short(v) for v in S],
    "score": float(sum(w * p[0, 1] for w, p in zip(coef, pair_inputs(L, S, L, S))) + bias)}, separators=(",", ":")))
Path("/kaggle/working/twin_results.json").write_text(json.dumps(
    {"pets": len(set(pet)), "photos": len(pet), "best": best, "gain": round(float(gain["d"].mean()), 4), "gain95": gain95,
     "possible": {str(s): round(float(rows[rows["size"] == s]["possible"].mean()), 4) for s in SIZES},
     "methods": report, "nudge": nudge.round(4).reset_index().to_dict("records"), "waitWeight": float(allowed),
     "say": say, "dogOrCat": round(float(acc), 4)}, indent=1))
print("model file", os.path.getsize("/kaggle/working/twinModel.json"))
