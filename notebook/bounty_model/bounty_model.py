"""
B2B Welcome Home Bounty Allocation Backtest (Non-Gameable Eligibility)
======================================================================
Suppose a Malaysian pet-food, vet-clinic, or pet-care brand funds a fixed
share (20%) of PetFinder.my listings with a RM 80 Welcome Home Bounty
(vet/food care credit reimbursed to the rescuer upon verified adoption +
adopter starter-voucher redemption).

ANTI-GOODHART DESIGN:
Eligibility is computed strictly from intrinsic pet, health, state, and
rescuer-size traits — EXCLUDING controllable listing-effort fields
(PhotoAmt, Description length/words, and Fee) so a rescuer can never game
bounty eligibility by deleting photos, shortening a story, or raising a fee.

We compare allocation policies on 14,993 historical PetFinder.my listings
using 5-fold GroupKFold by RescuerID (the model never sees the rescuer it scores):
  1. Random / uniform allocation (baseline)
  2. Oldest-first heuristic (Age descending)
  3. Non-gameable Wait Model (top 20% predicted >100-day wait probability)

Metrics (with 95% rescuer-clustered bootstrap confidence intervals):
  - longWaitShare: share of bounties reaching true >100-day pets (AdoptionSpeed == 4)
  - smallRescuerShare: share of bounties reaching 1-2 pet individual rescuers
  - liftVsRandom: ratio of longWaitShare to random baseline
  - coverageBounds: implied adoption-coverage floor (flagged <100d adoptions) & ceiling
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

SEED = 42
BUDGET_SHARE = 0.20
REPO_ROOT = Path(__file__).resolve().parent.parent.parent


def find_adoption_csv() -> Path:
    candidates = [
        Path("/kaggle/input/petfinder-adoption-prediction/train/train.csv"),
        Path("/kaggle/input/petfinder-ai-fur-good/petfinder-adoption-prediction/train/train.csv"),
        REPO_ROOT / "notebook" / "data" / "adoption_train.csv",
    ]
    for root in [Path("/kaggle/input")]:
        if root.exists():
            for p in sorted(root.rglob("train.csv")):
                try:
                    if "AdoptionSpeed" in pd.read_csv(p, nrows=1).columns:
                        return p
                except Exception:
                    continue
    for p in candidates:
        if p.exists():
            return p
    raise FileNotFoundError("Could not locate Adoption Prediction train.csv")


def build_non_gameable_features(df: pd.DataFrame) -> pd.DataFrame:
    """Intrinsic pet, medical, state, and rescuer traits only (excludes PhotoAmt, Description, Fee)."""
    local_breeds = [307, 264, 265, 266]
    is_dog = df["Type"] == 1
    rescuer_counts = df["RescuerID"].map(df["RescuerID"].value_counts())

    feat = pd.DataFrame({
        "dog": is_dog,
        "ageMonths": df["Age"].clip(0, 240),
        "local": df["Breed1"].isin(local_breeds) | ((df["Breed2"] > 0) & (df["Breed2"] != df["Breed1"])),
        "female": df["Gender"] == 2,
        "sterilized": df["Sterilized"] == 1,
        "vaccinated": df["Vaccinated"] == 1,
        "dewormed": df["Dewormed"] == 1,
        "healthy": df["Health"] == 1,
        "selangor": df["State"] == 41326,
        "kualaLumpur": df["State"] == 41401,
        "pets": df["Quantity"],
        "fur": df["FurLength"].where(df["FurLength"] > 0),
        "size": df["MaturitySize"].where(df["MaturitySize"] > 0),
        "rescuer": np.digitize(rescuer_counts, [2, 10, 51]),
    }).astype(float)
    for code, colour in enumerate(["black", "brown", "golden", "yellow", "cream", "gray", "white"], 1):
        feat[colour] = (df["Color1"] == code).astype(float)
    return feat


def main() -> None:
    df = pd.read_csv(find_adoption_csv())
    y = (df["AdoptionSpeed"] == 4).astype(int).to_numpy()
    who = df["RescuerID"].to_numpy()
    rescuer_counts = df["RescuerID"].map(df["RescuerID"].value_counts()).to_numpy()
    small_rescuer = (rescuer_counts <= 2).astype(int)
    X = build_non_gameable_features(df)

    # Unseen-rescuer 5-fold CV
    oof = np.zeros(len(df))
    gkf = GroupKFold(n_splits=5)
    for tr, va in gkf.split(X, y, who):
        clf = HistGradientBoostingClassifier(
            max_iter=220,
            learning_rate=0.05,
            max_leaf_nodes=15,
            min_samples_leaf=50,
            l2_regularization=4.0,
            random_state=SEED,
        )
        clf.fit(X.iloc[tr], y[tr])
        oof[va] = clf.predict_proba(X.iloc[va])[:, 1]

    auc = float(roc_auc_score(y, oof))
    k = int(round(len(df) * BUDGET_SHARE))

    rng = np.random.default_rng(SEED)
    oldest_idx = np.argsort(-df["Age"].to_numpy())[:k]
    model_idx = np.argsort(-oof)[:k]

    # Rescuer-clustered bootstrap for 95% CI on wait-model gain over random
    uniq_rescuers, inv = np.unique(who, return_inverse=True)
    n_rescuers = len(uniq_rescuers)
    gains = []
    threshold = float(np.partition(oof, -k)[-k])
    picked_model = oof >= threshold

    r_tot = np.bincount(inv, minlength=n_rescuers)
    r_pos = np.bincount(inv, weights=y, minlength=n_rescuers)
    r_sel = np.bincount(inv, weights=picked_model.astype(float), minlength=n_rescuers)
    r_sel_pos = np.bincount(inv, weights=(picked_model & (y == 1)).astype(float), minlength=n_rescuers)

    for _ in range(1000):
        draw = rng.integers(0, n_rescuers, size=n_rescuers)
        base_rate = r_pos[draw].sum() / r_tot[draw].sum()
        sel_count = r_sel[draw].sum()
        mod_rate = r_sel_pos[draw].sum() / max(1.0, sel_count)
        gains.append(mod_rate - base_rate)
    ci_lo, ci_hi = np.percentile(gains, [2.5, 97.5])

    def summarize(idx: np.ndarray) -> dict:
        lw = float(y[idx].mean())
        sr = float(small_rescuer[idx].mean())
        return {
            "longWaitShare": round(lw, 4),
            "smallRescuerShare": round(sr, 4),
            "liftVsRandom": round(lw / float(y.mean()), 2),
        }

    # Mathematically consistent adoption coverage bounds:
    # - Floor: only flagged pets adopted within 100 days / all <100d adoptions
    # - Ceiling: flagged <100d adoptions + all >100d pets (if every long-stayer were eventually adopted) / all listings
    adopted_under_100 = int((y == 0).sum())
    flagged_adopted_under_100 = int((picked_model & (y == 0)).sum())
    total_long_wait = int((y == 1).sum())
    coverage_floor = flagged_adopted_under_100 / max(1, adopted_under_100)
    coverage_ceiling = (flagged_adopted_under_100 + total_long_wait) / len(df)

    results = {
        "rows": int(len(df)),
        "rescuers": int(n_rescuers),
        "budgetShare": BUDGET_SHARE,
        "fundedListings": k,
        "nonGameableFeaturesOnly": True,
        "excludedFeatures": ["PhotoAmt", "Description", "Fee"],
        "unseenRescuerAuc": round(auc, 4),
        "threshold": round(threshold, 4),
        "coverageBounds": {
            "floor": round(coverage_floor, 4),
            "ceiling": round(coverage_ceiling, 4),
            "midpoint": round((coverage_floor + coverage_ceiling) / 2, 4),
        },
        "policies": {
            "random": {
                "longWaitShare": round(float(y.mean()), 4),
                "smallRescuerShare": round(float(small_rescuer.mean()), 4),
                "liftVsRandom": 1.0,
            },
            "oldest": summarize(oldest_idx),
            "waitModel": summarize(model_idx),
        },
        "gain95": [round(float(ci_lo), 4), round(float(ci_hi), 4)],
    }

    out_local = Path(__file__).resolve().parent / "results.json"
    out_kaggle = Path("bounty_results.json")
    out_app = REPO_ROOT / "src" / "data" / "bountyResults.json"
    payload = json.dumps(results, indent=2) + "\n"
    out_local.write_text(payload)
    if out_kaggle.resolve() != out_local.resolve():
        out_kaggle.write_text(payload)
    if out_app.parent.exists():
        out_app.write_text(payload)
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
