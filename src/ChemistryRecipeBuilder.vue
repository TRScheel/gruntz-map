<template>
  <main class="recipe-builder">
    <header class="recipe-heading">
      <div>
        <h1>Chemistry Recipes</h1>
        <p>Build a recipe one step at a time, or plan backward from the product and amount you want.</p>
      </div>
    </header>

    <div class="recipe-tools">
      <q-btn outline no-caps icon="note_add" label="New recipe" @click="startNewRecipe" />
      <q-btn outline no-caps icon="folder_open" label="Load / Save" @click="libraryOpen = true" />
      <q-btn outline no-caps icon="link" label="Share link" :disable="!current" @click="share(current)" />
      <q-btn outline no-caps icon="image" label="Image export" :disable="!current" @click="imageOpen = true" />
      <q-btn v-if="shared" color="positive" unelevated no-caps icon="edit" label="Edit a copy" @click="openForEditing(shared, true)" />
    </div>
    <h2 v-if="shared">{{ shared.name }}</h2>
    <q-input v-else v-model="draft.name" label="Recipe title" maxlength="120" outlined dense dark />

    <section v-if="!shared" class="recipe-container-setup" aria-labelledby="recipe-container-title">
      <div>
        <h2 id="recipe-container-title">Lab containers</h2>
        <p>Start with a 120 U lab beaker, available in chemistry labs except on Khe. Add containers as needed; the 500 U ATM beaker, 60 U beaker, and 60 U flask are options too.</p>
      </div>
      <div v-for="(container, vessel) in draft.containers" :key="vessel" class="recipe-container-row">
        <label>Label<input v-model="draft.containers[vessel].label" maxlength="40" /></label>
        <label>Container
          <select v-model="draft.containers[vessel].type" @change="updateVesselType(vessel)">
            <option v-for="option in chemistryVesselOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <label>Get it from
          <select v-model="draft.containers[vessel].source">
            <option v-for="option in vesselSourceOptions(draft.containers[vessel].type)" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <q-btn flat round dense icon="delete_outline" :aria-label="`Remove ${container.label}`" :disable="Object.keys(draft.containers).length <= 1" @click="removeContainer(vessel)" />
      </div>
      <q-btn flat dense no-caps icon="add" label="Add container" :disable="Object.keys(draft.containers).length >= 8" @click="addContainer" />
    </section>
    <q-btn-toggle v-if="!shared" v-model="recipeMode" spread no-caps unelevated color="dark" text-color="primary"
      toggle-color="positive" toggle-text-color="dark" class="recipe-mode-toggle"
      :options="[{ label: 'Write steps', value: 'steps', icon: 'format_list_numbered' }, { label: 'Build from a filled container', value: 'formulation', icon: 'science' }]" />

    <section v-if="!shared && recipeMode === 'formulation'" class="reverse-planner" aria-labelledby="reverse-planner-title">
      <div>
        <h2 id="reverse-planner-title">Build a filled container</h2>
        <p>Enter each product amount per container (or per pill). Generate the synthesis and filling steps, then export the recipe image. In-game reaction chemistry can consume products when they are combined, so incompatible mixtures are rejected.</p>
      </div>
      <div class="recipe-fields">
        <label>Container
          <select v-model="containerKey" aria-label="Final container">
            <option v-for="(container, key) in formulationContainers" :key="key" :value="key">{{ container.label }} · {{ units(container.capacity) }} max</option>
          </select>
        </label>
        <label>{{ containerKey === 'pillBottle' ? 'Pills in bottle' : containerKey === 'pill' ? 'Pills to make' : containerKey === 'bottle' ? 'Bottles to fill' : 'Containers to fill' }}
          <input v-model.number="containerCount" type="number" inputmode="numeric" min="1" :max="formulationContainers[containerKey].maxCount" step="1" />
        </label>
      </div>
      <div class="formulation-products">
        <div v-for="(item, index) in formulationItems" :key="item.id" class="formulation-product">
          <label>Product {{ index + 1 }}
            <select v-model="item.product" :aria-label="`Product ${index + 1}`" @change="updateProductSelection(item)">
              <option value="">Choose product</option>
              <option v-for="name in availableRecipeProducts" :key="name">{{ name }}</option>
            </select>
          </label>
          <label>Units per container
            <input v-model.number="item.amount" type="number" inputmode="decimal" min="0.01" max="60" step="0.01" />
          </label>
          <label v-if="productSourceOptions(item).length > 1">Source
            <select v-model="item.source" :aria-label="`${item.product} source`">
              <option v-for="option in productSourceOptions(item)" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
          <q-btn flat round dense icon="remove_circle_outline" :aria-label="`Remove product ${index + 1}`" :disable="formulationItems.length <= 1"
            @click="formulationItems.splice(index, 1)" />
        </div>
      </div>
      <q-btn flat dense no-caps icon="add" label="Add product" :disable="formulationItems.length >= 8" @click="addFormulationItem" />
      <div v-for="plan in formulationPlans" :key="plan.id" class="reverse-plan">
        <template v-if="plan.result">
          <h3>{{ plan.product }} · {{ units(plan.requested) }} total</h3>
          <ol v-if="plan.result.route.length">
            <li v-for="reaction in plan.result.route" :key="reaction.name">
              {{ reaction.name }}: {{ reaction.batches }} batch{{ reaction.batches === 1 ? '' : 'es' }} → {{ units(reaction.output) }}
              <template v-if="reaction.minTemperature != null"> · at least {{ reaction.minTemperature }} °C</template>
              <template v-if="reaction.maxTemperature != null"> · at most {{ reaction.maxTemperature }} °C</template>
            </li>
          </ol>
          <p v-else>Use {{ plan.product }} directly from stock.</p>
          <div v-if="Object.keys(formulationInputs(plan.result)).length">
            <h3>Starting materials</h3>
            <div class="formulation-materials">
              <div v-for="(amount, name) in formulationInputs(plan.result)" :key="name" class="formulation-material">
                <strong>{{ units(amount) }} {{ name }}</strong>
                <label>Source
                  <select v-model="formulationMaterialSources[name]">
                    <option v-for="option in chemistrySourceOptions(name, purchaseCatalog)" :key="option.value" :value="option.value">{{ option.label }}</option>
                  </select>
                </label>
                <label>Container
                  <select v-model="formulationSourceContainers[name]"><option v-for="container in sourceContainers" :key="container">{{ container }}</option></select>
                </label>
              </div>
            </div>
          </div>
          <div v-for="(source, name) in plan.result.sourceChoices" :key="name">
            <template v-if="intermediateSourceOptions(plan, name).length > 1">
            <label>How to get {{ name }}
              <select v-model="routeSources[name]" :aria-label="`${name} source method`">
                <option v-for="option in intermediateSourceOptions(plan, name)" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </label>
            </template>
          </div>
        </template>
        <p v-else>{{ plan.product || 'Choose a product' }}: {{ plan.error || 'Select a product and amount to see its route.' }}</p>
      </div>
      <p class="formulation-total">Mixture per unit: {{ units(formulationVolume) }} / {{ units(formulationContainers[containerKey].capacity) }}</p>
      <q-btn color="positive" unelevated no-caps icon="auto_fix_high" label="Generate recipe steps" :disable="!canGenerateFormulation" @click="generateFormulation" />
      <p v-if="formulationError || formulationBlockReason" class="recipe-warning">{{ formulationError || formulationBlockReason }}</p>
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
              <select v-model="step.action" :aria-label="`Step ${index + 1} action`" @change="updateStepAction(step)">
                <option v-if="step.action === 'pillBottles'" value="pillBottles">{{ recipeActions.pillBottles }}</option>
                <option v-for="option in recipeActionOptions" :key="option.value" :value="option.value"
                  :disabled="option.value === 'transfer' && Object.keys(draft.containers).length < 2">{{ option.label }}</option>
              </select>
            </label>
            <label v-if="step.action !== 'note'">{{ step.action === 'transfer' ? 'Move contents from' : step.action === 'mix' ? 'Put into container' : 'Container' }}
              <select v-model="step.vessel" :aria-label="`Step ${index + 1} mixture`">
                <option v-for="(container, vessel) in draft.containers" :key="vessel" :value="vessel">{{ vesselDescription(vessel) }}</option>
              </select>
            </label>
            <label v-if="step.action === 'transfer'">Move into
              <select v-model="step.targetVessel" :aria-label="`Step ${index + 1} transfer destination`">
                <option v-for="(container, vessel) in draft.containers" :key="vessel" :value="vessel" :disabled="vessel === step.vessel">{{ vesselDescription(vessel) }}</option>
              </select>
            </label>
          </div>
          <p v-if="step.action === 'mix'" class="recipe-mixture-hint">Each container keeps its contents between steps. Add more ingredients to the same container to continue that mixture.</p>
          <div v-if="hasReagents(step)" class="recipe-ingredients">
            <div v-for="(reagent, row) in step.reagents" :key="row" class="recipe-reagent">
              <label>Reagent
                <select v-model="reagent.name" :aria-label="`Step ${index + 1} reagent ${row + 1}`" @change="updateReagentName(reagent)">
                  <option value="">Choose a reagent</option>
                  <option v-for="name in availableRecipeReagents" :key="name">{{ name }}</option>
                </select>
              </label>
              <label>Units
                <input v-model.number="reagent.amount" type="number" inputmode="decimal" min="0.01" max="10000" step="0.01"
                  :aria-label="`Step ${index + 1} reagent ${row + 1} units`" />
              </label>
              <label v-if="step.action === 'mix'">Source
                <select v-model="reagent.source" :aria-label="`Step ${index + 1} ${reagent.name || 'reagent'} source`">
                  <option v-for="option in chemistrySourceOptions(reagent.name, purchaseCatalog)" :key="option.value" :value="option.value">{{ option.label }}</option>
                </select>
              </label>
              <label v-if="step.action === 'mix'">From container
                <select v-model="reagent.sourceContainer" :aria-label="`Step ${index + 1} ${reagent.name || 'reagent'} container`">
                  <option v-for="container in sourceContainers" :key="container">{{ container }}</option>
                </select>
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
            <label v-if="step.action === 'fill'">Container
              <select v-model="step.container" :aria-label="`Step ${index + 1} container`">
                <option v-for="(container, key) in formulationContainers" :key="key" :value="key">{{ container.label }} · {{ units(container.capacity) }} max</option>
              </select>
            </label>
            <label>{{ step.action === 'pills' ? (step.bottlePills ? 'Pill bottles' : 'Pills') : step.container === 'pill' || step.container === 'pillBottle' ? 'Pills' : step.action === 'fill' ? 'Containers' : 'Bottles' }}
              <input v-model.number="step.count" type="number" inputmode="numeric" min="1" :max="step.action === 'fill' ? formulationContainers[step.container]?.maxCount : 160" />
            </label>
            <label>{{ step.action === 'pills' || step.container === 'pillBottle' ? 'Units per pill' : 'Units per container' }}
              <input v-model.number="step.amount" type="number" inputmode="decimal" min="0.01" :max="step.action === 'fill' ? formulationContainers[step.container]?.capacity / 100 : 60" step="0.01" placeholder="Auto-split" />
            </label>
            <template v-if="step.action === 'pills' && step.bottlePills">
              <label>Pills per bottle<input v-model.number="step.pillsPerBottle" type="number" inputmode="numeric" min="1" max="16" /></label>
              <label>Keep for yourself<input v-model.number="step.keep" type="number" inputmode="numeric" min="0" :max="step.count" /></label>
              <label>Get pill bottles from
                <select v-model="step.source">
                  <option v-for="option in pillBottleSourceOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
                </select>
              </label>
            </template>
          </div>
          <div v-else-if="step.action === 'pillBottles'" class="recipe-fields">
            <label>Number of pill bottles<input v-model.number="step.count" type="number" inputmode="numeric" min="1" max="160" /></label>
            <label>Pills per bottle<input v-model.number="step.pillsPerBottle" type="number" inputmode="numeric" min="1" max="16" /></label>
            <label>Keep for yourself<input v-model.number="step.keep" type="number" inputmode="numeric" min="0" :max="step.count" /></label>
            <label>Get pill bottles from
              <select v-model="step.source">
                <option v-for="option in pillBottleSourceOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </label>
          </div>
          <q-input v-model="step.note" :label="step.action === 'note' ? 'Instruction' : 'Step note (optional)'" maxlength="500" type="textarea" autogrow outlined dense dark />
        </template>
        <template v-else>
          <p v-if="step.action === 'transfer'">{{ vesselDescription(step.vessel) }} → {{ vesselDescription(step.targetVessel) }}</p>
          <p v-else-if="step.action !== 'note'">
            {{ vesselDescription(step.vessel) }}<template v-if="isPackaging(step)"> · {{ step.count }} {{ step.action }}<template v-if="step.amount"> × {{ units(Math.round(step.amount * 100)) }}</template></template>
            <template v-if="step.action === 'fill'"> · {{ formulationContainers[step.container]?.label }}</template>
            <template v-if="step.action === 'thermal'"> · {{ step.temperature }} °C</template>
            <template v-if="step.action === 'grind'"> · {{ step.sample }} ×{{ step.count }}</template>
            <template v-if="step.action === 'keep'"> · Take this filled container with you</template>
          </p>
          <ul v-if="hasReagents(step)" class="recipe-components">
            <li v-for="(reagent, row) in step.reagents" :key="row">{{ units(Math.round(reagent.amount * 100)) }} {{ reagent.name }} · {{ sourceLabel(reagent.source) }} · {{ reagent.sourceContainer }}</li>
          </ul>
          <p v-if="step.action === 'pillBottles'">{{ step.count }} pill bottles · {{ step.pillsPerBottle }} pills per bottle · keep {{ step.keep }} · {{ sourceLabel(step.source) }}</p>
          <p v-if="step.note" class="recipe-note">{{ step.note }}</p>
        </template>

        <dl class="recipe-result" aria-label="After this step">
          <div v-for="(container, vessel) in active.containers" :key="vessel"><dt>{{ container.label }} after step</dt><dd>{{ describeRecipeVessel(results[index], vessel) }}</dd></div>
          <div v-if="results[index].packed"><dt>{{ step.action === 'pills' ? (step.bottlePills ? 'Pills made' : 'Packaged') : 'Packaged' }}</dt><dd>{{ step.action === 'pills' && step.bottlePills ? `${step.count * step.pillsPerBottle} pills · ${step.count} bottles × ${step.pillsPerBottle} · ${units(results[index].dose)} each` : `${step.count} ${step.action} × ${units(results[index].dose)}` }} · {{ describe(results[index].packed) }} total</dd></div>
          <div v-if="results[index].bottled"><dt>Finished bottles</dt><dd>{{ results[index].bottled.count }} × {{ results[index].bottled.pillsPerBottle }} pills · keep {{ results[index].bottled.keep }}, leave {{ results[index].bottled.left }}</dd></div>
          <div v-if="results[index].kept"><dt>Take with you</dt><dd>{{ active.containers[results[index].kept.vessel]?.label }} · {{ chemistryVessels[active.containers[results[index].kept.vessel]?.type]?.label }} · {{ describe(results[index].kept.mixture) }}</dd></div>
        </dl>
        <p v-for="pending in pendingReactions(results[index], step.vessel)" :key="pending.name" class="recipe-thermal-hint">
          The mixture can make {{ pending.name }}, but it needs to be {{ pending.direction }} {{ pending.temperature }} °C. Add a Heat or chill step for {{ vesselDescription(step.vessel) }}.
        </p>
        <p v-if="results[index].issue" class="recipe-warning">{{ results[index].issue }}</p>
      </li>
    </ol>
    <section v-if="!shared && current" class="recipe-cost" aria-live="polite">
      <h2>Estimated material cost</h2>
      <p v-if="!purchaseCatalog">Purchase prices are loading.</p>
      <p v-else-if="!recipeCost.selectedCount">All ingredients and containers are marked as sourced in game.</p>
      <div v-else class="recipe-cost-receipt">
        <ul class="recipe-cost-items"><li v-for="entry in recipeCost.packages" :key="entry.id"><span>{{ entry.vendor.toUpperCase() }} · {{ entry.name }} × {{ entry.count }}</span><strong>{{ money(entry.total) }}</strong></li></ul>
        <dl class="recipe-cost-totals">
          <div><dt>ATM purchases</dt><dd>{{ money(recipeCost.atm) }}</dd></div>
          <div><dt>ATM delivery</dt><dd>{{ money(recipeCost.fee) }}</dd></div>
          <div><dt>QM purchases</dt><dd>{{ money(recipeCost.qm) }}</dd></div>
          <div class="recipe-cost-total"><dt>Total</dt><dd>{{ money(recipeCost.total) }}</dd></div>
        </dl>
      </div>
    </section>
    <q-btn v-if="!shared" color="positive" unelevated no-caps icon="add" label="Add step" :disable="draft.steps.length >= maxRecipeSteps" @click="draft.steps.push(newStep())" />
    <p v-if="!shared && !current && draft.steps.length" class="recipe-hint">Complete each step to save or share the recipe.</p>

    <ChemistryRecipeImage v-if="imageOpen" v-model="imageOpen" :recipe="current" :catalog="purchaseCatalog" />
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
    <q-dialog v-model="newRecipeOpen">
      <q-card dark class="recipe-share">
        <q-card-section><h2>Start a new recipe?</h2></q-card-section>
        <q-card-section>This will replace the current draft with a blank recipe. Your saved recipes will not be affected.</q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancel" v-close-popup />
          <q-btn color="positive" unelevated no-caps label="New recipe" @click="resetToNewRecipe" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <q-dialog v-model="formulationReplaceOpen">
      <q-card dark class="recipe-share">
        <q-card-section><h2>Replace recipe steps?</h2></q-card-section>
        <q-card-section>Generating this formulation will replace the current draft steps.</q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancel" v-close-popup />
          <q-btn color="positive" unelevated no-caps label="Generate recipe" @click="applyFormulation" />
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
import { reactions } from './chemistry-medicines.js';
import {
  buildFormulationSteps, canSourceReagentDirectly, chemistryVessels, defaultRecipeVessels, formulationContainers, makeRecipeLink, materialSources, maxRecipeSteps, maxStepIngredients,
  configureRecipeSourceability, pendingReactions, planReverseRecipe, readRecipeLink, reagentOptions, reverseRecipeProducts, recipeActionOptions, recipeActions,
  describeMixture as describe, describeRecipeVessel, sourceContainers, summarizeRecipe, validateRecipe,
} from './chemistry-recipes.js';
import { chemistrySourceOptions, chemistryVesselOptions, quoteChemistryRecipe, chemistryVesselSourceOptions, chemistryPillBottleSourceOptions } from './chemistry-sourcing.js';

const $q = useQuasar();
const draftKey = 'gruntzmapper-chemistry-recipe-draft-v1';
let nextId = 0;
let nextContainerId = 2;
const newReagent = () => ({ name: '', amount: '', source: 'sourced', sourceContainer: sourceContainers[0] });
const newStep = () => ({
  id: ++nextId, action: 'mix', vessel: 'batch', reagents: [newReagent(), newReagent()],
  count: 1, amount: '', bottlePills: true, pillsPerBottle: 16, keep: 1, source: 'sourced', sourceContainer: sourceContainers[0], targetVessel: 'reserve',
  temperature: roomTemperature, sample: '', note: '',
});
const buildDraft = (name, steps, containers = structuredClone(defaultRecipeVessels)) => ({ kind: 'gruntzmapper-chemistry-recipe', version: 1, name, steps, containers });
const hasReagents = ({ action }) => action === 'mix' || action === 'remove';
const isPackaging = ({ action }) => action === 'pills' || action === 'bottles' || action === 'fill';

function readDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey));
    if (saved?.version === 1 && Array.isArray(saved.steps) && typeof saved.name === 'string') {
      const containers = { ...structuredClone(defaultRecipeVessels), ...saved.containers };
      if (saved.steps.some((step) => step?.vessel === 'reserve' || step?.targetVessel === 'reserve') && !containers.reserve) {
        containers.reserve = { label: 'Container B', type: 'beaker120', source: 'sourced' };
      }
      const steps = saved.steps.slice(0, maxRecipeSteps).map((step, index) => {
        const initial = newStep();
        return {
          ...initial, ...step, id: initial.id,
          action: Object.hasOwn(recipeActions, step?.action) ? step.action : initial.action,
          vessel: Object.hasOwn(containers, step?.vessel) ? step.vessel : Object.keys(containers)[0],
          targetVessel: step?.targetVessel || Object.keys(containers).find((id) => id !== step?.vessel) || '',
          bottlePills: typeof step?.bottlePills === 'boolean' ? step.bottlePills
            : !saved.steps.slice(index + 1).some((entry) => entry?.action === 'pillBottles'),
          reagents: Array.isArray(step?.reagents) ? step.reagents.filter(Boolean).slice(0, maxStepIngredients).map((reagent) => ({ ...newReagent(), ...reagent })) : initial.reagents,
        };
      });
      return buildDraft(saved.name, steps, containers);
    }
  } catch {
    // The editor can start with a fresh recipe if storage is unavailable.
  }
  return buildDraft('', [newStep()]);
}

const draft = ref(readDraft());
const shared = shallowRef(null);
const active = computed(() => shared.value || draft.value);
const results = computed(() => summarizeRecipe(active.value.steps, active.value.containers || defaultRecipeVessels));
const recipeMode = ref('steps');
const purchaseCatalog = shallowRef(null);
const sourceableReagents = ref(null);
const availableRecipeReagents = computed(() => sourceableReagents.value
  ? reagentOptions.filter((name) => sourceableReagents.value.has(name)) : reagentOptions);
const availableRecipeProducts = computed(() => sourceableReagents.value
  ? reverseRecipeProducts.filter((name) => sourceableReagents.value.has(name)) : reverseRecipeProducts);
let nextFormulationId = 0;
const newFormulationItem = () => ({ id: ++nextFormulationId, product: '', amount: 1, source: 'synthesize' });
const formulationItems = ref([newFormulationItem()]);
const formulationMaterialSources = ref({});
const formulationSourceContainers = ref({});
const containerKey = ref('syringe');
const containerCount = ref(1);
const routeSources = ref({});
const formulationError = ref('');
const formulationReplaceOpen = ref(false);
let pendingFormulationSteps = [];
const formulationVolume = computed(() => formulationItems.value.reduce((total, item) => total + (Number(item.amount) || 0), 0));
const formulationPreferences = computed(() => Object.fromEntries([
  ...Object.entries(routeSources.value),
  ...formulationItems.value.map(({ product, source }) => [product, source]),
]));
const formulationPlans = computed(() => formulationItems.value.map((item) => ({
  ...item,
  result: item.product && Number(item.amount) > 0 ? planReverseRecipe(item.product, Number(item.amount) * containerCount.value, formulationPreferences.value) : null,
  error: item.product && !availableRecipeProducts.value.includes(item.product) ? 'This product has no source or complete synthesis route.' : '',
})));
const formulationBlockReason = computed(() => {
  if (!formulationItems.value.every(({ product, amount }) => product && Number(amount) > 0)
    || !Number.isInteger(containerCount.value) || containerCount.value < 1
    || containerCount.value > formulationContainers[containerKey.value].maxCount
    || formulationVolume.value > formulationContainers[containerKey.value].capacity / 100) return '';
  try {
    buildFormulationSteps(formulationItems.value, containerKey.value, containerCount.value, formulationPreferences.value,
      {}, {}, draft.value.containers);
    return '';
  } catch (error) {
    return error.message;
  }
});
const canGenerateFormulation = computed(() => !formulationBlockReason.value
  && formulationItems.value.every(({ product, amount }) => product && Number(amount) > 0)
  && formulationPlans.value.every(({ result }) => result));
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
const recipeCost = computed(() => current.value && purchaseCatalog.value
  ? quoteChemistryRecipe({ ...current.value, containers: draft.value.containers }, purchaseCatalog.value)
  : { packages: [], atm: 0, qm: 0, fee: 0, total: 0, selectedCount: 0 });
const pillBottleSourceOptions = computed(() => chemistryPillBottleSourceOptions(purchaseCatalog.value));
function vesselSourceOptions(type) { return chemistryVesselSourceOptions(type, purchaseCatalog.value); }
function vesselDescription(id) {
  const vessel = active.value.containers?.[id];
  if (!vessel) return 'Choose another container';
  return `${vessel.label} · ${chemistryVessels[vessel.type].label} · ${sourceLabel(vessel.source)}`;
}
function updateVesselType(id) {
  const vessel = draft.value.containers[id];
  if (!vesselSourceOptions(vessel.type).some(({ value }) => value === vessel.source)) vessel.source = 'sourced';
}
function updateStepAction(step) {
  if (step.action === 'transfer' && (!Object.hasOwn(draft.value.containers, step.targetVessel) || step.targetVessel === step.vessel)) {
    step.targetVessel = Object.keys(draft.value.containers).find((id) => id !== step.vessel) || '';
  }
}
function sourceLabel(source) { return materialSources[source] || 'Sourced in game'; }
function money(cents) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((cents || 0) / 100); }
function updateReagentName(reagent) {
  if (!chemistrySourceOptions(reagent.name, purchaseCatalog.value).some(({ value }) => value === reagent.source)) reagent.source = 'sourced';
}
function addContainer() {
  let id = `container-${nextContainerId++}`;
  while (Object.hasOwn(draft.value.containers, id)) id = `container-${nextContainerId++}`;
  let ordinal = Object.keys(draft.value.containers).length + 1;
  let label = `Container ${String.fromCharCode(64 + ordinal)}`;
  while (Object.values(draft.value.containers).some((container) => container.label === label)) {
    ordinal += 1;
    label = `Container ${String.fromCharCode(64 + ordinal)}`;
  }
  draft.value.containers[id] = { label, type: 'beaker60', source: 'sourced' };
  for (const step of draft.value.steps) {
    if (step.action === 'transfer' && !step.targetVessel) step.targetVessel = id;
  }
}
function removeContainer(id) {
  const remaining = Object.keys(draft.value.containers).filter((vessel) => vessel !== id);
  if (!remaining.length) return;
  const replacement = remaining[0];
  delete draft.value.containers[id];
  for (const step of draft.value.steps) {
    if (step.vessel === id) step.vessel = replacement;
    if (step.targetVessel === id || step.targetVessel === step.vessel) {
      step.targetVessel = remaining.find((vessel) => vessel !== step.vessel) || '';
    }
  }
}
const imageOpen = ref(false);
const libraryOpen = ref(false);
const shareOpen = ref(false);
const shareUrl = ref('');
const replaceOpen = ref(false);
const newRecipeOpen = ref(false);
let copyToEdit;
watch(draft, (value) => {
  try { localStorage.setItem(draftKey, JSON.stringify(value)); } catch { /* JSON and links remain available. */ }
}, { deep: true });

function addFormulationItem() {
  formulationItems.value.push(newFormulationItem());
}

function updateProductSelection(item) {
  routeSources.value = {};
  const options = sourceOptions(item.product, Number(item.amount), item.product, {});
  item.source = options.find(({ value }) => value === 'stock')?.value || options[0]?.value
    || (canSourceReagentDirectly(item.product) ? 'stock' : 'synthesize');
}

function sourceOptions(product, amount, sourceName, preferences) {
  const options = [];
  for (const value of ['stock', 'synthesize']) {
    if (value === 'stock' && !canSourceReagentDirectly(sourceName)) continue;
    try {
      buildFormulationSteps([{ product, amount }], containerKey.value, containerCount.value, { ...preferences, [sourceName]: value },
        {}, {}, draft.value.containers);
      options.push({ value, label: value === 'stock' ? `Use ${sourceName} stock` : `Make ${sourceName}` });
    } catch {
      // Keep only source choices that produce the requested mixture in the game reaction simulator.
    }
  }
  return options;
}

function formulationInputs(plan) {
  const inputs = { ...plan.startingMaterials };
  for (const [name, amount] of Object.entries(plan.catalysts || {})) inputs[name] = Math.max(inputs[name] || 0, amount);
  return inputs;
}

function productSourceOptions(item) {
  if (!item.product || !Object.hasOwn(reactions, item.product) || !canSourceReagentDirectly(item.product)) return [];
  return sourceOptions(item.product, Number(item.amount), item.product, formulationPreferences.value);
}

function intermediateSourceOptions(plan, reagent) {
  return sourceOptions(plan.product, Number(plan.amount), reagent, formulationPreferences.value);
}

function generateFormulation() {
  formulationError.value = '';
  try {
    pendingFormulationSteps = buildFormulationSteps(formulationItems.value, containerKey.value, containerCount.value,
      formulationPreferences.value, formulationMaterialSources.value, formulationSourceContainers.value, draft.value.containers);
    const hasContent = draft.value.name.trim() || draft.value.steps.some((step) =>
      step.action !== 'mix' || step.note.trim() || step.reagents.some(({ name, amount }) => name || amount !== ''));
    if (hasContent) formulationReplaceOpen.value = true;
    else applyFormulation();
  } catch (error) {
    formulationError.value = error.message;
  }
}

function applyFormulation() {
  const products = formulationItems.value.map(({ product }) => product).filter(Boolean).join(' + ');
  draft.value = buildDraft(`${formulationContainers[containerKey.value].label}: ${products}`,
    pendingFormulationSteps.map((step) => ({ ...step, id: ++nextId })), draft.value.containers);
  formulationReplaceOpen.value = false;
  formulationError.value = '';
}

function moveStep(index, change) {
  const [step] = draft.value.steps.splice(index, 1);
  draft.value.steps.splice(index + change, 0, step);
}

function renameDraft(name) {
  if (!shared.value) draft.value.name = name;
}

function openForEditing(document, confirmReplace = false) {
  copyToEdit = document;
  if (confirmReplace && draftHasContent()) replaceOpen.value = true;
  else replaceDraft();
}

function draftHasContent() {
  return Boolean(draft.value.name.trim())
    || JSON.stringify(draft.value.containers) !== JSON.stringify(defaultRecipeVessels)
    || draft.value.steps.length > 1 || draft.value.steps.some((step) =>
    step.action !== 'mix' || step.note.trim() || step.reagents.some(({ name, amount }) => name || amount !== ''));
}

function startNewRecipe() {
  if (draftHasContent()) newRecipeOpen.value = true;
  else resetToNewRecipe();
}

function resetToNewRecipe() {
  draft.value = buildDraft('', [newStep()]);
  shared.value = null;
  recipeMode.value = 'steps';
  formulationError.value = '';
  formulationReplaceOpen.value = false;
  newRecipeOpen.value = false;
  if (location.hash.startsWith('#recipe=')) history.replaceState(history.state, '', location.pathname + location.search);
}

function replaceDraft() {
  const { name, steps, containers } = copyToEdit;
  draft.value = buildDraft(name, steps.map((step) => ({ ...newStep(), ...structuredClone(step) })),
    { ...structuredClone(defaultRecipeVessels), ...structuredClone(containers || {}) });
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
  fetch('/api/purchases.json').then((response) => response.ok ? response.json() : null)
    .then((catalog) => { purchaseCatalog.value = catalog; }).catch(() => { purchaseCatalog.value = null; });
  fetch('/api/medical-inventory.json').then((response) => response.ok ? response.json() : null)
    .then((data) => {
      const entries = data?.reagentCatalog;
      if (!entries) return;
      configureRecipeSourceability(entries);
      sourceableReagents.value = new Set(entries.filter(({ sourceable }) => sourceable).map(({ name }) => name));
    }).catch(() => { sourceableReagents.value = null; });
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
.recipe-container-setup,.recipe-cost { display:grid; gap:var(--space-2); padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.recipe-container-row { display:grid; align-items:end; gap:var(--space-2); grid-template-columns:minmax(0,.8fr) minmax(0,1fr) minmax(0,1fr) auto; }
.recipe-container-row :is(input,select) { box-sizing:border-box; width:100%; min-width:0; min-height:var(--height-toolbar); padding:var(--space-1) var(--space-2); font:inherit; color:var(--color-text-primary); color-scheme:dark; background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); }
.recipe-container-row :is(input,select):focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
.recipe-mode-toggle { width:100%; }
.recipe-mode-toggle :deep(.q-btn) { color:var(--color-text-primary) !important; background:var(--color-surface-control) !important; border:1px solid var(--color-border-control); }
.recipe-mode-toggle :deep(.q-btn[aria-pressed='true']) { color:var(--color-text-primary) !important; background:var(--color-positive-selected) !important; border-color:var(--color-positive-outline); box-shadow:inset 0 0 0 1px var(--color-positive-outline); }
.recipe-mode-toggle :deep(.q-btn:focus-visible) { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
.recipe-cost h2 { margin:0; }
.recipe-cost ul { margin:0; padding-inline-start:var(--space-4); }
.recipe-cost-receipt { display:grid; gap:var(--space-2); padding:var(--space-2) var(--space-3); background:var(--color-surface-control); border:1px solid var(--color-border-divider); border-radius:var(--radius-control); }
.recipe-cost-items { display:grid; gap:0; padding:0 !important; list-style:none; }
.recipe-cost-items li,.recipe-cost-totals > div { display:flex; justify-content:space-between; gap:var(--space-3); padding:var(--space-1) 0; border-bottom:1px solid var(--color-border-divider); }
.recipe-cost-items li span { min-width:0; overflow-wrap:anywhere; }
.recipe-cost-items strong,.recipe-cost-totals dd { flex:0 0 auto; color:var(--color-text-primary); font-weight:600; }
.recipe-cost-totals { margin:0; }
.recipe-cost-totals dt { color:var(--color-text-soft); }
.recipe-cost-totals dd { margin:0; }
.recipe-cost-totals .recipe-cost-total { margin-top:var(--space-1); padding-top:var(--space-2); border-top:2px solid var(--color-border-control); border-bottom:0; font-size:1.05rem; font-weight:750; }
.recipe-cost-total dt,.recipe-cost-total dd { color:var(--color-positive-outline); }
.formulation-products { display:grid; gap:var(--space-2); }
.formulation-product { display:grid; align-items:end; gap:var(--space-2); grid-template-columns:minmax(0,1fr) minmax(120px,.6fr) minmax(150px,.8fr) auto; }
.formulation-product label,.reverse-plan label { display:grid; gap:var(--space-1); }
.formulation-total { font-weight:650; }
.recipe-thermal-hint { grid-column:1 / -1; }
.reverse-planner { display:grid; gap:var(--space-2); padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.reverse-planner h2,.reverse-planner h3 { margin:0; }
.reverse-planner h3 { font-size:1rem; }
.reverse-plan { display:grid; gap:var(--space-2); padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.reverse-plan ol,.reverse-plan ul { margin:0; padding-inline-start:var(--space-4); }
.recipe-mixture-hint { font-size:.9rem; }
.recipe-ingredients { display:grid; justify-items:start; gap:var(--space-2); }
.recipe-reagent { width:100%; grid-template-columns:minmax(140px,1.3fr) minmax(70px,.6fr) minmax(110px,.75fr) minmax(130px,.9fr) auto; }
.recipe-step label { display:grid; gap:var(--space-1); }
.recipe-step :is(input[type=number],select) { width:100%; min-height:var(--height-toolbar); padding:var(--space-1) var(--space-2); font:inherit; color:inherit; color-scheme:dark; background:var(--color-surface-control); border:1px solid var(--color-border-divider); border-radius:var(--radius-control); }
.reverse-planner :is(input[type=number],select) { width:100%; min-height:var(--height-toolbar); padding:var(--space-1) var(--space-2); font:inherit; color:inherit; color-scheme:dark; background:var(--color-surface-control); border:1px solid var(--color-border-divider); border-radius:var(--radius-control); }
.recipe-result { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr)); gap:var(--space-2); margin:0; padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.recipe-result dt { font-weight:650; }
.recipe-result dd { margin:0; }
.recipe-components { margin:0; padding-inline-start:var(--space-4); }
.recipe-note { white-space:pre-wrap; }
.recipe-warning { color:#ffbc87; }
.recipe-builder > .q-btn { justify-self:start; }
.recipe-share { width:min(520px,100%); background:var(--color-surface-dialog); }
@media (max-width:760px) { .recipe-container-row,.recipe-reagent { grid-template-columns:minmax(0,1fr) minmax(0,1fr); } .recipe-container-row > .q-btn { justify-self:end; } .formulation-product { grid-template-columns:minmax(0,1fr) minmax(100px,.7fr) auto; } .formulation-product label:first-child { grid-column:1 / -1; } }
</style>
