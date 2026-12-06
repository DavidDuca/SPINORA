/** All money is stored as integer minor units (1 credit = 100 units). Never use floats for balances. */
export const MINOR_PER_CREDIT = 100;
export const toMinor = (credits: number): number => {
  const m = Math.round(credits * MINOR_PER_CREDIT);
  if (!Number.isSafeInteger(m)) throw new Error('Invalid amount');
  return m;
};
export const toCredits = (minor: number): number => minor / MINOR_PER_CREDIT;
