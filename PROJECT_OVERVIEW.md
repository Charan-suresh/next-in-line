# Next in Line — Project Overview, Data Findings & Approach

**One pet goes home. A pet brand reimburses their rescuer in vet/food care credits. Another pet is next in line.**

Built for the **PetFinder.my – AI Fur Good** Kaggle Hackathon (Main Track + Budget Deployment Award).

- **Live Demo:** https://next-in-line-charan-021e.vercel.app *(public, no login required)*
- **Public GitHub Repo (MIT):** https://github.com/Charan-suresh/next-in-line
- **Public Kaggle Notebook:** https://www.kaggle.com/code/charans007/next-in-line-ai-fur-good-ml-pipeline
- **Submission-Ready Kaggle Writeup (≤1,500 words):** [KAGGLE_WRITEUP.md](KAGGLE_WRITEUP.md)

> **Transparency Disclosure:** All 6 demo rescues (*Kopi, Milo, Shadow, Mochi, Teh Tarik, Nori*), their AI-generated portraits, the 3 mock Malaysian brands (*PawsVet Clinic*, *KibbleCare MY*, *FurShield MY*), vouchers, and checkouts are **simulated**. No real brand has signed on yet. Every dataset finding, ML model, backtest, and the 14,993-dot field come strictly from PetFinder.my's 2017–2019 Kaggle datasets — nothing is scraped from live PetFinder.my.

---

## 1. Empirical Findings from PetFinder.my's Data (2017–2019)

Auditing all **14,993 historical listings** (`5,595` rescuers) and **9,912 Pawpularity photos** revealed three headline bottlenecks (plus three secondary observational patterns):

1. **Solo citizen rescuers hold half the long-stay backlog:** `28.0%` (`4,197`) of pets waited >100 days (`AdoptionSpeed == 4`). `67.6%` of rescuers (`3,783`) listed only **1 pet** (`43.7%` >100d); `82.1%` listed 1–2 pets, holding **52.3% (`2,196`) of all >100-day pets**, versus `13.3%` for the top 19 shelters (`51+` listings).
2. **Vetted costs vs. RM 0 listing norms:** `50.8%` of long-stay pets were already vaccinated or sterilized, yet `84.5%` of all listings asked **RM 0**. Among local mixed dogs ≥3m, RM 51–150 fees (`n=173`, `87` rescuers) are associated with **54.9%** >100d waits vs. **42.3%** at RM 0 (`n=3,231`, `1,479` rescuers); domestic cats ≥3m show **38.6%** (`n=298`, `187` rescuers) vs. **32.6%** (`n=3,442`, `1,863` rescuers). *Observational — rescuer type may confound fee differences.*
3. **The adolescent cliff (not just medical emergencies):** 0–2m puppies/kittens wait >100d `18.8%` / `13.9%`, jumping to `43.2%` / `42.1%` by 7–12m. `76.2%` of all >100-day pets are ≥3m old; only `4.4%` have `Health > 1`.
4. **Secondary observational patterns:** Outside Selangor (`24.7%`, `3,016` rescuers) and KL (`31.0%`, `1,653` rescuers), long-stay shares are higher in Perak (`33.6%`, `174` rescuers), Penang (`35.6%`, `234` rescuers), Negeri Sembilan (`42.7%`, `101` rescuers), and Melaka (`58.4%`, `66` rescuers). Listings with Chinese text (`49.7%`, `n=143`, `65` rescuers), missing/generic names (`34.8%`, `n=1,477`, `1,056` rescuers), or 0 photos (`62.5%`, `n=341`) also correlate with longer waits. All 12 hand-labeled Pawpularity flags barely move mean score (`36.3`–`39.1`).

---

## 2. Product Approach: Who Pays, How It Works & Safeguards

Adapting BISSELL's *Empty the Shelters* (nearly 440,000 subsidized adoptions), PetRescue's brand pooling, and Shelterluv's adoption-day ask to Malaysia's solo-rescuer, WhatsApp-first ecosystem:

- **Who Pays & Operator Model:**
  1. **Brand Care-Credit Bounties:** Pet-food, vet-clinic, and pet-care brands fund free adopter starter vouchers and reimburse rescuers **RM 70–90 in vet/food care credits (not cash)** upon verified handover. Operated by PetFinder.my or a partnered Malaysian NGO/clearinghouse handling clinic settlement, KYC, and a 2/year cap for unverified solo rescuers — preventing pet-trading optics and Bank Negara e-money licensing issues.
  2. **Adoption-Day "Next in Line" Handoff:** Rescuers send one WhatsApp link (`/home/<id>/` or zero-server `/#home=<name>&pet=...`). Adopters claim their starter voucher and meet the highest-risk pet still waiting at that rescue (or an underserved-state fallback for the `67.6%` solo rescuers).
  3. **Direct Visitor Care Packs & Monthly Until Home:** Everyday supporters fund RM 8–35 items or recurring monthly pledges (auto-ending on adoption day), with transparent Stripe MY (`3% + RM 1`) vs. DuitNow QR (`0.5%` from Jan 2027) fees.
- **PetFinder.my 1-Line Plugins (`/#rescuers`):** Drop-in `<iframe>` widgets for adoption confirmation (`/?embed=next&home=<id>`) and long-stay listings (`/?embed=bounty&pet=<id>`), plus private in-browser DINOv2 Photo Picker, live observational listing alerts, and zero-server `#pet=` pages.
- **Fraud-Resistant Checks (and Honest Gaps):** In the live demo, elapsed time, pointer/touch activity, and persisted duplicate-claim state run live in the browser while adopter voucher scan & clinic settlement are simulated. Known gaps: browser checks can be bypassed and cannot stop friend-collusion — production requires server-side enforcement, in-clinic/retail voucher redemption with phone/IC checks, care-credit (non-cash) payouts, and annual rescuer caps.

---

## 3. ML Validation & Anti-Goodhart Engineering

Every model is evaluated strictly on **unseen rescuers (5-fold GroupKFold by `RescuerID`)** or near-duplicate-safe photo folds, with Python↔TypeScript parity tests (`14` suites, `70/70` passing):

| Component | Validation Setup | Key Result | Baseline & Honest Limit |
|---|---|---|---|
| **Long-Wait Predictor** (`waitTrees.json` / `waitPhotoTrees.json`) | 14,993 listings, unseen rescuers | **0.785 AUC** with cover photo (**0.763** tabular; **0.761 / 0.729** skipped). 1-pet calibration: **42.4%** vs **43.7%** real. | Beats `0.702` logistic & `0.642` age-only. Within-rescuer photo effect is `-0.3 pp` (no causal claim). |
| **Non-Gameable Bounty Backtest** (`bounty_model.py`) | 14,993 listings, 5,595 unseen rescuers, top-20% budget (`2,999` pets) | **0.745 AUC**; **54.3%** >100d pets (**1.94×** random, 95% CI **+23.9 to +28.9 pp**); **65.7%** to 1–2 pet rescuers. Implied adoption coverage: **12.7%–37.1%** (mid **24.9%**). | Excludes `PhotoAmt`, `Description`, `Fee` (and requires ≥1 photo) to eliminate Goodhart gaming. Measures targeting, not causal uplift. |
| **Next-in-Line Backtest** (`next_model.py`) | 7,593 adoptions, 911 unseen rescuers (equal rescuer weight) | **33.3%** >100d picks (95% CI **+9.0 to +12.8 pp** vs random). | Random **22.4%**, Oldest **29.1%**, Oracle **50.1%**. No listing dates in CSV. |
| **Photo Appeal & Faults** (`DINOv2-small` ONNX) | 9,912 Pawpularity photos; 2,500 × 6 fault test | **RMSE 17.84** (-13.4% vs `20.59` mean); **75.2%** clean original ranked #1. | 12 flags & MobileNetV4 failed 5% pass mark. Appeal-only got `6.0%` on faults (preferred blur 68%). Synthetic damage only. |
| **Bot Cadence Model** (`botGuard.ts`) | 2,400 synthetic sessions | `0.999 AUC` *(simulated only — circular, not real-world evidence)*. | Requires real production traffic & server-side enforcement. |

---

## 4. Operating Cost per 1,000 Active Users vs. Expected Funds

- **Cost per 1,000 active users:** **RM 0** AI server cost (100% browser inference). Worst-case metered CDN bandwidth (if all 1,000 download the optional `24.45 MB` ONNX model at US\$0.12/GB) is **~RM 15 (US\$3.14)**; **RM 0/month** on Cloudflare Pages Free (`public/_headers` included; 23.3 MiB < 25 MiB cap) or PetFinder.my's existing CDN.
- **Expected Care Pack gifts per 1,000 ordinary visitors:** **RM 29 (low) / RM 188 (mid) / RM 479 (high)** net of Stripe MY (`3% + RM 1`) or DuitNow QR (`0.5%`) fees and worst-case hosting (M+R Benchmarks 2025 + *The Sun* MY crowdfunding ranges).
- **Platform-wide Brand Care Credits (~412 monthly PetFinder.my adoptions):** Strictly bounded by our backtest's `13%–37%` coverage (mid `25%`), illustrative `35%–60%` (mid `45%`) redemption rate, and illustrative `RM 70–90` (mid `RM 80`) credits (`RM 0` merchant MDR on bank/credit settlement): **RM 1,330 (low) / RM 3,680 (mid) / RM 8,190 (high) per month**, plus **~RM 750/month** optional adoption-day gifts.
