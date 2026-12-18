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
      <p class="advanced-muted">The bloodstream holds up to 600 U, and the stomach can stage another 600 U. Swallowed reagents join one mixed stomach batch, not a FIFO queue; each new swallow restarts its 10-second absorption timer. When the timer expires, the game moves the batch into the bloodstream. Swallowing while the stomach is full transfers nothing and leaves the dose in its container. If the bloodstream is too full when absorption happens, the portion that does not fit is lost; it does not wait for space to open.</p>
      <p v-if="loading" role="status">Loading substance values…</p>
      <p v-else-if="!reagent" role="status">
        Substance values are unavailable. <button type="button" @click="loadRules">Retry</button>
      </p>
      <template v-else>
        <div class="advanced-inputs">
          <label class="substance-field">Substance
            <span class="substance-picker">
              <input ref="substanceInput" v-model="medicineSearch" type="text" role="combobox" autocomplete="off"
                aria-autocomplete="list" aria-controls="substance-options" :aria-expanded="substanceOpen"
                :aria-activedescendant="activeSubstanceId" placeholder="Search substances…"
                @focus="focusSubstancePicker" @input="openSubstancePicker" @keydown="handleSubstanceKeydown" @blur="closeSubstancePicker" />
              <ul v-if="substanceOpen" id="substance-options" class="substance-options" role="listbox">
                <li v-for="(entry, index) in filteredMedicines" :id="`substance-option-${index}`" :key="entry.id || entry.name" role="option"
                  :aria-selected="entry.name === selected" :class="{ active: index === highlightedSubstance }"
                  @mousedown.prevent @click="chooseSubstance(entry)">{{ entry.name }}</li>
                <li v-if="!filteredMedicines.length" class="no-substance-match" role="presentation">No matching substances</li>
              </ul>
            </span>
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
        <section class="reagent-profile" aria-labelledby="reagent-profile-title">
          <h4 id="reagent-profile-title">{{ reagent.name }} effects</h4>
          <p v-if="reagent.sourceable === false" class="advanced-warning sourceability-warning" role="note">
            <strong>Not sourceable in game.</strong> There is no known map source, purchase option, dispenser source, or complete chemistry route for this substance.
          </p>
          <p v-if="!reagentUse.medicinal" class="advanced-warning" role="note">
            This chemical has no medical treatment use. It is listed here for its effects and overdose reference.
          </p>
          <p v-if="reagent.advice" class="advanced-muted">{{ sentence(reagent.advice) }}</p>
          <div class="effect-columns">
            <div>
              <strong>Benefits and uses</strong>
              <ul v-if="reagentUse.good.length"><li v-for="item in reagentUse.good" :key="item">{{ item }}</li></ul>
              <p v-else class="advanced-muted">No beneficial use is defined.</p>
            </div>
            <div>
              <strong>Other effects</strong>
              <ul v-if="reagentUse.bad.length"><li v-for="item in reagentUse.bad" :key="item">{{ item }}</li></ul>
              <p v-else class="advanced-muted">No other active effects are defined.</p>
            </div>
          </div>
          <div v-if="reagentUse.specialConditions.length">
            <strong>Special conditions</strong>
            <ul><li v-for="item in reagentUse.specialConditions" :key="item">{{ item }}</li></ul>
          </div>
          <div v-if="nutritionEstimate" class="effect-estimate">
            <strong>From the amount entered above</strong>
            <ul>
            <li v-if="nutritionEstimate.hunger">Adds up to {{ points(nutritionEstimate.hunger) }} hunger points over {{ result.cycles }} cycles. From empty, about {{ units(nutritionEstimate.toStuffed) }} reaches Stuffed (500 of 550 hunger points; a standard character starts at 450).</li>
              <li v-if="nutritionEstimate.hydration">Adds up to {{ points(nutritionEstimate.hydration) }} hydration points over {{ result.cycles }} cycles. From an empty hydration meter, about {{ units(nutritionEstimate.toQuenched) }} reaches the quenched level.</li>
            </ul>
          </div>
          <p v-if="nutritionEstimate && nutritionEstimate.hunger" class="effect-side-note"><strong>Good to know:</strong> While you are Stuffed, extra hunger nutrition is wasted. Meal bonuses still count, and hunger falls over time.</p>
          <div v-if="reagentUse.notes.length" class="effect-notes">
            <strong>Notes</strong>
            <ul><li v-for="item in reagentUse.notes" :key="item">{{ item }}</li></ul>
          </div>
          <p class="advanced-muted">Estimated active duration: {{ result ? formatDuration(result.seconds) : 'enter an amount above' }}. Effects can change as the bloodstream level falls.</p>
        </section>
        <p v-if="stock" class="advanced-muted">Stock reference · {{ units(stock[0]) }} per {{ stock[1] }}</p>
        <p v-if="!result" role="status">Enter an amount from 0 to 1,000, with up to two decimal places.</p>
        <template v-else>
          <dl class="advanced-results" aria-live="polite">
            <div><dt>Combined amount</dt><dd>{{ units(result.amount) }}</dd></div>
            <div><dt>Metabolism</dt><dd>{{ units(reagent.metabolism) }} every {{ medicineCycleSeconds }} s</dd></div>
            <div><dt>Effect duration</dt><dd>{{ result.cycles }} {{ result.cycles === 1 ? 'cycle' : 'cycles' }} · {{ formatDuration(result.seconds) }}</dd></div>
            <div v-if="effect"><dt>{{ tracks[track] }} healing per cycle</dt><dd>{{ effect === Infinity ? 'Clears current damage' : points(effect) }}</dd></div>
            <div v-if="effect && result.neededCycles">
              <dt>Additional dose for this target</dt>
              <dd>{{ units(result.additional) }} for {{ result.neededCycles }} {{ result.neededCycles === 1 ? 'cycle' : 'cycles' }}</dd>
            </div>
            <div v-if="effect && result.neededCycles && result.minimumAdditional < result.additional">
              <dt>Minimum with a partial last cycle</dt><dd>{{ units(result.minimumAdditional) }}</dd>
            </div>
            <div v-if="effect && effect !== Infinity"><dt>Healing from the combined amount</dt><dd>Up to {{ points(result.healing) }}</dd></div>
            <div><dt>OD / critical OD above</dt><dd>{{ threshold(reagent.overdose, reagent) }} / {{ threshold(reagent.critical, reagent) }}</dd></div>
            <div v-if="result.headroom !== null"><dt>Room before OD, before proposed dose</dt><dd>{{ units(result.headroom) }}</dd></div>
          </dl>
          <p v-if="result.overdose || result.knockout" class="advanced-warning" role="status">
            <strong v-if="result.overdose">{{ result.overdose }} at {{ units(result.amount) }}.</strong>
            <span v-if="result.knockout"> This amount meets the knockout threshold of {{ units(reagent.properties.Sedative) }}.</span>
            The overdose effects below are applied each active metabolism cycle.
          </p>
          <section class="overdose-profile" aria-labelledby="overdose-profile-title">
            <h4 id="overdose-profile-title">Overdose effects</h4>
            <p v-if="reagent.cannotOverdose || !reagent.overdose">This reagent has no overdose threshold.</p>
            <template v-else>
              <p><strong>Above {{ threshold(reagent.overdose, reagent) }}:</strong> {{ overdose.overdose }}</p>
              <p v-if="reagent.critical"><strong>Critical overdose above {{ threshold(reagent.critical, reagent) }}:</strong> {{ overdose.critical }}</p>
              <p v-else class="advanced-muted">No critical overdose threshold.</p>
            </template>
            <p v-if="overdose.targetsTorso" class="advanced-muted">Torso-targeted brute and burn damage lands there first, then spills through other limbs if that track fills. Toxin and oxygen values above apply to shared whole-body tracks. For a human, 200 combined points of brute, burn, toxin, and oxygen damage is the accumulated-damage death limit; blood loss or losing the head can kill sooner.</p>
          </section>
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
              <td>{{ units(row.splinted.dose) }} · {{ row.splinted.duration }}</td>
              <td>{{ units(row.unsplinted.dose) }} · {{ row.unsplinted.duration }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="advanced-card" aria-labelledby="special-dose-title">
      <h3 id="special-dose-title">Dose rules that depend on the finding</h3>
      <dl class="advanced-notes">
        <div><dt>Internal bleeding</dt><dd>A new internal bleed starts at 1.00 rate units per limb; repeat applications add 0.50. Coagulex lowers each affected limb by 2.68 every 2 seconds, so a fresh single bleed clears in one cycle. The stored rate caps at 655.35 per limb. Coagulex uses 0.20 U per cycle, so 1 U covers five cycles. Check the HF2 again to confirm the bleed has closed.</dd></div>
        <div><dt>Revival</dt><dd>An eligible shock can consume 1 U of Epinephrine already in the blood to add 20 points of healing each to brute, burn, and toxin. A stock autoinjector delivers 5.25 U. The shock also clears oxygen damage and then checks effective health.</dd></div>
        <div><dt>Oxygen damage</dt><dd>Dexalin heals 2 points per cycle. Dexalin Plus clears current oxygen damage in one cycle. Inaprovaline suppresses the extra oxygen damage from severe pain. Monitor injuries and blood loss that can cause oxygen damage to return.</dd></div>
        <div><dt>Organ damage</dt><dd>Read Brain and Eyes separately. One unit of Alkysine can heal up to 60 brain damage over 20 cycles. One unit of Imidazoline can heal up to 5 eye damage over five cycles. Peridaxon suppresses organ complications while present.</dd></div>
      </dl>
    </section>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { doseFor, units } from './chemistry-practice.js';
import { fractureProgressPerCycle, fractureTargets, medicineCycleSeconds, medicineHealing, planDose, splintedFractureProgress } from './medical-dosing.js';
import { overdoseEffects, reagentEffects } from './medical-reagent-info.js';

const tracks = { brute: 'Brute', burn: 'Burn', toxin: 'Toxin', oxygen: 'Oxygen', brain: 'Brain', eyes: 'Eyes' };
const medicines = ref([]);
const version = ref('');
const loading = ref(true);
const substanceInput = ref(null);
const substanceOpen = ref(false);
const highlightedSubstance = ref(0);
const medicineSearch = ref('');
const selected = ref('Meralyne');
const track = ref('brute');
const current = ref(0);
const pending = ref(0);
const proposed = ref(4);
const damage = ref(30);

const medicineNote = {
  Coagulex: 'Bleed control lasts while the reagent is active. The dose calculator shows how many cycles it will cover.',
  Epinephrine: 'The 1 U consumed during a shock is separate from metabolism. Check the revival rule below.',
  Osteracil: 'See the location table for how much the fracture needs, then compare the proposed dose with what is already in the blood.',
  Peridaxon: 'Suppresses organ complications during its active cycles.',
  Ketamine: 'The knockout check uses Ketamine’s own bloodstream amount at the start of treatment cycles.',
};
const selectedMedicine = computed(() => medicines.value.find(({ name }) => name === selected.value));
const reagent = selectedMedicine;
const filteredMedicines = computed(() => {
  const query = medicineSearch.value.trim().toLocaleLowerCase();
  const selectedName = selectedMedicine.value?.name.toLocaleLowerCase();
  const search = query === selectedName ? '' : query;
  return medicines.value.filter(({ name }) => !search || name.toLocaleLowerCase().includes(search));
});
const activeSubstanceId = computed(() => substanceOpen.value && filteredMedicines.value.length
  ? `substance-option-${Math.min(highlightedSubstance.value, filteredMedicines.value.length - 1)}` : undefined);
const reagentUse = computed(() => reagent.value ? reagentEffects(reagent.value) : { good: [], bad: [], notes: [], specialConditions: [], medicinal: false });
const overdose = computed(() => reagent.value ? overdoseEffects(reagent.value) : { overdose: '', critical: '' });
const stock = computed(() => doseFor(selected.value)?.stock);
const effects = computed(() => {
  if (!reagent.value) return {};
  const properties = { ...reagent.value.properties };
  const cryoBoost = Math.floor((properties.Cryometabolizing || 0) / 2);
  if (cryoBoost) {
    for (const property of Object.keys(properties)) {
      if (property !== 'Cryometabolizing') properties[property] += cryoBoost;
    }
  }
  return Object.fromEntries(Object.entries(medicineHealing(properties)).filter(([, amount]) => amount > 0));
});
const effect = computed(() => effects.value[track.value] || 0);
watch(effects, (available) => {
  if (!available[track.value]) track.value = Object.keys(available)[0];
});
const threshold = (value, selectedReagent) => value && !selectedReagent?.cannotOverdose ? units(value) : 'None defined';
const sentence = (text) => text ? text.charAt(0).toLocaleUpperCase() + (text.endsWith('.') ? text.slice(1) : text.slice(1) + '.') : '';
function openSubstancePicker() {
  substanceOpen.value = true;
  highlightedSubstance.value = Math.max(0, filteredMedicines.value.findIndex(({ name }) => name === selected.value));
}

function focusSubstancePicker() {
  openSubstancePicker();
  nextTick(() => substanceInput.value?.select());
}

function chooseSubstance(entry) {
  selected.value = entry.name;
  medicineSearch.value = entry.name;
  substanceOpen.value = false;
}

function closeSubstancePicker() {
  window.setTimeout(() => {
    substanceOpen.value = false;
    medicineSearch.value = selectedMedicine.value?.name || '';
  }, 0);
}

function handleSubstanceKeydown(event) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!substanceOpen.value) openSubstancePicker();
    if (!filteredMedicines.value.length) return;
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    highlightedSubstance.value = (highlightedSubstance.value + direction + filteredMedicines.value.length) % filteredMedicines.value.length;
  } else if (event.key === 'Enter' && substanceOpen.value && filteredMedicines.value.length) {
    event.preventDefault();
    chooseSubstance(filteredMedicines.value[highlightedSubstance.value]);
  } else if (event.key === 'Escape' && substanceOpen.value) {
    substanceOpen.value = false;
    medicineSearch.value = selectedMedicine.value?.name || '';
  }
}
const points = (centi) => (centi / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const toCenti = (value) => /^\d{1,4}(?:\.\d{1,2})?$/.test(String(value)) && Number(value) <= 1000
  ? Math.round(Number(value) * 100)
  : null;

const result = computed(() => {
  if (!reagent.value) return null;
  const values = [current.value, pending.value, proposed.value, effect.value ? damage.value : 0].map(toCenti);
  return values.includes(null) ? null : planDose(reagent.value, ...values, effect.value);
});

const nutritionEstimate = computed(() => {
  if (!reagent.value || !result.value) return null;
  const properties = reagent.value.properties || {};
  const hungerPotency = Object.entries(properties).filter(([key]) => key === 'Nutritious')
    .reduce((sum, [, level]) => sum + Math.floor(level / 2), 0);
  const hydrationPotency = Object.entries(properties).filter(([key]) => key === 'Hydrating')
    .reduce((sum, [, level]) => sum + Math.floor(level / 2), 0);
  if (!hungerPotency && !hydrationPotency) return null;
  const hungerPerCycle = Math.min(55000, hungerPotency * 6);
  const hydrationPerCycle = Math.min(60000, hydrationPotency * 6);
  const volumeFor = (target, perCycle) => {
    if (!perCycle) return 0;
    const cycles = Math.ceil(target / perCycle);
    return (cycles - 1) * reagent.value.metabolism + 10;
  };
  return {
    hunger: Math.min(55000, hungerPerCycle * result.value.cycles),
    hydration: Math.min(60000, hydrationPerCycle * result.value.cycles),
    toStuffed: volumeFor(50000, hungerPerCycle),
    toQuenched: volumeFor(54000, hydrationPerCycle),
  };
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
      return { dose: cycles * osteracil.metabolism, duration: formatDuration(cycles * medicineCycleSeconds) };
    };
    return { label, splinted: estimate(true), unsplinted: estimate(false) };
  });
});

function formatDuration(seconds) {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return remainder ? `${minutes} min ${remainder} s` : `${minutes} min`;
}

async function loadRules() {
  loading.value = true;
  try {
    const response = await fetch('/api/medical-inventory.json');
    if (!response.ok) return;
    const data = await response.json();
    const catalog = data.reagentCatalog || [];
    const medical = Object.values(data.simulationRules?.reagents || {});
    medicines.value = (catalog.length ? catalog : medical.map((entry) => ({ ...entry, medical: true })))
      .filter(({ metabolism, overdose, medical: isMedical }) => metabolism > 0 && (overdose > 0 || isMedical))
      .sort((a, b) => a.name.localeCompare(b.name));
    medicineSearch.value = selectedMedicine.value?.name || '';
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
.medical-advanced :is(button,input,select) { min-width:0; border:1px solid var(--color-border-control); border-radius:var(--radius-control); background:var(--color-surface-control); color:var(--color-text-primary); padding:var(--space-1) var(--space-2); font:inherit; }
.medical-advanced button { cursor:pointer; }
.medical-advanced button:hover { border-color:var(--color-positive-outline); }
.advanced-inputs,.advanced-results { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%, 190px),1fr)); gap:var(--space-2); }
.advanced-inputs { margin-block:var(--space-1); }
.advanced-inputs label { display:grid; gap:var(--space-1); align-content:end; }
.substance-field { min-width:0; }
.substance-picker { position:relative; display:block; }
.substance-picker input { box-sizing:border-box; width:100%; color-scheme:dark; }
.substance-picker input:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
.substance-options { position:absolute; z-index:30; inset:calc(100% + 4px) 0 auto; max-height:min(55vh,320px); overflow:auto; margin:0; padding:4px; list-style:none; border:1px solid var(--color-border-control); border-radius:var(--radius-control); background:var(--color-surface-control); box-shadow:0 8px 20px #0008; }
.substance-options li { margin:0; border-radius:calc(var(--radius-control) - 2px); color:var(--color-text-primary); padding:var(--space-1) var(--space-2); cursor:pointer; }
.substance-options li.active,.substance-options li:hover { background:var(--color-surface-card); }
.no-substance-match { padding:var(--space-2); color:var(--color-text-soft); }
.advanced-results { padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.advanced-results dt { color:var(--color-text-soft); font-size:.875rem; }
.advanced-results dd { font-weight:650; }
.advanced-warning { color:#ffb68c; }
.reagent-profile,.overdose-profile { display:grid; gap:var(--space-1); padding:var(--space-2); border-radius:var(--radius-control); background:var(--color-surface-control); }
.reagent-profile h4,.overdose-profile h4,.reagent-profile p,.overdose-profile p { margin:0; }
.reagent-profile h4,.overdose-profile h4 { font-size:1rem; }
.effect-columns { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%, 230px),1fr)); gap:var(--space-2); }
.reagent-profile ul { margin:var(--space-1) 0 0; padding-left:1.25rem; }
.effect-columns li+li { margin-top:.25rem; }
.effect-estimate { padding:var(--space-2); border-radius:var(--radius-control); background:var(--color-surface-card); }
.effect-estimate ul,.effect-notes ul { margin:var(--space-1) 0 0; padding-left:1.25rem; }
.effect-notes { padding:0; color:var(--color-text-soft); font-size:.875rem; font-style:italic; }
.effect-side-note { margin:0; padding-inline-start:var(--space-1); color:var(--color-text-soft); font-size:.875rem; }
.effect-side-note strong { color:inherit; font-weight:600; }
.overdose-profile { border-inline-start:3px solid #ffb68c; }
.advanced-table-wrap { overflow-x:auto; }
.advanced-table-wrap table { width:100%; border-collapse:collapse; }
.advanced-table-wrap :is(th,td) { padding:var(--space-1) var(--space-2); border-block-end:1px solid var(--color-border-subtle); text-align:left; }
.advanced-table-wrap td { font-variant-numeric:tabular-nums; }
.advanced-notes { display:grid; gap:var(--space-2); }
.advanced-notes dt { font-weight:650; }
.advanced-notes dd { color:var(--color-text-soft); }
</style>
