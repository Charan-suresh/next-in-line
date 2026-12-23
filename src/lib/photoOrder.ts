interface Read {
  score: number;
  fault: string | null;
}

/** Best first, with spoiled photos behind every sound one. Ties keep their order. */
export function byAppeal<T extends Read>(photos: T[]): T[] {
  return [...photos].sort(
    (a, b) => Number(a.fault !== null) - Number(b.fault !== null) || b.score - a.score,
  );
}

/** How many sound photos are too close to the best one to separate. */
export function tiedForLead(photos: Read[], closeCall: number): number {
  const scores = photos.filter((p) => p.fault === null).map((p) => p.score);
  const best = Math.max(...scores);
  return scores.filter((s) => best - s < closeCall).length;
}
