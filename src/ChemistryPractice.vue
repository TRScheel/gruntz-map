<template>
  <main class="chemistry-practice">
    <header class="chem-heading">
      <div>
        <h1>Chemistry Practice</h1>
        <p>Mix reagents in a beaker, then use the ChemMaster to package your batch.</p>
      </div>
      <q-btn outline no-caps icon="restart_alt" label="Reset bench" :disable="!benchUsed" @click="reset" />
    </header>

    <section class="chem-guide" aria-labelledby="practice-title">
      <div class="chem-guide-controls">
        <h2 id="practice-title">Practice recipe</h2>
        <div class="chem-options" role="group" aria-label="Practice recipe">
          <button v-for="recipe in exercises" :key="recipe.name" type="button" :aria-pressed="exercise.name === recipe.name"
            @click="exercise = recipe">{{ recipe.name }}</button>
        </div>
      </div>
      <ol class="chem-steps">
        <li><strong>Mix</strong><span>{{ exercise.mix }}</span></li>
        <li><strong>Transfer</strong><span>Eject the beaker. Insert it in the ChemMaster and move the mixture to its buffer.</span></li>
        <li><strong>Package</strong><span>Create pills or fill a bottle with the finished reagent.</span></li>
      </ol>
      <p class="chem-status" role="status" aria-live="polite">{{ completed ? `${exercise.name} packaged. Practice complete.` : feedback }}</p>
    </section>

    <div class="chem-machines">
      <section class="chem-machine" aria-labelledby="dispenser-title">
        <header class="chem-machine-heading">
          <q-icon name="science" aria-hidden="true" />
          <h2 id="dispenser-title">Chemical Dispenser</h2>
        </header>
        <div class="chem-socket">
          <div><strong>Beaker socket</strong><span>{{ socketText('dispenser') }}</span></div>
          <q-btn v-if="socket === 'dispenser'" outline no-caps label="Eject beaker" @click="moveBeaker('bench')" />
          <q-btn v-else outline no-caps label="Insert beaker" aria-label="Insert beaker in dispenser" :disable="socket !== 'bench'" @click="moveBeaker('dispenser')" />
        </div>
        <fieldset class="chem-fieldset">
          <legend>Dispense amount</legend>
          <div class="chem-options">
            <button v-for="value in dispenseAmounts" :key="value" type="button" :aria-pressed="value === amount"
              @click="amount = value">{{ value }} U</button>
          </div>
        </fieldset>
        <fieldset class="chem-fieldset">
          <legend>Reagents</legend>
          <div class="chem-reagent-grid">
            <button v-for="name in dispenserReagents" :key="name" type="button" :disabled="socket !== 'dispenser' || beakerVolume >= beakerCapacity"
              :style="{ '--reagent-color': reagents[name] }" @click="dispense(name)"><span class="reagent-dot" />{{ name }}</button>
          </div>
        </fieldset>
        <section class="chem-vessel" aria-labelledby="beaker-title">
          <header><h3 id="beaker-title">Beaker contents</h3><span>{{ units(beakerVolume) }} / {{ units(beakerCapacity) }}</span></header>
          <div class="chem-meter" aria-hidden="true">
            <span v-for="(quantity, name) in beaker" :key="name" :style="{ background: reagents[name], width: `${100 * quantity / beakerCapacity}%` }" />
          </div>
          <dl v-if="beakerVolume" class="chem-mixture">
            <div v-for="(quantity, name) in beaker" :key="name">
              <dt><span class="reagent-dot" :style="{ '--reagent-color': reagents[name] }" />{{ name }}</dt><dd>{{ units(quantity) }}</dd>
            </div>
          </dl>
          <p v-else>Empty beaker</p>
          <q-btn v-if="beakerVolume" flat no-caps icon="delete_outline" label="Empty beaker" @click="emptyBeaker" />
        </section>
      </section>

      <section class="chem-machine" aria-labelledby="master-title">
        <header class="chem-machine-heading">
          <q-icon name="medication" aria-hidden="true" />
          <h2 id="master-title">ChemMaster 3000</h2>
        </header>
        <div class="chem-socket">
          <div><strong>Beaker socket</strong><span>{{ socketText('master') }}</span></div>
          <q-btn v-if="socket === 'master'" outline no-caps label="Eject beaker" @click="moveBeaker('bench')" />
          <q-btn v-else outline no-caps label="Insert beaker" aria-label="Insert beaker in ChemMaster" :disable="socket !== 'bench'" @click="moveBeaker('master')" />
        </div>
        <section class="chem-vessel" aria-labelledby="buffer-title">
          <header><h3 id="buffer-title">Buffer</h3><span>{{ units(bufferVolume) }} / {{ units(bufferCapacity) }}</span></header>
          <div class="chem-meter" aria-hidden="true">
            <span v-for="(quantity, name) in buffer" :key="name" :style="{ background: reagents[name], width: `${100 * quantity / bufferCapacity}%` }" />
          </div>
          <dl v-if="bufferVolume" class="chem-mixture">
            <div v-for="(quantity, name) in buffer" :key="name">
              <dt><span class="reagent-dot" :style="{ '--reagent-color': reagents[name] }" />{{ name }}</dt><dd>{{ units(quantity) }}</dd>
            </div>
          </dl>
          <p v-else>Buffer is empty</p>
          <div class="chem-controls">
            <q-btn outline no-caps label="To buffer" :disable="socket !== 'master' || !beakerVolume || bufferVolume >= bufferCapacity" @click="transferToBuffer" />
            <q-btn outline no-caps label="To beaker" :disable="socket !== 'master' || !bufferVolume || beakerVolume >= beakerCapacity" @click="transferToBeaker" />
            <q-btn flat no-caps label="To disposal" :disable="!bufferVolume" @click="disposeBuffer" />
          </div>
        </section>
        <fieldset class="chem-fieldset">
          <legend>Package</legend>
          <div class="chem-package">
            <label for="pill-count">Pill count</label>
            <div class="chem-controls">
              <input id="pill-count" v-model.number="pillCount" type="number" min="1" max="20" step="1" />
              <q-btn unelevated color="positive" no-caps label="Create pills" :disable="!pillDose" @click="packageBatch('pills')" />
            </div>
            <small v-if="pillDose">{{ units(pillDose) }} per pill</small>
          </div>
          <div class="chem-package">
            <label for="bottle-label">Bottle label</label>
            <div class="chem-controls">
              <input id="bottle-label" v-model.trim="bottleLabel" type="text" maxlength="12" placeholder="Optional" />
              <q-btn unelevated color="positive" no-caps label="Create bottle" :disable="!bufferVolume" @click="packageBatch('bottle')" />
            </div>
            <small>Up to {{ units(packageCapacity) }} per bottle</small>
          </div>
        </fieldset>
      </section>
    </div>

    <section v-if="packages.length" class="chem-output" aria-labelledby="output-title">
      <h2 id="output-title">Finished batches</h2>
      <ul>
        <li v-for="batch in packages" :key="batch.id">
          <q-icon :name="batch.icon" aria-hidden="true" />
          <div><strong>{{ batch.label }}</strong><span>{{ describe(batch.mixture) }}</span></div>
        </li>
      </ul>
    </section>
    <p class="chem-footnote">This practice bench covers two in-game recipes. It uses a large beaker and unlimited dispenser charge.</p>
  </main>
</template>

<script setup>
import { computed, ref } from 'vue';
import { combine, dispenseAmounts, dispenserReagents, exercises, react, reagents, units, volume, withdraw } from './chemistry-practice.js';

document.title = 'Chemistry Practice | Gruntz Mapper';
const beakerCapacity = 12000;
const bufferCapacity = 50000;
const packageCapacity = 6000;
const exercise = ref(exercises[0]);
const socket = ref('bench');
const amount = ref(10);
const beaker = ref({});
const buffer = ref({});
const packages = ref([]);
const pillCount = ref(5);
const bottleLabel = ref('');
const initialFeedback = 'Start by inserting the beaker in the dispenser.';
const feedback = ref(initialFeedback);
const beakerVolume = computed(() => volume(beaker.value));
const bufferVolume = computed(() => volume(buffer.value));
const benchUsed = computed(() => socket.value !== 'bench' || beakerVolume.value || bufferVolume.value || packages.value.length || feedback.value !== initialFeedback);
const pillDose = computed(() => Number.isInteger(pillCount.value) && pillCount.value >= 1 && pillCount.value <= 20
  ? Math.min(packageCapacity, Math.floor(bufferVolume.value / pillCount.value)) : 0);
const completed = computed(() => packages.value.some(({ mixture }) => mixture[exercise.value.name] > 0 && Object.keys(mixture).length === 1));
const describe = (mixture) => Object.entries(mixture).map(([name, quantity]) => `${name} ${units(quantity)}`).join(' · ');

function socketText(machine) {
  if (socket.value === machine) return `Large beaker · ${units(beakerVolume.value)}`;
  if (socket.value === 'bench') return 'Beaker on bench';
  return machine === 'master' ? 'Beaker in dispenser' : 'Beaker in ChemMaster';
}

function moveBeaker(destination) {
  socket.value = destination;
  feedback.value = { bench: 'Beaker on bench. Insert it into either machine.', dispenser: 'Choose an amount and dispense a reagent.', master: 'Move the beaker contents into the buffer.' }[destination];
}

function dispense(name) {
  const quantity = Math.min(amount.value * 100, beakerCapacity - beakerVolume.value);
  combine(beaker.value, { [name]: quantity });
  const created = react(beaker.value);
  feedback.value = volume(created) ? `Reaction produced ${describe(created)}.` : `Dispensed ${units(quantity)} of ${name}.`;
}

function emptyBeaker() {
  beaker.value = {};
  feedback.value = 'Beaker emptied.';
}

function transferToBuffer() {
  const quantity = Math.min(beakerVolume.value, bufferCapacity - bufferVolume.value);
  combine(buffer.value, withdraw(beaker.value, quantity));
  feedback.value = `Transferred ${units(quantity)} to the buffer.`;
}

function transferToBeaker() {
  const quantity = Math.min(bufferVolume.value, beakerCapacity - beakerVolume.value);
  combine(beaker.value, withdraw(buffer.value, quantity));
  const created = react(beaker.value);
  feedback.value = volume(created) ? `Reaction produced ${describe(created)}.` : `Returned ${units(quantity)} to the beaker.`;
}

function disposeBuffer() {
  buffer.value = {};
  feedback.value = 'Buffer emptied.';
}

function packageBatch(kind) {
  const pills = kind === 'pills';
  const label = pills ? `${pillCount.value} ${pillCount.value === 1 ? 'pill' : 'pills'} · ${units(pillDose.value)} each` : bottleLabel.value || 'Reagent bottle';
  const quantity = pills ? pillCount.value * pillDose.value : Math.min(packageCapacity, bufferVolume.value);
  const mixture = withdraw(buffer.value, quantity);
  packages.value.unshift({ id: packages.value.length, label, mixture, icon: pills ? 'medication' : 'science' });
  feedback.value = `Packaged ${describe(mixture)}.`;
}

function reset() {
  socket.value = 'bench';
  amount.value = 10;
  beaker.value = {};
  buffer.value = {};
  packages.value = [];
  pillCount.value = 5;
  bottleLabel.value = '';
  feedback.value = initialFeedback;
}
</script>

<style scoped>
.chemistry-practice { width:min(100%, 1080px); margin-inline:auto; }
.chem-heading { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:var(--space-4); margin-bottom:var(--space-4); }
h1,h2,h3,p,dl,dd { margin:0; }
h1 { font-size:clamp(30px, 5vw, 46px); font-weight:750; line-height:1.1; letter-spacing:-.035em; }
h2 { font-size:1.05rem; font-weight:700; }
h3 { font-size:.9rem; }
p,small,.chem-socket span,.chem-output li span { color:var(--color-text-soft); }
.chem-heading p { margin-top:var(--space-2); }
.chem-guide,.chem-machine,.chem-output { border:1px solid var(--color-border-control); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.chem-guide { padding:var(--space-4); margin-bottom:var(--space-4); }
.chem-guide-controls,.chem-socket,.chem-vessel header { display:flex; align-items:center; justify-content:space-between; gap:var(--space-2); flex-wrap:wrap; }
.chem-steps { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:var(--space-4); margin:var(--space-4) 0; padding:0; list-style:none; }
.chem-steps li { display:grid; align-content:start; gap:var(--space-1); padding-inline-start:var(--space-3); border-inline-start:2px solid var(--color-positive-selected); font-size:.875rem; }
.chem-steps span { color:var(--color-text-soft); }
.chem-status { padding:var(--space-2) var(--space-3); color:var(--color-positive-outline); background:var(--color-surface-control); border-radius:var(--radius-control); }
.chem-machines { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); align-items:start; gap:var(--space-4); }
.chem-machine { display:grid; gap:var(--space-4); padding:var(--space-4); }
.chem-machine-heading { display:flex; align-items:center; gap:var(--space-2); padding-bottom:var(--space-3); border-bottom:1px solid var(--color-border-divider); }
.chem-machine-heading :deep(.q-icon) { color:var(--color-positive-outline); font-size:22px; }
.chem-socket,.chem-vessel { padding:var(--space-3); border-radius:var(--radius-control); border:1px solid var(--color-border-subtle); background:var(--color-map-background); }
.chem-socket span,.chem-output li span { display:block; font-size:.8125rem; }
.chem-fieldset { display:grid; gap:var(--space-3); margin:0; padding:0; min-width:0; border:0; }
.chem-fieldset legend { margin-bottom:var(--space-2); padding:0; font-size:.9rem; font-weight:650; }
.chem-options,.chem-controls { display:flex; align-items:center; gap:var(--space-2); flex-wrap:wrap; }
.chem-reagent-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--space-2); }
.chem-options button,.chem-reagent-grid button,.chem-package input { padding:var(--space-2) var(--space-field); min-height:var(--height-control-action); color:var(--color-text-primary); background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); }
.chem-options button,.chem-reagent-grid button { cursor:pointer; }
.chem-options button[aria-pressed="true"] { color:var(--color-on-positive); background:var(--color-positive); border-color:var(--color-positive); font-weight:700; }
.chem-reagent-grid button { display:flex; align-items:center; justify-content:center; gap:var(--space-2); }
.chem-reagent-grid button:disabled { opacity:.5; cursor:default; }
.chem-options button:focus-visible,.chem-reagent-grid button:focus-visible,.chem-package input:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
.chem-machine :deep(.q-btn),.chem-heading :deep(.q-btn) { min-height:var(--height-control-action); }
.reagent-dot { display:inline-block; flex:none; width:9px; height:9px; border-radius:var(--radius-circle); background:var(--reagent-color); }
.chem-meter { display:flex; height:8px; margin:var(--space-2) 0; overflow:hidden; border-radius:var(--radius-control); background:var(--color-surface-control); }
.chem-vessel header span,.chem-mixture dd { font-family:'IBM Plex Mono',monospace; font-variant-numeric:tabular-nums; font-size:.8125rem; color:var(--color-text-soft); }
.chem-vessel p,.chem-mixture { font-size:.875rem; }
.chem-vessel .chem-controls,.chem-vessel > :deep(.q-btn) { margin-top:var(--space-2); }
.chem-mixture > div { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); padding:var(--space-1) 0; }
.chem-mixture dt { display:flex; align-items:center; gap:var(--space-2); }
.chem-package { display:grid; align-content:start; gap:var(--space-1); }
.chem-package label { font-size:.8125rem; color:var(--color-text-soft); }
.chem-package input[type="number"] { width:5rem; }
.chem-package input[type="text"] { width:10rem; max-width:100%; }
.chem-output { margin-top:var(--space-4); padding:var(--space-4); }
.chem-output ul { margin:var(--space-2) 0 0; padding:0; list-style:none; }
.chem-output li { display:flex; align-items:center; gap:var(--space-2); padding:var(--space-2) 0; border-top:1px solid var(--color-border-divider); }
.chem-output li :deep(.q-icon) { color:var(--color-positive-outline); font-size:22px; }
.chem-footnote { margin-top:var(--space-3); font-size:.8125rem; }
@media (max-width:760px) { .chem-steps,.chem-machines { grid-template-columns:minmax(0,1fr); } }
@media (max-width:420px) { .chem-reagent-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
</style>
