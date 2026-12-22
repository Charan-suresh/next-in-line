import trainedWeights from '../data/trainedWeights.json';
import type { BotCheckResult, InteractionSample } from '../types';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Lightweight client-side behavioral anti-abuse scorer protecting sponsor-matched
 * donation pools from automated click-farms. Designed to mirror an Isolation Forest /
 * logistic anomaly model trained on synthetic bot vs. human telemetry.
 */
export function evaluateBotRisk(samples: InteractionSample[]): BotCheckResult {
  if (samples.length < 3) {
    return {
      trustScore: 0.72,
      verdict: 'review',
      sponsorEligible: true,
      signals: {
        medianIntervalMs: 0,
        intervalCv: 0,
        alternationRate: 0,
        pointerMoveRate: samples.length
          ? samples.filter((s) => s.pointerMoved).length / samples.length
          : 0,
      },
      reasons: ['Need at least 3 picks for full behavioral verification'],
    };
  }

  const intervals: number[] = [];
  let alternations = 0;

  for (let i = 1; i < samples.length; i++) {
    intervals.push(Math.max(1, samples[i].timestampMs - samples[i - 1].timestampMs));
    if (samples[i].choice !== samples[i - 1].choice) {
      alternations++;
    }
  }

  const med = median(intervals);
  const mean = intervals.reduce((acc, v) => acc + v, 0) / intervals.length;
  const variance =
    intervals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / intervals.length;
  const std = Math.sqrt(variance);
  const cv = mean > 0 ? std / mean : 0;
  const alternationRate = alternations / Math.max(1, samples.length - 1);
  const pointerMoveRate =
    samples.filter((s) => s.pointerMoved).length / samples.length;

  // Trained Logistic Regression inference (standardized coefficients from trainedWeights.json)
  const bg = trainedWeights.botGuard;
  const rawVec = [med, cv, alternationRate, pointerMoveRate];
  let logit = bg.intercept;
  bg.features.forEach((featName, i) => {
    const z = (rawVec[i] - bg.scalerMean[i]) / bg.scalerStd[i];
    logit += z * bg.coefficients[featName as keyof typeof bg.coefficients];
  });
  const botProbability = clamp(1 / (1 + Math.exp(-logit)), 0.01, 0.99);
  const trustScore = Number((1 - botProbability).toFixed(2));

  const reasons: string[] = [];
  if (med < 350) {
    reasons.push(`Super-human click speed (median ${Math.round(med)}ms)`);
  } else if (med < 600) {
    reasons.push(`Fast cadence (${Math.round(med)}ms median)`);
  }
  if (cv < 0.14) {
    reasons.push('Unnaturally uniform click timing (scripted rhythm)');
  }
  if (alternationRate > 0.92 && samples.length >= 5) {
    reasons.push('Rigid alternating left/right pattern');
  }
  if (pointerMoveRate < 0.25 && samples.length >= 4) {
    reasons.push('Almost no natural pointer movement detected');
  }

  const verdict: BotCheckResult['verdict'] =
    trustScore >= 0.65
      ? 'verified_human'
      : trustScore >= 0.35
        ? 'review'
        : 'flagged_bot';

  if (reasons.length === 0) {
    reasons.push('Natural reading pace, timing variance, and pointer activity');
  }

  return {
    trustScore,
    verdict,
    sponsorEligible: verdict !== 'flagged_bot',
    signals: {
      medianIntervalMs: Math.round(med),
      intervalCv: Number(cv.toFixed(2)),
      alternationRate: Number(alternationRate.toFixed(2)),
      pointerMoveRate: Number(pointerMoveRate.toFixed(2)),
    },
    reasons,
  };
}
