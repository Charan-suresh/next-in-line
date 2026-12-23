# PawTwin — AI Fur Good Digital Fundraising System

A zero-server-inference digital fundraising prototype built for **PetFinder.my – AI Fur Good** (Kaggle Hackathon).

## What It Does
1. **Dot field:** 14,993 dots, one per pet in the Adoption Prediction dataset. The 4,197 still listed after 100 days draw the dog. Scrolling regroups the dots by wait, photos and rescuer size.
2. **Twin finder:** Add a pet photo and it is matched to a rescue by photo colour and light, with a bounded nudge toward pets likely to wait over 100 days. The photo's own 96 × 96 pixels rearrange into the twin. Photos never leave the device.
3. **Photo appeal:** A DINOv2-small encoder with a ridge head runs in a web worker and places the photo in one of three broad groups. It loads only when a visitor adds a photo or asks for a reading (about 28 MB, then cached).
4. **Care checkout (simulated):** Fund specific needs (RM 8–35), see the gateway fee and what reaches the rescuer, and download a twin card (RM 9).
5. **Guess who's talking:** A free game that counts sponsor meals, with a behavioural bot check. Meals are held until the check has seen three answers.
6. **Photo picker for rescuers:** Add up to eight photos of one pet and the photo model puts them in order, on the device. It says so when the leaders are too close to call.
7. **Add a pet:** A rescuer fills in one form and gets a page people can give through (demo checkout), a link and a widget. There is no server: the listing and a photo of about 7 KB are packed into the link after `#pet=`, a part browsers never send. `src/lib/listing.ts` checks every field before showing it. Gifts are counted only on the giver's own device.
8. **Listing tester for rescuers:** Shows how photos and story length change the model's 100-day estimate.
9. **Embed widget:** `/?embed=<pet id>` renders a small card for any site's iframe, linking back to `/?pet=<pet id>#help`. A rescuer's own pet uses `/?embed=own#pet=…`.
10. **Evidence and costs:** Validation results for all three models, including where they fall short, and an adjustable cost estimate.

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

### Photo-appeal model
[notebook/train_photo_model.py](notebook/train_photo_model.py) compares image encoders with simple baselines on 9,912 Pawpularity photos. It runs on Kaggle through `notebook/photo_model/`, with its output saved as `notebook/photo_model/results.json`. DINOv2-small reached RMSE 17.84 against 20.59 for guessing the average (13.4% lower, 95% interval 12.3–14.5%). `python notebook/export_photo_model.py` copies the encoder and head into the site.

`python notebook/export_pet_field.py` writes the aggregate counts behind the dot field to `src/data/petField.json`. It exports counts only, with no row-level data.
