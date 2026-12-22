import { useRef, useState } from 'react';
import {
  Cat,
  CheckCircle2,
  Dog,
  Heart,
  ImagePlus,
  Lightbulb,
  PawPrint,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { Species, TwinMatch } from '../types';
import {
  analyzeUploadedFile,
  type AnalyzedPetPhoto,
  SAMPLE_PHOTOS,
} from '../lib/imageBrowser';
import { PetPortrait } from './PetPortrait';

interface PhotoStudioProps {
  currentPhoto: AnalyzedPetPhoto;
  speciesFilter: Species | 'all';
  matches: TwinMatch[];
  selectedTwinId: string;
  onPhotoChange: (photo: AnalyzedPetPhoto) => void;
  onSpeciesFilterChange: (species: Species | 'all') => void;
  onSelectTwin: (petId: string) => void;
  onSponsorClick: (match: TwinMatch) => void;
}

export function PhotoStudio({
  currentPhoto,
  speciesFilter,
  matches,
  selectedTwinId,
  onPhotoChange,
  onSpeciesFilterChange,
  onSelectTwin,
  onSponsorClick,
}: PhotoStudioProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const activeMatch =
    matches.find((m) => m.pet.id === selectedTwinId) ?? matches[0];

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      const targetSpecies: Species =
        speciesFilter === 'all' ? currentPhoto.species : speciesFilter;
      const result = await analyzeUploadedFile(file, targetSpecies);
      onPhotoChange(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze photo.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="studio-grid" aria-label="Pawpularity Photo Studio">
      <div className="card reveal">
        <div className="card-header">
          <div>
            <h2>1. Score Your Pet&apos;s Photo</h2>
            <p className="muted">
              100% browser-local inference — your photo never leaves your device.
            </p>
          </div>
          <span className="pill pill-sage">
            <ShieldCheck size={14} /> $0 Server Cost
          </span>
        </div>

        <div className="upload-row">
          <button
            type="button"
            className="upload-dropzone"
            onClick={() => inputRef.current?.click()}
            disabled={loading}
          >
            <ImagePlus size={26} />
            <strong>{loading ? 'Analyzing locally…' : 'Upload a pet photo'}</strong>
            <span>JPG, PNG, or WebP · Instant Pawpularity score</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <div className="sample-bar">
          <span className="muted small">Try a sample:</span>
          {SAMPLE_PHOTOS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              className={`chip ${currentPhoto.label === sample.label ? 'chip-active' : ''}`}
              onClick={() => {
                setError(null);
                onPhotoChange(sample);
              }}
            >
              {sample.label.replace(' (Sample)', '')}
            </button>
          ))}
        </div>

        <div className="score-panel">
          <div className="score-visual">
            {currentPhoto.previewUrl ? (
              <img
                src={currentPhoto.previewUrl}
                alt={currentPhoto.label}
                className="uploaded-thumb"
              />
            ) : (
              <PetPortrait
                species={currentPhoto.species}
                coatColor={
                  currentPhoto.label.includes('Dim')
                    ? '#475569'
                    : currentPhoto.species === 'cat'
                      ? '#f59e0b'
                      : '#b45309'
                }
                accentColor={currentPhoto.species === 'cat' ? '#ea580c' : '#d97706'}
                name={currentPhoto.label}
                size={96}
              />
            )}
            <div
              key={`${currentPhoto.label}-${currentPhoto.analysis.pawpularityScore}`}
              className="score-number score-pop"
            >
              <span className="score-label">Pawpularity</span>
              <strong>
                {currentPhoto.analysis.pawpularityScore}
                <small>/100</small>
              </strong>
              <span className="grade-badge">
                Grade {currentPhoto.analysis.grade}
              </span>
            </div>
          </div>

          <ul className="tips-list">
            {currentPhoto.analysis.tips.map((tip) => (
              <li key={tip.key} className={tip.passed ? 'tip-pass' : 'tip-warn'}>
                {tip.passed ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <Lightbulb size={16} />
                )}
                <div>
                  <strong>
                    {tip.label}{' '}
                    {!tip.passed && <span className="impact-tag">{tip.impact} pts</span>}
                  </strong>
                  <p>{tip.message}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card reveal" style={{ ['--i' as string]: 1 }}>
        <div className="card-header">
          <div>
            <h2>2. Meet Their Rescue Twin</h2>
            <p className="muted">
              Visual similarity + Long-Stay Risk boost prioritizes overlooked pets.
            </p>
          </div>
          <div className="segmented" role="group" aria-label="Filter by species">
            {(['all', 'dog', 'cat'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                className={`species-pill-btn ${speciesFilter === sp ? 'seg-active' : ''}`}
                onClick={() => onSpeciesFilterChange(sp)}
              >
                {sp === 'all' ? (
                  <>
                    <PawPrint size={13} /> All
                  </>
                ) : sp === 'dog' ? (
                  <>
                    <Dog size={13} /> Dogs
                  </>
                ) : (
                  <>
                    <Cat size={13} /> Cats
                  </>
                )}
              </button>
            ))}
          </div>
        </div>

        {activeMatch && (
          <div key={activeMatch.pet.id} className="twin-feature twin-swap">
            <div className="twin-top">
              <PetPortrait
                species={activeMatch.pet.species}
                coatColor={activeMatch.pet.avatarCoat}
                accentColor={activeMatch.pet.avatarAccent}
                name={activeMatch.pet.name}
                photoUrl={activeMatch.pet.photoUrl}
                size={116}
              />
              <div className="twin-meta">
                <div className="twin-title-row">
                  <h3>{activeMatch.pet.name}</h3>
                  <span
                    className={`risk-badge risk-${activeMatch.longStayRisk.riskTier}`}
                  >
                    {Math.round(activeMatch.longStayRisk.probabilityOver100Days * 100)}%
                    &nbsp;long-stay risk
                  </span>
                </div>
                <p className="muted small">
                  {activeMatch.pet.breed} · {activeMatch.pet.ageMonths} mo ·{' '}
                  {activeMatch.pet.state}
                </p>
                <p className="twin-story">{activeMatch.pet.story}</p>
                <div className="match-metrics">
                  <span>
                    <Sparkles size={14} />{' '}
                    {Math.round(activeMatch.visualSimilarity * 100)}% visual match
                    {activeMatch.urgencyBoost > 0.05 && (
                      <> (+{Math.round(activeMatch.urgencyBoost * 100)}% urgency)</>
                    )}
                  </span>
                  <span>
                    Waiting {activeMatch.pet.daysWaiting} days · Est. RM
                    {activeMatch.longStayRisk.estimatedMonthlyCostRm}/mo
                  </span>
                </div>
              </div>
            </div>

            {activeMatch.longStayRisk.reasons.length > 0 && (
              <div className="risk-reasons">
                <strong>Why {activeMatch.pet.name} needs a boost:</strong>
                <ul>
                  {activeMatch.longStayRisk.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              className="btn-primary"
              onClick={() => onSponsorClick(activeMatch)}
            >
              <Heart size={16} /> Sponsor {activeMatch.pet.name} (from RM 8 / $1.80)
            </button>
          </div>
        )}

        <div className="twin-strip">
          {matches.slice(0, 4).map((m) => (
            <button
              key={m.pet.id}
              type="button"
              className={`twin-mini ${activeMatch?.pet.id === m.pet.id ? 'twin-mini-active' : ''}`}
              onClick={() => onSelectTwin(m.pet.id)}
            >
              <strong>{m.pet.name}</strong>
              <span>{Math.round(m.visualSimilarity * 100)}% match</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
