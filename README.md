# Next in Line — Welcome Home Bounties & Adoption-Day Handoff

One pet goes home. A pet brand pays their rescuer. Another pet is next in line.

A plugin-first, zero-server-inference digital fundraising system built for **PetFinder.my – AI Fur Good** (Kaggle Hackathon).

## The Core Mechanism
PetFinder.my averages roughly ~412 adoptions/month (~89,000 over 18 years). Pure adopter micro-gifts hit a hard volume ceiling (~RM 400–800/month), and three deeper bottlenecks appear across all **14,993 historical listings**:
- **Solo citizen rescuers carry half the backlog:** `67.6%` of rescuers list only 1 pet (`43.7%` wait >100d); `82.1%` list 1–2 pets and hold `52.3%` of all >100-day pets.
- **The Adoption Fee Trap:** `50.8%` of long-stay pets are already vaccinated or sterilized, yet `84.5%` list at RM 0 — because charging RM 51–150 upfront to recover vet bills pushes local mixed dogs (3m+) from **42.3% → 54.9%** >100-day waits (+12.6 pp).
- **Regional & visibility traps + Malaysia's 2024 DuitNow QR scams:** Outside Selangor (`24.7%`), long-stay rates spike in Penang (`35.6%`), Negeri Sembilan (`42.7%`), and Melaka (`58.4%`), while fake DuitNow QR scams against Malaysian shelters in 2024 eroded trust in unverified solo-rescuer QR links.

**Next in Line** unlocks B2B pet-brand customer-acquisition budgets (RM 50–150 CPA that pet-food, vet-clinic and pet-insurance brands already spend to win a new pet household) and routes them safely to the rescuers who wait longest:

1. **ML-Targeted Fee-Waiver Welcome Home Bounties (`src/lib/bounty.ts`, `src/components/BountyPool.tsx`):**
   - Keeps adoption **RM 0 upfront** for families (inspired by BISSELL's *Empty the Shelters* model) while reimbursing the rescuer's vet/food costs via brand starter vouchers.
   - Our browser-side Wait Model (`AUC 0.785` with cover photo, `0.763` tabular on unseen rescuers) flags the top 20% of listings most likely to wait past 100 days (threshold `0.458`) — plus any pet already past 100 days.
   - On **14,993 historical PetFinder.my listings across 5,595 unseen rescuers**, funding the top 20% via our Wait Model directs **57.2%** of bounties to true >100-day pets vs **28.0%** random (**2.04× lift**, 95% rescuer-clustered CI **+26.8 to +31.8 pp**) and sends **64.4%** of bounties to **1–2 pet individual rescuers** vs **36.0%** random ([script](notebook/bounty_model/bounty_model.py), [results](notebook/bounty_model/results.json)).
2. **Scam-Proof Two-Party Adoption-Day Claim (`src/components/FamilyPage.tsx`, `src/lib/bounty.ts`):**
   - When a pet goes home, the rescuer sends one link (`/home/<pet id>/` for example pets, or zero-server `/#home=<name>&pet=...` for a rescuer's own pets).
   - The adopting family claims a free brand starter voucher (from invented demo partners *PawsVet Clinic*, *KibbleCare MY*, or *FurShield MY*), releasing a **RM 70–90 Welcome Home Bounty** to the rescuer.
   - Built for Malaysia's post-2024 QR scam reality: clicking "Adopted" alone pays RM 0; `evaluateBountyClaim()` requires two-party adopter voucher confirmation plus duplicate locks, minimum listing age (≥3 days), weekly claim velocity checks, and human cadence validation.
3. **State-Aware Next-in-Line Handoff & Rescuer Listing Alerts (`src/lib/nextInLine.ts`, `src/lib/listingAlerts.ts`):**
   - On the same page, the adopting family meets the highest-risk pet still waiting at that rescue (or, for the `67.6%` of solo 1-pet rescuers, bridges across states with extra priority for underserved states outside Selangor/KL) and can optionally fund a specific RM 8–35 care item or monthly pledge (`CarePack`).
   - Across **7,593 past adoptions from 911 unseen rescuers**, Wait-Model ordering picked a >100-day pet **33.3%** of the time vs **22.4%** random (+9.0 to +12.8 pp, 95% CI) and **29.1%** oldest-first ([script](notebook/next_model/next_model.py), [results](notebook/next_model/results.json)).
   - Live rescuer diagnostics (`src/lib/listingAlerts.ts`) flag the fee trap, unnamed/generic pet names (`34.8%` long-stay), Chinese-only text reach (`49.7%`), and regional backlogs directly inside `/#rescuers`.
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
npm test         # Run unit tests (Vitest, 14 suites / 69 tests)
npm run typecheck
npm run build    # Production static bundle -> dist/
```

## Public Kaggle ML Pipeline
`python notebook/build_notebook.py` builds `notebook/pawtwin_training.ipynb` (published at `charans007/next-in-line-ai-fur-good-ml-pipeline`), which reproduces every model and policy backtest end-to-end on the Kaggle competition datasets:

| Component | Key Result (Unseen Rescuers / Out-of-Fold) | Baseline Comparison |
|---|---|---|
| Wait Model ([script](notebook/wait_model/wait_model.py)) | AUC **0.785** with cover photo (**0.763** tabular) | 0.702 first version |
| Bounty Allocation ([script](notebook/bounty_model/bounty_model.py)) | **57.2%** >100-day pets, **64.4%** small rescuers (**2.04×**) | 28.0% / 36.0% random |
| Next-in-Line ([script](notebook/next_model/next_model.py)) | **33.3%** >100-day pets picked | 22.4% random, 29.0% oldest |
| Photo Appeal ([script](notebook/train_photo_model.py)) | DINOv2-small RMSE **17.84** (-13.4% vs mean) | 20.59 mean baseline |
| Spoiled-Photo Detector ([script](notebook/train_photo_faults.py)) | **75.2%** good original ranked #1 | 16.7% random, 6.0% appeal alone |

*(The folder, storage keys, and Kaggle kernel slug retain the original `pawtwin` name from earlier in development.)*
