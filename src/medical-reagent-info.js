import { medicineCycleSeconds, medicineHealing } from './medical-dosing.js';

const effectDescriptions = {
  Neogenetic: { healingTrack: 'brute' },
  Anticorrosive: { healingTrack: 'burn' },
  Antitoxic: { healingTrack: 'toxin' },
  Oxygenating: { healingTrack: 'oxygen' },
  Cardiostabilizing: { good: 'Reduces pain and protects against oxygen damage caused by pain.' },
  Painkilling: { good: 'Reduces pain.' },
  Organstabilize: { good: 'Suppresses complications from organ damage while active.' },
  Antihallucinogenic: { good: 'Reduces hallucinations.' },
  Thermostabilizing: { good: 'Treats frostbite while the affected limb is warm.' },
  Neuropeutic: { healingTrack: 'brain' },
  Oculopeutic: { healingTrack: 'eyes' },
  Hemostatic: { good: 'Prevents blood loss from external bleeding while active (0 blood lost from those wounds).' },
  Veinmending: { good: 'Does not replace lost blood. A new internal bleed starts at 1.00 rate units per limb; repeat applications add 0.50. Coagulex removes 2.68 per limb every 2 seconds, so a fresh single bleed clears in one cycle. The stored rate caps at 655.35 per limb.' },
  Bonemending: { good: 'Heals fractures; splinting improves its rate.' },
  Antiradiation: { good: 'Reduces new radiation damage.' },
  Focusing: { good: 'Breaks down alcoholic reagents and reduces intoxication.' },
  Stimulant: { good: 'Increases movement speed while active.' },
  Dissociative: { good: 'Reduces suppression from incoming fire.' },
  Narcotic: { bad: 'Can impair accuracy, movement, vision, hearing, and speech as the combined narcotic level rises.' },
  Toxic: { bad: 'Causes toxin damage.' },
  Corrosive: { bad: 'Causes burn damage.' },
  Hypoxemic: { bad: 'Causes oxygen damage.' },
  Alcoholic: { bad: 'Causes intoxication, which impairs movement and other actions.' },
  Nutritious: { good: 'Provides nutrition.' },
  Hydrating: { good: 'Provides hydration.' },
  Warming: { good: 'Raises body warmth while active.' },
};
const healingTrackNames = { brute: 'brute', burn: 'burn', toxin: 'toxin', oxygen: 'oxygen', brain: 'brain', eyes: 'eye' };
const damageHealingProperties = new Set(['Neogenetic', 'Anticorrosive', 'Antitoxic', 'Oxygenating', 'Neuropeutic', 'Oculopeutic']);

const legitimateUseProperties = new Set([
  'Neogenetic', 'Anticorrosive', 'Antitoxic', 'Oxygenating', 'Cardiostabilizing', 'Painkilling',
  'Organstabilize', 'Antihallucinogenic', 'Thermostabilizing', 'Neuropeutic', 'Oculopeutic',
  'Hemostatic', 'Bonemending', 'Veinmending', 'Antiradiation', 'Focusing', 'Dissociative',
]);

export function reagentEffects(reagent) {
  const good = [];
  const bad = [];
  const specialConditions = [];
  const cryometabolizing = reagent.properties?.Cryometabolizing || 0;
  if (cryometabolizing) specialConditions.push('Works only while the patient is inside a powered, operating cryo cell. The cell boosts its healing effects.');
  for (const [property, centiLevel] of Object.entries(reagent.properties || {})) {
    if (!centiLevel) continue;
    if (property === 'Cryometabolizing') continue;
    if (property === 'Sedative') {
      bad.push(`Can knock the patient out at ${((centiLevel / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }))} U in the bloodstream.`);
      continue;
    }
    if (!effectDescriptions[property]) continue;
    const { good: positive, bad: negative, healingTrack } = effectDescriptions[property];
    const skipGeneric = (reagent.name === 'Ketamine' && ['Dissociative', 'Stimulant'].includes(property))
      || (['Coffee', 'Cafe Latte', 'Soy Latte', 'Iced Coffee'].includes(reagent.name) && ['Stimulant', 'Warming'].includes(property));
    if (healingTrack && damageHealingProperties.has(property)) {
      const effectiveLevel = centiLevel + Math.floor(cryometabolizing / 2);
      const healedCentiPerCycle = medicineHealing({ [property]: effectiveLevel })[healingTrack];
      const rate = healedCentiPerCycle === Infinity
        ? `Clears current oxygen damage once per ${medicineCycleSeconds}-second metabolism cycle.`
        : `Heals ${healingTrackNames[healingTrack]} damage at ${(healedCentiPerCycle / 100 / medicineCycleSeconds).toLocaleString('en-US', { maximumFractionDigits: 2 })} points per second.`;
      if (!good.includes(rate)) good.push(rate);
    } else if (positive && !skipGeneric && !good.includes(positive)) good.push(positive);
    if (negative && !(reagent.name === 'Ketamine' && property === 'Narcotic') && !bad.includes(negative)) bad.push(negative);
  }
  if (reagent.name === 'Ketamine') {
    good.unshift('Cuts incoming suppression by 80% when used alone.');
    good.push('Increases movement speed by 12% while active.');
  }
  if (reagent.name === 'Coffee' || reagent.name === 'Cafe Latte' || reagent.name === 'Soy Latte') {
    good.unshift('Coffee stimulant effect increases movement speed by 6%; warmth raises body warmth by 12°C.');
  }
  if (reagent.name === 'Iced Coffee') good.unshift('Coffee stimulant effect increases movement speed by 6%.');
  if (reagent.name === 'Ketamine' && reagent.properties.Narcotic) {
    const factor = reagent.properties.Narcotic / 100;
    const amountAt = (effectiveCenti) => `${(effectiveCenti / factor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} U`;
    bad.push(`Its narcotic effect is additive with other narcotics: woozy at about ${amountAt(500)}, doped at about ${amountAt(1010)}, and narcotic overdose above ${amountAt(2000)} when ketamine is the only narcotic.`);
    bad.push('Doped narcotic levels reduce movement to 85% and accuracy to 85%; narcotic overdose reduces movement to 70% and accuracy to 60%, with stronger vision, hearing, and speech effects.');
    bad.push('After five consecutive narcotic-overdose cycles, an upright patient has a 15% chance per cycle to pass out.');
  }
  return {
    good,
    bad,
    specialConditions,
    medicinal: reagent.medical || Object.keys(reagent.properties || {}).some((property) => legitimateUseProperties.has(property)),
  };
}

export function overdoseEffects(reagent) {
  if (reagent.cannotOverdose || !reagent.overdose) return { overdose: 'No overdose effects.', critical: '', targetsTorso: false };
  const properties = Object.entries(reagent.properties || {}).filter(([property, level]) =>
    level / 2 > 0 && overdoseEffectText[property]);
  const overdose = properties.map(([property, level]) => overdoseEffectText[property](Math.floor(level / 2), false));
  const critical = properties.map(([property, level]) => overdoseEffectText[property](Math.floor(level / 2), true))
    .filter(Boolean);
  return {
    overdose: overdose.length ? `Each metabolism cycle: ${joinList(overdose)}.` : 'The game flags an overdose, but this reagent has no overdose-specific harmful effect.',
    critical: reagent.critical
      ? (critical.length ? `Each metabolism cycle: ${joinList(critical)}.` : 'No additional critical-overdose effect is defined.')
      : '',
    targetsTorso: overdose.some((effect) => effect.includes('to the torso')) || critical.some((effect) => effect.includes('to the torso')),
  };
}

const damage = (centi) => `${(centi / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const injury = (track, centi) => ['brute', 'burn'].includes(track)
  ? `${damage(centi)} ${track} damage to the torso first`
  : `${damage(centi)} ${track} damage on the shared body-wide ${track} track`;
const organ = (name, points) => `${points} ${name} organ damage`;
const overdoseEffectText = {
  Neogenetic: (p, critical) => critical
    ? `${injury('burn', 5 * p)} and ${injury('toxin', 2 * p)}`
    : injury('burn', p),
  Anticorrosive: (p, critical) => critical
    ? `${injury('brute', 5 * p)} and ${injury('toxin', 5 * p)}`
    : `${injury('brute', p)} and ${injury('toxin', p)}`,
  Antitoxic: (p, critical) => critical ? '' : organ('eye', Math.max(1, Math.floor(p / 100))),
  Oxygenating: (p, critical) => critical
    ? `${injury('brute', p)} and ${injury('toxin', 2 * p)}`
    : injury('toxin', Math.floor(p / 2)),
  Cardiostabilizing: (p, critical) => critical ? organ('heart', 1) : '60 stun points added toward the 100-point knockout threshold',
  Painkilling: (p, critical) => critical
    ? `${organ('liver', Math.max(1, Math.floor(6 * p / 100)))}, ${organ('brain', Math.max(1, Math.floor(2 * p / 100)))}, and ${injury('oxygen', 300)}`
    : injury('toxin', 2 * p),
  Antihallucinogenic: (p, critical) => critical
    ? `${injury('brute', p)}, ${injury('burn', p)}, and ${injury('toxin', 3 * p)}`
    : injury('toxin', p),
  Neuropeutic: (p, critical) => critical
    ? `${organ('brain', Math.max(1, Math.floor(3 * p / 100)))} and ${damage(3 * p)} stun points`
    : injury('toxin', p),
  Oculopeutic: (p, critical) => critical
    ? `${injury('brute', p)}, ${injury('burn', p)}, ${injury('toxin', 3 * p)}, and ${organ('brain', Math.max(1, Math.floor(p / 100)))}`
    : injury('toxin', p),
  Organstabilize: (p, critical) => critical
    ? `${injury('brute', 3 * p)}, ${injury('burn', 3 * p)}, and ${injury('toxin', 3 * p)}`
    : injury('brute', p),
  Hemostatic: (p, critical) => critical
    ? `${injury('brute', 9 * p)}, ${injury('burn', 9 * p)}, and ${injury('toxin', 9 * p)}`
    : injury('brute', p),
  Bonemending: (p, critical) => critical ? injury('brute', 5 * p) : injury('brute', 2 * p),
  Toxic: (p, critical) => injury('toxin', (critical ? 5 : 2) * p),
  Corrosive: (p, critical) => injury('burn', (critical ? 5 : 2) * p),
  Hypoxemic: (p, critical) => critical
    ? `${injury('brute', 5 * p)} and ${injury('toxin', 2 * p)}`
    : `${injury('brute', p)}, ${injury('toxin', p)}, and ${injury('oxygen', 5 * p)}`,
  Focusing: (p, critical) => critical ? '' : injury('toxin', p),
};

function joinList(items) {
  if (items.length < 2) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
