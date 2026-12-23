"""
Exports the aggregate counts behind the homepage dot field.

The site draws one dot per row of the starter Adoption Prediction train.csv
(14,993 pets). Only joint counts leave this script: no names, descriptions,
IDs or any other row-level data.

    python notebook/export_pet_field.py
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
CANDIDATES = [
    Path("/kaggle/input/petfinder-adoption-prediction/train/train.csv"),
    Path("/kaggle/input/petfinder-ai-fur-good/petfinder-adoption-prediction/train/train.csv"),
    ROOT / "notebook" / "data" / "adoption_train.csv",
]
OUT = ROOT / "src" / "data" / "petField.json"


def main() -> None:
    df = pd.read_csv(next(p for p in CANDIDATES if p.exists()))
    listings = df.groupby("RescuerID")["PetID"].transform("size")
    photos = pd.cut(df["PhotoAmt"], [-1, 0, 1, 3, 6, 1000], labels=False)
    rescuer = pd.cut(listings, [0, 2, 9, 100000], labels=False)

    cells = (
        pd.DataFrame({"speed": df["AdoptionSpeed"], "photos": photos, "rescuer": rescuer})
        .value_counts()
        .sort_index()
    )
    payload = {
        "source": "petfinder-adoption-prediction/train.csv",
        "total": int(len(df)),
        # [adoptionSpeed 0-4, photo bucket 0-4, rescuer bucket 0-2, count]
        "cells": [[int(a), int(b), int(c), int(n)] for (a, b, c), n in cells.items()],
    }
    assert sum(c[3] for c in payload["cells"]) == payload["total"]
    OUT.write_text(json.dumps(payload, separators=(",", ":")) + "\n")
    print(f"{payload['total']:,} pets in {len(cells)} cells -> {OUT}")


if __name__ == "__main__":
    main()
