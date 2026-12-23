"""
Copy the trained photo model into the site.

    python notebook/export_photo_model.py

Reads notebook/photo_model/results.json (written by the Kaggle run) and the
encoder it was trained with, and writes the files the browser loads.
"""

import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = {"DINOv2-small": "dinov2-small-q8.onnx"}

result = json.loads((ROOT / "notebook/photo_model/results.json").read_text())
name = result["chosen"]
encoder = ROOT / "notebook/data/encoders" / FILES[name]
score, bands = result["results"][name], result["bands"]

public = ROOT / "public/models"
public.mkdir(exist_ok=True)
shutil.copyfile(encoder, public / encoder.name)

data = ROOT / "src/data"
head = {k: result["head"][k] for k in ("bias", "weights")}
(data / "photoHead.json").write_text(json.dumps(head, separators=(",", ":")) + "\n")
summary = {
    "encoder": name,
    "bytes": encoder.stat().st_size,
    "photos": result["rows"],
    "rmse": round(score["rmse"], 2),
    "rmseAverage": round(result["results"]["average"]["rmse"], 2),
    "gain": round(score["gain"], 3),
    "maeTop": round(score["maeByBand"]["80-100"]),
    "cuts": [round(c, 2) for c in bands["cuts"]],
    "topQuarterShare": [round(t["topQuarter"], 3) for t in bands["thirds"]],
}
(data / "photoModel.json").write_text(json.dumps(summary, indent=2) + "\n")
print(json.dumps(summary, indent=2))
