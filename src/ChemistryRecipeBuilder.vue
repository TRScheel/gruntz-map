<template>
  <main class="recipe-builder">
    <header class="recipe-heading">
      <div>
        <h1>Chemistry Recipes</h1>
        <p>Build a recipe one step at a time, or plan backward from the product and amount you want.</p>
      </div>
      <q-btn flat no-caps icon="science" href="/chemistry" label="Chemistry Practice" />
    </header>

    <div class="recipe-tools">
      <q-btn outline no-caps icon="folder_open" label="Load / Save" @click="libraryOpen = true" />
      <q-btn outline no-caps icon="link" label="Share link" :disable="!current" @click="share(current)" />
      <q-btn outline no-caps icon="image" label="Image export" :disable="!current" @click="imageOpen = true" />
      <q-btn v-if="shared" color="positive" unelevated no-caps icon="edit" label="Edit a copy" @click="openForEditing(shared, true)" />
    </div>
    <h2 v-if="shared">{{ shared.name }}</h2>
    <q-input v-else v-model="draft.name" label="Recipe title" maxlength="120" outlined dense dark />

    <section v-if="!shared" class="reverse-planner" aria-labelledby="reverse-planner-title">
      <div>
        <h2 id="reverse-planner-title">Plan from a product</h2>
        <p>Choose a product to see a reaction route, required starting materials, and heat or chill steps.</p>
      </div>
      <div class="recipe-fields">
        <label>Product
          <select v-model="reverseProduct" aria-label="Desired product">
            <option value="">Choose a product</option>
            <option v-for="name in reverseRecipeProducts" :key="name">{{ name }}</option>
          </select>
        </label>
        <label>Amount wanted (U)
          <input v-model.number="reverseAmount" type="number" inputmode="decimal" min="0.01" max="10000" step="0.01" />
        </label>
      </div>
      <div v-if="reversePlan" class="reverse-plan" aria-live="polite">
        <p>To make at least {{ units(reversePlan.requested) }} {{ reversePlan.product }}, the game’s whole reaction batches produce {{ units(reversePlan.output) }}.</p>
        <div>
          <h3>Reaction route</h3>
          <ol>
            <li v-for="(reaction, index) in reversePlan.route" :key="`${reaction.name}-${index}`">
              {{ reaction.name }}: {{ reaction.batches }} batch{{ reaction.batches === 1 ? '' : 'es' }} → {{ units(reaction.output) }}
              <template v-if="reaction.minTemperature != null"> · at least {{ reaction.minTemperature }} °C</template>
              <template v-if="reaction.maxTemperature != null"> · at most {{ reaction.maxTemperature }} °C</template>
            </li>
          </ol>
        </div>
        <div>
          <h3>Starting materials</h3>
          <ul><li v-for="(amount, name) in reversePlan.startingMaterials" :key="name">{{ units(amount) }} {{ name }}</li></ul>
        </div>
        <div v-if="Object.keys(reversePlan.catalysts).length">
          <h3>Catalysts to include</h3>
          <ul><li v-for="(amount, name) in reversePlan.catalysts" :key="name">{{ units(amount) }} {{ name }}</li></ul>
        </div>
        <p v-if="reversePlan.minTemperature">Heat the same batch to at least {{ reversePlan.minTemperature }} °C for the full route.</p>
        <p v-if="Object.keys(reversePlan.leftovers).length">Remaining reaction products: {{ Object.entries(reversePlan.leftovers).map(([name, amount]) => `${units(amount)} ${name}`).join(' · ') }}.</p>
      </div>
    </section>

    <ol class="recipe-steps">
      <li v-for="(step, index) in active.steps" :key="step.id || index" class="recipe-step">
        <div class="recipe-step-heading">
          <h2>Step {{ index + 1 }}<template v-if="shared"> · {{ recipeActions[step.action] }}</template></h2>
          <div v-if="!shared" class="recipe-step-tools">
            <q-btn flat round dense icon="arrow_upward" :aria-label="`Move step ${index + 1} up`" :disable="index === 0" @click="moveStep(index, -1)" />
            <q-btn flat round dense icon="arrow_downward" :aria-label="`Move step ${index + 1} down`" :disable="index === draft.steps.length - 1" @click="moveStep(index, 1)" />
            <q-btn flat round dense icon="delete_outline" :aria-label="`Delete step ${index + 1}`" @click="draft.steps.splice(index, 1)" />
          </div>
        </div>
        <template v-if="!shared">
          <div class="recipe-fields">
            <label>Action
              <select v-model="step.action" :aria-label="`Step ${index + 1} action`">
                <option v-for="(label, value) in recipeActions" :key="value" :value="value">{{ label }}</option>
              </select>
            </label>
            <label v-if="step.action !== 'note'">{{ step.action === 'transfer' ? 'Transfer from' : step.action === 'mix' ? 'Add to existing mixture' : 'Mixture' }}
              <select v-model="step.vessel" :aria-label="`Step ${index + 1} mixture`">
                <option value="batch">Batch</option>
                <option value="reserve">Reserve</option>
              </select>
            </label>
          </div>
          <p v-if="step.action === 'mix'" class="recipe-mixture-hint">Each vessel keeps its contents between steps. Choose Batch again to add reagents to the same batch; reactions run on the combined mixture.</p>
          <div v-if="hasReagents(step)" class="recipe-ingredients">
            <div v-for="(reagent, row) in step.reagents" :key="row" class="recipe-reagent">
              <label>Reagent
                <select v-model="reagent.name" :aria-label="`Step ${index + 1} reagent ${row + 1}`">
                  <option value="">Choose a reagent</option>
                  <option v-for="name in reagentOptions" :key="name">{{ name }}</option>
                </select>
              </label>
              <label>Units
                <input v-model.number="reagent.amount" type="number" inputmode="decimal" min="0.01" max="10000" step="0.01"
                  :aria-label="`Step ${index + 1} reagent ${row + 1} units`" />
              </label>
              <q-btn flat round dense icon="remove_circle_outline" :aria-label="`Remove reagent ${row + 1} from step ${index + 1}`"
                :disable="step.reagents.length <= 1" @click="step.reagents.splice(row, 1)" />
            </div>
            <q-btn flat dense no-caps icon="add" label="Add reagent" :disable="step.reagents.length >= maxStepIngredients"
              @click="step.reagents.push(newReagent())" />
          </div>
          <div v-else-if="step.action === 'thermal'" class="recipe-fields">
            <label>Target (°C)
              <input v-model.number="step.temperature" type="number" inputmode="numeric" :min="thermalLimits.min" :max="thermalLimits.max" step="1" />
            </label>
            <p class="recipe-thermal-hint">The mixture keeps its temperature after ejection. Added reagents change it, or use another heat or chill step to set it explicitly.</p>
          </div>
          <div v-else-if="step.action === 'grind'" class="recipe-fields">
            <label>Sample
              <select v-model="step.sample" :aria-label="`Step ${index + 1} grinder sample`">
                <option value="">Choose a sample</option>
                <option v-for="name in Object.keys(grinderSamples)" :key="name">{{ name }}</option>
              </select>
            </label>
            <label>Count
              <input v-model.number="step.count" type="number" inputmode="numeric" min="1" max="16" />
            </label>
          </div>
          <div v-else-if="isPackaging(step)" class="recipe-fields">
            <label>{{ step.action === 'pills' ? 'Pills' : 'Bottles' }}
              <input v-model.number="step.count" type="number" inputmode="numeric" min="1" max="160" />
            </label>
            <label>Units per container
              <input v-model.number="step.amount" type="number" inputmode="decimal" min="0.01" max="60" step="0.01" placeholder="Auto-split" />
            </label>
          </div>
          <q-input v-model="step.note" :label="step.action === 'note' ? 'Instruction' : 'Step note (optional)'" maxlength="500" type="textarea" autogrow outlined dense dark />
        </template>
        <template v-else>
          <p v-if="step.action === 'transfer'">{{ vesselName(step.vessel) }} → {{ step.vessel === 'batch' ? 'Reserve' : 'Batch' }}</p>
          <p v-else-if="step.action !== 'note'">
            {{ vesselName(step.vessel) }}<template v-if="isPackaging(step)"> · {{ step.count }} {{ step.action }}<template v-if="step.amount"> × {{ units(Math.round(step.amount * 100)) }}</template></template>
            <template v-if="step.action === 'thermal'"> · {{ step.temperature }} °C</template>
            <template v-if="step.action === 'grind'"> · {{ step.sample }} ×{{ step.count }}</template>
          </p>
          <ul v-if="hasReagents(step)" class="recipe-components">
            <li v-for="(reagent, row) in step.reagents" :key="row">{{ units(Math.round(reagent.amount * 100)) }} {{ reagent.name }}</li>
          </ul>
          <p v-if="step.note" class="recipe-note">{{ step.note }}</p>
        </template>

        <dl class="recipe-result" aria-label="After this step">
          <div><dt>Batch after step</dt><dd>{{ describeRecipeVessel(results[index], 'batch') }}</dd></div>
          <div><dt>Reserve after step</dt><dd>{{ describeRecipeVessel(results[index], 'reserve') }}</dd></div>
          <div v-if="results[index].packed"><dt>Packaged</dt><dd>{{ step.count }} {{ step.action }} × {{ units(results[index].dose) }} · {{ describe(results[index].packed) }} total</dd></div>
        </dl>
        <p v-for="pending in pendingReactions(results[index], step.vessel)" :key="pending.name" class="recipe-thermal-hint">
          The mixture can make {{ pending.name }}, but it needs to be {{ pending.direction }} {{ pending.temperature }} °C. Add a Heat or chill step for {{ vesselName(step.vessel) }}.
        </p>
        <p v-if="results[index].issue" class="recipe-warning">{{ results[index].issue }}</p>
      </li>
    </ol>
    <q-btn v-if="!shared" color="positive" unelevated no-caps icon="add" label="Add step" :disable="draft.steps.length >= maxRecipeSteps" @click="draft.steps.push(newStep())" />
    <p v-if="!shared && !current && draft.steps.length" class="recipe-hint">Complete each step to save or share the recipe.</p>

    <ChemistryRecipeImage v-if="imageOpen" v-model="imageOpen" :recipe="current" />
    <LoadoutLibrary v-model="libraryOpen" recipes :current="current" @load="openForEditing" @saved="renameDraft" @share="share" />
    <q-dialog v-model="shareOpen">
      <q-card dark class="recipe-share">
        <q-card-section><h2>Share recipe</h2></q-card-section>
        <q-card-section>
          <q-input :model-value="shareUrl" label="Recipe link" readonly outlined dense dark @focus="$event.target.select()" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Close" v-close-popup />
          <q-btn color="positive" unelevated no-caps icon="content_copy" label="Copy link" @click="copyLink" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <q-dialog v-model="replaceOpen">
      <q-card dark class="recipe-share">
        <q-card-section><h2>Replace your draft?</h2></q-card-section>
        <q-card-section>Opening this recipe for editing will replace the draft in this browser.</q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancel" v-close-popup />
          <q-btn color="positive" unelevated no-caps label="Replace draft" @click="replaceDraft" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </main>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useQuasar } from 'quasar';
import LoadoutLibrary from './LoadoutLibrary.vue';
import ChemistryRecipeImage from './ChemistryRecipeImage.vue';
import { grinderSamples, roomTemperature, thermalLimits, units } from './chemistry-practice.js';
import {
  makeRecipeLink, maxRecipeSteps, maxStepIngredients, pendingReactions, planReverseRecipe, readRecipeLink, reagentOptions, reverseRecipeProducts, recipeActions,
  describeMixture as describe, describeRecipeVessel, recipeVesselName as vesselName, summarizeRecipe, validateRecipe,
} from './chemistry-recipes.js';

const $q = useQuasar();
const draftKey = 'gruntzmapper-chemistry-recipe-draft-v1';
let nextId = 0;
const newReagent = () => ({ name: '', amount: '' });
const newStep = () => ({
  id: ++nextId, action: 'mix', vessel: 'batch', reagents: [newReagent(), newReagent()],
  count: 1, amount: '', temperature: roomTemperature, sample: '', note: '',
});
const buildDraft = (name, steps) => ({ kind: 'gruntzmapper-chemistry-recipe', version: 1, name, steps });
const hasReagents = ({ action }) => action === 'mix' || action === 'remove';
const isPackaging = ({ action }) => action === 'pills' || action === 'bottles';

function readDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey));
    if (saved?.version === 1 && Array.isArray(saved.steps) && typeof saved.name === 'string') {
      const steps = saved.steps.slice(0, maxRecipeSteps).map((step) => {
        const initial = newStep();
        return {
          ...initial, ...step, id: initial.id,
          action: Object.hasOwn(recipeActions, step?.action) ? step.action : initial.action,
          vessel: step?.vessel === 'reserve' ? 'reserve' : 'batch',
          reagents: Array.isArray(step?.reagents) ? step.reagents.filter(Boolean).slice(0, maxStepIngredients) : initial.reagents,
        };
      });
      return buildDraft(saved.name, steps);
    }
  } catch {
    // The editor can start with a fresh recipe if storage is unavailable.
  }
  return buildDraft('', [newStep()]);
}

const draft = ref(readDraft());
const shared = shallowRef(null);
const active = computed(() => shared.value || draft.value);
const results = computed(() => summarizeRecipe(active.value.steps));
const reverseProduct = ref('');
const reverseAmount = ref(30);
const reversePlan = computed(() => planReverseRecipe(reverseProduct.value, reverseAmount.value));
const current = computed(() => {
  try {
    const steps = active.value.steps.map((step) => hasReagents(step) ? {
      ...step, reagents: step.reagents.filter(({ name, amount }) => name || amount !== ''),
    } : step);
    return validateRecipe({ ...active.value, steps });
  } catch {
    return null;
  }
});
const imageOpen = ref(false);
const libraryOpen = ref(false);
const shareOpen = ref(false);
const shareUrl = ref('');
const replaceOpen = ref(false);
let copyToEdit;
watch(draft, (value) => {
  try { localStorage.setItem(draftKey, JSON.stringify(value)); } catch { /* JSON and links remain available. */ }
}, { deep: true });

function moveStep(index, change) {
  const [step] = draft.value.steps.splice(index, 1);
  draft.value.steps.splice(index + change, 0, step);
}

function renameDraft(name) {
  if (!shared.value) draft.value.name = name;
}

function openForEditing(document, confirmReplace = false) {
  copyToEdit = document;
  const hasDraft = draft.value.name.trim() || draft.value.steps.some((step) =>
    step.action !== 'mix' || step.note.trim() || step.reagents.some(({ name, amount }) => name || amount !== ''));
  if (confirmReplace && hasDraft) replaceOpen.value = true;
  else replaceDraft();
}

function replaceDraft() {
  const { name, steps } = copyToEdit;
  draft.value = buildDraft(name, steps.map((step) => ({ ...newStep(), ...structuredClone(step) })));
  replaceOpen.value = false;
  shared.value = null;
  if (location.hash.startsWith('#recipe=')) history.replaceState(history.state, '', location.pathname + location.search);
}

function notify(message, color) {
  $q.notify({ message, color, position: 'bottom' });
}

async function openSharedRecipe() {
  const url = location.href;
  try {
    const document = await readRecipeLink(url);
    if (url === location.href) shared.value = document;
  } catch {
    if (url !== location.href) return;
    shared.value = null;
    notify('This recipe link could not be opened.', 'negative');
  }
}

async function share(document) {
  try {
    shareUrl.value = await makeRecipeLink(document);
    shareOpen.value = true;
  } catch (error) {
    notify(error.message, 'negative');
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    notify('Recipe link copied.', 'positive');
  } catch {
    notify('Select and copy the recipe link from the field.', 'info');
  }
}

onMounted(() => {
  openSharedRecipe();
  window.addEventListener('hashchange', openSharedRecipe);
});
onUnmounted(() => window.removeEventListener('hashchange', openSharedRecipe));
</script>

<style scoped>
.recipe-builder { display:grid; gap:var(--space-3); max-width:850px; margin:auto; }
.recipe-heading,.recipe-step-heading,.recipe-tools,.recipe-step-tools { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); }
.recipe-heading,.recipe-step-heading { justify-content:space-between; }
h1,h2,p { margin:0; }
h1 { font-size:clamp(1.6rem,5vw,2.5rem); line-height:1.15; }
h2 { font-size:1.15rem; line-height:1.3; }
p,.recipe-result dt { color:var(--color-text-soft); }
.recipe-steps { display:grid; gap:var(--space-3); list-style:none; padding:0; margin:0; }
.recipe-step { display:grid; gap:var(--space-3); min-width:0; padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); overflow-wrap:anywhere; }
.recipe-fields,.recipe-reagent { display:grid; align-items:end; gap:var(--space-2); grid-template-columns:repeat(2,minmax(0,1fr)); }
.recipe-thermal-hint { grid-column:1 / -1; }
.reverse-planner { display:grid; gap:var(--space-2); padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.reverse-planner h2,.reverse-planner h3 { margin:0; }
.reverse-planner h3 { font-size:1rem; }
.reverse-plan { display:grid; gap:var(--space-2); padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.reverse-plan ol,.reverse-plan ul { margin:0; padding-inline-start:var(--space-4); }
.recipe-mixture-hint { font-size:.9rem; }
.recipe-ingredients { display:grid; justify-items:start; gap:var(--space-2); }
.recipe-reagent { width:100%; grid-template-columns:minmax(0,1fr) minmax(65px,110px) auto; }
.recipe-step label { display:grid; gap:var(--space-1); }
.recipe-step :is(input[type=number],select) { width:100%; min-height:var(--height-toolbar); padding:var(--space-1) var(--space-2); font:inherit; color:inherit; color-scheme:dark; background:var(--color-surface-control); border:1px solid var(--color-border-divider); border-radius:var(--radius-control); }
.recipe-result { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr)); gap:var(--space-2); margin:0; padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.recipe-result dt { font-weight:650; }
.recipe-result dd { margin:0; }
.recipe-components { margin:0; padding-inline-start:var(--space-4); }
.recipe-note { white-space:pre-wrap; }
.recipe-warning { color:#ffbc87; }
.recipe-builder > .q-btn { justify-self:start; }
.recipe-share { width:min(520px,100%); background:var(--color-surface-dialog); }
</style>
