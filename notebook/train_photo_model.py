"""
Photo-appeal model: a frozen image encoder plus a ridge head.

The encoder is the same ONNX file the browser would run, so validation scores
describe what visitors actually get. Every feature set is scored on the same
folds, near-duplicate photos never straddle a fold, and the model only counts as
useful if it clears the bar fixed below before any result was seen.

    python notebook/train_photo_model.py --images DIR --encoder NAME=model.onnx [...]
    python notebook/train_photo_model.py --self-test      # no downloads needed
"""

from __future__ import annotations

import argparse
import json
import os
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.stats import spearmanr
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "notebook" / "data"
SEED = 42
FOLDS = 5
ALPHAS = np.logspace(0, 5, 16)
SIZE = 224
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)
DUPLICATE_BITS = 10  # of 256

# The bar, fixed in advance: at least 5% lower RMSE than guessing the average,
# with the whole 95% interval of the improvement above zero.
MIN_GAIN = 0.05


def load_square(path: Path, size: int) -> np.ndarray:
    """Centre-crop then resize, the same framing the site shows."""
    with Image.open(path) as im:
        im = im.convert("RGB")
        side = min(im.size)
        left, top = (im.width - side) // 2, (im.height - side) // 2
        im = im.resize((size, size), Image.Resampling.BILINEAR, (left, top, left + side, top + side))
        return np.asarray(im, np.float32) / 255.0


def pixel_features(paths: list[Path]) -> np.ndarray:
    """The eight descriptors in src/lib/scoring.ts (which squashes to 96 x 96)."""
    rows = []
    for p in paths:
        with Image.open(p) as im:
            a = np.asarray(im.convert("RGB").resize((96, 96), Image.Resampling.BILINEAR), np.float32) / 255
        lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        hi, lo = a.max(2), a.min(2)
        edge = (np.abs(np.diff(lum, axis=1)).mean() + np.abs(np.diff(lum, axis=0)).mean()) / 2
        r, g, b = a.reshape(-1, 3).mean(0)
        rows.append([
            np.clip((r - b) * 1.6, -1, 1), lum.mean(), np.clip(lum.std() * 2.5, 0, 1),
            np.where(hi > 0, (hi - lo) / np.maximum(hi, 1e-6), 0).mean(), r, g, b,
            np.clip(edge * 10.5, 0, 1),
        ])
    return np.array(rows, np.float32)


def onnx_features(paths: list[Path], model: Path) -> np.ndarray:
    """One photo per run: these quantized models scale by the whole batch, so batching
    would give numbers a visitor's browser never produces."""
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = 1  # several photos at once, one thread each
    sess = ort.InferenceSession(str(model), options, providers=["CPUExecutionProvider"])
    name = sess.get_inputs()[0].name

    def encode(p: Path) -> np.ndarray:
        x = ((load_square(p, SIZE) - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)
        y = sess.run(None, {name: x})[0]
        if y.ndim == 3:  # tokens: class token beside the mean of the patches
            y = np.concatenate([y[:, 0], y[:, 1:].mean(1)], axis=1)
        return y.reshape(-1).astype(np.float32)

    with ThreadPoolExecutor(min(8, os.cpu_count() or 1)) as pool:
        return np.stack(list(pool.map(encode, paths)))


def duplicate_groups(paths: list[Path]) -> np.ndarray:
    """Group near-identical photos (difference hash) so a copy can't leak across folds."""
    bits = []
    for p in paths:
        with Image.open(p) as im:
            g = np.asarray(im.convert("L").resize((17, 16), Image.Resampling.BILINEAR), np.int16)
        bits.append((g[:, 1:] > g[:, :-1]).ravel())
    h = np.array(bits, np.float32) * 2 - 1
    rows, cols = [], []
    for i in range(0, len(h), 1000):
        distance = (h.shape[1] - h[i : i + 1000] @ h.T) / 2
        r, c = np.nonzero(distance <= DUPLICATE_BITS)
        rows.append(r + i)
        cols.append(c)
    r, c = np.concatenate(rows), np.concatenate(cols)
    return connected_components(coo_matrix((np.ones(len(r)), (r, c)), shape=(len(h),) * 2))[1]


def new_head():
    # RidgeCV picks its penalty inside each training fold only.
    return make_pipeline(StandardScaler(), RidgeCV(alphas=ALPHAS))


def group_folds(groups: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    order = np.random.default_rng(SEED).permutation(groups.max() + 1)
    fold = (order % FOLDS)[groups]
    return [(np.flatnonzero(fold != k), np.flatnonzero(fold == k)) for k in range(FOLDS)]


def out_of_fold(x: np.ndarray | None, y: np.ndarray, folds) -> np.ndarray:
    pred = np.zeros(len(y))
    for tr, va in folds:
        pred[va] = y[tr].mean() if x is None else new_head().fit(x[tr], y[tr]).predict(x[va])
    return np.clip(pred, 1, 100)


def rmse(y, p) -> float:
    return float(np.sqrt(np.mean((y - p) ** 2)))


def gain_interval(y, p, base, groups, n=2000) -> tuple[float, float]:
    """95% interval for the RMSE improvement, resampling duplicate groups together."""
    rng = np.random.default_rng(SEED)
    k = groups.max() + 1
    size = np.bincount(groups, minlength=k)
    se_p = np.bincount(groups, (y - p) ** 2, k)
    se_b = np.bincount(groups, (y - base) ** 2, k)
    gains = []
    for _ in range(n):
        w = rng.integers(0, k, k)
        m = size[w].sum()
        gains.append(1 - np.sqrt(se_p[w].sum() / m) / np.sqrt(se_b[w].sum() / m))
    return tuple(float(v) for v in np.percentile(gains, [2.5, 97.5]))


def evaluate(features: dict[str, np.ndarray], y: np.ndarray, groups: np.ndarray) -> dict:
    folds = group_folds(groups)
    base = out_of_fold(None, y, folds)
    report = {"average": {"rmse": rmse(y, base), "mae": float(np.abs(y - base).mean())}}
    print(f"{'features':<22}{'RMSE':>8}{'MAE':>8}{'rank r':>8}{'gain':>8}   95% interval   passes")
    print(f"{'average guess':<22}{report['average']['rmse']:8.3f}{report['average']['mae']:8.3f}")
    for name, x in features.items():
        p = out_of_fold(x, y, folds)
        lo, hi = gain_interval(y, p, base, groups)
        gain = 1 - rmse(y, p) / rmse(y, base)
        bands = {
            f"{a}-{b}": float(np.abs(y - p)[(y >= a) & (y <= b)].mean())
            for a, b in [(1, 19), (20, 60), (61, 79), (80, 100)]
            if ((y >= a) & (y <= b)).any()
        }
        r = {
            "rmse": rmse(y, p), "mae": float(np.abs(y - p).mean()),
            "spearman": float(spearmanr(y, p)[0]), "gain": gain, "gain95": [lo, hi],
            "maeByBand": bands, "passes": bool(gain >= MIN_GAIN and lo > 0),
        }
        report[name] = r
        print(f"{name:<22}{r['rmse']:8.3f}{r['mae']:8.3f}{r['spearman']:8.3f}{gain:8.1%}"
              f"   {lo:6.1%} {hi:6.1%}   {'yes' if r['passes'] else 'no'}")
    return report


def export_head(x: np.ndarray, y: np.ndarray) -> dict:
    """Fold scaling into the weights so the browser does one dot product."""
    scale, ridge = (step for _, step in new_head().fit(x, y).steps)
    w = ridge.coef_ / scale.scale_
    b = float(ridge.intercept_ - w @ scale.mean_)
    assert np.allclose(x @ w + b, ridge.predict(scale.transform(x)), atol=0.05)
    return {"alpha": float(ridge.alpha_), "bias": b, "weights": [float(f"{v:.5g}") for v in w]}


def score_thirds(x: np.ndarray, y: np.ndarray, groups: np.ndarray) -> dict:
    """What a low, middle or high prediction meant for photos the model had not seen."""
    p = out_of_fold(x, y, group_folds(groups))
    cuts = np.percentile(p, [100 / 3, 200 / 3])
    third = np.digitize(p, cuts)
    top = y >= np.percentile(y, 75)
    print("\nPredicted third   photos   mean real score   in the real top quarter")
    rows = []
    for k, name in enumerate(["low", "middle", "high"]):
        m = third == k
        rows.append({"third": name, "photos": int(m.sum()), "meanReal": float(y[m].mean()),
                     "topQuarter": float(top[m].mean())})
        print(f"{name:<16}{m.sum():8,}{y[m].mean():18.1f}{top[m].mean():26.1%}")
    return {"cuts": cuts.tolist(), "topQuarterFrom": float(np.percentile(y, 75)), "thirds": rows}


def pick_quality(x: np.ndarray, y: np.ndarray, groups: np.ndarray, draws: int = 200_000) -> dict:
    """If the model picks one photo from a random few, how good is the pick?

    These are photos of different pets: the dataset has one photo per pet, so
    choosing between photos of the same pet is not tested here.
    """
    p = out_of_fold(x, y, group_folds(groups))
    rng = np.random.default_rng(SEED)
    picks = []
    print("\nPhotos to choose from   model's pick   random pick   best possible   picked the best")
    for k in (2, 3, 5, 8):
        sets = rng.integers(0, len(y), (draws, k))
        real, chosen = y[sets], p[sets].argmax(1)
        got = real[np.arange(draws), chosen]
        row = {"from": k, "pick": float(got.mean()), "random": float(real.mean()),
               "best": float(real.max(1).mean()), "pickedBest": float((got == real.max(1)).mean())}
        picks.append(row)
        print(f"{k:<24}{row['pick']:12.1f}{row['random']:14.1f}{row['best']:16.1f}{row['pickedBest']:18.1%}")

    a, b = rng.integers(0, len(y), (2, draws))
    keep = y[a] != y[b]
    gap = np.abs(p[a] - p[b])[keep]
    right = ((p[a] > p[b]) == (y[a] > y[b]))[keep]
    pairs = []
    print("\nPredicted gap   pairs   higher prediction was really higher")
    edges = [0, 1, 2, 3, 5, 8, 12, 100]
    for lo, hi in zip(edges, edges[1:]):
        m = (gap >= lo) & (gap < hi)
        if not m.any():
            continue
        pairs.append({"from": lo, "to": hi, "pairs": int(m.sum()), "right": float(right[m].mean())})
        print(f"{lo:>3} to {hi:<6}{m.sum():8,}{right[m].mean():12.1%}")
    print(f"all pairs{len(gap):12,}{right.mean():12.1%}")
    return {"picks": picks, "pairs": pairs, "pairsRight": float(right.mean())}


def probe_photos(folder: Path) -> list[Path]:
    """Made-up pictures any machine can redraw, to compare its scores with these."""
    rng = np.random.default_rng(7)
    paths = []
    for i, (w, h) in enumerate([(224, 224), (640, 480), (480, 640), (900, 600), (300, 500), (1000, 1000)]):
        yy, xx = np.mgrid[0:h, 0:w] / 100
        a = sum(rng.uniform(20, 60) * np.sin(xx[..., None] * rng.uniform(-6, 6, 3) + yy[..., None] * rng.uniform(-6, 6, 3)
                + rng.uniform(0, 6, 3)) for _ in range(5))
        paths.append(folder / f"probe{i}.png")
        Image.fromarray(np.clip(a + 128, 0, 255).astype(np.uint8)).save(paths[-1])
    return paths


def self_test() -> None:
    rng = np.random.default_rng(0)
    with tempfile.TemporaryDirectory() as tmp:
        paths, n = [], 600
        for i in range(n):
            base = rng.integers(0, 256, (6, 6, 3), np.uint8)
            im = Image.fromarray(base).resize((160, 120), Image.Resampling.BICUBIC)
            paths.append(Path(tmp) / f"{i}.jpg")
            im.save(paths[-1], quality=90)
        for i in range(30):  # recompressed copies of the first 30
            paths.append(Path(tmp) / f"copy{i}.jpg")
            Image.open(paths[i]).save(paths[-1], quality=60)
        groups = duplicate_groups(paths)
        assert all(groups[i] == groups[n + i] for i in range(30)), "copies were not grouped"
        assert len(set(groups[:n])) == n, "different photos were grouped"
        pixels = pixel_features(paths)
        assert load_square(paths[0], SIZE).shape == (SIZE, SIZE, 3)

    m = len(paths)
    x = rng.normal(size=(m, 64)).astype(np.float32)
    x[n:] = x[:30]
    noise = rng.normal(size=m)
    real = np.clip(38 + 12 * x[:, 0] + 16 * noise, 1, 100)
    null = np.clip(38 + 20 * noise, 1, 100)
    print("\nPlanted signal: must pass")
    a = evaluate({"encoder": x, "pixels": pixels}, real, groups)
    print("\nPure noise: must fail")
    b = evaluate({"encoder": x, "pixels": pixels}, null, groups)
    assert a["encoder"]["passes"] and not a["pixels"]["passes"]
    assert not b["encoder"]["passes"] and not b["pixels"]["passes"]
    export_head(x, real)
    # A real signal should beat a random pick; noise should not.
    assert pick_quality(x, real, groups, 20_000)["pairsRight"] > 0.6
    assert abs(pick_quality(x, null, groups, 20_000)["pairsRight"] - 0.5) < 0.06
    print("\nSelf-test passed.")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", type=Path)
    ap.add_argument("--csv", type=Path, default=DATA / "pawpularity_train.csv")
    ap.add_argument("--encoder", action="append", default=[], metavar="NAME=FILE")
    ap.add_argument("--out", type=Path, default=DATA / "photo_model.json")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if not args.images:
        ap.error("--images is required unless --self-test is used")

    df = pd.read_csv(args.csv)
    paths = [args.images / f"{i}.jpg" for i in df["Id"]]
    missing = sum(not p.exists() for p in paths)
    if missing:
        raise SystemExit(f"{missing:,} of {len(paths):,} photos are missing from {args.images}")
    y = df["Pawpularity"].to_numpy(float)
    groups = duplicate_groups(paths)
    print(f"{len(y):,} photos, {len(y) - groups.max() - 1:,} near-duplicates kept within folds")

    features = {
        "12 photo labels": df.drop(columns=["Id", "Pawpularity"]).to_numpy(np.float32),
        "8 pixel measures": pixel_features(paths),
    }
    encoders = dict(e.split("=", 1) for e in args.encoder)
    for name, file in encoders.items():
        features[name] = onnx_features(paths, Path(file))
    report = evaluate(features, y, groups)

    passing = [n for n in encoders if report[n]["passes"]]
    result = {"rows": len(y), "minGain": MIN_GAIN, "results": report, "chosen": None}
    if passing:
        best = min(passing, key=lambda n: report[n]["rmse"])
        result |= {"chosen": best, "head": export_head(features[best], y),
                   "bands": score_thirds(features[best], y, groups),
                   "picking": pick_quality(features[best], y, groups)}
        with tempfile.TemporaryDirectory() as tmp:
            x = onnx_features(probe_photos(Path(tmp)), Path(encoders[best]))
        result["probe"] = (x @ np.array(result["head"]["weights"]) + result["head"]["bias"]).tolist()
    args.out.write_text(json.dumps(result, indent=1) + "\n")
    print(f"\nChosen: {result['chosen'] or 'none, keep the rule-based photo check'} -> {args.out}")


if __name__ == "__main__":
    main()
