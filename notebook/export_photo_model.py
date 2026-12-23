"""
Copy the trained photo model into the site.

    python notebook/export_photo_model.py

Reads the results.json files written by the two Kaggle runs (photo_model and
photo_faults) and the encoder they share, and writes the files the browser loads.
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
picking = result["picking"]
five = next(p for p in picking["picks"] if p["from"] == 5)
# Below this gap, a higher score was right less than 60% of the time.
close_call = min(p["from"] for p in picking["pairs"]
                 if all(q["right"] >= 0.6 for q in picking["pairs"] if q["from"] >= p["from"]))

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
    "picking": {
        "pickFrom": five["from"],
        "pickScore": round(five["pick"], 1),
        "randomScore": round(five["random"], 1),
        "closeCall": close_call,
        "pairsRight": round(picking["pairsRight"], 3),
    },
    "topQuarterShare": [round(t["topQuarter"], 3) for t in bands["thirds"]],
}
faults = json.loads((ROOT / "notebook/photo_faults/results.json").read_text())
detector = {"kinds": faults["kinds"], "cut": round(faults["cut"], 4), **faults["head"]}
(data / "photoFaults.json").write_text(json.dumps(detector, separators=(",", ":")) + "\n")
summary["faults"] = {k: faults[k] for k in ("photos", "falseAlarms", "byKind", "putFirst")}
(data / "photoModel.json").write_text(json.dumps(summary, indent=2) + "\n")
print(json.dumps(summary, indent=2))
