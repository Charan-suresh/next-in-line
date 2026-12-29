"""
Builds the public Kaggle notebook, pawtwin_training.ipynb.

    python notebook/build_notebook.py

The two photo scripts are copied in from this folder, so the notebook always runs
the same code as the repository. Nothing is trained here; Kaggle does that.
"""

import ast
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENCODER_SHA = hashlib.sha256((HERE.parent / "public/models/dinov2-small-q8.onnx").read_bytes()).hexdigest()
cells = []


def md(text: str) -> None:
    cells.append({"cell_type": "markdown", "metadata": {}, "source": text.strip().splitlines(True)})


def code(text: str, hide: bool = False) -> None:
    body = text.strip()
    if not body.startswith("%%"):
        ast.parse(body)
    cells.append({"cell_type": "code", "execution_count": None, "outputs": [],
                  "metadata": {"_kg_hide-input": True} if hide else {}, "source": body.splitlines(True)})


md("""
# Next in Line: Welcome Home Bounties & the models behind the site

When a pet is adopted on PetFinder.my, its new family claims a free pet-brand starter voucher — releasing a **Welcome Home Bounty** directly to the rescuer — and meets who is **next in line** at that rescue. This notebook trains and tests every model and policy backtest the site uses.

| Component | What it does on the site | Tested here on |
|---|---|---|
| **1. Long wait** | Estimates whether a pet will still be listed after 100 days (drives bounty targeting, next-in-line ordering, and rescuer outlooks) | 14,993 past listings, on rescuers the model has not seen |
| **1b. Non-gameable bounty backtest** | Directs scarce brand care credits (top 20% budget) using intrinsic traits only (`1.94×` lift vs random; excludes photos/description/fee so rescuers can't game eligibility) | 14,993 past listings across 5,595 unseen rescuers |
| **1c. Next-in-line backtest** | Picks which remaining pet at the same rescue to show an adopting family (`33%` vs `22%` random) | 7,593 past adoptions across 911 unseen rescuers |
| **2. Twin** | Picks the waiting rescue that looks most like a pet's photo (embeddable widget) | 11,330 past listings, on rescuers the model has not seen |
| **3. Photo appeal** | Tells rescuers how well a listing photo stands out | 9,912 listing photos |
| **4. Spoiled photos** | Stops the rescuer photo picker putting a blurry or badly cropped photo first | 2,500 listing photos and 12,500 copies damaged on purpose |
| **5. Fraud & bot cadence check** | Protects brand bounty claims alongside two-party voucher verification | Simulated cadence sessions only |

**Data:** only the PetFinder.my datasets attached to this competition. Nothing is collected from the live site.

**Cost:** every model runs in the visitor's browser, so there is no inference server. The photo models share one 24.5 MB file, downloaded only when a visitor uses them.
""")
code("""
import json
import subprocess
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.calibration import calibration_curve
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor, IsolationForest
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.model_selection import GroupKFold, KFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

GREEN, DEEP, WAIT, CORAL, GREY = '#2f9e7c', '#0f3d33', '#ffb62e', '#e8825c', '#9db3ab'
plt.rcParams.update({'figure.dpi': 110, 'axes.spines.top': False, 'axes.spines.right': False,
                     'axes.grid': True, 'grid.alpha': 0.25, 'axes.axisbelow': True})

def show(name):
    plt.tight_layout()
    plt.savefig(f'{name}.png', bbox_inches='tight')
    plt.show()

def label_bars(ax, bars, fmt):
    for b in bars:
        ax.annotate(fmt.format(b.get_height()), (b.get_x() + b.get_width() / 2, b.get_height()),
                    xytext=(0, 3), textcoords='offset points', ha='center', fontsize=9, fontweight='bold',
                    bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 0.8})

def find_csv(column):
    for p in sorted(Path('/kaggle/input').rglob('train.csv')):
        if column in pd.read_csv(p, nrows=1).columns:
            return p
    raise FileNotFoundError(f'No train.csv with a {column} column. Attach the competition data.')

paw_csv, adopt_csv = find_csv('Pawpularity'), find_csv('AdoptionSpeed')
paw_df, adopt_df = pd.read_csv(paw_csv), pd.read_csv(adopt_csv)
print(f'Photos: {len(paw_df):,} | Listings: {len(adopt_df):,} from {adopt_df.RescuerID.nunique():,} rescuers')
""")

md("""
## Who waits longest?

`AdoptionSpeed == 4` means a pet was still listed after 100 days. These are the pets that cost rescuers the most to feed and treat, so they are who the site tries to help.
""")
code("""
adopt_df['long_stay'] = (adopt_df['AdoptionSpeed'] == 4).astype(int)
adopt_df['rescuer_size'] = adopt_df.groupby('RescuerID')['PetID'].transform('size')
dogs = adopt_df[adopt_df['Type'] == 1]
mixed = (dogs['Breed1'] == 307) | (dogs['Breed2'] > 0)
rate = lambda rows: rows['long_stay'].mean() * 100

groups = {
    'By rescuer': {'1-2 pets listed': rate(adopt_df[adopt_df.rescuer_size <= 2]), '3-9 pets': rate(adopt_df[adopt_df.rescuer_size.between(3, 9)]), '10+ pets': rate(adopt_df[adopt_df.rescuer_size >= 10])},
    'Dogs by breed': {'Mixed': rate(dogs[mixed]), 'One breed': rate(dogs[~mixed])},
    'By photos on the listing': {name: rate(rows) for name, rows in adopt_df.groupby(
        pd.cut(adopt_df['PhotoAmt'], [-1, 0, 1, 3, 6, 100], labels=['0', '1', '2-3', '4-6', '7+']), observed=False)},
}
print(f'Still listed after 100 days: {adopt_df.long_stay.sum():,} of {len(adopt_df):,} ({rate(adopt_df):.1f}%)')
print(f'Rescuers with only 1-2 pets: {(adopt_df.groupby("RescuerID").size() <= 2).mean():.1%}')

fig, axes = plt.subplots(1, 3, figsize=(13.5, 4), sharey=True, gridspec_kw={'width_ratios': [3, 2, 5]})
for ax, (title, g) in zip(axes, groups.items()):
    label_bars(ax, ax.bar(list(g), list(g.values()), color=WAIT), '{:.1f}%')
    ax.axhline(rate(adopt_df), color=DEEP, lw=1.2, ls='--')
    ax.set_title(title)
    ax.set_ylim(0, 72)
axes[0].set_ylabel('% still listed after 100 days')
show('who_waits')
""")
md("""
The dashed line is the average, 28.0%.

- **Small rescuers wait longer.** 82.1% of rescuers listed only one or two pets, and 40.7% of those pets were still listed after 100 days. For rescuers with ten or more pets it was 17.5%.
- **Mixed-breed dogs wait longer:** 31.9%, against 15.4% for dogs of one breed.
- **Listings without a photo wait longest:** 62.5%, against 17.4% with seven or more.

These are patterns, not causes. A rescuer who adds seven photos may also answer messages faster.
""")

md("""
## Three observational bottlenecks in 2017–2019 PetFinder.my listings

Before modeling, we checked three observational patterns in `adoption_train.csv` (2017–2019 data; rescuer type may confound subgroup differences):

1. **Vetted costs & fee association:** Over half of all long-stay pets (`50.8%`) are already vaccinated or sterilized, yet `84.5%` list at RM 0. Local mixed dogs (3m+) listed at RM 51–150 (`173` listings, `87` rescuers) are associated with **54.9%** >100-day waits vs **42.3%** at RM 0 (`3,231` listings, `1,479` rescuers). Rather than charging adopters upfront, **Welcome Home Bounties** reimburse rescuers via vet/food care credits.
2. **Regional disparity outside Klang Valley:** Selangor (`24.7%`, `3,016` rescuers) and KL (`31.0%`, `1,653` rescuers) have lower long-stay shares than Perak (`33.6%`, `174` rescuers), Penang (`35.6%`, `234` rescuers), Negeri Sembilan (`42.7%`, `101` rescuers), and Melaka (`58.4%`, `66` rescuers). Because **67.6% of rescuers list only 1 pet**, our `Next in Line` fallback routes solo-rescuer adopters toward underserved states.
3. **Visibility & naming patterns:** Chinese-character listings (`49.7%`, `143` listings, `65` rescuers) and unnamed/generic-name listings (`34.8%`, `1,477` listings, `1,056` rescuers) are associated with higher long-stay rates — surfaced as observational guidance inside the rescuer form.
""")
code("""
is_local_dog = (adopt_df['Type'] == 1) & ((adopt_df['Breed1'] == 307) | (adopt_df['Breed2'] > 0))
ldog = adopt_df[is_local_dog & (adopt_df['Age'] >= 3)]
dcat = adopt_df[(adopt_df['Type'] == 2) & (adopt_df['Age'] >= 3)]
desc = adopt_df['Description'].fillna('').astype(str)
has_cn = desc.str.contains(r'[\\u4e00-\\u9fff]', regex=True)
generic_name = adopt_df['Name'].fillna('').str.strip().eq('') | adopt_df['Name'].fillna('').str.contains(
    r'^(?:no name|unnamed|puppy|kitten|puppies|kittens|dog|cat|\\d+)$', case=False, regex=True)

state_map = {41326: 'Selangor', 41401: 'KL', 41330: 'Perak', 41327: 'Penang', 41332: 'N. Sembilan', 41324: 'Melaka'}
st_rates = {name: rate(adopt_df[adopt_df['State'] == code]) for code, name in state_map.items()}
fee_rates = {
    'Local dogs\\nRM 0': rate(ldog[ldog['Fee'] == 0]),
    'Local dogs\\nRM 51-150': rate(ldog[ldog['Fee'].between(51, 150)]),
    'Cats (3m+)\\nRM 0': rate(dcat[dcat['Fee'] == 0]),
    'Cats (3m+)\\nRM 51-150': rate(dcat[dcat['Fee'].between(51, 150)]),
}
vis_rates = {
    'Named': rate(adopt_df[~generic_name]),
    'No/generic\\nname': rate(adopt_df[generic_name]),
    'Chinese\\ntext': rate(adopt_df[has_cn]),
    '1-pet\\nrescuer': rate(adopt_df[adopt_df['rescuer_size'] == 1]),
}

print('Vetted share of >100d pets:', f'{((adopt_df.loc[adopt_df.long_stay==1, "Vaccinated"]==1) | (adopt_df.loc[adopt_df.long_stay==1, "Sterilized"]==1)).mean():.1%}')
print('Solo 1-pet rescuers:', f'{(adopt_df.groupby("RescuerID").size() == 1).mean():.1%}')
print('Fee trap (local dogs 3m+):', f"{fee_rates['Local dogs\\nRM 0']:.1f}% -> {fee_rates['Local dogs\\nRM 51-150']:.1f}%")

fig, axes = plt.subplots(1, 3, figsize=(14.5, 4.2), sharey=True)
label_bars(axes[0], axes[0].bar(list(fee_rates), list(fee_rates.values()), color=[GREEN, CORAL, GREEN, CORAL]), '{:.1f}%')
axes[0].set_title('Adoption fee trap (pets 3m+)')
axes[0].set_ylabel('% still listed after 100 days')
label_bars(axes[1], axes[1].bar(list(st_rates), list(st_rates.values()), color=[GREEN, GREEN, WAIT, WAIT, CORAL, CORAL]), '{:.1f}%')
axes[1].set_title('Regional backlog by state')
axes[1].tick_params(axis='x', labelsize=8.5)
label_bars(axes[2], axes[2].bar(list(vis_rates), list(vis_rates.values()), color=[GREEN, WAIT, CORAL, CORAL]), '{:.1f}%')
axes[2].set_title('Visibility & solo-rescuer traps')
for ax in axes:
    ax.axhline(rate(adopt_df), color=DEEP, lw=1.1, ls='--')
    ax.set_ylim(0, 68)
show('listing_bottlenecks')
""")

md("""
## Model 1: will this pet still be waiting after 100 days?

**How it is tested.** One rescuer can list hundreds of pets, and their habits show up in every listing. If the same rescuer appears in training and testing, the score flatters the model. So the main test uses **rescuers the model has never seen**. The more usual random split is shown beside it for comparison.

**Baselines.** Always giving the average rate, and a model that knows only the pet's age.
""")
code("""
y = adopt_df['long_stay'].values
rescuer = adopt_df['RescuerID'].values
age = adopt_df['Age'].clip(0, 240).astype(float)
X = pd.DataFrame({
    'is_dog': (adopt_df['Type'] == 1).astype(float),
    'is_mixed_dog': ((adopt_df['Type'] == 1) & ((adopt_df['Breed1'] == 307) | (adopt_df['Breed2'] > 0))).astype(float),
    'is_black_coat': (adopt_df['Color1'] == 1).astype(float),
    'age_months': age,
    'age_log': np.log1p(age),
    'is_senior': (adopt_df['Age'] >= 60).astype(float),
    'not_sterilized': (adopt_df['Sterilized'] == 2).astype(float),
    'not_vaccinated': (adopt_df['Vaccinated'] == 2).astype(float),
    'not_dewormed': (adopt_df['Dewormed'] == 2).astype(float),
    'has_health_issue': (adopt_df['Health'] > 1).astype(float),
    'fee_zero': (adopt_df['Fee'] == 0).astype(float),
    'photo_amt': adopt_df['PhotoAmt'].clip(0, 30).astype(float),
    'desc_len_log': np.log1p(adopt_df['Description'].fillna('').astype(str).str.len()),
})
AGE = ['age_months', 'age_log']
logistic = lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=500))
boosting = lambda: HistGradientBoostingClassifier(max_depth=4, learning_rate=0.05, max_iter=150, random_state=42)

def out_of_fold(make, cols, folds):
    p = np.zeros(len(y))
    for tr, va in folds:
        p[va] = y[tr].mean() if make is None else make().fit(X.iloc[tr][cols], y[tr]).predict_proba(X.iloc[va][cols])[:, 1]
    return p

unseen = list(GroupKFold(5).split(X, y, rescuer))
random_split = list(StratifiedKFold(5, shuffle=True, random_state=42).split(X, y))
models = {'Average rate': (None, AGE), 'Age only': (logistic, AGE),
          'Logistic regression': (logistic, list(X)), 'Gradient boosting': (boosting, list(X))}
wait = {name: out_of_fold(make, cols, unseen) for name, (make, cols) in models.items()}
seen = {name: out_of_fold(make, cols, random_split) for name, (make, cols) in models.items()}

# 95% interval: redraw whole rescuers, because their pets are not independent
rng = np.random.default_rng(42)
rows_of = list(adopt_df.reset_index(drop=True).groupby('RescuerID').indices.values())
draws = [np.concatenate([rows_of[i] for i in rng.integers(0, len(rows_of), len(rows_of))]) for _ in range(300)]

table = []
for name, p in wait.items():
    flat = name == 'Average rate'  # it ranks nothing, so its AUC is 0.5 by definition
    lo, hi = (0.5, 0.5) if flat else np.percentile([roc_auc_score(y[d], p[d]) for d in draws], [2.5, 97.5])
    table.append({'model': name, 'AUC, unseen rescuers': 0.5 if flat else roc_auc_score(y, p), 'low': lo, 'high': hi,
                  'Brier': brier_score_loss(y, p), 'AUC, random split': 0.5 if flat else roc_auc_score(y, seen[name])})
wait_table = pd.DataFrame(table).set_index('model')
print(wait_table.round(4).to_string())
""")
code("""
used = wait['Logistic regression']
one = lambda mask: roc_auc_score(y[mask], used[mask])
size = adopt_df['rescuer_size'].values
print('Where it works better and worse (AUC, unseen rescuers)')
for name, mask in {'Dogs': X.is_dog.values == 1, 'Cats': X.is_dog.values == 0, 'Rescuers with 1-2 pets': size <= 2,
                   'Rescuers with 3-9': (size > 2) & (size < 10), 'Rescuers with 10+': size >= 10}.items():
    print(f'  {name:<24}{one(mask):.3f}   predicted {used[mask].mean():.1%}, real {y[mask].mean():.1%}   n={mask.sum():,}')

fitted = logistic().fit(X, y)
weights = pd.Series(fitted[-1].coef_[0], index=X.columns).sort_values()
print('\\nWeights per standard deviation, trained on all listings')
print(weights.round(3).to_string())

fig, axes = plt.subplots(1, 2, figsize=(12, 4.6))
for name, colour in [('Logistic regression', DEEP), ('Gradient boosting', CORAL)]:
    real, predicted = calibration_curve(y, wait[name], n_bins=8, strategy='quantile')
    axes[0].plot(predicted, real, 'o-', color=colour, label=name)
axes[0].plot([0, 0.65], [0, 0.65], '--', color=GREY, label='Perfect')
axes[0].set(title='Do the percentages mean what they say?', xlabel='Predicted chance of waiting over 100 days', ylabel='Real share')
axes[0].legend()
axes[1].barh(weights.index, weights.values, color=[WAIT if v > 0 else GREEN for v in weights])
axes[1].axvline(0, color=DEEP, lw=1)
axes[1].set(title='What moves the estimate', xlabel='Shorter wait  |  Longer wait')
show('wait_first_version')
""")
md("""
**What this first version shows**

- **It is useful, not precise.** On rescuers it has never seen, the model scores an AUC of 0.702 (95% interval 0.685 to 0.716), where 0.5 is a coin flip. Knowing only the pet's age gets 0.642.
- **The random split flatters it a little:** 0.710. Boosting drops further, from 0.735 to 0.714, probably because it picks up more of each rescuer's habits.
- **It is about as good for cats as for dogs,** 0.699 and 0.702.
- **It is too optimistic for small rescuers.** For people with one or two pets it predicts 29.9% still waiting, but the real share was 40.7%. For those with ten or more it is too pessimistic, 26.6% against 17.5%. The model isn't told how many pets a rescuer has. Small rescuers are who the site is built for, so the next version asks.
- **Read single weights with care.** Age appears twice, as months and on a log scale, so the two only make sense together. "Not sterilised" points to a shorter wait mostly because puppies and kittens are adopted before they are old enough for the operation. It is not a reason to skip it.
""")

md("""
## Model 1, second version: the one on the site

The first version used 13 answers and didn't know how big the rescuer was. This one also uses sex, coat, fur, size, state and fee, and asks an optional question: how many pets have you listed?

**Fixed before seeing any result:** the site only gets the new model if it beats the first version on unseen rescuers with the whole 95% interval above zero, both when people answer the optional questions and when they skip them. Photo and wording features must add at least 0.01 AUC to be worth a bigger download.

The cover photo passed that bar, so the script also builds a second set of trees that uses it. The first design for this failed one of its checks, and the script says how the design changed.

The next cell turns the listing photos into numbers, once, for this model and the twin model. It is the slow step, at over an hour.
""")
code("""
def run_here(script):
    out = subprocess.run([sys.executable, '-W', 'ignore', script], text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    print(out.stdout)
    out.check_returncode()
""")
code("%%writefile photo_features.py\n" + (HERE / "photo_features/photo_features.py").read_text(), hide=True)
code("run_here('photo_features.py')")
code("%%writefile wait_model.py\n" + (HERE / "wait_model/wait_model.py").read_text(), hide=True)
code("run_here('wait_model.py')")
md("""
**What changed**

- **It ranks pets better.** AUC on unseen rescuers rises from 0.702 to 0.763, and to 0.785 once the cover photo has been read. With the optional questions skipped it is 0.729 without the photo and 0.761 with it.
- **It is no longer too hopeful for people with one pet,** if they say so. With the photo it predicts 42.4% still waiting, and the real share was 43.7%. If they skip the question it says 32.2%, so the site asks them to answer.
- **It fits in two files of about 65 KB each,** plus 8 KB to read the photo, and gives the same answers in the browser as here.
- **The cover photo helps.** It adds 0.022 AUC (95% interval 0.017 to 0.028) when every question is answered. The photo model is a large download, so the site uses these trees only after a photo has been read. Until then a pet gets the same estimate as without them. The wording of the story adds almost nothing.
- **This doesn't show that a better photo shortens the wait.** The photo also shows things like age and build, which the model may be picking up.
- **The rescuer count has a catch.** Here it is counted from the data, including pets listed later. On the site, people answer for themselves.
- **More photos may not be the cause of shorter waits.** Across all rescuers, each extra photo goes with a 1.9 point lower chance of a long wait. Between pets of the same rescuer it is 0.3 points, too small to tell from zero. The site says so.
""")

md("""
## Backtest 1b: non-gameable Welcome Home Bounty allocation

If bounty eligibility depended on controllable listing-effort fields (photo count, description length, or adoption fee), rescuers would have a perverse Goodhart incentive to upload worse listings to qualify. Instead, we train a **non-gameable tabular model** strictly on intrinsic pet, health, state, and rescuer-size traits (`PhotoAmt`, `Description`, and `Fee` excluded) and evaluate a top-20% budget across all 14,993 listings (5,595 unseen rescuers, 5-fold GroupKFold + 1,000-resample rescuer-clustered bootstrap):
""")
code("%%writefile bounty_model.py\n" + (HERE / "bounty_model/bounty_model.py").read_text(), hide=True)
code("run_here('bounty_model.py')")
code("""
b = json.loads(Path('bounty_results.json').read_text())['policies']
labels = ['Random\\n(uniform)', 'Oldest\\nlisted first', 'Non-gameable\\nWait Model (top 20%)']
keys = ['random', 'oldest', 'waitModel']
x = np.arange(len(keys))
fig, ax = plt.subplots(figsize=(9.5, 4.2))
b1 = ax.bar(x - 0.19, [b[k]['longWaitShare'] * 100 for k in keys], 0.36, color=DEEP, label='True >100-day pets funded')
b2 = ax.bar(x + 0.19, [b[k]['smallRescuerShare'] * 100 for k in keys], 0.36, color=GREEN, label='1–2 pet individual rescuers funded')
label_bars(ax, b1, '{:.1f}%')
label_bars(ax, b2, '{:.1f}%')
ax.set_xticks(x, labels)
ax.set(title='Non-gameable top-20% Bounty allocation (14,993 listings, unseen rescuers)', ylabel='% of funded listings', ylim=(0, 78))
ax.legend()
show('bounty_allocation')
""")
md("""
**What this shows**

- **Nearly twice as many long-waiting pets funded — without Goodhart gaming:** 54.3% of funded listings waited past 100 days vs 28.0% at random (**1.94× lift**, 95% rescuer-clustered CI **+23.9 to +28.9 pp**, unseen-rescuer AUC **0.745**) and 39.7% for oldest-first.
- **65.7% reaches 1–2 pet individual rescuers** (vs 36.0% random).
- **Consistent adoption coverage bounds:** Under this top-20% + >100d rule, implied adoption coverage lies between **12.7%** (flagged pets adopted <100d) and **37.1%** (upper bound if every long-stayer were eventually adopted), midpoint **24.9%**.
- **Limit:** Measures historical targeting efficiency, not causal adoption uplift; real uplift requires a live pilot on PetFinder.my.
""")

md("""
## Backtest 1c: when a pet goes home, who should be next in line?

For every past adoption where the rescuer had at least two other listings, we test how often each selection rule picks a remaining pet that truly waited past 100 days — evaluated strictly on unseen rescuers and counting every rescuer equally.
""")
code("%%writefile next_model.py\n" + (HERE / "next_model/next_model.py").read_text(), hide=True)
code("run_here('next_model.py')")
code("""
nres = json.loads(Path('/kaggle/working/next_results.json').read_text())['eachRescuer']
order = ['random pick', 'fewest photos', 'oldest', 'wait model', 'best possible']
names = ['Random\\npick', 'Fewest\\nphotos', 'Oldest\\npet', 'Wait Model\\n(used)', 'Best\\npossible']
fig, ax = plt.subplots(figsize=(9.5, 4))
bars = ax.bar(names, [nres[k]['longWait'] * 100 for k in order], color=[GREY, GREY, WAIT, DEEP, GREEN])
label_bars(ax, bars, '{:.1f}%')
ax.set(title='Next-in-line handoff: % of picks still waiting past 100 days (911 unseen rescuers)', ylabel='% of picks', ylim=(0, 62))
show('next_in_line')
""")
md("""
**What this shows**

- **Wait Model picks beat chance by +11 points:** 33.3% vs 22.4% for a random pet from the same rescuer (95% CI +9.0 to +12.9 pp) and 29.0% for picking the oldest pet.
- **Ceiling:** Even an oracle only reaches 52.8%, because many multi-pet rescuers had no pet waiting past 100 days.
""")

md("""
## Model 2: which rescue looks most like your pet?

A listing says whether the pet is a dog or cat, its coat colours and its fur length. Rescuers typed those in, so they show whether two pets really look alike. The test: show one photo, let each method choose from a line-up of pets from other rescuers, and check the pick against those labels.

"Looks alike" means the same species, main colour and fur length. The rules were fixed before seeing any result and are at the top of the script.
""")
code("%%writefile twin_model.py\n" + (HERE / "twin_model/twin_model.py").read_text(), hide=True)
code("run_here('twin_model.py')")
code("""
t = json.loads(Path('twin_results.json').read_text())['methods']
order = ['random pick', 'average colour (site today)', 'photo model, untrained', 'reads looks', 'both, weighted']
names = ['Random', 'Average colour', 'Photo model\\nuntrained', 'Reads looks', 'Used on site']
fig, ax = plt.subplots(figsize=(9, 4))
bars = ax.bar(names, [t[k]['50']['alike'] * 100 for k in order], color=[GREY, WAIT, GREEN, GREEN, DEEP])
label_bars(ax, bars, '{:.1f}%')
ax.set(title='Picks that look alike, from a line-up of 50', ylabel='% of picks', ylim=(0, 36))
show('twin_model')
""")
md("""
**What this shows**

- **Average colour was no better than chance.** The site used to match that way. It picked a look-alike 8.1% of the time, the same as picking at random.
- **The new method picks one 28.7% of the time,** and the pick is the same species 99.6% of the time. A look-alike was in the line-up 81% of the time.
- **Part of that gain is simply telling cats from dogs.** The main colour matches in 53% of picks, against 30% at random. Fur length barely improves, 53% against 47%.
- **One trade-off:** given a second photo of the same pet, the method we use finds that pet 61% of the time. One trained only for that finds it 86% of the time, but picks fewer look-alikes. We kept the rule we set.
- **Favouring pets with longer waits costs nothing here.** At the weight we use, the average expected wait risk of the chosen pet rises from 27% to 45%, with as many look-alikes.
- **Not tested on people.** Nobody has yet been asked whether these twins look alike to them.
""")

md("""
## Model 3: does this photo stand out?

The Pawpularity score measures how much interest a listing's photo drew, from 1 to 100. The dataset also has twelve hand-made labels, such as whether the eyes are visible. The first question is whether those labels are enough.
""")
code("""
labels = [c for c in paw_df.columns if c not in ('Id', 'Pawpularity')]
X_lab, y_paw = paw_df[labels].astype(float), paw_df['Pawpularity'].astype(float).values
oof = {'Average guess': np.zeros(len(y_paw)), 'Ridge on labels': np.zeros(len(y_paw)), 'Boosting on labels': np.zeros(len(y_paw))}
for tr, va in KFold(5, shuffle=True, random_state=42).split(X_lab):
    oof['Average guess'][va] = y_paw[tr].mean()
    oof['Ridge on labels'][va] = Ridge(alpha=50.0).fit(X_lab.iloc[tr], y_paw[tr]).predict(X_lab.iloc[va])
    oof['Boosting on labels'][va] = HistGradientBoostingRegressor(max_depth=3, learning_rate=0.05, max_iter=120, random_state=42).fit(X_lab.iloc[tr], y_paw[tr]).predict(X_lab.iloc[va])
print('Typical error (RMSE), lower is better')
for name, p in oof.items():
    print(f'  {name:<20}{np.sqrt(np.mean((y_paw - p) ** 2)):.3f}')
""")
md("""
**The labels don't help.** They do no better than guessing the average for every photo, so the model has to look at the photo itself.

The next cells do that with small image networks that are already trained, called encoders. Each turns a photo into a list of numbers, and only a simple ridge model on top is trained here. To keep the test fair:

- **The pass mark was fixed before seeing any result:** at least 5% less error than guessing the average, with the whole 95% interval above zero.
- **Near-identical photos stay in the same fold,** so a copy can't leak from training into testing.
- **The encoder is the exact file the site uses.** A fingerprint check stops the run if it ever changes.
- **The pipeline is tested on fake data first.** It must accept a planted signal and reject pure noise.
""")
code(f"""
import hashlib, subprocess, sys, urllib.request

subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'onnxruntime'], check=True)
HF = 'https://huggingface.co'
ENCODERS = {{
    'DINOv2-small': f'{{HF}}/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx',
    'MobileNetV4-small': f'{{HF}}/onnx-community/mobilenetv4_conv_small.e2400_r224_in1k/resolve/main/onnx/model_quantized.onnx',
}}
Path('/tmp/enc').mkdir(exist_ok=True)
for name, url in ENCODERS.items():
    urllib.request.urlretrieve(url, f'/tmp/enc/{{name}}.onnx')
    print(f"{{name}}: {{Path(f'/tmp/enc/{{name}}.onnx').stat().st_size / 1e6:.1f}} MB")

SITE_FILE = '{ENCODER_SHA}'
assert hashlib.sha256(Path('/tmp/enc/DINOv2-small.onnx').read_bytes()).hexdigest() == SITE_FILE, 'Not the encoder the site uses'

def run(script, *args):
    out = subprocess.run([sys.executable, script, *args], text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    print(out.stdout)
    out.check_returncode()
""")
code("%%writefile train_photo_model.py\n" + (HERE / "train_photo_model.py").read_text(), hide=True)
code("run('train_photo_model.py', '--self-test')")
code("""
run('train_photo_model.py', '--images', str(paw_csv.parent / 'train'), '--csv', str(paw_csv), '--out', 'photo_model.json',
    *[a for n in ENCODERS for a in ('--encoder', f'{n}=/tmp/enc/{n}.onnx')])
""")
code("""
photo = json.loads(Path('photo_model.json').read_text())
res, best = photo['results'], photo['results'][photo['chosen']]
fig, axes = plt.subplots(1, 3, figsize=(14, 4.2))

names = [n for n in res if n != 'average']
gains = [res[n]['gain'] * 100 for n in names]
errors = np.array([[g - res[n]['gain95'][0] * 100, res[n]['gain95'][1] * 100 - g] for n, g in zip(names, gains)]).T
axes[0].barh(names, gains, xerr=errors, color=[GREEN if res[n]['passes'] else GREY for n in names], ecolor=DEEP, capsize=3)
axes[0].axvline(photo['minGain'] * 100, color=CORAL, ls='--', label='Pass mark, 5%')
axes[0].invert_yaxis()
axes[0].set(title='Error cut, against guessing the average', xlabel='%')
axes[0].legend()

thirds = photo['bands']['thirds']
label_bars(axes[1], axes[1].bar([t['third'].title() for t in thirds], [t['topQuarter'] * 100 for t in thirds], color=GREEN), '{:.0f}%')
axes[1].set(title='Photos really in the top quarter', xlabel='Group the site shows', ylabel='%')

bands = best['maeByBand']
label_bars(axes[2], axes[2].bar(list(bands), list(bands.values()), color=CORAL), '{:.0f}')
axes[2].set(title='Average miss, by real score', xlabel='Real Pawpularity', ylabel='Points')
show('photo_model')
""")
md("""
**What this shows**

- **The photo model works, modestly.** DINOv2-small cuts the error by 13.4% (95% interval 12.3 to 14.5%) and is the only one to pass. Photo labels, average colours and the smaller MobileNet do not.
- **It is a rough guide.** It misses by 13 points on average, and by 41 on the most popular photos, which it underrates. So the site shows three broad groups, never a score.
- **The groups mean something.** Half of the photos it rates high were really in the top quarter, against 7% of those it rates low.
- **Choosing between photos:** from five photos, its pick averaged 51 out of 100, against 38 for a random pick and 64 for the best possible. When two predictions are less than 5 points apart it is close to a coin flip, so the site says they are too close to call.
""")

md("""
## Model 4: is something wrong with this photo?

Model 3 compares photos of *different* pets. A rescuer choosing between photos of *one* pet asks a different question, and the dataset can't answer it because each photo has its own pet. What can be tested is a minimum standard: a good photo should beat a ruined copy of itself.

Here, real photos are damaged on purpose in five ways, and a second small model learns to spot it. All copies of a photo stay in the same fold.
""")
code("%%writefile train_photo_faults.py\n" + (HERE / "train_photo_faults.py").read_text(), hide=True)
code("""
run('train_photo_faults.py', '--images', str(paw_csv.parent / 'train'), '--csv', str(paw_csv),
    '--encoder', '/tmp/enc/DINOv2-small.onnx', '--results', 'photo_model.json', '--out', 'photo_faults.json')
""")
code("""
faults = json.loads(Path('photo_faults.json').read_text())
fig, axes = plt.subplots(1, 2, figsize=(12, 4.2), gridspec_kw={'width_ratios': [1, 2]})
first = faults['putFirst']
label_bars(axes[0], axes[0].bar(['Random', 'Appeal\\nmodel alone', 'With the\\ndetector'], [first[k] * 100 for k in ('chance', 'appealOnly', 'withDetector')], color=[GREY, CORAL, GREEN]), '{:.0f}%')
axes[0].set(title='Good original put first, out of six', ylabel='%', ylim=(0, 100))
kinds, at = list(faults['byKind']), np.arange(len(faults['byKind']))
for shift, key, colour, name in [(-0.2, 'flagged', GREEN, 'Caught'), (0.2, 'flaggedUnseen', GREY, 'Caught if never trained on that damage')]:
    label_bars(axes[1], axes[1].bar(at + shift, [faults['byKind'][k][key] * 100 for k in kinds], 0.38, color=colour, label=name), '{:.0f}%')
axes[1].set_xticks(at, [k.capitalize() for k in kinds])
axes[1].set(title='Spoiled photos caught', ylim=(0, 125))
axes[1].legend(loc='upper center', ncols=2)
show('photo_faults')
""")
md("""
**What this shows**

- **The appeal model fails this test on its own.** It put the good original first only 6% of the time, worse than the 17% a random pick would get. It prefers the blurred copy 68% of the time.
- **With the detector, the original comes first 75% of the time.** The detector wrongly flags 5% of untouched photos, a limit fixed in advance.
- **It mostly catches what it was trained on.** Blur carries over to a model that never saw it. Dark, washed-out and sideways photos do not. Expect it to miss other kinds of damage.
- **It isn't solved.** On our site's six demo pets, a copy with the face cut off still came first for three. The site tells rescuers to check the first photo themselves.
- **Still untested:** choosing between several *good* photos of the same pet. That needs photos of one pet with real outcomes for each.
""")

md("""
## Model 5: is a person playing?

Visitors earn sponsor-funded meals by playing a free game, so scripts would be tempted to farm it. The check looks at pace, rhythm, left-right pattern and pointer movement.

**This is the weakest evidence in the notebook.** There is no real bot traffic to learn from, so both people and bots are simulated from ranges we chose. The score mostly shows how far apart we placed them.
""")
code("""
rng = np.random.default_rng(42)
n, fast = 1200, 720
slow = n - fast  # 40% of the bots are slower and less regular, to look more human
u = rng.uniform
people = np.column_stack([rng.lognormal(7.15, 0.52, n), u(0.16, 0.78, n), u(0.28, 0.88, n), u(0.32, 1.00, n)])
bots = np.column_stack([
    np.concatenate([u(45, 290, fast), u(280, 950, slow)]), np.concatenate([u(0.0, 0.12, fast), u(0.08, 0.30, slow)]),
    np.concatenate([u(0.82, 1.00, fast), u(0.55, 0.96, slow)]), np.concatenate([u(0.0, 0.20, fast), u(0.10, 0.55, slow)])])
X_bot, y_bot = np.vstack([people, bots]), np.repeat([0, 1], n)

bot = {'Logistic regression (used)': np.zeros(2 * n), 'Isolation forest, people only': np.zeros(2 * n)}
for tr, va in StratifiedKFold(5, shuffle=True, random_state=42).split(X_bot, y_bot):
    bot['Logistic regression (used)'][va] = make_pipeline(StandardScaler(), LogisticRegression()).fit(X_bot[tr], y_bot[tr]).predict_proba(X_bot[va])[:, 1]
    bot['Isolation forest, people only'][va] = -IsolationForest(contamination=0.05, random_state=42).fit(X_bot[tr][y_bot[tr] == 0]).decision_function(X_bot[va])
for name, p in bot.items():
    print(f'{name:<32}AUC {roc_auc_score(y_bot, p):.3f} on simulated sessions')
slow_bots = np.arange(2 * n) >= n + fast
p = bot['Logistic regression (used)']
print(f'\\nAt the 50% mark: {(p[y_bot == 0] >= 0.5).mean():.1%} of simulated people flagged, {(p[slow_bots] < 0.5).mean():.1%} of slow bots missed')
""")
md("""
Real bots will be harder than these. The check also runs in the visitor's browser, where a determined cheat could skip it. Before real sponsor money depends on it, it needs real traffic and a check on a server.
""")

md("""
## Saving the results

These files hold everything the site needs from this notebook.
""")
code("""
Path('wait_first_version.json').write_text(json.dumps({
    'features': list(X), 'scalerMean': fitted[0].mean_.tolist(), 'scalerStd': fitted[0].scale_.tolist(),
    'intercept': float(fitted[-1].intercept_[0]), 'coefficients': weights[list(X)].to_dict(),
    'validation': wait_table.reset_index().to_dict('records'),
}, indent=1))
for f in ('wait_first_version.json', 'waitTrees.json', 'waitPhotoTrees.json', 'photoWait.json', 'bounty_results.json', 'next_results.json', 'twinModel.json', 'photo_model.json', 'photo_faults.json'):
    print(f'{f}: {Path(f).stat().st_size / 1024:.0f} KB')
""")
md("""
## Limits, in one place

- **History, not proof.** The wait model learned from past listings. More photos go with shorter waits, but this data can't show that they cause them.
- **One country, one website.** All of the data comes from PetFinder.my in Malaysia.
- **Damage was artificial.** The spoiled photos in Model 4 were made by code, not by shaky hands.
- **No fundraising data.** Nothing here predicts whether people will give, or how much. The site's income estimate is a range of guesses that visitors can adjust.
""")

nb = {"cells": cells, "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
      "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 4}
text = json.dumps(nb, indent=1)
if __name__ == "__main__":
    (HERE / "pawtwin_training.ipynb").write_text(text + "\n")
    print(len(cells), "cells")
