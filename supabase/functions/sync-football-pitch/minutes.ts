// The basic stats endpoint sometimes omits minutes even for goalscorers.
// Preserve an explicit zero; only fall back when the value is absent/invalid.
export function resolvePitchMinutes(basic: unknown, advanced: unknown): number {
  for (const value of [basic, advanced]) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') continue;
    const minutes = Number(value);
    if (Number.isFinite(minutes) && minutes >= 0) return Math.floor(minutes);
  }
  throw new Error('Pitch player minutes unavailable; retaining previously synced stats');
}
