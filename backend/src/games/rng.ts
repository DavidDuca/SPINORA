import crypto from 'crypto';

/** All game randomness comes from the OS CSPRNG. Nothing here reads player identity, balance or history. */
export const randInt = (maxExclusive: number): number => crypto.randomInt(maxExclusive);

/** Unbiased Fisher-Yates shuffle (returns a new array). */
export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
