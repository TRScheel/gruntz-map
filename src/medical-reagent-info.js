import { medicineCycleSeconds, medicineHealing } from './medical-dosing.js';

const effectDescriptions = {
  Neogenetic: { healingTrack: 'brute' },
  Anticorrosive: { healingTrack: 'burn' },
  Antitoxic: { healingTrack: 'toxin' },
  Oxygenating: { healingTrack: 'oxygen' },
  Cardiostabilizing: { good: 'Stops severe or horrible pain from adding oxygen damage, which can slow the decline of someone in critical condition.' },
  Painkilling: {},
  Organstabilize: { good: 'Temporarily prevents complications from damaged organs.' },
  Antihallucinogenic: { good: 'Reduces hallucinations.' },
  Thermostabilizing: { good: 'Treats frostbite while the affected limb is warm.' },
  Neuropeutic: { healingTrack: 'brain' },
  Oculopeutic: { healingTrack: 'eyes' },
  Hemostatic: { good: 'Prevents blood loss from external bleeding while active (0 blood lost from those wounds).' },
  Veinmending: { good: 'Does not replace lost blood. A new internal bleed starts at 1.00 rate units per limb; repeat applications add 0.50. Coagulex removes 2.68 per limb every 2 seconds, so a fresh single bleed clears in one cycle. The stored rate caps at 655.35 per limb.' },
  Bonemending: { good: 'Heals fractures; splinting improves its rate.' },
  Antiradiation: { good: 'Reduces new radiation damage.' },
  Focusing: { good: 'Breaks down alcoholic reagents and reduces intoxication.' },
  Stimulant: {},
  Dissociative: {},
  Narcotic: { bad: 'Can reduce movement and accuracy, distort vision, and muffle hearing as the combined narcotic level rises.' },
  Toxic: { bad: 'Causes toxin damage.' },
  Corrosive: { bad: 'Causes burn damage.' },
  Hypoxemic: { bad: 'Causes oxygen damage.' },
  Alcoholic: { bad: 'Causes intoxication, which impairs movement and other actions.' },
  Nutritious: {},
  Hydrating: {},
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
  const notes = [];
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
    if (property === 'Dissociative') {
      const reduction = Math.min(100, Math.floor(centiLevel / 100));
      good.push(`Reduces incoming suppression by ${reduction}% while active.`);
      notes.push('When multiple dissociative reagents are active, their remaining suppression percentages multiply. For example, two 40% reductions leave 36% of the original suppression (a 64% total reduction).');
    }
    if (property === 'Organstabilize') notes.push('This suppresses recurring effects of damaged lungs, liver, kidneys, and brain, but does not repair them or remove pain. At 10+ brain damage, the brain otherwise has a 10% chance each organ cycle to make you drop both hands; at 30+ it has a separate 10% chance to knock you out for 3 seconds. At 10+ lung damage, there is a 2% chance per cycle to lose 10 U of blood and a 4% chance to take 15 oxygen damage. Damaged liver and kidneys can cause toxin damage.');
    if (negative && !(reagent.name === 'Ketamine' && property === 'Narcotic') && !bad.includes(negative)) bad.push(negative);
    if (property === 'Stimulant') {
      good.push(`Increases movement speed by ${Math.floor(centiLevel / 100)}% while active. If multiple stimulant reagents are active, only the strongest speed bonus applies.`);
    }
    if (property === 'Nutritious' || property === 'Hydrating') {
      const potency = Math.floor(centiLevel / 2);
      const perCycle = potency * 6;
      const points = perCycle / 100;
      good.push(`${property === 'Nutritious' ? 'Restores hunger' : 'Restores hydration'} by ${points.toLocaleString('en-US')} points per active cycle.`);
    }
  }
  if (reagent.name === 'Ketamine') {
    good.unshift('Cuts incoming suppression by 80% when used alone.');
    good.push('Increases movement speed by 12% while active.');
  }
  if (reagent.name === 'Coffee' || reagent.name === 'Cafe Latte' || reagent.name === 'Soy Latte') {
    good.unshift('Coffee stimulant effect increases movement speed by 6%; warmth raises body warmth by 12°C.');
  }
  if (reagent.name === 'Iced Coffee') good.unshift('Coffee stimulant effect increases movement speed by 6%.');
  const painStrength = Math.max(
    (reagent.properties?.Painkilling || 0) * 20,
    (reagent.properties?.Cardiostabilizing || 0) * 10,
  ) / 100;
  if (reagent.properties?.Painkilling || reagent.properties?.Cardiostabilizing) {
    good.push(painStrength >= 250
      ? 'Suppresses pain completely while active.'
      : `Reduces pain (strength ${painStrength.toLocaleString('en-US')} points).`);
    notes.push('The game uses the strongest active pain medicine; strengths do not add together. Pain reduction is scaled by the current pain: it subtracts max(0, strength − 25% of current pain). So at 200 pain, strength 80 removes only 30 and leaves 170; at 30 pain, that same strength removes all 30.');
  }
  if (reagent.properties?.Cardiostabilizing) notes.push('The game describes this as “holds a critical patient’s heart.” In the code, it prevents the extra 0.2 oxygen damage per 2-second health cycle from Severe pain or 1 point per cycle from Horrible pain. It does not stop the separate 1-point-per-cycle oxygen loss caused by being in critical condition; Oxygenating reagents do that.');
  if (reagent.properties?.Narcotic) {
    const amountAt = (effectiveCenti, strict = false) => {
      const target = effectiveCenti + (strict ? 1 : 0);
      const centiUnits = Math.ceil(target * 100 / reagent.properties.Narcotic);
      return `${(centiUnits / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} U`;
    };
    bad.push(`This reagent adds to the shared narcotic level. If it were the only narcotic: woozy starts at ${amountAt(500)}, doped at ${amountAt(1010)}, and overdose starts at ${amountAt(2000, true)}. Other narcotics add to the same level.`);
    bad.push('At high combined levels, accuracy and movement fall; vision blurs and dims, hearing is muffled, and overdose can cause blackouts.');
    notes.push('Combined narcotic level: accuracy is 90% at woozy, 85% at doped, and 60% at overdose. Doped movement is 85%; overdose movement is 70%. Vision blur is 1/2/3 px at woozy/doped/overdose; sight range is capped at 10 tiles doped and 6 tiles overdosed. Hearing is muffled above 8,000 Hz doped and 4,000 Hz overdosed. After five consecutive metabolism cycles overdosed, a standing, unbuckled patient who is not performing an action has a 15% chance each cycle to pass out; lying down prevents that check.');
  }
  if (reagent.name === 'Epinephrine') {
    good.push('During a defibrillator revival attempt, 1 U already in the bloodstream adds up to 20 healing points each to brute, burn, and toxin damage.');
    notes.push('The standard defibrillator heals up to 12 points per brute, burn, and toxin track; the upgraded one heals up to 35. Epinephrine adds up to 20 to each of those three amounts, reducing the post-shock injury total by as much as 60 more points. A revival requires less than 200 combined brute, burn, toxin, and oxygen damage after treatment; oxygen damage is cleared by the shock. The extra 60 only applies when all three other tracks have at least 20 damage to heal.');
    notes.push('The game consumes the 1 U after the initial revival checks pass but before it checks the remaining injury total, so Epinephrine can be consumed even if the shock still fails. It does not bypass a missing head, blood at or below 122 U, an expired revive window, a burst chest, a broken heart, or a chest surgery blocker.');
  }
  return {
    good,
    bad,
    notes: [...new Set(notes)],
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
