"""
PawTwin — Companion Kaggle Notebook Script (PetFinder.my - AI Fur Good)
=======================================================================
Trains, validates, and exports the three lightweight models backing PawTwin:
  1. Pawpularity Regressor (Ridge baseline vs. HistGradientBoostingRegressor)
  2. Long-Stay Financial Risk Classifier (AdoptionSpeed == 4, >100 days)
  3. Behavioral Bot / Click-Farm Detector (synthetic human vs. bot telemetry)

Run inside Kaggle with the official starter datasets attached:
  - /kaggle/input/petfinder-pawpularity-score/train.csv
  - /kaggle/input/petfinder-adoption-prediction/train/train.csv

Outputs JSON artifacts into ./exported_weights/ for zero-cost browser inference.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    classification_report,
    mean_squared_error,
    roc_auc_score,
)
from sklearn.model_selection import KFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

OUTPUT_DIR = Path("exported_weights")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


def train_pawpularity_model(csv_path: Path) -> None:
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
    y = df["Pawpularity"].astype(float)

    kf = KFold(n_splits=5, shuffle=True, random_state=42)
    ridge_rmses, gbm_rmses = [], []

    for tr, va in kf.split(X):
        ridge = Ridge(alpha=10.0).fit(X.iloc[tr], y.iloc[tr])
        gbm = HistGradientBoostingRegressor(max_depth=4, random_state=42).fit(
            X.iloc[tr], y.iloc[tr]
        )
        ridge_rmses.append(mean_squared_error(y.iloc[va], ridge.predict(X.iloc[va])) ** 0.5)
        gbm_rmses.append(mean_squared_error(y.iloc[va], gbm.predict(X.iloc[va])) ** 0.5)

    final_ridge = Ridge(alpha=10.0).fit(X, y)
    weights = {
        "model": "pawpularity-ridge-metadata-v1",
        "cv_rmse_ridge": round(float(np.mean(ridge_rmses)), 4),
        "cv_rmse_gbm": round(float(np.mean(gbm_rmses)), 4),
        "intercept": round(float(final_ridge.intercept_), 4),
        "coefficients": {
            col: round(float(coef), 4)
            for col, coef in zip(feature_cols, final_ridge.coef_)
        },
    }
    (OUTPUT_DIR / "pawpularity_weights.json").write_text(json.dumps(weights, indent=2))
    print(f"[Pawpularity] Ridge CV RMSE: {weights['cv_rmse_ridge']} | GBM CV RMSE: {weights['cv_rmse_gbm']}")


def train_long_stay_risk_model(csv_path: Path) -> None:
    df = pd.read_csv(csv_path)
    df["is_long_stay"] = (df["AdoptionSpeed"] == 4).astype(int)
    df["is_dog"] = (df["Type"] == 1).astype(int)
    df["is_senior"] = (df["Age"] >= 60).astype(int)
    df["not_sterilized"] = (df["Sterilized"] == 2).astype(int)
    df["not_vaccinated"] = (df["Vaccinated"] == 2).astype(int)
    df["has_health_issue"] = (df["Health"] > 1).astype(int)
    df["fee_zero"] = (df["Fee"] == 0).astype(int)

    feature_cols = [
        "is_dog",
        "Age",
        "is_senior",
        "not_sterilized",
        "not_vaccinated",
        "has_health_issue",
        "fee_zero",
        "PhotoAmt",
    ]
    X = df[feature_cols].fillna(0).astype(float)
    y = df["is_long_stay"].values

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    lr_aucs, gbm_aucs = [], []

    for tr, va in skf.split(X, y):
        lr = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500)).fit(
            X.iloc[tr], y[tr]
        )
        gbm = HistGradientBoostingClassifier(max_depth=4, random_state=42).fit(
            X.iloc[tr], y[tr]
        )
        lr_aucs.append(roc_auc_score(y[va], lr.predict_proba(X.iloc[va])[:, 1]))
        gbm_aucs.append(roc_auc_score(y[va], gbm.predict_proba(X.iloc[va])[:, 1]))

    report = {
        "model": "long-stay-risk-v1",
        "target": "AdoptionSpeed == 4 (>100 days)",
        "positive_rate": round(float(y.mean()), 4),
        "cv_auc_logistic": round(float(np.mean(lr_aucs)), 4),
        "cv_auc_gbm": round(float(np.mean(gbm_aucs)), 4),
        "features": feature_cols,
    }
    (OUTPUT_DIR / "long_stay_metrics.json").write_text(json.dumps(report, indent=2))
    print(f"[Long-Stay] Logistic CV AUC: {report['cv_auc_logistic']} | GBM CV AUC: {report['cv_auc_gbm']}")


def train_bot_detector(n_per_class: int = 1000, seed: int = 42) -> None:
    rng = np.random.default_rng(seed)

    # Human sessions: slower, variable pacing, natural pointer movement
    human_med = rng.lognormal(mean=7.3, sigma=0.45, size=n_per_class)
    human_cv = rng.uniform(0.22, 0.75, size=n_per_class)
    human_alt = rng.uniform(0.35, 0.75, size=n_per_class)
    human_ptr = rng.uniform(0.55, 1.0, size=n_per_class)

    # Bot sessions: fast, constant cadence, rigid alternation, zero pointer motion
    bot_med = rng.uniform(50, 320, size=n_per_class)
    bot_cv = rng.uniform(0.0, 0.12, size=n_per_class)
    bot_alt = rng.uniform(0.85, 1.0, size=n_per_class)
    bot_ptr = rng.uniform(0.0, 0.25, size=n_per_class)

    X = np.vstack([
        np.column_stack([human_med, human_cv, human_alt, human_ptr]),
        np.column_stack([bot_med, bot_cv, bot_alt, bot_ptr]),
    ])
    y = np.concatenate([np.zeros(n_per_class), np.ones(n_per_class)])

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
    aucs = []
    for tr, va in skf.split(X, y):
        clf = make_pipeline(StandardScaler(), LogisticRegression()).fit(X[tr], y[tr])
        aucs.append(roc_auc_score(y[va], clf.predict_proba(X[va])[:, 1]))

    final_clf = make_pipeline(StandardScaler(), LogisticRegression()).fit(X, y)
    print(f"[BotGuard] Synthetic 5-fold CV ROC-AUC: {np.mean(aucs):.4f}")
    print(classification_report(y, final_clf.predict(X), target_names=["human", "bot"]))


if __name__ == "__main__":
    paw_csv = Path("/kaggle/input/petfinder-pawpularity-score/train.csv")
    adopt_csv = Path("/kaggle/input/petfinder-adoption-prediction/train/train.csv")

    if paw_csv.exists():
        train_pawpularity_model(paw_csv)
    else:
        print(f"Skipping Pawpularity training ({paw_csv} not found locally).")

    if adopt_csv.exists():
        train_long_stay_risk_model(adopt_csv)
    else:
        print(f"Skipping Long-Stay training ({adopt_csv} not found locally).")

    train_bot_detector()
