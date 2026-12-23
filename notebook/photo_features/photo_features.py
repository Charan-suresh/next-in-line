"""
Turns the Adoption Prediction photos into numbers, once, for the two notebooks
that train on them (twin_model and wait_model).

Every photo goes through the same ONNX file, crop and resize the site uses, one
at a time, so what is learned here holds in a visitor's browser.
"""

import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image

subprocess.run([sys.executable, "-m", "pip", "install", "-q", "onnxruntime"], check=True)
import onnxruntime as ort  # noqa: E402

URL = "https://huggingface.co/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx"
SHA = "3afdc8bc63b50558d6e5770f5b799bb82455c2311183a2de43803f343a29d917"  # public/models/dinov2-small-q8.onnx
PER_PET = 3
SIZE = 224
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)

urllib.request.urlretrieve(URL, "/tmp/enc.onnx")
assert hashlib.sha256(Path("/tmp/enc.onnx").read_bytes()).hexdigest() == SHA, "not the encoder the site ships"

root = next(
    Path(d) for d, dirs, _ in os.walk("/kaggle/input") if "train_images" in dirs
)
csv = next(p for p in [root / "train/train.csv", root / "train.csv"] if p.exists())
pets = pd.read_csv(csv)
print(root, f"{len(pets):,} pets")

jobs = []
for r in pets.itertuples():
    # A listing for several animals has photos of different ones, so only its cover is used.
    for k in range(1, 1 + min(int(r.PhotoAmt), PER_PET if r.Quantity == 1 else 1)):
        p = root / "train_images" / f"{r.PetID}-{k}.jpg"
        if p.exists():
            jobs.append((r.PetID, k, p))
print(f"{len(jobs):,} photos")

options = ort.SessionOptions()
options.intra_op_num_threads = 1
sess = ort.InferenceSession("/tmp/enc.onnx", options, providers=["CPUExecutionProvider"])
name = sess.get_inputs()[0].name


def site_colours(im):
    """The eight measures in src/lib/scoring.ts, which the site matches on today."""
    a = np.asarray(im.resize((96, 96), Image.Resampling.BILINEAR), np.float32) / 255
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    hi, lo = a.max(2), a.min(2)
    edge = (np.abs(np.diff(lum, axis=1)).mean() + np.abs(np.diff(lum, axis=0)).mean()) / 2
    r, g, b = a.reshape(-1, 3).mean(0)
    return [np.clip((r - b) * 1.6, -1, 1), lum.mean(), np.clip(lum.std() * 2.5, 0, 1),
            np.where(hi > 0, (hi - lo) / np.maximum(hi, 1e-6), 0).mean(), r, g, b, np.clip(edge * 10.5, 0, 1)]


def palette(square):
    """Share of each of 64 colours in the middle of the photo, where the pet usually is."""
    m = SIZE // 5
    q = square[m:-m, m:-m].reshape(-1, 3) // 64
    return np.bincount(q[:, 0] * 16 + q[:, 1] * 4 + q[:, 2], minlength=64) / len(q)


def encode(job):
    try:
        with Image.open(job[2]) as im:
            im = im.convert("RGB")
            side = min(im.size)
            left, top = (im.width - side) // 2, (im.height - side) // 2
            sq = np.asarray(im.resize((SIZE, SIZE), Image.Resampling.BILINEAR,
                                      (left, top, left + side, top + side)))
            colours = site_colours(im)
            g = np.asarray(im.convert("L").resize((17, 16), Image.Resampling.BILINEAR), np.int16)
    except OSError:
        return None
    x = ((sq.astype(np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)[None]
    y = sess.run(None, {name: x})[0][0]
    return (np.concatenate([y[0], y[1:].mean(0)]).astype(np.float32), np.array(colours, np.float32),
            palette(sq.astype(np.int64)).astype(np.float32), np.packbits(g[:, 1:] > g[:, :-1]))


start = time.time()
out = []
with ThreadPoolExecutor(os.cpu_count()) as pool:
    for i, r in enumerate(pool.map(encode, jobs, chunksize=1)):
        out.append(r)
        if i % 2000 == 0:
            print(f"{i:,} done, {time.time() - start:.0f} s", flush=True)
ok = [i for i, r in enumerate(out) if r is not None]
print(f"{len(jobs) - len(ok)} unreadable")
np.savez(
    "/kaggle/working/photo_features.npz",
    pet=np.array([jobs[i][0] for i in ok]), k=np.array([jobs[i][1] for i in ok]),
    enc=np.stack([out[i][0] for i in ok]), colours=np.stack([out[i][1] for i in ok]),
    palette=np.stack([out[i][2] for i in ok]), hash=np.stack([out[i][3] for i in ok]),
)
print(json.dumps({"photos": len(ok), "seconds": round(time.time() - start)}))
