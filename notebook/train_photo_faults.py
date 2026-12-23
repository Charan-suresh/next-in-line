"""
Spoiled-photo detector for the rescuers' photo picker.

The appeal model compares photos of different pets. Asked to choose between
photos of one pet, it often prefers a blurred or badly cropped copy. This trains
a second head on the same frozen encoder to recognise photos spoiled in five
ways, using real listing photos and copies damaged on purpose. All copies of a
photo stay in one fold.

    python notebook/train_photo_faults.py --images DIR --csv train.csv \\
        --encoder model.onnx --results results.json --out photo_faults.json
"""

from __future__ import annotations

import argparse
import json
import os
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image, ImageFilter
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from train_photo_model import FOLDS, MEAN, SEED, SIZE, STD, duplicate_groups, group_folds

KINDS = ["fine", "blurry", "dark", "washed out", "cut off", "sideways"]
FALSE_ALARMS = 0.05  # share of untouched photos we accept flagging, fixed in advance


def spoil(im: Image.Image, kind: str, rng: np.random.Generator) -> Image.Image:
    side = min(im.size)
    if kind == "blurry":
        return im.filter(ImageFilter.GaussianBlur(side * rng.uniform(0.008, 0.03)))
    if kind == "dark":
        k = rng.uniform(0.12, 0.4)
        return im.point(lambda v: int(v * k))
    if kind == "washed out":
        k = rng.uniform(1.8, 3)
        return im.point(lambda v: min(255, int(v * k + 20)))
    if kind == "cut off":  # a corner of the photo, where the face usually isn't
        w = int(side * rng.uniform(0.35, 0.5))
        x, y = rng.choice([0, im.width - w]), rng.choice([0, im.height - w])
        return im.crop((x, y, x + w, y + w))
    if kind == "sideways":
        return im.transpose(rng.choice([Image.Transpose.ROTATE_90, Image.Transpose.ROTATE_270]))
    return im


def encode_all(paths: list[Path], encoder: Path) -> np.ndarray:
    """photos x kinds x features, one photo per run as in the browser."""
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    sess = ort.InferenceSession(str(encoder), options, providers=["CPUExecutionProvider"])
    name = sess.get_inputs()[0].name

    def one(job: tuple[int, Path]) -> np.ndarray:
        i, path = job
        rng = np.random.default_rng([SEED, i])
        rows = []
        with Image.open(path) as im:
            im = im.convert("RGB")
            for kind in KINDS:
                v = spoil(im, kind, rng)
                side = min(v.size)
                left, top = (v.width - side) // 2, (v.height - side) // 2
                v = v.resize((SIZE, SIZE), Image.Resampling.BILINEAR, (left, top, left + side, top + side))
                x = ((np.asarray(v, np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)
                y = sess.run(None, {name: x})[0][0]
                rows.append(np.concatenate([y[0], y[1:].mean(0)]))
        return np.array(rows, np.float32)

    with ThreadPoolExecutor(min(8, os.cpu_count() or 1)) as pool:
        return np.stack(list(pool.map(one, enumerate(paths))))


def new_model():
    return make_pipeline(StandardScaler(), LogisticRegression(C=0.003, max_iter=400))


def flat(x: np.ndarray, kinds: list[int]) -> tuple[np.ndarray, np.ndarray]:
    return x[:, kinds].reshape(-1, x.shape[-1]), np.tile(kinds, len(x))


def main() -> None:
    ap = argparse.ArgumentParser()
    for a in ("--images", "--csv", "--encoder", "--results", "--out"):
        ap.add_argument(a, type=Path, required=True)
    ap.add_argument("--photos", type=int, default=2500)
    args = ap.parse_args()

    df = pd.read_csv(args.csv)
    df = df.sample(min(args.photos, len(df)), random_state=SEED)
    paths = [args.images / f"{i}.jpg" for i in df["Id"]]
    n, every = len(paths), list(range(len(KINDS)))
    x = encode_all(paths, args.encoder)
    folds = group_folds(duplicate_groups(paths))
    head = json.loads(args.results.read_text())["head"]
    appeal = x @ np.array(head["weights"]) + head["bias"]

    fine = np.zeros((n, len(KINDS)))
    named = np.zeros((n, len(KINDS)), int)
    unseen = np.zeros((n, len(KINDS)))  # score when that kind was left out of training
    for tr, va in folds:
        m = new_model().fit(*flat(x[tr], every))
        p = m.predict_proba(flat(x[va], every)[0]).reshape(len(va), len(KINDS), -1)
        fine[va], named[va] = p[:, :, 0], p.argmax(2)
        for k in every[1:]:
            rest = [j for j in every if j != k]
            unseen[va, k] = new_model().fit(*flat(x[tr], rest)).predict_proba(x[va, k])[:, 0]

    cut = float(np.quantile(fine[:, 0], FALSE_ALARMS))
    flagged = fine < cut
    report = {}
    print(f"{n:,} photos, each with {len(KINDS) - 1} spoiled copies. Flag when P(fine) < {cut:.3f}\n")
    print(f"{'copy':<12}{'appeal prefers it':>19}{'flagged':>10}{'named right':>13}{'flagged if never trained on':>30}")
    for k in every[1:]:
        row = {
            "appealPrefers": float((appeal[:, k] > appeal[:, 0]).mean()),
            "flagged": float(flagged[:, k].mean()),
            "named": float((named[:, k] == k)[flagged[:, k]].mean()),
            "flaggedUnseen": float((unseen[:, k] < cut).mean()),
        }
        report[KINDS[k]] = row
        print(f"{KINDS[k]:<12}{row['appealPrefers']:19.1%}{row['flagged']:10.1%}{row['named']:13.1%}{row['flaggedUnseen']:30.1%}")
    print(f"untouched photos flagged: {flagged[:, 0].mean():.1%}")

    # The picker's real job: the untouched photo against its five spoiled copies.
    guarded = np.where(flagged, appeal - 1000, appeal)
    first = {
        "chance": 1 / len(KINDS),
        "appealOnly": float((appeal.argmax(1) == 0).mean()),
        "withDetector": float((guarded.argmax(1) == 0).mean()),
    }
    print("\nUntouched photo put first out of six:", {k: f"{v:.1%}" for k, v in first.items()})

    scale, lr = (s for _, s in new_model().fit(*flat(x, every)).steps)
    w = lr.coef_ / scale.scale_
    b = lr.intercept_ - w @ scale.mean_
    args.out.write_text(json.dumps({
        "photos": n, "kinds": KINDS, "cut": cut, "falseAlarms": float(flagged[:, 0].mean()),
        "byKind": report, "putFirst": first,
        "head": {"bias": [float(f"{v:.5g}") for v in b], "weights": [[float(f"{v:.4g}") for v in r] for r in w]},
    }) + "\n")


if __name__ == "__main__":
    warnings.filterwarnings("ignore", category=FutureWarning)
    main()
