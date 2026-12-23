"""
PawTwin — Reproducible ML Training, Validation & Export Script
==============================================================
Trains, validates, and exports the three lightweight models powering PawTwin
on the official PetFinder.my starter datasets (no live scraping):
  1. Pawpularity Regressor (Mean baseline vs. Ridge vs. HistGradientBoosting)
  2. Long-Stay Financial Risk Classifier (AdoptionSpeed == 4, >100 days)
     (Prior baseline vs. LogisticRegression vs. HistGradientBoostingClassifier)
  3. Behavioral Bot / Click-Farm Detector (synthetic human vs. bot telemetry)
     (LogisticRegression vs. IsolationForest)

Works both on Kaggle (/kaggle/input/...) and locally (notebook/data/...).
Exports trained coefficients (no raw rows!) to src/data/trainedWeights.json so
the live static web app runs the exact same weights at $0 server cost.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import (
    HistGradientBoostingClassifier,
    HistGradientBoostingRegressor,
    IsolationForest,
)
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    brier_score_loss,
    classification_report,
    mean_absolute_error,
    mean_squared_error,
    roc_auc_score,
)
from sklearn.model_selection import KFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

REPO_ROOT = Path(__file__).resolve().parent.parent
LOCAL_DATA = REPO_ROOT / "notebook" / "data"
EXPORT_PATH = REPO_ROOT / "src" / "data" / "trainedWeights.json"


def resolve_path(candidates: list[Path]) -> Path:
    for path in candidates:
        if path.exists():
            return path
    raise FileNotFoundError(f"None of these dataset paths exist: {candidates}")


def train_pawpularity_model(csv_path: Path) -> dict:
    df = pd.read_csv(csv_path)
    feature_cols = [
        "Subject Focus",
        "Eyes",
        "Face",
        "Near",
        "Action",
        "Accessory",
        "Group",
        "Collage",
        "Human",
        "Occlusion",
        "Info",
        "Blur",
    ]
    X = df[feature_cols].astype(float)
    y = df["Pawpularity"].astype(float).values

    print(f"\n=== 1. Pawpularity Model ({len(df):,} rows) ===")
    print(
        f"Target mean={y.mean():.2f}, std={y.std():.2f}, "
        f"min={y.min():.0f}, median={np.median(y):.0f}, max={y.max():.0f}"
    )

    kf = KFold(n_splits=5, shuffle=True, random_state=42)
    base_rmses, ridge_rmses, ridge_maes, gbm_rmses = [], [], [], []
    oof_ridge = np.zeros(len(df))

    for tr, va in kf.split(X):
        mean_pred = np.full(len(va), y[tr].mean())
        base_rmses.append(mean_squared_error(y[va], mean_pred) ** 0.5)

        ridge = Ridge(alpha=50.0).fit(X.iloc[tr], y[tr])
        pred_r = np.clip(ridge.predict(X.iloc[va]), 1, 100)
        oof_ridge[va] = pred_r
        ridge_rmses.append(mean_squared_error(y[va], pred_r) ** 0.5)
        ridge_maes.append(mean_absolute_error(y[va], pred_r))

        gbm = HistGradientBoostingRegressor(
            max_depth=3, learning_rate=0.05, max_iter=120, random_state=42
        ).fit(X.iloc[tr], y[tr])
        pred_g = np.clip(gbm.predict(X.iloc[va]), 1, 100)
        gbm_rmses.append(mean_squared_error(y[va], pred_g) ** 0.5)

    # Error analysis by target band
    abs_err = np.abs(y - oof_ridge)
    high_tail_mae = float(abs_err[y >= 80].mean())
    mid_band_mae = float(abs_err[(y >= 20) & (y <= 60)].mean())
    print(
        f"5-fold RMSE | Mean baseline: {np.mean(base_rmses):.3f} | "
        f"Ridge: {np.mean(ridge_rmses):.3f} (MAE {np.mean(ridge_maes):.3f}) | "
        f"HistGBM: {np.mean(gbm_rmses):.3f}"
    )
    print(
        f"Error analysis | Mid-band (20-60) MAE: {mid_band_mae:.2f} | "
        f"High-tail (>=80) MAE: {high_tail_mae:.2f}"
    )

    final_ridge = Ridge(alpha=50.0).fit(X, y)
    key_map = {
        "Subject Focus": "subjectFocus",
        "Eyes": "eyes",
        "Face": "face",
        "Near": "near",
        "Action": "action",
        "Accessory": "accessory",
        "Group": "group",
        "Collage": "collage",
        "Human": "human",
        "Occlusion": "occlusion",
        "Info": "info",
        "Blur": "blur",
    }
    coefs = {
        key_map[col]: round(float(coef), 4)
        for col, coef in zip(feature_cols, final_ridge.coef_)
    }
    print("Learned Ridge coefficients:", coefs)

    return {
        "model": "pawpularity-ridge-v1",
        "datasetRows": int(len(df)),
        "targetMean": round(float(y.mean()), 3),
        "targetStd": round(float(y.std()), 3),
        "cvRmseBaseline": round(float(np.mean(base_rmses)), 4),
        "cvRmseRidge": round(float(np.mean(ridge_rmses)), 4),
        "cvMaeRidge": round(float(np.mean(ridge_maes)), 4),
        "cvRmseGbm": round(float(np.mean(gbm_rmses)), 4),
        "errorAnalysis": {
            "midBandMae": round(mid_band_mae, 3),
            "highTailMae": round(high_tail_mae, 3),
        },
        "intercept": round(float(final_ridge.intercept_), 4),
        "coefficients": coefs,
    }


def train_long_stay_risk_model(csv_path: Path) -> dict:
    df = pd.read_csv(csv_path)
    y = (df["AdoptionSpeed"] == 4).astype(int).values

    feat_df = pd.DataFrame(
        {
            "is_dog": (df["Type"] == 1).astype(float),
            "is_mixed_dog": (
                (df["Type"] == 1) & ((df["Breed1"] == 307) | (df["Breed2"] > 0))
            ).astype(float),
            "is_black_coat": (df["Color1"] == 1).astype(float),
            "age_months": df["Age"].clip(0, 240).astype(float),
            "age_log": np.log1p(df["Age"].clip(0, 240).astype(float)),
            "is_senior": (df["Age"] >= 60).astype(float),
            "not_sterilized": (df["Sterilized"] == 2).astype(float),
            "not_vaccinated": (df["Vaccinated"] == 2).astype(float),
            "not_dewormed": (df["Dewormed"] == 2).astype(float),
            "has_health_issue": (df["Health"] > 1).astype(float),
            "fee_zero": (df["Fee"] == 0).astype(float),
            "photo_amt": df["PhotoAmt"].clip(0, 30).astype(float),
            "desc_len_log": np.log1p(df["Description"].fillna("").astype(str).str.len()),
        }
    )
    feature_cols = list(feat_df.columns)
    X = feat_df.values

    print(f"\n=== 2. Long-Stay (>100 days) Risk Model ({len(df):,} rows) ===")
    print(f"Positive rate (AdoptionSpeed==4): {y.mean():.3%}")
    print("AdoptionSpeed counts:", df["AdoptionSpeed"].value_counts().sort_index().to_dict())

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    lr_aucs, lr_briers, gbm_aucs, gbm_briers = [], [], [], []
    oof_lr = np.zeros(len(df))

    for tr, va in skf.split(X, y):
        lr = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500)).fit(
            X[tr], y[tr]
        )
        p_lr = lr.predict_proba(X[va])[:, 1]
        oof_lr[va] = p_lr
        lr_aucs.append(roc_auc_score(y[va], p_lr))
        lr_briers.append(brier_score_loss(y[va], p_lr))

        gbm = HistGradientBoostingClassifier(
            max_depth=4, learning_rate=0.05, max_iter=150, random_state=42
        ).fit(X[tr], y[tr])
        p_gbm = gbm.predict_proba(X[va])[:, 1]
        gbm_aucs.append(roc_auc_score(y[va], p_gbm))
        gbm_briers.append(brier_score_loss(y[va], p_gbm))

    dog_mask = df["Type"].values == 1
    cat_mask = df["Type"].values == 2
    dog_auc = float(roc_auc_score(y[dog_mask], oof_lr[dog_mask]))
    cat_auc = float(roc_auc_score(y[cat_mask], oof_lr[cat_mask]))

    print(
        f"5-fold ROC-AUC | Logistic: {np.mean(lr_aucs):.4f} (Brier {np.mean(lr_briers):.4f}) | "
        f"HistGBM: {np.mean(gbm_aucs):.4f} (Brier {np.mean(gbm_briers):.4f})"
    )
    print(f"Subgroup AUC (Logistic) | Dogs: {dog_auc:.4f} | Cats: {cat_auc:.4f}")

    scaler = StandardScaler().fit(X)
    clf = LogisticRegression(max_iter=500).fit(scaler.transform(X), y)

    return {
        "model": "long-stay-logistic-v1",
        "datasetRows": int(len(df)),
        "target": "AdoptionSpeed == 4 (>100 days)",
        "positiveRate": round(float(y.mean()), 4),
        "cvAucLogistic": round(float(np.mean(lr_aucs)), 4),
        "cvBrierLogistic": round(float(np.mean(lr_briers)), 4),
        "cvAucGbm": round(float(np.mean(gbm_aucs)), 4),
        "cvBrierGbm": round(float(np.mean(gbm_briers)), 4),
        "subgroupAuc": {
            "dogs": round(dog_auc, 4),
            "cats": round(cat_auc, 4),
        },
        "features": feature_cols,
        "scalerMean": [round(float(v), 5) for v in scaler.mean_],
        "scalerStd": [round(float(v), 5) for v in scaler.scale_],
        "intercept": round(float(clf.intercept_[0]), 5),
        "coefficients": {
            col: round(float(coef), 5)
            for col, coef in zip(feature_cols, clf.coef_[0])
        },
    }


def train_bot_detector(n_per_class: int = 1200, seed: int = 42) -> dict:
    rng = np.random.default_rng(seed)

    # Human sessions: realistic reading pace, jitter, imperfect alternation, pointer activity
    human_med = rng.lognormal(mean=7.15, sigma=0.52, size=n_per_class)
    human_cv = rng.uniform(0.16, 0.78, size=n_per_class)
    human_alt = rng.uniform(0.28, 0.88, size=n_per_class)
    human_ptr = rng.uniform(0.32, 1.00, size=n_per_class)

    # Hard/mixed bots: 60% fast click-farms + 40% stealthy bots with partial jitter/pointer
    n_fast = int(n_per_class * 0.6)
    n_stealth = n_per_class - n_fast
    bot_med = np.concatenate(
        [
            rng.uniform(45, 290, size=n_fast),
            rng.uniform(280, 950, size=n_stealth),
        ]
    )
    bot_cv = np.concatenate(
        [
            rng.uniform(0.0, 0.12, size=n_fast),
            rng.uniform(0.08, 0.30, size=n_stealth),
        ]
    )
    bot_alt = np.concatenate(
        [
            rng.uniform(0.82, 1.00, size=n_fast),
            rng.uniform(0.55, 0.96, size=n_stealth),
        ]
    )
    bot_ptr = np.concatenate(
        [
            rng.uniform(0.0, 0.20, size=n_fast),
            rng.uniform(0.10, 0.55, size=n_stealth),
        ]
    )

    feature_cols = ["medianIntervalMs", "intervalCv", "alternationRate", "pointerMoveRate"]
    X = np.vstack(
        [
            np.column_stack([human_med, human_cv, human_alt, human_ptr]),
            np.column_stack([bot_med, bot_cv, bot_alt, bot_ptr]),
        ]
    )
    y = np.concatenate([np.zeros(n_per_class), np.ones(n_per_class)])

    print(f"\n=== 3. Behavioral Bot Detector ({len(y):,} synthetic sessions) ===")
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
    lr_aucs, if_aucs = [], []
    for tr, va in skf.split(X, y):
        lr = make_pipeline(StandardScaler(), LogisticRegression()).fit(X[tr], y[tr])
        lr_aucs.append(roc_auc_score(y[va], lr.predict_proba(X[va])[:, 1]))

        # Proper one-class setup: fit IsolationForest on normal (human) sessions only
        human_tr = X[tr][y[tr] == 0]
        iso = IsolationForest(contamination=0.05, random_state=seed).fit(human_tr)
        if_aucs.append(roc_auc_score(y[va], -iso.decision_function(X[va])))

    scaler = StandardScaler().fit(X)
    clf = LogisticRegression().fit(scaler.transform(X), y)
    print(
        f"5-fold ROC-AUC | Logistic: {np.mean(lr_aucs):.4f} | "
        f"IsolationForest (unsupervised): {np.mean(if_aucs):.4f}"
    )
    print(classification_report(y, clf.predict(scaler.transform(X)), target_names=["human", "bot"]))

    return {
        "model": "botguard-logistic-v1",
        "syntheticSessions": int(len(y)),
        "cvAucLogistic": round(float(np.mean(lr_aucs)), 4),
        "cvAucIsolationForest": round(float(np.mean(if_aucs)), 4),
        "features": feature_cols,
        "scalerMean": [round(float(v), 5) for v in scaler.mean_],
        "scalerStd": [round(float(v), 5) for v in scaler.scale_],
        "intercept": round(float(clf.intercept_[0]), 5),
        "coefficients": {
            col: round(float(coef), 5)
            for col, coef in zip(feature_cols, clf.coef_[0])
        },
    }


def main() -> None:
    paw_csv = resolve_path(
        [
            Path("/kaggle/input/petfinder-pawpularity-score/train.csv"),
            Path("/kaggle/input/petfinder-ai-fur-good/petfinder-pawpularity-score/train.csv"),
            LOCAL_DATA / "pawpularity_train.csv",
        ]
    )
    adopt_csv = resolve_path(
        [
            Path("/kaggle/input/petfinder-adoption-prediction/train/train.csv"),
            Path("/kaggle/input/petfinder-ai-fur-good/petfinder-adoption-prediction/train/train.csv"),
            LOCAL_DATA / "adoption_train.csv",
        ]
    )

    bundle = {
        "generatedFrom": "notebook/train_pawtwin_models.py",
        "pawpularity": train_pawpularity_model(paw_csv),
        "longStayRisk": train_long_stay_risk_model(adopt_csv),
        "botGuard": train_bot_detector(),
    }

    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    # Scores on unseen rescuers come from the Kaggle notebook, so carry them over.
    if EXPORT_PATH.exists():
        old = json.loads(EXPORT_PATH.read_text())["longStayRisk"]
        bundle["longStayRisk"]["unseenRescuers"] = old["unseenRescuers"]
    EXPORT_PATH.write_text(json.dumps(bundle, indent=2) + "\n")
    print(f"\nExported trained weights -> {EXPORT_PATH}")


if __name__ == "__main__":
    main()
