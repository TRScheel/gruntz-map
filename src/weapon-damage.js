export const ticksPerSecond = 20;

export const statNumber = (value) => String(Math.round(value * 100) / 100);

export function damagePerSecond(damage, delayTicks) {
  return damage != null && delayTicks > 0 ? Math.round(damage * ticksPerSecond / delayTicks) : undefined;
}

export function numberRange(values) {
  if (!values?.length) return undefined;
  const low = statNumber(Math.min(...values)), high = statNumber(Math.max(...values));
  return low === high ? low : `${low}–${high}`;
}

export function projectileDamage(damage, multiplier, delayTicks) {
  const scaled = damage.map((value) => value * multiplier);
  const dps = delayTicks > 0 ? numberRange(scaled.map((value) => damagePerSecond(value, delayTicks))) : undefined;
  return { value: numberRange(scaled), dps };
}

export function formatDamage(raw, dps) {
  return raw == null ? '—' : `${raw} (${dps ?? '—'})`;
}

export const damageRateNote = `Melee and ranged damage are shown as Raw (DPS). DPS = raw damage × ${ticksPerSecond} ÷ ticks per swing or shot, rounded to the nearest whole number.`;
export const damageLimitNote = 'Ranged damage is per projectile. DPS excludes reloads. A dash in parentheses means no rate is listed.';
export const attackTimeNote = 'Δt is time per attack.';
