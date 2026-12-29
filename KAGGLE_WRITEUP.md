# Next in Line: ML-Targeted Welcome Home Bounties & Adoption-Day Plugins for PetFinder.my

**One pet goes home. A brand reimburses their rescuer's vet bills in care credits. Another pet is next in line.**

- **Live Demo:** https://next-in-line-charan-021e.vercel.app *(public, no login)*
- **Public GitHub Repo (MIT):** https://github.com/Charan-suresh/next-in-line
- **Public Kaggle Notebook:** https://www.kaggle.com/code/charans007/next-in-line-ai-fur-good-ml-pipeline

## 1. The Problem in PetFinder.my's Data

Auditing PetFinder.my's 2017–2019 Adoption Prediction (`14,993` listings, `5,595` rescuers) and Pawpularity (`9,912` photos) datasets surfaced three fundraising bottlenecks:

1. **Solo rescuers carry half the backlog.** `28.0%` (`4,197`) of pets waited >100 days (`AdoptionSpeed == 4`). `67.6%` of rescuers (`3,783`) listed only **1 pet** (`43.7%` >100d); `82.1%` listed 1–2 pets, holding **52.3% (`2,196`) of all >100-day pets**, versus `13.3%` for the top 19 shelters (`51+` listings). Solo rescuers lack brand reach, corporate sponsors, and often a second pet.
2. **Vetted costs collide with RM 0 norms.** `50.8%` of long-stay pets were already vaccinated or sterilized, yet `84.5%` listed at **RM 0**. Among local mixed dogs ≥3m, RM 51–150 fees (`n=173`, `87` rescuers) are associated with **54.9%** >100-day waits vs. **42.3%** at RM 0 (`n=3,231`, `1,479` rescuers) — an observational pattern that rescuer type may confound, consistent with upfront-fee friction.
3. **Long waits hit healthy adolescents, not just emergencies.** Puppies/kittens (0–2m) wait >100d `18.8%`/`13.9%`, rising to `43.2%`/`42.1%` by 7–12m. `76.2%` of >100-day pets are ≥3m old; only `4.4%` have `Health > 1`. Fundraising must support routine care and vet reimbursement, not only crisis surgery.

*(Secondary observational patterns — regional delays outside Selangor `24.7%` like Melaka `58.4%` (`n=137`, `66` rescuers), Chinese text `49.7%` (`n=143`, `65` rescuers), and generic names `34.8%` (`n=1,477`, `1,056` rescuers) — appear in our notebook and live rescuer alerts.)*

---

## 2. How the System Works & Who Pays

Inspired by BISSELL's *Empty the Shelters* (nearly 440,000 subsidized adoptions), PetRescue's brand pooling, and Shelterluv's adoption-day ask — adapted strictly to purely digital Malaysian workflows — **Next in Line** runs as a standalone web app and as **1-line `<iframe>` plugins** (`/?embed=bounty`, `/?embed=next`) for PetFinder.my.

### Who Pays & How Money Reaches Rescuers
1. **Pet-Brand Care-Credit Bounties (Primary Engine):** Pet-food, vet-clinic, and pet-care brands pay to acquire new pet households via starter vouchers (e.g., free 2 kg kibble or Day-1 checkup). On verified handover, the brand settles **RM 70–90 in vet or food care credits** — **not unrestricted cash** — to the rescuer's registered clinic or verified shelter account. **Proposed operator:** PetFinder.my or a partnered Malaysian NGO/voucher clearinghouse handles KYC, clinic settlement, and caps unverified solo rescuers at 2 credits/year — staying aligned with PetFinder.my's rehoming policy (never paying cash per animal like pet trading) and avoiding Bank Negara e-money licensing issues.
2. **Adoption-Day "Next in Line" Family Gifts:** On adoption day, the rescuer sends one WhatsApp link (`/home/<id>/` or zero-server `/#home=<name>&pet=...`). After claiming their starter voucher, the family meets the highest-risk pet still waiting at that rescue — or, for the `67.6%` solo rescuers, a long-waiting pet across Malaysia with priority lift for underserved states — and can optionally fund a **RM 8–35 Care Pack**.
3. **Everyday Visitor Care Packs & Monthly Until Home:** Visitors who cannot adopt can fund specific care milestones or start a monthly gift that automatically ends on adoption day, seeing exact Stripe Malaysia (`3% + RM 1`) vs. DuitNow QR (`0.5%` from Jan 2027) fees upfront.

### What Is Simulated vs. Live
- **Simulated:** All 6 example rescues, their AI-generated portraits, the 3 mock Malaysian brands (*PawsVet Clinic*, *KibbleCare MY*, *FurShield MY*), starter voucher redemptions, checkouts, and clinic settlements. **No real brand has signed on yet.** Nothing is scraped from live PetFinder.my.
- **Live on Fresh Inputs:** All ML models run live in the browser (`waitTrees.json`, `waitPhotoTrees.json`, `DINOv2-small` ONNX Web Worker, `photoFaults.json`), plus zero-server `#pet=` page creation, live observational listing alerts, and live browser timing/pointer/duplicate checks on the family claim page.

---

## 3. Data Science, Anti-Goodhart Design & Validation

All models are trained reproducibly in our public Kaggle notebook (`charans007/next-in-line-ai-fur-good-ml-pipeline`) using **5-fold GroupKFold by `RescuerID`** (never testing on rescuers seen during training) or near-duplicate-safe photo folds. Python↔TypeScript parity is verified by unit tests (`14` suites, `70/70` passing).

| Model / Backtest | Validation Setup | Result | Baselines & Error Analysis |
|---|---|---|---|
| **Long-Wait Predictor** (`waitTrees.json` / `waitPhotoTrees.json`) | 14,993 listings, 5-fold GroupKFold on unseen rescuers | **0.785 AUC** with cover photo (**0.763** tabular; **0.761 / 0.729** optional fields skipped). 1-pet calibration: **42.4%** vs. **43.7%** real. | Beats initial logistic baseline (**0.702**) and age-only (**0.642**). Within-rescuer photo effect is `-0.3 pp` (not statistically clear), so the UI never claims extra photos cause faster adoptions. |
| **Non-Gameable Bounty Allocation** (`bounty_model.py`) | 14,993 listings, 5,595 unseen rescuers, top-20% budget (`2,999` pets), 1,000-resample rescuer-clustered bootstrap | **0.745 AUC**; **54.3%** >100d pets funded (**1.94×** random, 95% CI **+23.9 to +28.9 pp**); **65.7%** to 1–2 pet rescuers. Implied adoption coverage: **12.7%–37.1%** (mid **24.9%**). | Random: **28.0%** long-wait / **36.0%** solo rescuers; Oldest-first: **39.7%** / **50.9%**. **Anti-Goodhart fix:** excludes `PhotoAmt`, `Description`, and `Fee` (and requires ≥1 photo) so degrading a listing can never increase bounty eligibility (tested in `bounty.test.ts`). |
| **Next-in-Line Handoff** (`next_model.py`) | 7,593 past adoptions across 911 unseen multi-pet rescuers (equal weight per rescuer) | **33.3%** of picks waited >100d (95% CI **+9.0 to +12.8 pp** vs. random). | Random: **22.4%**, Fewest photos: **23.6%**, Oldest: **29.1%**, Oracle ceiling: **50.1%**. Dataset lacks listing dates, so pets per rescuer are evaluated concurrently. |
| **Photo Appeal (`DINOv2-small` ONNX)** (`train_photo_model.py`) | 9,912 Pawpularity photos, near-duplicate-safe 5-fold CV | **RMSE 17.84** (**-13.4%** vs. mean, 95% CI `12.3–14.5%`). Top band hits 50% true top-quarter vs. 7% in low band. | Mean baseline: **20.59**. All 12 hand-labeled Pawpularity flags and `MobileNetV4-small` failed our pre-registered 5% pass mark. Underrates top photos by ~41 pts, so shown as 3 coarse bands. |
| **Spoiled-Photo Detector** (`train_photo_faults.py`) | 2,500 photos × 6 variants (clean + 5 synthetic faults), grouped by photo | **75.2%** good original ranked #1 (at 5% clean false-positive cap). | Random: **16.7%**; Appeal-only failed badly (**6.0%**, preferring blur 68% of the time). Trained on artificial damage, so rescuers still inspect the top photo. |

---

## 4. Safeguards & Known Abuse Limits

Malaysia's Jan 2024 NGO impersonation/QR scam wave underscored why verified giving channels matter. Our prototype runs **fraud-resistant** checks (listing age ≥3 days, persisted single-claim lock, weekly pace cap, live elapsed time & pointer/touch activity), with explicit known gaps:
- **Client-side bypass & friend-collusion:** Browser rules can be bypassed, and a rescuer's friend could pose as an adopter. Production requires server-side enforcement, in-clinic/retail redemption with phone/IC checks, non-cash care-credit settlement, and a 2/year cap per unverified solo rescuer.
- **Simulated bot cadence model (non-evidence):** Our logistic cadence model scored `0.999 AUC` on 2,400 synthetic sessions — circular by design and excluded from real accuracy claims until trained on live traffic.

---

## 5. Operating Cost per 1,000 Active Users vs. Expected Funds

Every model runs **100% client-side** (two ~65 KB JSON tree ensembles + one optional `24.45 MB` quantized `DINOv2-small` ONNX model lazy-loaded only when a rescuer uses the Photo Picker and cached `immutable` for 1 year).

- **Operating Cost per 1,000 Active Users:** **RM 0 AI inference server cost**. Worst-case metered CDN bandwidth (if every user downloads the optional 24.5 MB photo model at US\$0.12/GB) is **~RM 15 (US\$3.14)**; on **Cloudflare Pages Free** (`public/_headers` included; 23.3 MiB ONNX fits under its 25 MiB limit) or PetFinder.my's existing CDN, hosting is **RM 0/month**.
- **Expected Funds per 1,000 Ordinary Visitors (Care Packs):** **RM 29 (low) / RM 188 (middle) / RM 479 (high)** net of Stripe MY (`3% + RM 1`) or DuitNow QR (`0.5%` merchant rate from Jan 2027) and worst-case hosting, anchored to M+R Benchmarks 2025 (`1.1–1.5%`) and Malaysian crowdfunding averages (`RM 10–50`, *The Sun*).
- **Platform-Wide Brand Care Credits (~412 monthly PetFinder.my adoptions):** Strictly bounded by our backtest's `13%–37%` adoption coverage (mid `25%`), an illustrative `35%–60%` (mid `45%`) redemption estimate, and illustrative `RM 70–90` (mid `RM 80`) care credits (RM 0 merchant MDR on bank/credit settlement): **RM 1,330 (low) / RM 3,680 (mid) / RM 8,190 (high) per month**, plus **~RM 750/month** if 10% of adopters add a RM 20 Next-in-Line gift.

---

## 6. Key Limitations

1. **Dataset age (2017–2019):** Malaysian fees, platforms, and adopter habits have evolved since collection.
2. **Targeting vs. causal uplift:** Backtests prove who waits longest, not how much faster bounties cause adoptions — measuring uplift requires a live pilot on PetFinder.my.
3. **Unvalidated payer demand:** No Malaysian pet brand or clinic has committed yet; real CPA willingness and redemption rates remain to be tested.
4. **Client-only demo:** Server-side payout escrow, clinic redemption verification, and live fraud telemetry are required before handling real funds.
