<template>
  <section class="medical-advanced" aria-labelledby="advanced-medical-title">
    <header>
      <h2 id="advanced-medical-title">Advanced dosing</h2>
      <p>Use the Gruntz HF2 to estimate how long a dose will work, how much damage it can heal, and whether another dose crosses a threshold.</p>
      <p v-if="version" class="advanced-muted">Game build {{ version }}</p>
    </header>

    <section class="advanced-card" aria-labelledby="dose-calculator-title">
      <h3 id="dose-calculator-title">Dose calculator</h3>
      <p>Use the current bloodstream amount from Chemical Contents. Include any pills still awaiting absorption and each dose of the same reagent in a mix.</p>
      <p v-if="loading" role="status">Loading medicine values…</p>
      <p v-else-if="!reagent" role="status">
        Medicine values are unavailable. <button type="button" @click="loadRules">Retry</button>
      </p>
      <template v-else>
        <div class="advanced-examples" aria-label="Load an example">
          <button v-for="example in examples" :key="example.label" type="button" @click="loadExample(example)">{{ example.label }}</button>
        </div>
        <div class="advanced-inputs">
          <label>Medicine
            <select v-model="selected">
              <option v-for="entry in medicines" :key="entry.name" :value="entry.name">{{ entry.name }}</option>
            </select>
          </label>
          <label>Already in bloodstream (U)<input v-model="current" type="number" min="0" max="1000" step="0.01" inputmode="decimal" /></label>
          <label>Awaiting absorption (U)<input v-model="pending" type="number" min="0" max="1000" step="0.01" inputmode="decimal" /></label>
          <label>Proposed dose (U)<input v-model="proposed" type="number" min="0" max="1000" step="0.01" inputmode="decimal" /></label>
          <label v-if="Object.keys(effects).length">Damage track
            <select v-model="track">
              <option v-for="(_, key) in effects" :key="key" :value="key">{{ tracks[key] }}</option>
            </select>
          </label>
          <label v-if="effect">Damage to heal (points)<input v-model="damage" type="number" min="0" max="1000" step="0.01" inputmode="decimal" /></label>
        </div>
        <p v-if="stock" class="advanced-muted">Stock reference · {{ units(stock[0]) }} per {{ stock[1] }}</p>
        <p v-if="!result" role="status">Enter an amount from 0 to 1,000, with up to two decimal places.</p>
        <template v-else>
          <dl class="advanced-results" aria-live="polite">
            <div><dt>Combined amount</dt><dd>{{ units(result.amount) }}</dd></div>
            <div><dt>Metabolism</dt><dd>{{ units(reagent.metabolism) }} every {{ medicineCycleSeconds }} s</dd></div>
            <div><dt>Effect duration</dt><dd>{{ result.cycles }} {{ result.cycles === 1 ? 'cycle' : 'cycles' }} · {{ result.seconds }} s</dd></div>
            <div v-if="effect"><dt>{{ tracks[track] }} healing per cycle</dt><dd>{{ effect === Infinity ? 'Clears current damage' : points(effect) }}</dd></div>
            <div v-if="effect && result.neededCycles">
              <dt>Additional dose for this target</dt>
              <dd>{{ units(result.additional) }} for {{ result.neededCycles }} {{ result.neededCycles === 1 ? 'cycle' : 'cycles' }}</dd>
            </div>
            <div v-if="effect && result.neededCycles && result.minimumAdditional < result.additional">
              <dt>Minimum with a partial last cycle</dt><dd>{{ units(result.minimumAdditional) }}</dd>
            </div>
            <div v-if="effect && effect !== Infinity"><dt>Healing from the combined amount</dt><dd>Up to {{ points(result.healing) }}</dd></div>
            <div><dt>OD / critical OD above</dt><dd>{{ threshold(reagent.overdose) }} / {{ threshold(reagent.critical) }}</dd></div>
            <div v-if="result.headroom !== null"><dt>Room before OD, before proposed dose</dt><dd>{{ units(result.headroom) }}</dd></div>
          </dl>
          <p v-if="result.overdose || result.knockout" class="advanced-warning" role="status">
            <strong v-if="result.overdose">{{ result.overdose }} at {{ units(result.amount) }}.</strong>
            <span v-if="result.knockout"> This amount meets the knockout threshold of {{ units(reagent.properties.Sedative) }}.</span>
            Healing estimates use normal effects and exclude overdose damage.
          </p>
          <p v-if="result.headroom !== null && result.minimumAdditional > result.headroom" class="advanced-warning">
            Reaching this target in one dose would cross the OD threshold. Recheck damage and bloodstream levels between doses.
          </p>
          <p v-if="effect === Infinity && result.neededCycles" class="advanced-muted">
            One active cycle clears the oxygen damage currently present. More cycles extend the effect if oxygen damage returns.
          </p>
          <p v-else-if="effect && result.neededCycles" class="advanced-muted">
            Divide the damage by healing per cycle and round up. Multiply those cycles by the metabolism rate, then subtract the entered bloodstream and pending amounts.
            A fractional dose still counts for the last cycle.
          </p>
        </template>
        <p v-if="medicineNote[reagent.name]">{{ medicineNote[reagent.name] }}</p>
        <p class="advanced-muted">The calculator adds all entered doses as if they overlap before any clears. Duration counts active cycles once the reagent is in the blood. Pills become eligible for absorption after about 10 game seconds. Ongoing injury, blood loss, and other drugs can change what the patient needs. Use the delivery increments available on your item.</p>
      </template>
    </section>

    <section v-if="fractures.length" class="advanced-card" aria-labelledby="fracture-dosing-title">
      <h3 id="fracture-dosing-title">Osteracil by fracture location</h3>
      <p>These budgets cover a fresh fracture from zero progress. The same dose works on all fractures at once, so use the longest remaining treatment. Read the HF2 fracture row for progress already made.</p>
      <div class="advanced-table-wrap">
        <table>
          <thead><tr><th scope="col">Location</th><th scope="col">Splinted</th><th scope="col">Unsplinted</th></tr></thead>
          <tbody>
            <tr v-for="row in fractures" :key="row.label">
              <th scope="row">{{ row.label }}</th>
              <td>{{ units(row.splinted.dose) }} · {{ row.splinted.minutes }} min</td>
              <td>{{ units(row.unsplinted.dose) }} · {{ row.unsplinted.minutes }} min</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="advanced-card" aria-labelledby="special-dose-title">
      <h3 id="special-dose-title">Dose rules that depend on the finding</h3>
      <dl class="advanced-notes">
        <div><dt>Internal bleeding</dt><dd>Coagulex lowers each internal bleed rate by 2.68 in-game rate units per active cycle. At 0.20 U per cycle, 1 U covers five cycles and can reduce the rate by up to 13.40 per affected limb. The HF2 flags internal bleeding. Rescan to confirm it has closed.</dd></div>
        <div><dt>Revival</dt><dd>An eligible shock can consume 1 U of Epinephrine already in the blood to add 20 points of healing each to brute, burn, and toxin. A stock autoinjector delivers 5.25 U. The shock also clears oxygen damage and then checks effective health.</dd></div>
        <div><dt>Oxygen damage</dt><dd>Dexalin heals 2 points per cycle. Dexalin Plus clears current oxygen damage in one cycle. Inaprovaline suppresses the extra oxygen damage from severe pain. Monitor injuries and blood loss that can cause oxygen damage to return.</dd></div>
        <div><dt>Organ damage</dt><dd>Read Brain and Eyes separately. One unit of Alkysine can heal up to 60 brain damage over 20 cycles. One unit of Imidazoline can heal up to 5 eye damage over five cycles. Peridaxon suppresses organ complications while present.</dd></div>
      </dl>
    </section>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { doseFor, units } from './chemistry-practice.js';
import { fractureProgressPerCycle, fractureTargets, medicineCycleSeconds, medicineHealing, planDose, splintedFractureProgress } from './medical-dosing.js';

const tracks = { brute: 'Brute', burn: 'Burn', toxin: 'Toxin', oxygen: 'Oxygen', brain: 'Brain', eyes: 'Eyes' };
const medicines = ref([]);
const version = ref('');
const loading = ref(true);
const selected = ref('Meralyne');
const track = ref('brute');
const current = ref(0);
const pending = ref(0);
const proposed = ref(4);
const damage = ref(30);

const examples = [
  { label: '30 brute damage', medicine: 'Meralyne', track: 'brute', damage: 30, proposed: 4 },
  { label: '8 eye damage', medicine: 'Imidazoline', track: 'eyes', damage: 8, proposed: 1.6 },
  { label: '20 oxygen damage', medicine: 'Dexalin Plus', track: 'oxygen', damage: 20, proposed: 1 },
  { label: 'Repeat Meralyne dose', medicine: 'Meralyne', track: 'brute', damage: 30, current: 15, proposed: 15 },
];
const medicineNote = {
  Coagulex: 'Bleed control lasts while the reagent is active. The dose calculator shows how many cycles it will cover.',
  Epinephrine: 'The 1 U consumed during a shock is separate from metabolism. Check the revival rule below.',
  Osteracil: 'See the location table for how much the fracture needs, then compare the proposed dose with what is already in the blood.',
  Peridaxon: 'Suppresses organ complications during its active cycles.',
  Ketamine: 'The knockout check uses Ketamine’s own bloodstream amount at the start of treatment cycles.',
};
const reagent = computed(() => medicines.value.find(({ name }) => name === selected.value));
const stock = computed(() => doseFor(selected.value)?.stock);
const effects = computed(() => reagent.value
  ? Object.fromEntries(Object.entries(medicineHealing(reagent.value.properties)).filter(([, amount]) => amount > 0))
  : {});
const effect = computed(() => effects.value[track.value] || 0);
watch(effects, (available) => {
  if (!available[track.value]) track.value = Object.keys(available)[0];
});
const threshold = (value) => value ? units(value) : 'None defined';
const points = (centi) => (centi / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const toCenti = (value) => /^\d{1,4}(?:\.\d{1,2})?$/.test(String(value)) && Number(value) <= 1000
  ? Math.round(Number(value) * 100)
  : null;

const result = computed(() => {
  if (!reagent.value) return null;
  const values = [current.value, pending.value, proposed.value, effect.value ? damage.value : 0].map(toCenti);
  return values.includes(null) ? null : planDose(reagent.value, ...values, effect.value);
});

const fractures = computed(() => {
  const osteracil = medicines.value.find(({ name }) => name === 'Osteracil');
  if (!osteracil) return [];
  return [
    ['Hand or foot', 'left-hand'], ['Arm or leg', 'left-arm'], ['Head', 'head'], ['Torso or groin', 'chest'],
  ].map(([label, zone]) => {
    const estimate = (splinted) => {
      const progress = fractureProgressPerCycle(splinted, osteracil.properties.Bonemending);
      const cycles = Math.ceil(fractureTargets[zone] * splintedFractureProgress / progress);
      return { dose: cycles * osteracil.metabolism, minutes: cycles * medicineCycleSeconds / 60 };
    };
    return { label, splinted: estimate(true), unsplinted: estimate(false) };
  });
});

function loadExample(example) {
  selected.value = example.medicine;
  track.value = example.track;
  current.value = example.current ?? 0;
  pending.value = 0;
  proposed.value = example.proposed;
  damage.value = example.damage;
}

async function loadRules() {
  loading.value = true;
  try {
    const response = await fetch('/api/medical-inventory.json');
    if (!response.ok) return;
    const data = await response.json();
    medicines.value = Object.values(data.simulationRules?.reagents || {})
      .filter(({ metabolism }) => metabolism > 0).sort((a, b) => a.name.localeCompare(b.name));
    version.value = data.gameVersion;
  } catch {
    medicines.value = [];
  } finally {
    loading.value = false;
  }
}
onMounted(loadRules);
</script>

<style scoped>
.medical-advanced,.advanced-card { display:grid; gap:var(--space-2); }
.medical-advanced h2,.medical-advanced h3,.medical-advanced p,.medical-advanced dl,.medical-advanced dd { margin:0; }
.medical-advanced h2 { font-size:1.5rem; line-height:1.25; }
.medical-advanced h3 { font-size:1.125rem; line-height:1.3; }
.advanced-card { padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-card); }
.advanced-muted { color:var(--color-text-soft); }
.advanced-examples { display:flex; flex-wrap:wrap; gap:var(--space-1); }
.medical-advanced :is(button,input,select) { min-width:0; border:1px solid var(--color-border-control); border-radius:var(--radius-control); background:var(--color-surface-control); color:var(--color-text-primary); padding:var(--space-1) var(--space-2); font:inherit; }
.medical-advanced button { cursor:pointer; }
.medical-advanced button:hover { border-color:var(--color-positive-outline); }
.advanced-inputs,.advanced-results { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%, 190px),1fr)); gap:var(--space-2); }
.advanced-inputs { margin-block:var(--space-1); }
.advanced-inputs label { display:grid; gap:var(--space-1); align-content:end; }
.advanced-results { padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.advanced-results dt { color:var(--color-text-soft); font-size:.875rem; }
.advanced-results dd { font-weight:650; }
.advanced-warning { color:#ffb68c; }
.advanced-table-wrap { overflow-x:auto; }
.advanced-table-wrap table { width:100%; border-collapse:collapse; }
.advanced-table-wrap :is(th,td) { padding:var(--space-1) var(--space-2); border-block-end:1px solid var(--color-border-subtle); text-align:left; }
.advanced-table-wrap td { font-variant-numeric:tabular-nums; }
.advanced-notes { display:grid; gap:var(--space-2); }
.advanced-notes dt { font-weight:650; }
.advanced-notes dd { color:var(--color-text-soft); }
</style>
