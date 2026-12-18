import { medicineCycleSeconds } from './medical-dosing.js';
import { reagentEffects } from './medical-reagent-info.js';

const oralAbsorptionSeconds = 10;
const normalName = (value) => String(value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
const needsStatus = {
  hunger: (value) => value < 50 ? 'Starving' : value < 250 ? 'Hungry' : value < 350 ? 'Peckish' : 'Sated',
  hydration: (value) => value < 50 ? 'Dehydrated' : value < 150 ? 'Parched' : value < 300 ? 'Thirsty' : 'Hydrated',
};

export function recipeConsumptionOptions(outputs, sourceableNames) {
  return outputs.filter((output) => !sourceableNames || Object.keys(output.recipe?.mixture || {})
    .every((name) => sourceableNames.has(name))).map((output) => {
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
  return foods.filter((food) => food.sourceable !== false).map((food) => ({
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
  return items.filter(({ id, source }) => !foodIds.has(id) && Boolean(source)).map((item) => {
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

function itemReagentAmounts(item, count, reagentByName) {
  if (item.mixture) {
    return Object.entries(item.mixture).map(([name, amount]) => ({
      reagent: reagentByName.get(normalName(name)),
      amount: Number(amount) * count,
    }));
  }
  return (item.payloads || []).map(({ id, amount }) => ({ reagentId: id, reagent: null, amount: Number(amount) * count }));
}

function contentsList(mix, reagentById) {
  return [...mix.entries()].filter(([, amount]) => amount > 0)
    .map(([id, amount]) => ({ id, name: reagentById.get(id)?.name || id.split('.').at(-1), amount: amount / 100 }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Track the body's shared stomach and bloodstream reagent capacities over a planned schedule. */
export function buildChemicalBalance(events, availableItems, reagentCatalog, initialBlood = [], initialStomach = [], rules = {}) {
  const capacity = Math.max(0, Number(rules.bloodCapacity) || 600);
  const stomachCapacity = Math.max(0, Number(rules.stomachCapacity) || capacity);
  const absorbSeconds = Math.max(0, Number(rules.stomachAbsorbSeconds) || 10);
  const reagentById = new Map(reagentCatalog.map((entry) => [entry.id, entry]));
  const reagentByName = new Map(reagentCatalog.map((entry) => [normalName(entry.name), entry]));
  const itemByKey = new Map(availableItems.map((item) => [item.key, item]));
  const duration = Math.max(0, Math.ceil(Number(rules.durationSeconds) || 0));
  const startingAbsorptionSeconds = Math.min(600, Math.max(0, Number(rules.startingAbsorptionSeconds ?? absorbSeconds)));
  const blood = new Map();
  const stomach = new Map();
  const ids = new Set();
  const scheduledEvents = events.map((event) => ({
    ...event,
    time: Math.min(duration, Math.max(0, Math.round((Number(event.minutes) || 0) * 60))),
  })).sort((a, b) => a.time - b.time || a.id - b.id);
  const eventAt = new Map();
  for (const event of scheduledEvents) {
    if (!eventAt.has(event.time)) eventAt.set(event.time, []);
    eventAt.get(event.time).push(event);
    for (const dose of event.doses || []) {
      const item = itemByKey.get(dose.itemKey);
      if (!item) continue;
      for (const entry of itemReagentAmounts(item, Math.max(1, Number(dose.count) || 1), reagentByName)) {
        const id = entry.reagent?.id || entry.reagentId;
        if (id) ids.add(id);
      }
    }
  }
  const addStarting = (target, list, limit) => {
    for (const entry of list) {
      const reagent = reagentById.get(entry.reagentId);
      const amount = Math.max(0, Math.round((Number(entry.amount) || 0) * 100));
      if (!reagent || amount <= 0) continue;
      const id = reagent.id;
      ids.add(id);
      const currentTotal = [...target.values()].reduce((sum, value) => sum + value, 0);
      const accepted = Math.min(amount, Math.max(0, Math.round(limit * 100) - currentTotal));
      if (accepted) target.set(id, (target.get(id) || 0) + accepted);
    }
  };
  addStarting(blood, initialBlood, capacity);
  addStarting(stomach, initialStomach, stomachCapacity);
  const initialStomachDue = stomach.size ? startingAbsorptionSeconds : null;
  let stomachDue = initialStomachDue;
  const snapshots = [];
  const bloodPoints = [];
  const stomachPoints = [];
  const stomachTimerPoints = [];
  const overdoseEvents = [];
  const levels = new Map([...ids].map((id) => [id, { blood: [], stomach: [] }]));
  const volume = (mix) => [...mix.values()].reduce((sum, value) => sum + value, 0);
  const overdoseStates = new Map();
  const thresholdStates = (id, centiAmount) => {
    const reagent = reagentById.get(id);
    const overdose = Number(reagent?.overdose) || 0;
    const critical = Number(reagent?.critical) || 0;
    const active = Boolean(reagent && !reagent.cannotOverdose && overdose > 0 && centiAmount > overdose);
    return { overdose: active, critical: active && critical > 0 && centiAmount > critical };
  };
  const recordOverdoseTransitions = (time) => {
    for (const id of ids) {
      const reagent = reagentById.get(id);
      if (!reagent || reagent.cannotOverdose || !(Number(reagent.overdose) > 0)) continue;
      const current = thresholdStates(id, blood.get(id) || 0);
      const previous = overdoseStates.get(id) || { overdose: false, critical: false };
      for (const threshold of ['overdose', 'critical']) {
        if (current[threshold] === previous[threshold]) continue;
        const limit = threshold === 'critical' ? Number(reagent.critical) || 0 : Number(reagent.overdose);
        overdoseEvents.push({
          time, id, name: reagent.name, threshold,
          label: `${threshold === 'critical' ? 'Critical overdose' : 'Overdose'} ${current[threshold] ? 'starts' : 'clears'}`,
          active: current[threshold], amount: (blood.get(id) || 0) / 100, limit: limit / 100,
        });
      }
      overdoseStates.set(id, current);
    }
  };
  recordOverdoseTransitions(0);
  const snapshot = (time, kind, eventId = null, details = {}) => snapshots.push({
    time, kind, eventId,
    bloodTotal: volume(blood) / 100,
    bloodRoom: Math.max(0, capacity - volume(blood) / 100),
    bloodContents: contentsList(blood, reagentById),
    stomachTotal: volume(stomach) / 100,
    stomachRoom: Math.max(0, stomachCapacity - volume(stomach) / 100),
    stomachContents: contentsList(stomach, reagentById),
    ...details,
  });
  const addMix = (target, entries, limit, isBlood = false) => {
    let acceptedTotal = 0;
    for (const entry of entries) {
      const reagent = entry.reagent || reagentById.get(entry.reagentId);
      if (!reagent || (isBlood === false && !reagent.ingestible)) continue;
      const id = reagent.id;
      const currentTotal = volume(target);
      const hasSlot = target.has(id) || target.size < 16;
      const accepted = hasSlot ? Math.min(Math.max(0, entry.amount), Math.max(0, Math.round(limit * 100) - currentTotal)) : 0;
      if (accepted > 0) {
        target.set(id, (target.get(id) || 0) + accepted);
        acceptedTotal += accepted;
      }
    }
    return acceptedTotal;
  };
  const absorb = (time) => {
    const entries = [...stomach.entries()].map(([reagentId, amount]) => ({ reagentId, amount }));
    const before = volume(blood);
    const accepted = addMix(blood, entries, capacity, true);
    const staged = volume(stomach);
    stomach.clear();
    stomachDue = null;
    snapshot(time, 'absorption', null, { absorbed: accepted / 100, lostAtAbsorption: Math.max(0, staged - accepted) / 100 });
    return volume(blood) - before;
  };
  const captureLevels = (time) => {
    bloodPoints.push({ time, value: volume(blood) / 100 });
    stomachPoints.push({ time, value: volume(stomach) / 100 });
    stomachTimerPoints.push({ time, value: stomachDue === null ? 0 : Math.max(0, stomachDue - time) });
    for (const [id, tracks] of levels) {
      tracks.blood.push({ time, value: (blood.get(id) || 0) / 100 });
      tracks.stomach.push({ time, value: (stomach.get(id) || 0) / 100 });
    }
  };
  snapshot(0, 'start');
  for (let time = 0; time <= duration; time++) {
    if (stomachDue !== null && stomachDue <= time && (time > 0 || stomachDue === 0)) absorb(time);
    if (time > 0 && time % medicineCycleSeconds === 0) {
      recordOverdoseTransitions(time);
      const cycle = time / medicineCycleSeconds;
      for (const [id, amount] of [...blood]) {
        const reagent = reagentById.get(id);
        if (!reagent) continue;
        const every = Math.max(1, Number(reagent.metabolismEveryCycles) || 1);
        if (cycle % every !== 0) continue;
        let remaining = Math.max(0, amount - Math.max(0, Number(reagent.metabolism) || 0));
        if (!reagent.meal && remaining < 10) remaining = 0;
        if (remaining) blood.set(id, remaining);
        else blood.delete(id);
      }
    }
    const currentEvents = eventAt.get(time) || [];
    for (const event of currentEvents) {
      let oralAdded = 0;
      let injected = 0;
      let oralRequested = 0;
      let injectedRequested = 0;
      for (const dose of event.doses || []) {
        const item = itemByKey.get(dose.itemKey);
        if (!item) continue;
        const count = Math.max(1, Number(dose.count) || 1);
        const route = item.kind === 'food' ? 'oral' : dose.route || item.route || 'oral';
        const entries = itemReagentAmounts(item, count, reagentByName);
        if (route === 'oral') {
          oralRequested += entries.reduce((sum, entry) => {
            const reagent = entry.reagent || reagentById.get(entry.reagentId);
            return sum + (reagent?.ingestible ? Math.max(0, entry.amount) : 0);
          }, 0);
          oralAdded += addMix(stomach, entries, stomachCapacity);
        } else {
          injectedRequested += entries.reduce((sum, entry) => sum + Math.max(0, entry.amount), 0);
          injected += addMix(blood, entries, capacity, true);
        }
      }
      if (oralAdded > 0) stomachDue = time + absorbSeconds;
      snapshot(time, 'consumption', event.id, {
        oralAdded: oralAdded / 100, oralRequested: oralRequested / 100,
        injected: injected / 100, injectedRequested: injectedRequested / 100,
      });
    }
    captureLevels(time);
  }
  return {
    duration,
    capacity,
    stomachCapacity,
    absorbSeconds,
    snapshots: snapshots.sort((a, b) => a.time - b.time || ({ start: 0, absorption: 1, consumption: 2 }[a.kind] - ({ start: 0, absorption: 1, consumption: 2 }[b.kind]))),
    bloodPoints,
    stomachPoints,
    stomachTimerPoints,
    overdoseEvents,
    levels: [...levels].map(([id, tracks]) => ({ id, name: reagentById.get(id)?.name || id.split('.').at(-1), ...tracks })),
    final: {
      bloodTotal: volume(blood) / 100,
      bloodRoom: Math.max(0, capacity - volume(blood) / 100),
      bloodContents: contentsList(blood, reagentById),
      stomachTotal: volume(stomach) / 100,
      stomachRoom: Math.max(0, stomachCapacity - volume(stomach) / 100),
      stomachContents: contentsList(stomach, reagentById),
    },
  };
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
