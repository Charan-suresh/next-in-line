# Next in Line — Welcome Home Bounties & Adoption-Day Handoff

One pet goes home. A pet brand pays their rescuer. Another pet is next in line.

A plugin-first, zero-server-inference digital fundraising system built for **PetFinder.my – AI Fur Good** (Kaggle Hackathon).

## The Core Mechanism
PetFinder.my averages roughly ~412 adoptions/month (~89,000 over 18 years). Pure adopter micro-gifts hit a hard volume ceiling (~RM 400–800/month). **Next in Line** unlocks B2B pet-brand customer-acquisition budgets (RM 50–150 CPA that pet-food, vet-clinic and pet-insurance brands already spend to win a new pet household) and routes them directly to the rescuers who wait longest:

1. **ML-Targeted Welcome Home Bounties (`src/lib/bounty.ts`, `src/components/BountyPool.tsx`):**
   - Our browser-side Wait Model (`AUC 0.785` with cover photo, `0.763` tabular on unseen rescuers) flags the top 20% of listings most likely to wait past 100 days (threshold `0.457`) — plus any pet already past 100 days.
   - On **14,993 historical PetFinder.my listings across 5,595 unseen rescuers**, funding the top 20% via our Wait Model directs **57.5%** of bounties to true >100-day pets vs **28.0%** random (**2.05× lift**, 95% rescuer-clustered CI **+26.9 to +32.1 pp**) and sends **65.8%** of bounties to **1–2 pet individual rescuers** vs **36.0%** random ([script](notebook/bounty_model/bounty_model.py), [results](notebook/bounty_model/results.json)).
2. **Adoption-Day Voucher Claim & Two-Party Fraud Guard (`src/components/FamilyPage.tsx`, `src/lib/bounty.ts`):**
   - When a pet goes home, the rescuer sends one link (`/home/<pet id>/` for example pets, or zero-server `/#home=<name>&pet=...` for a rescuer's own pets).
   - The adopting family claims a free brand starter voucher (from invented demo partners *PawsVet Clinic*, *KibbleCare MY*, or *FurShield MY*), releasing a **RM 70–90 Welcome Home Bounty** to the rescuer.
   - Clicking "Adopted" alone pays nothing: `evaluateBountyClaim()` requires adopter voucher redemption plus duplicate-listing locks, minimum listing age (≥3 days), weekly claim velocity checks, and human cadence validation.
3. **Next-in-Line Handoff (`src/lib/nextInLine.ts`, `src/components/NextInLine.tsx`):**
   - On the same page, the adopting family meets the highest-risk pet still waiting at that rescue (or longest-waiting overall) and can optionally fund a specific RM 8–35 care item or monthly pledge (`CarePack`).
   - Across **7,593 past adoptions from 911 unseen rescuers**, Wait-Model ordering picked a >100-day pet **33.3%** of the time vs **22.4%** random (+9 to +13 pp, 95% CI) and **29.0%** oldest-first ([script](notebook/next_model/next_model.py), [results](notebook/next_model/results.json)).
4. **PetFinder.my Drop-In Plugins (`src/components/Embed.tsx`):**
   - **Adoption-Day Plugin** (`/?embed=next&home=<pet id>`): 1-line `<iframe>` for PetFinder.my's adoption confirmation screen showing the starter voucher + next-in-line handoff.
   - **Listing Bounty Badge** (`/?embed=bounty&pet=<pet id>`): 1-line `<iframe>` below long-waiting PetFinder.my listings showing the active Welcome Bounty + Care Pack link.
   - **Zero-Server Rescuer Tools (`/#rescuers`):** Private in-browser DINOv2-small Photo Picker (catches spoiled/blurry shots 75% of the time), zero-server `#pet=` listing builder, and listing wait-outlook tester.
5. **Evidence & Unit Economics (`/#evidence`):**
   - Full unseen-rescuer validation across all models plus an interactive Malaysian unit-economics calculator comparing **B2B Welcome Bounties** (~RM 10,670/month at 50% coverage × 65% voucher claim × RM 80 across ~412 monthly adoptions), adopter micro-gifts, and ordinary visitor donations (with Stripe MY `3% + RM 1` vs DuitNow QR `0.5%` fees and ~RM 12/month static hosting).

> **Disclosure:** All 6 demo rescues, their rescuers, the 3 brand partners (*PawsVet Clinic*, *KibbleCare MY*, *FurShield MY*), vouchers, and checkouts are **synthetic / simulated**. Portraits are AI-generated. All ML models, backtests, and the 14,993-dot field come strictly from PetFinder.my's official Kaggle competition datasets; nothing is scraped from live PetFinder.my.

## Quick Start
```bash
npm install
npm run dev      # Start local dev server
npm test         # Run unit tests (Vitest, 13 suites / 63 tests)
npm run typecheck
npm run build    # Production static bundle -> dist/
```

## Public Kaggle ML Pipeline
`python notebook/build_notebook.py` builds `notebook/pawtwin_training.ipynb` (published at `charans007/next-in-line-ai-fur-good-ml-pipeline`), which reproduces every model and policy backtest end-to-end on the Kaggle competition datasets:

| Component | Key Result (Unseen Rescuers / Out-of-Fold) | Baseline Comparison |
|---|---|---|
| Wait Model ([script](notebook/wait_model/wait_model.py)) | AUC **0.785** with cover photo (**0.763** tabular) | 0.702 first version |
| Bounty Allocation ([script](notebook/bounty_model/bounty_model.py)) | **57.5%** >100-day pets, **65.8%** small rescuers (**2.05×**) | 28.0% / 36.0% random |
| Next-in-Line ([script](notebook/next_model/next_model.py)) | **33.3%** >100-day pets picked | 22.4% random, 29.0% oldest |
| Photo Appeal ([script](notebook/train_photo_model.py)) | DINOv2-small RMSE **17.84** (-13.4% vs mean) | 20.59 mean baseline |
| Spoiled-Photo Detector ([script](notebook/train_photo_faults.py)) | **75.2%** good original ranked #1 | 16.7% random, 6.0% appeal alone |

*(The folder, storage keys, and Kaggle kernel slug retain the original `pawtwin` name from earlier in development.)*
