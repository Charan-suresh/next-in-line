import weights from '../data/trainedWeights.json';
import photo from '../data/photoModel.json';

const { longStayRisk: stay, botGuard: bot } = weights;
const fmt = (n: number) => n.toLocaleString('en-US');

function Scale({ marks }: { marks: { label: string; auc: number; main?: boolean }[] }) {
  return (
    <div className="scale">
      <div className="scale-track">
        {marks.map((m) => (
          <i
            key={m.label}
            className={m.main ? 'main' : ''}
            style={{ left: `${(m.auc - 0.5) * 200}%` }}
          />
        ))}
      </div>
      <div className="scale-ends">
        <span>0.5 coin flip</span>
        <span>1.0 perfect</span>
      </div>
      <ul>
        {marks.map((m) => (
          <li key={m.label}>
            <i className={m.main ? 'main' : ''} />
            {m.label} <strong>{m.auc.toFixed(3)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Evidence() {
  return (
    <section className="band pandan" id="evidence" aria-labelledby="evidence-title">
      <header className="head">
        <h2 id="evidence-title">What the models can and can’t do</h2>
        <p>
          All three run in your browser. Scores are from 5-fold cross-validation, so each model is
          tested on data it hasn’t seen.
        </p>
      </header>
      <div className="evidence">
        <article>
          <h3>Who will wait over 100 days? Useful.</h3>
          <Scale
            marks={[
              { label: 'Logistic regression, used here', auc: stay.cvAucLogistic, main: true },
              { label: 'Gradient boosting', auc: stay.cvAucGbm },
            ]}
          />
          <p>
            Trained on {fmt(stay.datasetRows)} past listings. It works about as well for dogs (
            {stay.subgroupAuc.dogs.toFixed(3)}) as for cats ({stay.subgroupAuc.cats.toFixed(3)}). We
            use the simpler model because it fits in a few kilobytes. When ranking twins, pets
            already past 90 days also get a fixed boost that we set by hand.
          </p>
        </article>
        <article>
          <h3>Is this click a bot? Unproven on real traffic.</h3>
          <Scale
            marks={[
              { label: 'Logistic regression, used here', auc: bot.cvAucLogistic, main: true },
              { label: 'Isolation forest', auc: bot.cvAucIsolationForest },
            ]}
          />
          <p>
            Tested only on {fmt(bot.syntheticSessions)} sessions we simulated, so expect a lower
            score against real bots. It looks at pace, rhythm, pattern and pointer movement.
          </p>
        </article>
        <article>
          <h3>How appealing is a photo? A&nbsp;rough guide.</h3>
          <div className="rmse">
            <p>
              <strong>{photo.rmse.toFixed(2)}</strong> our model’s typical error
            </p>
            <p>
              <strong>{photo.rmseAverage.toFixed(2)}</strong> error from always guessing the average
            </p>
          </div>
          <p>
            Tested on {fmt(photo.photos)} listing photos, a small vision model cut the error by{' '}
            {(photo.gain * 100).toFixed(1)}%. Photo labels and average colour didn’t help at all. It
            underrates the very best photos by about {photo.maeTop} points out of 100, so we show
            three broad groups, not a score. The tips use plain rules instead.
          </p>
        </article>
      </div>
    </section>
  );
}
