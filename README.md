# Next in Line — Welcome Home Bounties & Adoption-Day Handoff

One pet goes home. A pet brand reimburses their rescuer's vet and food costs. Another pet is next in line.

A plugin-first, client-side-ML digital fundraising system built for **PetFinder.my – AI Fur Good** (Kaggle Hackathon).

- **Live Demo:** https://next-in-line-charan-021e.vercel.app
- **Public Kaggle Notebook:** https://www.kaggle.com/code/charans007/next-in-line-ai-fur-good-ml-pipeline
- **Submission Writeup (≤1,500 words):** [KAGGLE_WRITEUP.md](KAGGLE_WRITEUP.md)

## What the Data Shows (14,993 Listings, 2017–2019)
- **Solo citizen rescuers hold half the backlog:** `67.6%` of rescuers (`3,783 / 5,595`) listed only 1 pet (`43.7%` >100d); `82.1%` listed 1–2 pets and hold `52.3%` (`2,196 / 4,197`) of all >100-day pets.
- **Vetted costs vs. RM 0 listings:** `50.8%` of long-stay pets are already vaccinated or sterilized, yet `84.5%` list at RM 0. Local mixed dogs (3m+) listed at RM 51–150 (`173` pets, `87` rescuers) are associated with `54.9%` >100d waits vs. `42.3%` at RM 0 (`3,231` pets, `1,479` rescuers) — an observational pattern that may be confounded by rescuer type.
- **Regional & visibility gaps:** Selangor (`24.7%`, `3,016` rescuers) vs. Penang (`35.6%`, `234` rescuers), Negeri Sembilan (`42.7%`, `101` rescuers), and Melaka (`58.4%`, `66` rescuers); Chinese-text listings (`49.7%`, `143` pets, `65` rescuers) and generic/missing names (`34.8%`, `1,477` pets, `1,056` rescuers).

## Core Architecture
1. **Non-Gameable Welcome Home Bounties (`src/lib/bounty.ts`, `src/components/BountyPool.tsx`):**
   - To avoid a Goodhart loophole where rescuers degrade listings to qualify, bounty eligibility uses **intrinsic traits only** (excludes photo count, description, and fee; requires ≥1 photo).
   - On 14,993 listings (5,595 unseen rescuers), top-20% targeting (`AUC 0.745`, threshold `0.458`) directs **54.3%** of bounties to >100-day pets vs. **28.0%** random (**1.94× lift**, 95% CI **+23.9 to +28.9 pp**) and **65.7%** to 1–2 pet solo rescuers vs. **36.0%** random.
   - Payouts are structured as **vet/food care credits** (not unrestricted cash to personal accounts), operated by PetFinder.my or a partnered Malaysian NGO, keeping adoptions RM 0 upfront while reimbursing rescuers.
2. **Fraud-Resistant Adoption-Day Claim & Next-in-Line Handoff (`src/components/FamilyPage.tsx`, `src/lib/nextInLine.ts`):**
   - Live browser telemetry measures elapsed time, pointer/touch activity, and persisted duplicate state; adopter voucher redemption and clinic/NGO settlement are simulated in this static demo.
   - Known gap: client-side rules cannot stop friend-collusion — production requires server-side enforcement, in-clinic/retail redemption with phone/IC checks, and annual caps (2/yr) per unverified solo rescuer.
   - Next-in-Line picks another waiting pet at the same rescue (`33.3%` >100d vs. `22.4%` random and `29.1%` oldest across `911` unseen rescuers / `7,593` adoptions; `50.1%` oracle ceiling), with underserved-state fallback for the `67.6%` solo rescuers.
3. **PetFinder.my 1-Line Plugins & Zero-Server Rescuer Tools (`/#rescuers`):**
   - Embeddable `<iframe>` widgets: `/?embed=next&home=<id>` (adoption confirmation) and `/?embed=bounty&pet=<id>` (long-stay listing badge).
   - Private in-browser `DINOv2-small` Photo Picker (`24.45 MB` ONNX, `RMSE 17.84`, `75.2%` spoiled-photo catch), live observational listing alerts (`src/lib/listingAlerts.ts`), and zero-server `#pet=` page builder.
4. **Unit Economics & Cost (`/#evidence`):**
   - **Operating cost per 1,000 active users:** **RM 0** AI server cost; **~RM 15** worst-case metered CDN bandwidth (if all 1,000 users download the optional 24.5 MB photo model), or **RM 0/mo** on Cloudflare Pages Free (`public/_headers` included).
   - **Expected funds:** **RM 29–479** per 1,000 ordinary visitors in Care Packs (middle **~RM 188**, net of Stripe MY `3% + RM 1` or DuitNow QR `0.5%` and hosting), plus **~RM 750/mo** optional adoption-day gifts, plus **~RM 1,300–8,200/mo** platform-wide brand care credits (midpoint **~RM 3,680/mo** at `25%` backtest-bounded coverage × `45%` estimated redemption × `RM 80`, RM 0 merchant MDR on bank/credit settlement).

> **Disclosure:** All 6 demo rescues, their rescuers, the 3 mock brand partners (*PawsVet Clinic*, *KibbleCare MY*, *FurShield MY*), vouchers, and checkouts are **simulated**. No real brand has signed on yet. Nothing is scraped from live PetFinder.my.

## Quick Start
```bash
npm install
npm run dev      # Start local dev server
npm test         # Run unit tests (Vitest, 14 suites / 70 tests)
npm run typecheck
npm run build    # Production static bundle -> dist/
```

## Public Kaggle ML Pipeline
`python notebook/build_notebook.py` builds `notebook/pawtwin_training.ipynb` (published at `charans007/next-in-line-ai-fur-good-ml-pipeline`):

| Component | Unseen-Rescuer / OOF Result | Baseline Comparison |
|---|---|---|
| Wait Model ([script](notebook/wait_model/wait_model.py)) | AUC **0.785** with cover photo (**0.763** tabular) | 0.702 first version |
| Non-Gameable Bounty Allocation ([script](notebook/bounty_model/bounty_model.py)) | AUC **0.745**; **54.3%** >100d pets, **65.7%** solo rescuers (**1.94×**) | 28.0% / 36.0% random; 39.7% oldest |
| Next-in-Line ([script](notebook/next_model/next_model.py)) | **33.3%** >100d pets picked | 22.4% random, 29.1% oldest, 50.1% oracle |
| Photo Appeal ([script](notebook/train_photo_model.py)) | DINOv2-small RMSE **17.84** (-13.4% vs mean) | 20.59 mean baseline |
| Spoiled-Photo Detector ([script](notebook/train_photo_faults.py)) | **75.2%** good original ranked #1 | 16.7% random, 6.0% appeal alone |
