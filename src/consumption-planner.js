import { medicineCycleSeconds } from './medical-dosing.js';
import { reagentEffects } from './medical-reagent-info.js';

const oralAbsorptionSeconds = 10;
const normalName = (value) => String(value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
const needsStatus = {
  hunger: (value) => value < 50 ? 'Starving' : value < 250 ? 'Hungry' : value < 350 ? 'Peckish' : 'Sated',
  hydration: (value) => value < 50 ? 'Dehydrated' : value < 150 ? 'Parched' : value < 300 ? 'Thirsty' : 'Hydrated',
};

export function recipeConsumptionOptions(outputs) {
  return outputs.map((output) => {
    const isPillBottle = Boolean(output.children?.length);
    return {
      key: `recipe:${output.id}`,
      label: `Saved · ${output.folder} · ${output.name}${isPillBottle ? ' · one pill' : ''}`,
      kind: 'recipe',
      name: isPillBottle ? `${output.recipe.name} pill` : output.name,
      mixture: output.recipe.mixture,
      quantity: isPillBottle ? output.children.length : output.quantity || 1,
      unit: isPillBottle || output.recipe.form === 'pill' ? 'pill' : output.container || 'container',
      route: ['syringe', 'autoinjector'].includes(output.container) ? 'injection' : 'oral',
      contents: Object.entries(output.recipe.mixture).map(([name, amount]) => `${(amount / 100).toLocaleString('en-US')} U ${name}`),
    };
  });
}

export function foodConsumptionOptions(foods) {
  return foods.map((food) => ({
    key: `food:${food.id}`,
    label: `${food.kind} · ${food.name}`,
    kind: 'food',
    name: food.name,
    payloads: food.payloads || [],
    contents: food.contents || [],
    benefits: food.benefits || [],
    downsides: food.downsides || [],
    duration: (food.duration || 0) * 60,
    route: 'oral',
    quantity: 20,
    unit: food.kind === 'Drink' ? 'drink' : 'serving',
  }));
}

export function gameConsumptionOptions(items, foods = []) {
  const foodIds = new Set(foods.map(({ id }) => id));
  return items.filter(({ id }) => !foodIds.has(id)).map((item) => {
    const contents = item.contents || [];
    const reagentNames = contents.map((content) => content.split(' · ')[0]);
    const name = /^pill$/i.test(item.name) && reagentNames.length
      ? `${reagentNames.join(' + ')} pill`
      : item.name;
    return {
      key: `game:${item.id}`,
      label: `Game item · ${name} (${contents.join(', ')}) · ${item.source}`,
      kind: 'stock',
      name,
      payloads: item.payloads || [],
      contents,
      route: item.route || 'oral',
      quantity: item.quantity || 20,
      unit: item.route === 'injection' ? 'dose' : 'item',
    };
  });
}

/** Build an estimated active-effect timeline using the game's two-second reagent cycles. */
export function buildConsumptionTimeline(events, availableItems, reagentCatalog, needsRules = {}, planDurationSeconds = 0) {
  const itemByKey = new Map(availableItems.map((item) => [item.key, item]));
  const reagentById = new Map(reagentCatalog.map((entry) => [entry.id, entry]));
  const reagentByName = new Map(reagentCatalog.map((entry) => [normalName(entry.name), entry]));
  const doses = new Map();
  const mealEffects = [];
  const swallowed = [];

  for (const event of events) {
    const time = Math.max(0, Number(event.minutes) || 0) * 60;
    for (const dose of event.doses) {
      const item = itemByKey.get(dose.itemKey);
      if (!item) continue;
      const count = Math.max(1, Math.floor(Number(dose.count) || 1));
      const route = item.kind === 'food' ? 'oral' : dose.route || item.route || 'oral';
      const entries = item.mixture
        ? Object.entries(item.mixture).map(([name, amount]) => [reagentByName.get(normalName(name)), Number(amount) * count])
        : (item.payloads || []).map(({ id, amount }) => [reagentById.get(id), Number(amount) * count]);

      for (const [reagent, amount] of entries) {
        if (!reagent || !Number.isFinite(amount) || amount <= 0 || !Object.keys(reagent.properties || {}).length) continue;
        const entry = doses.get(reagent.id) || { reagent, admissions: [] };
        entry.admissions.push({ time, amount, route });
        doses.set(reagent.id, entry);
      }
      if (route === 'oral') swallowed.push(time);
      if (item.kind === 'food' && item.duration > 0) {
        const start = time + (item.duration > 0 ? oralAbsorptionSeconds : 0);
        for (const text of item.benefits) mealEffects.push({ id: `${dose.id}-good-${mealEffects.length}`, name: item.name, text, tone: 'good', start, end: start + item.duration });
        for (const text of item.downsides) mealEffects.push({ id: `${dose.id}-bad-${mealEffects.length}`, name: item.name, text, tone: 'bad', start, end: start + item.duration });
      }
    }
  }

  // A swallow restarts the shared ten-second stomach timer for the whole staged batch.
  const swallows = [...new Set(swallowed)].sort((a, b) => a - b);
  const absorptionTimes = new Map();
  for (let index = 0; index < swallows.length;) {
    const batch = [swallows[index++]];
    let due = batch[0] + oralAbsorptionSeconds;
    while (index < swallows.length && swallows[index] <= due) {
      batch.push(swallows[index++]);
      due = batch.at(-1) + oralAbsorptionSeconds;
    }
    for (const time of batch) absorptionTimes.set(time, due);
  }

  const tracks = [];
  for (const { reagent, admissions } of doses.values()) {
    const rate = Number(reagent.metabolism);
    if (!(rate > 0)) continue;
    const activeEffects = reagentEffects(reagent);
    const description = [...activeEffects.good, ...activeEffects.bad].join(' ')
      || Object.keys(reagent.properties || {}).map((property) => property.replace(/([a-z])([A-Z])/g, '$1 $2')).join(' · ');
    const points = admissions.map(({ time, amount, route }) => ({
      time: route === 'oral' ? absorptionTimes.get(time) ?? time + oralAbsorptionSeconds : time,
      amount,
    })).map(({ time, amount }) => ({ cycle: Math.ceil(time / medicineCycleSeconds), amount }))
      .sort((a, b) => a.cycle - b.cycle);
    const grouped = points.reduce((result, point) => {
      const last = result.at(-1);
      if (last?.cycle === point.cycle) last.amount += point.amount;
      else result.push({ ...point });
      return result;
    }, []);
    let total = 0;
    let currentCycle = grouped[0].cycle;
    let start = null;
    const segments = [];

    for (const point of grouped) {
      const gap = point.cycle - currentCycle;
      if (gap > 0 && total > 0) {
        const activeCycles = Math.min(gap, Math.ceil(total / rate));
        total = Math.max(0, total - activeCycles * rate);
        if (activeCycles < gap) {
          segments.push({ start, end: (currentCycle + activeCycles) * medicineCycleSeconds });
          start = null;
        }
      }
      currentCycle = point.cycle;
      total += point.amount;
      if (start === null && total > 0) start = currentCycle * medicineCycleSeconds;
    }
    if (start !== null && total > 0) {
      segments.push({ start, end: (currentCycle + Math.ceil(total / rate)) * medicineCycleSeconds });
    }
    if (!segments.length) continue;
    tracks.push({
      id: reagent.id,
      name: reagent.name,
      description,
      tone: activeEffects.bad.length ? 'bad' : 'good',
      segments,
    });
  }

  tracks.push(...mealEffects.map((effect) => ({
    ...effect,
    description: effect.text,
    kind: 'meal',
    segments: [{ start: effect.start, end: effect.end }],
  })));
  tracks.sort((a, b) => a.segments[0].start - b.segments[0].start || a.name.localeCompare(b.name));
  const latestEvent = Math.max(0, ...events.map(({ minutes }) => (Number(minutes) || 0) * 60));
  const duration = Number(planDurationSeconds) > 0 ? Number(planDurationSeconds)
    : Math.max(60, ...tracks.flatMap(({ segments }) => segments.map(({ end }) => end)), latestEvent + 60);
  const hungerGain = (reagent) => Math.floor(Number(reagent.properties?.Nutritious || 0) / 2)
    * Number(needsRules.nutritionPerPotency || 0) / 100;
  const hydrationGain = (reagent) => Math.floor(Number(reagent.properties?.Hydrating || 0) / 2)
    * Number(needsRules.hydrationPerPotency || 0) / 100;
  const needs = [
    { key: 'hunger', label: 'Hunger', gain: hungerGain, decay: Number(needsRules.hungerDecay || 0), start: Number(needsRules.startHunger || 0), max: Number(needsRules.hungerMax || 550) },
    { key: 'hydration', label: 'Hydration', gain: hydrationGain, decay: Number(needsRules.hydrationDecay || 0), start: Number(needsRules.startHydration || 0), max: Number(needsRules.hydrationMax || 600) },
  ].map((need) => {
    let value = need.start;
    const points = [{ time: 0, value }];
    const transitions = [];
    let state = needsStatus[need.key](value);
    const baseline = need.key === 'hunger' ? 'Sated' : 'Hydrated';
    if (state !== baseline) transitions.push({ time: 0, value, state, from: baseline });
    for (let time = medicineCycleSeconds; time <= duration; time += medicineCycleSeconds) {
      value -= need.decay;
      for (const track of tracks) {
        const reagent = reagentById.get(track.id);
        if (!reagent || !need.gain(reagent)) continue;
        if (track.segments.some(({ start, end }) => time > start && time <= end)) value += need.gain(reagent);
      }
      value = Math.max(0, Math.min(need.max, value));
      const nextState = needsStatus[need.key](value);
      if (nextState !== state) transitions.push({ time, value, state: nextState, from: state });
      state = nextState;
      points.push({ time, value });
    }
    const stride = Math.max(1, Math.ceil(points.length / 160));
    const sampled = points.filter((_, index) => index % stride === 0);
    if (sampled.at(-1) !== points.at(-1)) sampled.push(points.at(-1));
    return { key: need.key, label: need.label, current: Math.round(value), max: need.max, points: sampled, transitions };
  });
  return { tracks, duration, oralAbsorptionSeconds, cycleSeconds: medicineCycleSeconds, needs };
}

export function timelineTicks(duration) {
  const interval = duration <= 5 * 60 ? 60 : duration <= 20 * 60 ? 5 * 60 : duration <= 60 * 60 ? 10 * 60 : 30 * 60;
  const ticks = [];
  for (let time = 0; time <= duration; time += interval) ticks.push(time);
  if (ticks.at(-1) !== duration) ticks.push(duration);
  return ticks;
}

export function formatPlanTime(seconds) {
  const value = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(value / 60);
  const remainder = value % 60;
  return minutes ? `${minutes}m${remainder ? ` ${remainder}s` : ''}` : `${remainder}s`;
}
