"""
Exports verified empirical summary statistics from PetFinder.my's Adoption Prediction
dataset (14,993 listings, 5,595 rescuers) to src/data/listingInsights.json.

Covers three data-backed findings that drive our Welcome Home Bounties and rescuer alerts:
  1. Adoption Fee Trap (local mixed dogs & domestic cats >= 3 months: RM 0 vs RM 51-150)
  2. Regional Backlog outside Klang Valley (Selangor/KL vs Penang, Perak, N. Sembilan, Melaka)
  3. Solo-Rescuer Concentration & Visibility Traps (1-pet rescuers, generic names, Chinese text)
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

REPO_ROOT = Path(__file__).resolve().parent.parent
STATE_NAMES = {
    41326: "Selangor",
    41401: "Kuala Lumpur",
    41327: "Penang",
    41336: "Johor",
    41330: "Perak",
    41332: "Negeri Sembilan",
    41324: "Melaka",
    41325: "Kedah",
    41335: "Pahang",
    41361: "Terengganu",
}


def find_adoption_csv() -> Path:
    for root in [Path("/kaggle/input")]:
        if root.exists():
            for p in sorted(root.rglob("train.csv")):
                try:
                    if "AdoptionSpeed" in pd.read_csv(p, nrows=1).columns:
                        return p
                except Exception:
                    continue
    local = REPO_ROOT / "notebook" / "data" / "adoption_train.csv"
    if local.exists():
        return local
    raise FileNotFoundError("Could not locate Adoption Prediction train.csv")


def rate(series: pd.Series) -> float:
    return round(float(series.mean()), 4)


def main() -> None:
    df = pd.read_csv(find_adoption_csv())
    df["long_stay"] = (df["AdoptionSpeed"] == 4).astype(int)
    df["rescuer_cnt"] = df.groupby("RescuerID")["PetID"].transform("size")
    df["is_local_dog"] = (df["Type"] == 1) & ((df["Breed1"] == 307) | (df["Breed2"] > 0))
    df["state_name"] = df["State"].map(STATE_NAMES).fillna("Other")
    desc = df["Description"].fillna("").astype(str)

    local_dogs = df[df["is_local_dog"] & (df["Age"] >= 3)]
    dom_cats = df[(df["Type"] == 2) & (df["Age"] >= 3)]

    dog_free = local_dogs[local_dogs["Fee"] == 0]
    dog_mid_fee = local_dogs[local_dogs["Fee"].between(51, 150)]
    cat_free = dom_cats[dom_cats["Fee"] == 0]
    cat_mid_fee = dom_cats[dom_cats["Fee"].between(51, 150)]

    rescuer_sizes = df.groupby("RescuerID").size()
    ls = df[df["long_stay"] == 1]

    has_chinese = desc.str.contains(r"[\u4e00-\u9fff]", regex=True)
    generic_name = df["Name"].fillna("").str.strip().eq("") | df["Name"].fillna("").str.contains(
        r"^(?:no name|unnamed|puppy|kitten|puppies|kittens|dog|cat|\d+)$", case=False, regex=True
    )

    states_ordered = ["Selangor", "Kuala Lumpur", "Perak", "Penang", "Negeri Sembilan", "Melaka"]
    by_state = []
    for st in states_ordered:
        sub = df[df["state_name"] == st]
        by_state.append({
            "state": st,
            "listings": int(len(sub)),
            "rescuers": int(sub["RescuerID"].nunique()),
            "longWaitShare": rate(sub["long_stay"]),
        })

    insights = {
        "rows": int(len(df)),
        "rescuers": int(df["RescuerID"].nunique()),
        "datasetEra": "2017–2019",
        "longWaitTotal": int(ls["PetID"].count()),
        "longWaitOverall": rate(df["long_stay"]),
        "soloRescuers": {
            "onePetRescuerShare": round(float((rescuer_sizes == 1).mean()), 4),
            "onePetLongWait": rate(df.loc[df["rescuer_cnt"] == 1, "long_stay"]),
            "smallRescuerShareOfRescuers": round(float((rescuer_sizes <= 2).mean()), 4),
            "smallRescuerShareOfLongWait": round(float((ls["rescuer_cnt"] <= 2).mean()), 4),
            "vettedShareOfLongWait": round(float(((ls["Vaccinated"] == 1) | (ls["Sterilized"] == 1)).mean()), 4),
            "zeroFeeShareOverall": round(float((df["Fee"] == 0).mean()), 4),
        },
        "feeTrap": {
            "localDogsFree": {
                "n": int(len(dog_free)),
                "rescuers": int(dog_free["RescuerID"].nunique()),
                "longWaitShare": rate(dog_free["long_stay"]),
            },
            "localDogsFee51To150": {
                "n": int(len(dog_mid_fee)),
                "rescuers": int(dog_mid_fee["RescuerID"].nunique()),
                "longWaitShare": rate(dog_mid_fee["long_stay"]),
            },
            "catsFree": {
                "n": int(len(cat_free)),
                "rescuers": int(cat_free["RescuerID"].nunique()),
                "longWaitShare": rate(cat_free["long_stay"]),
            },
            "catsFee51To150": {
                "n": int(len(cat_mid_fee)),
                "rescuers": int(cat_mid_fee["RescuerID"].nunique()),
                "longWaitShare": rate(cat_mid_fee["long_stay"]),
            },
        },
        "byState": by_state,
        "visibilityTraps": {
            "chineseText": {
                "n": int(has_chinese.sum()),
                "rescuers": int(df.loc[has_chinese, "RescuerID"].nunique()),
                "longWaitShare": rate(df.loc[has_chinese, "long_stay"]),
                "otherLongWaitShare": rate(df.loc[~has_chinese, "long_stay"]),
            },
            "genericOrMissingName": {
                "n": int(generic_name.sum()),
                "rescuers": int(df.loc[generic_name, "RescuerID"].nunique()),
                "longWaitShare": rate(df.loc[generic_name, "long_stay"]),
                "otherLongWaitShare": rate(df.loc[~generic_name, "long_stay"]),
            },
        },
    }

    payload = json.dumps(insights, indent=2) + "\n"
    out_app = REPO_ROOT / "src" / "data" / "listingInsights.json"
    if out_app.parent.exists():
        out_app.write_text(payload)
    Path("listing_insights.json").write_text(payload)
    print(payload)


if __name__ == "__main__":
    main()
