import { describe, expect, it } from 'vitest';
import { evaluateBotRisk } from './botGuard';

describe('evaluateBotRisk', () => {
  it('marks natural human interaction as verified and sponsor-eligible', () => {
    const result = evaluateBotRisk([
      { timestampMs: 0, choice: 'left', pointerMoved: true },
      { timestampMs: 1450, choice: 'left', pointerMoved: true },
      { timestampMs: 3820, choice: 'right', pointerMoved: true },
      { timestampMs: 5610, choice: 'left', pointerMoved: true },
      { timestampMs: 8100, choice: 'right', pointerMoved: false },
    ]);

    expect(result.verdict).toBe('verified_human');
    expect(result.sponsorEligible).toBe(true);
    expect(result.trustScore).toBeGreaterThanOrEqual(0.65);
  });

  it('flags scripted fast constant-interval clicking as a bot', () => {
    const result = evaluateBotRisk([
      { timestampMs: 0, choice: 'left', pointerMoved: false },
      { timestampMs: 120, choice: 'right', pointerMoved: false },
      { timestampMs: 240, choice: 'left', pointerMoved: false },
      { timestampMs: 360, choice: 'right', pointerMoved: false },
      { timestampMs: 480, choice: 'left', pointerMoved: false },
      { timestampMs: 600, choice: 'right', pointerMoved: false },
    ]);

    expect(result.verdict).toBe('flagged_bot');
    expect(result.sponsorEligible).toBe(false);
    expect(result.trustScore).toBeLessThan(0.4);
  });
});
