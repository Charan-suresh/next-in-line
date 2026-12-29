import { describe, expect, it } from 'vitest';
import { SHELTER_PETS } from '../data/shelterPets';
import {
  BOUNTY_BACKTEST,
  BOUNTY_THRESHOLD,
  bountyEconomics,
  bountyForPet,
  evaluateBountyClaim,
} from './bounty';

describe('bountyForPet', () => {
  it('targets long-waiting and high-risk pets with care-credit bounties', () => {
    const shadow = SHELTER_PETS.find((p) => p.id === 'my-dog-003')!;
    const kopi = SHELTER_PETS.find((p) => p.id === 'my-dog-001')!;
    const nori = SHELTER_PETS.find((p) => p.id === 'my-cat-006')!;

    const shadowBounty = bountyForPet(shadow);
    const kopiBounty = bountyForPet(kopi);
    const noriBounty = bountyForPet(nori);

    expect(shadowBounty.eligible).toBe(true);
    expect(shadowBounty.bountyRm).toBe(90);
    expect(shadowBounty.brand?.name).toBe('PawsVet Clinic');
    expect(shadowBounty.voucherCode).toMatch(/^PV-/);

    expect(kopiBounty.eligible).toBe(true);
    expect(kopiBounty.bountyRm).toBe(80);
    expect(kopiBounty.brand?.name).toBe('KibbleCare MY');
    expect(kopiBounty.voucherCode).toMatch(/^KC-/);

    expect(noriBounty.eligible).toBe(true);
    expect(noriBounty.brand?.name).toBe('PawsVet Clinic');
  });

  it('keeps young, low-risk, fast-moving pets out of the scarce bounty tier', () => {
    const youngCat = {
      ...SHELTER_PETS.find((p) => p.id === 'my-cat-004')!,
      ageMonths: 3,
      daysWaiting: 12,
      vaccinated: true,
      dewormed: true,
      sterilized: true,
      photoCount: 8,
      look: undefined,
    };
    const res = bountyForPet(youngCat);
    expect(res.waitRisk).toBeLessThan(BOUNTY_THRESHOLD);
    expect(res.eligible).toBe(false);
    expect(res.bountyRm).toBe(0);
    expect(res.brand).toBeNull();
  });

  it('cannot be gamed by degrading listing quality (Goodhart check)', () => {
    const goodListing = {
      ...SHELTER_PETS.find((p) => p.id === 'my-cat-004')!,
      ageMonths: 3,
      daysWaiting: 12,
      vaccinated: true,
      dewormed: true,
      sterilized: true,
      photoCount: 8,
      adoptionFeeRm: 0,
      story: 'Detailed, warm story about a vaccinated young cat who loves playing with children and naps in the sun.',
    };
    const degradedListing = {
      ...goodListing,
      photoCount: 1,
      adoptionFeeRm: 150,
      story: 'cat',
    };
    const zeroPhotoListing = {
      ...SHELTER_PETS.find((p) => p.id === 'my-dog-003')!,
      photoCount: 0,
    };

    const a = bountyForPet(goodListing);
    const b = bountyForPet(degradedListing);
    expect(b.waitRisk).toBe(a.waitRisk);
    expect(b.eligible).toBe(false);
    expect(bountyForPet(zeroPhotoListing).eligible).toBe(false);
  });

  it('loads real non-gameable backtest metrics and coverage bounds from bountyResults.json', () => {
    expect(BOUNTY_BACKTEST.rows).toBe(14993);
    expect(BOUNTY_BACKTEST.nonGameableFeaturesOnly).toBe(true);
    expect(BOUNTY_BACKTEST.policies.waitModel.liftVsRandom).toBeGreaterThan(1.9);
    expect(BOUNTY_BACKTEST.policies.waitModel.smallRescuerShare).toBeGreaterThan(0.6);
    expect(BOUNTY_BACKTEST.coverageBounds.floor).toBeGreaterThan(0.1);
    expect(BOUNTY_BACKTEST.coverageBounds.ceiling).toBeLessThan(0.4);
  });
});

describe('evaluateBountyClaim', () => {
  it('releases the care credit when adopter voucher redemption and all checks pass', () => {
    const verdict = evaluateBountyClaim({
      bountyRm: 80,
      adopterVoucherScanned: true,
      alreadyClaimed: false,
      listingAgeDays: 148,
      rescuerClaimsLast7Days: 0,
      claimSeconds: 18,
      pointerMoved: true,
    });
    expect(verdict.status).toBe('released');
    expect(verdict.payoutRm).toBe(80);
    expect(verdict.checks.every((c) => c.passed)).toBe(true);
  });

  it('holds credit when the rescuer clicks adopted without adopter voucher proof', () => {
    const verdict = evaluateBountyClaim({
      bountyRm: 80,
      adopterVoucherScanned: false,
      alreadyClaimed: false,
      listingAgeDays: 60,
      rescuerClaimsLast7Days: 0,
      claimSeconds: 12,
      pointerMoved: true,
    });
    expect(verdict.status).toBe('held');
    expect(verdict.payoutRm).toBe(0);
  });

  it('blocks spoofed rapid-listing and scripted claims', () => {
    const verdict = evaluateBountyClaim({
      bountyRm: 90,
      adopterVoucherScanned: true,
      alreadyClaimed: false,
      listingAgeDays: 1,
      rescuerClaimsLast7Days: 4,
      claimSeconds: 1,
      pointerMoved: false,
    });
    expect(verdict.status).toBe('blocked');
    expect(verdict.payoutRm).toBe(0);
    expect(verdict.riskScore).toBeGreaterThan(0.7);
  });

  it('blocks duplicate claims on the same pet', () => {
    const verdict = evaluateBountyClaim({
      bountyRm: 80,
      adopterVoucherScanned: true,
      alreadyClaimed: true,
      listingAgeDays: 120,
      rescuerClaimsLast7Days: 1,
      claimSeconds: 15,
      pointerMoved: true,
    });
    expect(verdict.status).toBe('blocked');
    expect(verdict.payoutRm).toBe(0);
  });
});

describe('bountyEconomics', () => {
  it('computes platform-wide monthly care-credit volume with zero merchant MDR on bank/credit settlement', () => {
    const out = bountyEconomics({
      monthlyAdoptions: 412,
      bountyCoveragePct: 25,
      voucherClaimRatePct: 45,
      avgBountyRm: 80,
    });
    expect(out.fundedAdoptions).toBe(46);
    expect(out.grossRm).toBe(3680);
    expect(out.transferFeesRm).toBe(0);
    expect(out.reachRm).toBe(3680);
  });
});
