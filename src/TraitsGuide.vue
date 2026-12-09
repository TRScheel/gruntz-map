<template>
  <main class="traits-guide">
    <header class="traits-hero">
      <p class="eyebrow">Guides</p>
      <h1>Trait Reference</h1>
      <p>See what each character trait changes and which classes can have it. Effects and class assignments come from the game’s definitions.</p>
    </header>

    <section class="traits-controls" aria-label="Filter traits">
      <label class="traits-search">
        <span>Search traits, effects, or classes</span>
        <input v-model.trim="search" type="search" placeholder="Try medic, fire carry, accuracy, or deaf" />
      </label>
      <div class="polarity-filter" role="group" aria-label="Filter by trait type">
        <button v-for="filter in filters" :key="filter.value" type="button" :class="{ selected: polarity === filter.value }" @click="polarity = filter.value">
          {{ filter.label }} <span>{{ countFor(filter.value) }}</span>
        </button>
      </div>
    </section>

    <p v-if="loading" class="traits-message" role="status">Loading trait definitions…</p>
    <p v-else-if="error" class="traits-message traits-error" role="alert">{{ error }}</p>
    <template v-else>
      <div class="traits-summary"><span>{{ visibleTraits.length }} traits</span><span>{{ classCount }} classes</span></div>
      <div v-if="visibleTraits.length" class="traits-grid">
        <article v-for="trait in visibleTraits" :key="trait.id" class="trait-card" :class="`polarity-${trait.polarity.toLowerCase()}`">
          <header class="trait-heading">
            <h2>{{ trait.name }}</h2>
            <span class="polarity-tag">{{ trait.polarity }}</span>
          </header>
          <p v-if="trait.flavor" class="trait-flavor">{{ trait.flavor }}</p>

          <aside v-if="trait.effects.some(({ Kind }) => Kind === 'Deaf')" class="deaf-note">
            <strong>How to be heard</strong>
            <p>Use ALL CAPS, end your text with an exclamation mark, or speak from up close next to them. Any one of these is enough.</p>
          </aside>

          <section class="trait-effects" :aria-label="`${trait.name} effects`">
            <h3>Game effects</h3>
            <ul>
              <li v-for="(effect, index) in trait.effects" :key="`${trait.id}-${index}`">
                <span>{{ effectName(effect.Kind) }}</span>
                <strong>{{ effectValue(effect) }}</strong>
              </li>
              <li v-if="!trait.effects.length" class="no-effects">No numeric or capability effects are listed.</li>
            </ul>
          </section>

          <section class="trait-classes" :aria-label="`Classes with ${trait.name}`">
            <h3>Classes with this trait <span>{{ trait.classes.length }}</span></h3>
            <div class="class-chips">
              <span v-for="role in trait.classes" :key="role.key" :title="role.branch">{{ role.name }}</span>
              <span v-if="!trait.classes.length" class="none-listed">Not assigned to a listed class.</span>
            </div>
          </section>
        </article>
      </div>
      <p v-else class="traits-message">No traits match this search and filter.</p>
      <p class="data-note">A class appears once when any of its available mode/map kits has the trait; individual kits can vary. Percentages and flat values are shown as defined in-game, without interpreting them as universal bonuses or penalties.</p>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';

const data = ref({ presets: [] });
const loading = ref(true);
const error = ref('');
const search = ref('');
const polarity = ref('All');
const filters = [
  { value: 'All', label: 'All' },
  { value: 'Good', label: 'Good' },
  { value: 'Bad', label: 'Bad' },
  { value: 'Neutral', label: 'Neutral' },
];

const traits = computed(() => {
  const traitById = new Map();
  const classesByKey = new Map();
  for (const preset of data.value.presets) {
    const classKey = `${preset.branch}::${preset.name}`;
    if (!classesByKey.has(classKey)) classesByKey.set(classKey, { key: classKey, name: preset.name, branch: preset.branch, traitIds: new Set() });
    const classRole = classesByKey.get(classKey);
    for (const trait of preset.traits || []) {
      if (!traitById.has(trait.id)) traitById.set(trait.id, { ...trait, classesByKey: new Set() });
      traitById.get(trait.id).classesByKey.add(classKey);
      classRole.traitIds.add(trait.id);
    }
  }
  return [...traitById.values()].map((trait) => ({
    ...trait,
    classes: [...trait.classesByKey].map((key) => classesByKey.get(key)).sort((a, b) => a.name.localeCompare(b.name)),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
});
const classCount = computed(() => new Set([...traits.value.flatMap(({ classes }) => classes.map(({ key }) => key))]).size);
const counts = computed(() => Object.fromEntries(filters.map(({ value }) => [
  value,
  value === 'All' ? traits.value.length : traits.value.filter(({ polarity: kind }) => kind === value).length,
])));
function countFor(value) { return counts.value[value] || 0; }
const visibleTraits = computed(() => {
  const query = normalizeSearch(search.value).split(' ').filter(Boolean);
  return traits.value.filter((trait) => {
    if (polarity.value !== 'All' && trait.polarity !== polarity.value) return false;
    if (!query.length) return true;
    const searchable = normalizeSearch([trait.name, trait.flavor, trait.polarity, trait.id,
      ...trait.effects.flatMap(({ Kind, Percent, Flat }) => [effectName(Kind), Kind, Percent, Flat]),
      ...trait.classes.flatMap(({ name, branch }) => [name, branch])].join(' '));
    return query.every((term) => searchable.includes(term));
  });
});

const effectNames = {
  HeadShotDamage: 'Headshot damage', Accuracy: 'Weapon accuracy', FireDelay: 'Firing delay', Scatter: 'Shot spread', ScopeControl: 'Scope control',
  WieldDelay: 'Weapon ready time', MeleeDamage: 'Melee damage', ScopedFriendlyFire: 'Scoped friendly-fire chance',
  ScopedCover: 'Scoped cover reduction', SurgeryDuration: 'Surgery duration', SelfSurgeryDuration: 'Self-surgery duration',
  MeleeDamageTaken: 'Melee damage received', WetSpeed: 'Movement speed when wet', DefibDuration: 'Defibrillator action time',
  CprGain: 'CPR recovery gain', CprDuration: 'CPR interval', FiremanCarry: 'Can fireman-carry', SurgeryFailChance: 'Surgery failure chance',
  FractureRepair: 'Fracture repair', OrganRepair: 'Organ repair', Contractor: 'Contractor pay', VehicleContractor: 'Vehicle contractor pay',
  RepairTime: 'Repair time', RepairFailCompensation: 'Repair-failure compensation', ConstructionTime: 'Construction time',
  DeconstructionTime: 'Deconstruction time', PlantTime: 'Planting time', WeldTime: 'Welding time', MountedGunLoadTime: 'Mounted-gun reload time',
  VehicleRepair: 'Can repair vehicles', Fortification: 'Can build fortifications', MineDisarm: 'Can disarm mines', MineLayTime: 'Mine-planting time',
  DigTime: 'Digging time', RunSpeed: 'Running speed', WalkSpeed: 'Walking speed', CrowdRunPenalty: 'Crowd movement penalty',
  PullPenalty: 'Movement penalty while pulling', CleaningSpeed: 'Cleaning speed', Cleaner: 'Cleaner pay per mess', Bounty: 'Bounty pay', FultonRecovery: 'Can recover bodies by Fulton',
  ExplosiveDamageTaken: 'Explosive damage received', AlcoholTolerance: 'Alcohol tolerance', PizzaChef: 'Pizza-making pay', Deaf: 'Cannot hear speech', TradePrices: 'Trade price modifier',
  Speaks: 'Understands the other faction’s language', NoSalvage: 'No salvage when deconstructing', SuppressionTaken: 'Suppression received',
  HoldsUnderFire: 'Holds position under fire', IgnoresBurning: 'Unaffected by burning', CommandIncome: 'Command income',
  ConcreteTime: 'Concrete construction time', VehicleRepairTime: 'Vehicle repair time', CrateOpenTime: 'Crate opening time',
  CrateDismantle: 'Crate dismantling pay', CookFireChance: 'Cooking fire chance', ThrowRange: 'Throw distance', ShortSighted: 'Short-sighted vision',
  BulletDamage: 'Bullet damage', ScatterDegrees: 'Shot spread angle', FriendlyFireDamage: 'Friendly-fire damage',
  ShotgunDamage: 'Shotgun damage', FireDamage: 'Fire damage received', MountedGunAccuracy: 'Mounted-gun accuracy',
  MountedGunScatter: 'Mounted-gun shot spread', MountedGunFireDelay: 'Mounted-gun firing delay', RockBreakTime: 'Rock-breaking time',
};
function effectName(kind = '') {
  return effectNames[kind] || kind.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
}
function effectValue(effect) {
  if (effect.Percent !== undefined) return `${effect.Percent}%`;
  if (effect.Flat !== undefined) return `+${effect.Flat}`;
  return 'Granted';
}
function normalizeSearch(value) {
  return String(value ?? '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

onMounted(async () => {
  try {
    const response = await fetch('/api/loadout-presets.json');
    if (!response.ok) throw new Error(`Trait data request failed (${response.status}).`);
    data.value = await response.json();
  } catch (caught) {
    error.value = `${caught.message} Check that the local game data API is available.`;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.traits-guide { max-width: 1260px; margin: 0 auto; color: var(--color-text-primary); }
.traits-hero { margin-bottom: 22px; }
.traits-hero h1 { margin: 0 0 8px; font-size: clamp(2rem, 5vw, 3rem); }
.traits-hero > p:last-child { max-width: 760px; margin: 0; color: var(--color-text-secondary); line-height: 1.5; }
.eyebrow { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .78rem; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; }
.traits-controls { display: grid; gap: 12px; margin-bottom: 14px; }
.traits-search { display: grid; gap: 5px; max-width: 520px; font-size: .84rem; font-weight: 650; }
.traits-search input { width: 100%; min-width: 0; height: 40px; padding: 0 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); }
.traits-search input:focus-visible, .polarity-filter button:focus-visible { outline: 2px solid var(--color-positive-outline); outline-offset: 2px; }
.polarity-filter { display: flex; gap: 7px; overflow-x: auto; }
.polarity-filter button { flex: 0 0 auto; padding: 7px 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); cursor: pointer; font: inherit; }
.polarity-filter button.selected { border-color: var(--color-positive-outline); background: #203829; }
.polarity-filter button span { margin-left: 4px; color: var(--color-text-secondary); }
.traits-summary { display: flex; gap: 16px; margin: 10px 0; color: var(--color-text-secondary); font-size: .85rem; }
.traits-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: stretch; gap: 12px; }
.trait-card { min-width: 0; padding: 15px; border: 1px solid var(--color-border-divider); border-left: 3px solid var(--color-positive-outline); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.trait-card.polarity-bad { border-left-color: #d88477; }
.trait-card.polarity-neutral { border-left-color: #b3a968; }
.trait-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.trait-heading h2 { margin: 0; font-size: 1.13rem; line-height: 1.25; }
.polarity-tag { flex: 0 0 auto; padding: 2px 6px; border: 1px solid var(--color-border-divider); border-radius: 999px; color: var(--color-text-secondary); font-size: .68rem; text-transform: uppercase; }
.trait-flavor { min-height: 3.2em; margin: 8px 0 12px; color: var(--color-text-secondary); font-size: .87rem; line-height: 1.45; }
.trait-effects h3, .trait-classes h3 { margin: 0 0 6px; color: var(--color-positive-outline); font-size: .78rem; letter-spacing: .07em; text-transform: uppercase; }
.trait-effects ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
.trait-effects li { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px solid color-mix(in srgb, var(--color-border-divider), transparent 35%); font-size: .78rem; line-height: 1.3; }
.trait-effects li strong { flex: 0 0 auto; color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
.trait-effects li.no-effects { color: var(--color-text-secondary); }
.trait-classes { margin-top: 12px; }
.trait-classes h3 { display: flex; align-items: baseline; justify-content: space-between; }
.trait-classes h3 span { color: var(--color-text-secondary); font-size: .95em; }
.class-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.class-chips span { padding: 3px 6px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); color: var(--color-text-secondary); font-size: .73rem; }
.class-chips .none-listed { border-style: dashed; }
.deaf-note { margin: 0 0 12px; padding: 9px; border: 1px solid #779d72; border-radius: var(--radius-control); background: #203829; color: var(--color-text-primary); }
.deaf-note strong { display: block; margin-bottom: 3px; color: #b9e4a9; font-size: .8rem; }
.deaf-note p { margin: 0; font-size: .82rem; line-height: 1.4; }
.traits-message { padding: 14px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-secondary); }
.traits-error { color: #f1a59b; }
.data-note { margin: 14px 0 0; color: var(--color-text-secondary); font-size: .82rem; line-height: 1.45; }
@media (max-width: 1000px) { .traits-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 620px) { .traits-grid { grid-template-columns: minmax(0, 1fr); } .trait-flavor { min-height: 0; } }
</style>
