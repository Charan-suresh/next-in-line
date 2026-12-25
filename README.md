# Next in Line

When a pet is adopted, its new family is asked to help the pet who is still waiting.

A zero-server-inference digital fundraising prototype built for **PetFinder.my – AI Fur Good** (Kaggle Hackathon).

## What It Does
**Next in Line** is the lead. When a pet goes home, the rescuer taps “Adopted!” and sends the family a link. The page says “Kopi is home. Shadow is next.” and lets them pay for one thing Shadow needs (demo checkout).

- **Who is next** (`src/lib/nextInLine.ts`): another pet from the same rescuer if there is one, otherwise any waiting pet. Pets past 100 days go first, longest first. The long-wait model orders the rest.
- **Does the model help?** On 7,593 past adoptions from 911 unseen rescuers, 33% of its picks were still listed after 100 days, against 22% for a random pet from the same rescuer (gain 9 to 13 points, 95% interval) and 29% for the oldest. The data has no listing dates, so each rescuer's pets were treated as listed together ([script](notebook/next_model/next_model.py), [results](notebook/next_model/results.json)).
- **Links:** `/home/<pet id>/` for the example pets, each with its own chat preview. A rescuer's own pets use `/#home=<name>&pet=…`, which holds the next pet's whole page in the link, so there is no server.
- **For PetFinder.my:** `/?embed=next&home=<pet id>` is a card for the page a family sees when an adoption goes through. It shows the example pets; a live version would need the host's listings.

The site was called PawTwin until December 2026. The folder, storage keys and Kaggle notebooks keep that name.

The home page is for givers (1, 2, 3, 4, 5). Rescuer tools (6, 7, 8, 9) and evidence and costs (10) have their own pages, reached at `/#rescuers` and `/#evidence`. `src/lib/pages.ts` maps each section to its page.

1. **Dot field:** 14,993 dots, one per pet in the Adoption Prediction dataset. The 4,197 still listed after 100 days draw the dog. Scrolling regroups the dots by wait, photos and rescuer size.
2. **Twin finder:** Add a pet photo and the photo model matches it to the rescue that looks most like it, and, once 50 or more pets are listed, moves up those likely to wait over 100 days (that push was tested on line-ups of 50, and with six pets it could outvote the photo). Until the model has loaded, pets are matched by average colour. The photo's own 96 × 96 pixels rearrange into the twin. Photos never leave the device.
3. **Photo appeal:** A DINOv2-small encoder with a ridge head runs in a web worker and places the photo in one of three broad groups. It loads only when a visitor adds a photo or asks for a reading (about 28 MB, then cached).
4. **Care checkout (simulated):** Fund specific needs (RM 8–35), see the gateway fee and what reaches the rescuer, and download a twin card (RM 9).
   - **Monthly until home (simulated):** A visitor can give RM 10, 20 or 35 a month to one pet. It ends on adoption day, or sooner if they stop. Demo buttons skip ahead a month or send the pet home. Monthly gifts are by card, because FPX doesn't support recurring payments.
   - **WhatsApp sharing:** Any demo twin can be shared with a message and a link to `/twin/<pet id>/`. The build writes one page per rescue there so chat apps can preview the pet. Build with `SITE_URL=https://your-site npm run build`, or the previews have no picture.
5. **Guess who's talking:** A free game that counts sponsor meals, with a behavioural bot check. Meals are held until the check has seen three answers.
6. **Photo picker for rescuers:** Add up to eight photos of one pet and the photo model puts them in order, on the device. It says so when the leaders are too close to call.
7. **Add a pet:** A rescuer fills in one form and gets a page people can give through (demo checkout), a link and a widget. There is no server: the listing and a photo of about 7 KB are packed into the link after `#pet=`, a part browsers never send. `src/lib/listing.ts` checks every field before showing it. Gifts are counted only on the giver's own device.
8. **Listing tester for rescuers:** Shows how the model's 100-day estimate differs for past listings with more photos or longer stories, and says that this may not be the cause.
9. **Embed widgets:** besides the “next in line” card above, `/?embed=twin` puts the whole twin finder on another site: photo in, twin out, then a link to give. It matches the six example rescues; a live version would need the host's listings. `/?embed=<pet id>` renders a small card for any site's iframe, linking back to `/?pet=<pet id>#help`. A rescuer's own pet uses `/?embed=own#pet=…`.
10. **Evidence and costs:** Validation results for all four models, including where they fall short, and a low, middle and high estimate of what would reach rescuers, with sources and adjustable numbers. It also shows what asking new families could add: about RM 1,840 per 1,000 families if one in ten gave RM 20. One in ten is our guess, based on what US shelter staff report. Nobody in Malaysia has been asked yet.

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
`python notebook/build_notebook.py` builds the public Kaggle notebook, which trains and tests every model, photo models included. On rescuers they have not seen:

| Model | Result | Compared with |
|---|---|---|
| Long wait ([script](notebook/wait_model/wait_model.py)) | AUC 0.785 once the pet's photo has been read, 0.763 before that; 0.761 and 0.729 if the optional questions are skipped | 0.702 for the first version |
| Twin ([script](notebook/twin_model/twin_model.py)) | 28.7% of picks from 50 pets share species, main colour and fur length | 8.1% at random, 8.1% for average colour |

Both read photo features made once by [photo_features.py](notebook/photo_features/photo_features.py). They train on Kaggle; each folder holds its settings and `results.json`.

See [notebook/train_pawtwin_models.py](notebook/train_pawtwin_models.py) for the reproducible 5-fold cross-validation pipeline covering:
- Pawpularity regression (Ridge baseline vs. HistGradientBoosting)
- Long-Stay Risk (>100 days), first version, now only a baseline
- Behavioral bot/click-farm detector on synthetic human vs. bot telemetry

### Photo-appeal model
[notebook/train_photo_model.py](notebook/train_photo_model.py) compares image encoders with simple baselines on 9,912 Pawpularity photos. It runs on Kaggle through `notebook/photo_model/`, with its output saved as `notebook/photo_model/results.json`. DINOv2-small reached RMSE 17.84 against 20.59 for guessing the average (13.4% lower, 95% interval 12.3–14.5%). `python notebook/export_photo_model.py` copies the encoder and head into the site.

`python notebook/export_pet_field.py` writes the aggregate counts behind the dot field to `src/data/petField.json`. It exports counts only, with no row-level data.
