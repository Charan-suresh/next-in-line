# PawTwin — AI Fur Good Digital Fundraising System

A zero-server-inference digital fundraising prototype built for **PetFinder.my – AI Fur Good** (Kaggle Hackathon).

## What It Does
1. **Browser-Local Pawpularity Studio:** Upload any pet photo (or pick a sample) to get an instant `0–100` Pawpularity score, grade, and 4-point coaching breakdown — images never leave the user's device.
2. **Rescue Twin Matcher + Long-Stay Risk Triage:** Matches your pet to a visually similar shelter pet with a bounded urgency boost for animals predicted to wait **>100 days** (`AdoptionSpeed == 4`), helping overlooked senior and special-needs rescues get funded first.
3. **Simulated Micro-Sponsorship Checkout & Collector Card:** Concrete micro-units (RM 8–35 / $1.80–$7.75) for kibble, sterilization, and vet checks, plus a downloadable PNG **PawTwin Trading Card** generated client-side.
4. **Daily "Match the Personality" Game + Bot Guard:** Zero-cash, non-discriminatory story-matching game celebrating every rescue's character (never judged on looks), protected by behavioral telemetry scoring with a live **Test Bot Attack** button.
5. **Unit Economics Card:** Transparent hosting + inference cost per 1,000 MAU (`~$0.20/mo`) vs. modeled fundraising revenue.

> **Important:** All shelter profiles, donations, and sponsor payouts in this demo are **synthetic / simulated**. No live PetFinder.my data is scraped or queried.

## Quick Start
```bash
npm install
npm run dev      # Start local dev server
npm test         # Run unit tests (Vitest)
npm run typecheck
npm run build    # Production static bundle -> dist/
```

## Companion Training Script
See [notebook/train_pawtwin_models.py](notebook/train_pawtwin_models.py) for the reproducible 5-fold cross-validation pipeline covering:
- Pawpularity regression (Ridge baseline vs. HistGradientBoosting)
- Long-Stay Risk (>100 days) classification (Logistic baseline vs. HistGradientBoosting)
- Behavioral bot/click-farm detector on synthetic human vs. bot telemetry
