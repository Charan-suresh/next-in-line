import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Heart, House, PawPrint, ShieldAlert, ShieldCheck, Ticket } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { bountyForPet, evaluateBountyClaim, type BountyClaimVerdict } from '../lib/bounty';
import { type AnalyzedPetPhoto, analyzeUploadedFile, petPhoto } from '../lib/imageBrowser';
import { rm } from '../lib/money';
import { type FamilyLink, nextInLine } from '../lib/nextInLine';
import { useGifts, useMonthly } from '../lib/saved';
import { homePath, nextMessage } from '../lib/share';
import type { ShelterPet } from '../types';
import { CarePack } from './CarePack';
import { useLinkedPet } from './PetPage';
import { WhatsApp } from './ShareButton';

interface FamilyPageProps {
  /** One of the example pets, from `/home/<pet id>/`. */
  home?: ShelterPet;
  /** A rescuer's own pets, from `/#home=…`. */
  link?: FamilyLink;
}

const CLAIMED_KEY = 'pawtwin_claimed_bounties_v1';

function readClaimed(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(CLAIMED_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** What a family opens after adopting: claim their brand voucher (releasing care credit) and meet who's next. */
export function FamilyPage({ home, link }: FamilyPageProps) {
  const linked = useLinkedPet(link?.code ?? '');
  const example = useMemo(() => {
    if (home) return nextInLine(home, SHELTER_PETS);
    const pet = SHELTER_PETS.find((p) => p.id === link?.nextId);
    return pet ? { pet, sameRescuer: false } : null;
  }, [home, link]);
  const pet = link?.code ? linked : (example?.pet ?? null);
  const same = link?.code ? true : Boolean(example?.sameRescuer);
  const name = home?.name ?? link?.homeName ?? '';

  const homeBounty = useMemo(() => (home ? bountyForPet(home) : null), [home]);
  const nextBounty = useMemo(() => (pet ? bountyForPet(pet) : null), [pet]);
  const [claimVerdict, setClaimVerdict] = useState<BountyClaimVerdict | null>(null);
  const [claimedIds, setClaimedIds] = useState<string[]>(readClaimed);
  const claimedAlready = Boolean(home && claimedIds.includes(home.id));

  // Measure real live browser timing & pointer/touch activity instead of hardcoding inputs.
  const mountedAt = useRef<number>(Date.now());
  const sawInteraction = useRef<boolean>(false);
  useEffect(() => {
    const mark = () => {
      sawInteraction.current = true;
    };
    window.addEventListener('pointermove', mark, { passive: true });
    window.addEventListener('touchstart', mark, { passive: true });
    window.addEventListener('keydown', mark, { passive: true });
    return () => {
      window.removeEventListener('pointermove', mark);
      window.removeEventListener('touchstart', mark);
      window.removeEventListener('keydown', mark);
    };
  }, []);

  const gifts = useGifts();
  const monthly = useMonthly();
  const [photo, setPhoto] = useState<AnalyzedPetPhoto | null>(() => (home ? petPhoto(home) : null));
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const match = useMemo(() => (pet ? { pet, score: 0 } : null), [pet]);

  useEffect(() => {
    document.title = `${name} is home | Next in Line`;
  }, [name]);

  function claimVoucher() {
    if (!home || !homeBounty?.eligible) return;
    const elapsedSeconds = Math.max(0, Math.round((Date.now() - mountedAt.current) / 1000));
    const verdict = evaluateBountyClaim({
      bountyRm: homeBounty.bountyRm,
      adopterVoucherScanned: true,
      alreadyClaimed: claimedAlready,
      listingAgeDays: home.daysWaiting,
      rescuerClaimsLast7Days: 0,
      claimSeconds: elapsedSeconds,
      pointerMoved: sawInteraction.current,
    });
    setClaimVerdict(verdict);
    if (verdict.status === 'released') {
      const next = [...new Set([...claimedIds, home.id])];
      setClaimedIds(next);
      try {
        window.localStorage.setItem(CLAIMED_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage quota errors */
      }
    }
  }

  function simulateFakeClaim() {
    if (!homeBounty?.eligible) return;
    setClaimVerdict(
      evaluateBountyClaim({
        bountyRm: homeBounty.bountyRm,
        adopterVoucherScanned: true,
        alreadyClaimed: false,
        listingAgeDays: 1,
        rescuerClaimsLast7Days: 4,
        claimSeconds: 1,
        pointerMoved: false,
      }),
    );
  }

  return (
    <>
      <header className="top">
        <a className="wordmark" href="/">
          <PawPrint size={24} aria-hidden="true" /> Next in Line
        </a>
      </header>
      <main>
        {pet === null && (
          <section className="band sky own-missing">
            <h1>This link is incomplete</h1>
            <p>Part of it may have been cut off when it was sent. Ask the rescuer to send it again.</p>
            <a className="btn btn-blue" href="/">Meet other pets</a>
          </section>
        )}
        {pet && match && (
          <>
            <section className="family" aria-labelledby="family-title">
              <h1 id="family-title">
                <span>{name} is home. </span>
                <span>{pet.name} is next.</span>
              </h1>
              <div className="family-face">
                {home ? <img src={home.photoUrl} alt={name} /> : <span><House aria-hidden="true" /></span>}
                <span className="is-waiting"><img src={pet.photoUrl} alt={pet.name} /></span>
              </div>
              <div className="family-home">
                <p className="lead">Thank you for giving {name} a home.</p>
                <p>
                  {same
                    ? `${pet.shelterName} looked after ${name} until you came. ${pet.name} is still there.`
                    : `${pet.name} is with another rescuer, ${pet.shelterName}, and still needs what ${name} has now.`}
                </p>

                {home && homeBounty?.eligible && homeBounty.brand && (
                  <div className="voucher-box">
                    <p className="voucher-kicker">
                      <Ticket size={18} aria-hidden="true" /> {homeBounty.brand.name} ·{' '}
                      {homeBounty.brand.category}
                    </p>
                    <h3>{homeBounty.brand.voucherLabel}</h3>
                    <p>
                      Claiming your free starter voucher confirms {name}’s handover and releases a{' '}
                      <strong>{rm(homeBounty.bountyRm)} Welcome Home Bounty</strong> to{' '}
                      {home.shelterName}. {homeBounty.feeSummary}
                    </p>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-main"
                        onClick={claimVoucher}
                      >
                        <Ticket size={18} aria-hidden="true" />
                        {claimedAlready
                          ? `Try claiming ${homeBounty.voucherCode} again`
                          : `Claim free voucher & release ${rm(homeBounty.bountyRm)}`}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={simulateFakeClaim}
                      >
                        Test blocked scenario (simulated 1-day listing)
                      </button>
                    </div>
                    {claimVerdict && (
                      <div className={`guard-result is-${claimVerdict.status}`} role="status">
                        <p className="guard-head">
                          {claimVerdict.status === 'released' ? (
                            <ShieldCheck size={18} aria-hidden="true" />
                          ) : (
                            <ShieldAlert size={18} aria-hidden="true" />
                          )}
                          <strong>{claimVerdict.summary}</strong>
                        </p>
                        {claimVerdict.status === 'released' && (
                          <p className="voucher-code">
                            <Check size={16} aria-hidden="true" /> Demo voucher code:{' '}
                            <strong>{homeBounty.voucherCode}</strong> (worth{' '}
                            {rm(homeBounty.brand.voucherValueRm)})
                          </p>
                        )}
                      </div>
                    )}
                    <p className="fine">
                      Timing, pointer/touch activity and duplicate checks run live in your browser;
                      adopter voucher redemption and clinic/NGO settlement are simulated.{' '}
                      {homeBounty.brand.name} is an invented example partner.
                    </p>
                  </div>
                )}
              </div>
              <div className="family-next">
                <p className="lead">
                  {pet.daysWaiting > 0
                    ? `${pet.name} has waited ${pet.daysWaiting} ${pet.daysWaiting === 1 ? 'day' : 'days'}.`
                    : `${pet.name} has just started waiting.`}
                </p>
                <p>{pet.story}</p>
                {nextBounty?.eligible && nextBounty.brand && (
                  <p className="bounty-pill">
                    <Ticket size={18} aria-hidden="true" />
                    <span>
                      Carries a <strong>{rm(nextBounty.bountyRm)} {nextBounty.brand.name}</strong>{' '}
                      Welcome Bounty for whoever adopts {pet.name}
                    </span>
                  </p>
                )}
                <div className="actions">
                  <button
                    type="button"
                    className="btn btn-main"
                    onClick={() => document.getElementById('help')?.scrollIntoView()}
                  >
                    <Heart size={18} aria-hidden="true" /> Help {pet.name}
                  </button>
                  {home && <WhatsApp message={nextMessage(name, pet)} path={homePath(home.id)} />}
                </div>
                <p className="fine">
                  {home
                    ? 'Not today? Sending this to a friend helps too. Both pets are examples.'
                    : link?.code
                      ? `Written by ${pet.shelterName}. Next in Line and PetFinder.my have not checked it.`
                      : `${pet.name} is an example pet.`}
                </p>
              </div>
            </section>
            <input
              ref={fileRef}
              id="family-photo"
              type="file"
              accept="image/*"
              aria-label={`A photo of ${name}`}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setError('');
                analyzeUploadedFile(file, 'dog').then((p) => setPhoto({ ...p, label: name }), (err: Error) => setError(err.message));
              }}
            />
            <CarePack
              match={match}
              home={name}
              homePath={home && homePath(home.id)}
              photo={photo}
              photoError={error}
              onAddPhoto={() => fileRef.current?.click()}
              funded={gifts.funded}
              onPaid={gifts.give}
              monthly={monthly}
              code={link?.code}
            />
          </>
        )}
      </main>
    </>
  );
}
