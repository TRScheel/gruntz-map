<template>
  <main class="chemistry-practice">
    <header class="chem-heading">
      <div>
        <h1>Chemistry Practice</h1>
        <p>Mix reagents in a beaker, then use the ChemMaster to package your batch.</p>
      </div>
      <div class="chem-heading-actions">
        <q-btn flat no-caps icon="menu_book" href="/chemistry/recipes" label="Chemistry Recipes" />
        <q-btn flat no-caps icon="restaurant_menu" href="/chemistry/food" label="Food" />
        <q-btn outline no-caps icon="restart_alt" label="Reset bench" :disable="!benchUsed" @click="reset" />
      </div>
    </header>

    <section class="chem-guide" aria-labelledby="practice-title">
      <div class="chem-guide-controls">
        <h2 id="practice-title">Practice mode</h2>
        <q-select v-model="exercise" :options="filteredExercises" option-label="name" use-input outlined dark dense
          class="chem-medicine-picker" label="Search recipes or Freeform" input-debounce="0" @filter="filterMedicines">
          <template #no-option><q-item><q-item-section>No matching medicines</q-item-section></q-item></template>
        </q-select>
      </div>
      <p v-if="!freeform" class="chem-effect"><strong>{{ exercise.name }}</strong> · {{ exercise.effect }}</p>
      <div v-if="dose && (dose.playerStart || dose.note || dose.stock || dose.overdose)" class="chem-dose-note">
        <p v-if="dose.playerStart"><strong>Player-reported starting dose</strong> · {{ units(dose.playerStart) }}</p>
        <p v-if="dose.note">{{ dose.note }} <a v-if="dose.source" :href="dose.source" target="_blank" rel="noopener">Gruntz patch notes</a></p>
        <p v-if="dose.stock"><strong>Stock dose</strong> · {{ units(dose.stock[0]) }} per {{ dose.stock[1] }}</p>
        <p v-if="dose.overdose"><strong>Overdose threshold</strong> · {{ units(dose.overdose) }} in the bloodstream</p>
      </div>
      <ol v-if="recipe" class="chem-steps">
        <li><strong>Mix · {{ units(recipe.amount) }} per batch</strong>
          <ul class="chem-ingredients">
            <li v-for="(quantity, name) in recipe.ingredients" :key="name">{{ units(quantity) }} {{ name }} <small>· {{ medicineSource(name) }}</small></li>
            <li v-for="(quantity, name) in recipe.catalysts" :key="name">{{ units(quantity) }} {{ name }} catalyst <small>· {{ medicineSource(name) }}</small></li>
          </ul>
          <span v-if="recipe.minTemperature !== undefined">Run the thermal exchange unit to at least {{ recipe.minTemperature }} °C.</span>
          <span v-if="recipe.maxTemperature !== undefined">Chill in the thermal exchange unit to {{ recipe.maxTemperature }} °C or below.</span>
        </li>
        <li><strong>Transfer</strong><span>Use an empty hand to eject the beaker. Insert it in the ChemMaster and move the mixture to its buffer.</span></li>
        <li><strong>Package</strong><span>Hold an empty pill bottle, load it into the rack, and select it. Create pills, then eject the bottle into an empty hand.</span></li>
      </ol>
      <p v-else-if="!freeform" class="chem-supply-note">{{ medicineSource(exercise.name) }}.</p>
      <p v-if="benchStatus || completed" class="chem-status" role="status">{{ benchStatus }} <strong v-if="completed">{{ exercise.name }} practice complete.</strong></p>
    </section>

    <PracticeInventory v-model:active-hand="activeHand" class="chem-carry" :held="held" :inventory="inventory"
      :item-name="itemName" :item-detail="itemDetail" @swap="swapInventory" />

    <div class="chem-machines">
      <section class="chem-machine" aria-labelledby="dispenser-title">
        <header class="chem-machine-heading">
          <q-icon name="science" aria-hidden="true" />
          <h2 id="dispenser-title">Chemical Dispenser</h2>
          <p class="chem-machine-note">This practice dispenser is always available. In game, only medically trained loadouts can dispense reagents; other players can still use reagent bottles, including bottles from the field reagent crate. <a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-dcf02ac48.2080/">Current dispenser access rules</a>.</p>
        </header>
        <div class="chem-socket">
          <div><strong>Beaker socket</strong><span>{{ socketText('dispenser') }}</span></div>
          <q-btn v-if="socket === 'dispenser'" outline no-caps label="Eject beaker" :disable="!handEmpty" @click="ejectBeaker" />
          <q-btn v-else outline no-caps label="Insert beaker" aria-label="Insert beaker in dispenser" :disable="!holdingBeaker" @click="insertBeaker('dispenser')" />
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
          <div class="chem-reagent-grid" aria-label="Dispenser reagents">
            <button v-for="name in [...dispenserReagents, ...practiceReagents]" :key="name" type="button" :disabled="socket !== 'dispenser' || beakerVolume >= beakerCapacity"
              :style="{ '--reagent-color': reagents[name] }" @click="dispense(name)"><span class="reagent-dot" />{{ name }}</button>
          </div>
        </fieldset>
        <section class="chem-vessel" aria-labelledby="beaker-title">
          <header><h3 id="beaker-title">Beaker contents</h3><span>{{ units(beakerVolume) }} / {{ units(beakerCapacity) }}<template v-if="beakerVolume"> · {{ beakerTemperature }} °C</template></span></header>
          <div class="chem-meter" aria-hidden="true">
            <span v-for="(quantity, name) in beaker" :key="name" :style="{ background: reagents[name] || 'var(--color-text-muted)', width: `${100 * quantity / beakerCapacity}%` }" />
          </div>
          <dl v-if="beakerVolume" class="chem-mixture">
            <div v-for="(quantity, name) in beaker" :key="name">
              <dt><span class="reagent-dot" :style="{ '--reagent-color': reagents[name] }" />{{ name }}</dt><dd>{{ units(quantity) }}</dd>
            </div>
          </dl>
          <p v-else>Empty beaker</p>
          <q-btn v-if="beakerVolume" flat no-caps icon="delete_outline" label="Empty beaker" :disable="!holdingBeaker" @click="emptyBeaker" />
        </section>
        <section class="chem-vessel" aria-labelledby="stock-title">
          <header><h3 id="stock-title">Wey-Chem Plus</h3><span>Medicine and supplies</span></header>
          <div class="chem-controls">
            <select v-model="stockedMedicine" aria-label="Stocked medicine"><option v-for="name in stockedMedicines" :key="name">{{ name }}</option></select>
            <q-btn outline no-caps label="Vend medicine bottle" :disable="!handEmpty" @click="vendLiquid(stockedMedicine, true)" />
            <q-btn outline no-caps label="Get pill bottle box" :disable="!handEmpty" @click="vendBox" />
            <q-btn outline no-caps label="Refill held bottle" :disable="!refillableBottle" @click="refillBottle" />
          </div>
          <p class="chem-rack-note">Hold an empty bottle from Wey-Chem Plus and use Refill held bottle to restore its original medicine.</p>
        </section>
        <section class="chem-vessel" aria-labelledby="atm-title">
          <header><h3 id="atm-title">ATM</h3><span>Recipe precursors</span></header>
          <div class="chem-controls">
            <q-btn v-for="name in atmReagents" :key="name" outline no-caps :label="`Buy ${name}`" :disable="!handEmpty" @click="vendLiquid(name, false)" />
          </div>
        </section>
        <section v-if="heldLiquid || heldBox" class="chem-vessel" aria-labelledby="held-item-title">
          <header><h3 id="held-item-title">{{ itemName(activeItem) }}</h3><span>{{ itemDetail(activeItem) }}</span></header>
          <div v-if="heldLiquid" class="chem-controls chem-package">
            <label for="pour-amount">Transfer amount (U)</label>
            <input id="pour-amount" v-model.number="pourAmount" type="number" min="0.01" max="60" step="0.01" />
            <div class="chem-controls" role="group" aria-label="Held vessel transfer direction">
              <q-btn :outline="drawMode" no-caps label="POUR" :aria-pressed="!drawMode" @click="drawMode = false" />
              <q-btn :outline="!drawMode" no-caps label="DRAW" :aria-pressed="drawMode" @click="drawMode = true" />
            </div>
            <q-btn v-if="drawMode" outline no-caps label="Draw from beaker" :disable="!canDraw" @click="drawBottle" />
            <q-btn v-else outline no-caps label="Pour into beaker" :disable="!canPour" @click="pourBottle" />
            <small>POUR moves this bottle’s contents into the beaker. DRAW takes the selected amount from the beaker and adds it to this bottle.</small>
            <q-btn flat no-caps label="Empty held bottle" :disable="!volume(heldLiquid.mixture)" @click="emptyLiquidBottle" />
          </div>
          <div v-else class="chem-controls">
            <q-btn outline no-caps label="Take pill bottle" :disable="!heldBox.remaining || Boolean(held[otherHand])" @click="takeFromBox" />
            <small>Keep your other hand empty to take a bottle.</small>
          </div>
        </section>
      </section>

      <section class="chem-machine" aria-labelledby="master-title">
        <header class="chem-machine-heading">
          <q-icon name="medication" aria-hidden="true" />
          <h2 id="master-title">ChemMaster 3000</h2>
        </header>
        <div class="chem-socket">
          <div><strong>Beaker socket</strong><span>{{ socketText('master') }}</span></div>
          <q-btn v-if="socket === 'master'" outline no-caps label="Eject beaker" :disable="!handEmpty" @click="ejectBeaker" />
          <q-btn v-else outline no-caps label="Insert beaker" aria-label="Insert beaker in ChemMaster" :disable="!holdingBeaker" @click="insertBeaker('master')" />
        </div>
        <section class="chem-vessel" aria-labelledby="buffer-title">
          <header><h3 id="buffer-title">Buffer</h3><span>{{ units(bufferVolume) }} / {{ units(bufferCapacity) }}<template v-if="bufferVolume"> · {{ bufferTemperature }} °C</template></span></header>
          <div class="chem-meter" aria-hidden="true">
            <span v-for="(quantity, name) in buffer" :key="name" :style="{ background: reagents[name] || 'var(--color-text-muted)', width: `${100 * quantity / bufferCapacity}%` }" />
          </div>
          <dl v-if="bufferVolume" class="chem-mixture">
            <div v-for="(quantity, name) in buffer" :key="name">
              <dt><span class="reagent-dot" :style="{ '--reagent-color': reagents[name] }" />{{ name }}</dt><dd>{{ units(quantity) }}</dd>
            </div>
          </dl>
          <p v-else>Buffer is empty</p>
          <div v-if="beakerVolume || bufferVolume" class="chem-transfer-settings chem-controls chem-package">
            <select v-model="transferReagent" aria-label="Transfer reagent" @change="transferAmount = ''">
              <option value="">Whole mixture</option>
              <option v-for="name in transferReagents" :key="name" :value="name">{{ name }}</option>
            </select>
            <template v-if="transferReagent">
              <label for="transfer-amount">Amount (U)</label>
              <input id="transfer-amount" v-model.number="transferAmount" type="number" min="0.01" step="0.01" placeholder="All" />
            </template>
          </div>
          <div class="chem-controls">
            <q-btn outline no-caps label="To buffer" :disable="socket !== 'master' || !availableToTransfer(beaker) || bufferVolume >= bufferCapacity" @click="transferToBuffer" />
            <q-btn outline no-caps label="To beaker" :disable="socket !== 'master' || !availableToTransfer(buffer) || beakerVolume >= beakerCapacity" @click="transferToBeaker" />
            <q-btn flat no-caps label="To disposal" :disable="!availableToTransfer(buffer)" @click="disposeBuffer" />
          </div>
        </section>
        <section class="chem-vessel" aria-labelledby="rack-title">
          <header><h3 id="rack-title">Pill bottles</h3><span>{{ rack.length }} / {{ rackCapacity }} loaded</span></header>
          <div class="chem-controls">
            <q-btn outline no-caps label="Load held bottle" :disable="!heldBottle || rack.length >= rackCapacity" @click="loadBottle" />
            <q-btn v-if="rack.length" flat no-caps :label="allBottlesSelected ? 'Clear selection' : 'Select all'" @click="toggleBottleSelection" />
          </div>
          <p v-if="!rack.length" class="chem-rack-note">{{ freeform ? 'Rack is empty.' : 'Take an empty pill bottle from inventory, then load it here.' }}</p>
          <ul v-else class="chem-bottle-rack">
            <li v-for="id in rack" :key="id">
              <label class="chem-bottle-choice">
                <input v-model="selectedBottles" type="checkbox" :value="id" :aria-label="`Fill ${bottleName(id)}`" />
                <span><strong>{{ bottleName(id) }}</strong><small>{{ bottles[id].count }} / {{ pillBottleCapacity }} pills<span v-if="bottles[id].count"> · {{ describe(bottles[id].mixture) }} total</span></small></span>
              </label>
              <div class="chem-controls">
                <q-btn flat no-caps label="Label" :aria-label="`Label ${bottleName(id)}`" @click="startBottleLabel(id)" />
                <q-btn flat no-caps label="Eject" :aria-label="`Eject ${bottleName(id)}`" :disable="!handEmpty" @click="ejectBottle(id)" />
              </div>
              <form v-if="editingBottle === id" class="chem-controls chem-package" @submit.prevent="saveBottleLabel(id)">
                <input v-model.trim="pillBottleLabel" type="text" maxlength="12" aria-label="Pill bottle label" placeholder="Bottle label" />
                <q-btn flat no-caps type="submit" label="Apply label" />
                <q-btn flat no-caps label="Cancel" @click="editingBottle = ''" />
              </form>
            </li>
          </ul>
        </section>
        <fieldset class="chem-fieldset">
          <legend>Package</legend>
          <div class="chem-package">
            <label for="pill-count">Pill count</label>
            <div class="chem-controls">
              <input id="pill-count" v-model.number="pillCount" type="number" min="1" max="20" step="1" />
              <q-btn unelevated color="positive" no-caps label="Create pills" :disable="!pillDose || pillCount > freePillSlots" @click="createPills" />
            </div>
            <small v-if="pillDose">{{ units(pillDose) }} per pill</small>
            <small v-if="!selectedBottles.length">Select a bottle in the rack to receive pills.</small>
            <small v-else>{{ freePillSlots }} free {{ freePillSlots === 1 ? 'slot' : 'slots' }} in selected bottles</small>
          </div>
          <div class="chem-package">
            <label for="bottle-label">Bottle label</label>
            <div class="chem-controls">
              <input id="bottle-label" v-model.trim="bottleLabel" type="text" maxlength="12" placeholder="Optional" />
              <q-btn unelevated color="positive" no-caps label="Create bottle" :disable="!bufferVolume" @click="createLiquidBottle" />
            </div>
            <small>Up to {{ units(packageCapacity) }} per bottle</small>
          </div>
        </fieldset>
      </section>
      <section class="chem-machine" aria-labelledby="thermal-title">
        <header class="chem-machine-heading">
          <q-icon name="device_thermostat" aria-hidden="true" />
          <h2 id="thermal-title">Thermal Exchange Unit</h2>
        </header>
        <div class="chem-socket">
          <div><strong>Beaker socket</strong><span>{{ socketText('heater') }}</span></div>
          <q-btn v-if="socket === 'heater'" outline no-caps label="Eject beaker" aria-label="Eject beaker from thermal unit"
            :disable="!handEmpty" @click="ejectBeaker" />
          <q-btn v-else outline no-caps label="Insert beaker" aria-label="Insert beaker in thermal unit"
            :disable="!holdingBeaker" @click="insertBeaker('heater')" />
        </div>
        <form class="chem-controls chem-package" @submit.prevent="heaterRunning = canRunHeater">
          <label for="heater-target">Target (°C)</label>
          <input id="heater-target" v-model.number="heaterTarget" type="number" :min="thermalLimits.min" :max="thermalLimits.max" step="1" />
          <q-btn type="submit" unelevated color="positive" no-caps label="Run" :disable="!canRunHeater || heaterRunning" />
          <q-btn outline no-caps label="Hold" :disable="!heaterRunning" @click="heaterRunning = false" />
        </form>
        <div v-if="socket === 'heater'" class="chem-vessel">
          <strong>Mixture · {{ beakerVolume ? beakerTemperature : roomTemperature }} °C</strong>
          <p>{{ describe(beaker) || 'Empty beaker' }}</p>
          <p>{{ heaterRunning ? (heaterTarget > beakerTemperature ? 'Heating' : 'Chilling') : 'Holding' }}</p>
        </div>
      </section>
      <section class="chem-machine" aria-labelledby="grinder-title">
        <header class="chem-machine-heading">
          <q-icon name="blender" aria-hidden="true" />
          <h2 id="grinder-title">All-In-One Grinder</h2>
        </header>
        <div class="chem-socket">
          <div><strong>Beaker socket</strong><span>{{ socketText('grinder') }}</span></div>
          <q-btn v-if="socket === 'grinder'" outline no-caps label="Eject beaker" aria-label="Eject beaker from grinder"
            :disable="!handEmpty" @click="ejectBeaker" />
          <q-btn v-else outline no-caps label="Insert beaker" aria-label="Insert beaker in grinder"
            :disable="!holdingBeaker" @click="insertBeaker('grinder')" />
        </div>
        <div class="chem-controls">
          <label for="grinder-sample">Practice sample</label>
          <select id="grinder-sample" v-model="grinderSample">
            <option v-for="name in Object.keys(grinderSamples)" :key="name">{{ name }}</option>
          </select>
          <q-btn outline no-caps label="Take sample" :disable="!handEmpty" @click="takeGrinderSample" />
        </div>
        <div class="chem-vessel">
          <header><h3>Hopper</h3><span>{{ hopper.length }} / {{ hopperCapacity }}</span></header>
          <p>{{ hopperSummary || 'Empty hopper' }}</p>
          <div class="chem-controls">
            <q-btn outline no-caps label="Load held sample" :disable="!heldSample || hopper.length >= hopperCapacity" @click="loadGrinder" />
            <q-btn flat no-caps label="Remove last sample" :disable="!hopper.length || !handEmpty" @click="unloadGrinder" />
            <q-btn outline no-caps label="Grind" :disable="!canProcessSample('grind')" @click="processGrinder('grind')" />
            <q-btn outline no-caps label="Juice" :disable="!canProcessSample('juice')" @click="processGrinder('juice')" />
          </div>
        </div>
        <p v-if="socket === 'grinder'"><strong>Beaker contents</strong> · {{ describe(beaker) || 'Empty beaker' }}</p>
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
    <p class="chem-footnote">Practice uses unlimited dispenser charge and speeds up heating and chilling. Phoron, Carpotoxin, and Silver are also available as practice stock.</p>
  </main>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import PracticeInventory from './PracticeInventory.vue';
import { atmReagents, blendTemperature, combine, dispenseAmounts, dispenserReagents, doseFor, exercises, grinderSamples, medicineSource, practiceReagents,
  react, reactDuringTemperatureChange, reagents, recipeFor, roomTemperature, startingExercise, stockedMedicines, thermalLimits, units, validTemperature, volume, withdraw } from './chemistry-practice.js';

document.title = 'Chemistry Practice | Gruntz Mapper';
const beakerCapacity = 12000;
const bufferCapacity = 50000;
const packageCapacity = 6000;
const rackCapacity = 8;
const pillBottleCapacity = 16;
const handNames = { left: 'Left hand', right: 'Right hand' };
const hands = Object.keys(handNames);
const bottleIds = ['1', '2'];
const startingInventory = () => ['beaker', ...bottleIds, null];
const emptyBottles = () => Object.fromEntries(bottleIds.map((id) => [id, { label: '', count: 0, mixture: {} }]));
const exercise = ref(startingExercise);
const practiceOptions = [{ name: 'Freeform', effect: 'Unguided sandbox practice', freeform: true }, ...exercises];
const filteredExercises = ref(practiceOptions);
const freeform = computed(() => Boolean(exercise.value.freeform));
const recipe = computed(() => recipeFor(exercise.value.name));
const dose = computed(() => doseFor(exercise.value.name));
const socket = ref(null);
const machineNames = { dispenser: 'the dispenser', master: 'the ChemMaster', heater: 'the thermal exchange unit', grinder: 'the grinder' };
const beakerTemperature = ref(roomTemperature);
const bufferTemperature = ref(roomTemperature);
const heaterTarget = ref(roomTemperature);
const heaterRunning = ref(false);
const defaultSample = Object.keys(grinderSamples)[0];
const grinderSample = ref(defaultSample);
const hopperCapacity = 16;
const hopper = ref([]);
const activeHand = ref('left');
const held = ref({ left: null, right: null });
const inventory = ref(startingInventory());
const bottles = ref(emptyBottles());
const rack = ref([]);
const selectedBottles = ref([]);
const editingBottle = ref('');
const pillBottleLabel = ref('');
const completedRecipes = ref(new Set());
const amount = ref(10);
const beaker = ref({});
const buffer = ref({});
const packages = ref([]);
const pillCount = ref(5);
const bottleLabel = ref('');
const liquidBottles = ref({});
const pillBoxes = ref({});
const stockedMedicine = ref(stockedMedicines[0]);
const pourAmount = ref(10);
const drawMode = ref(false);
const transferReagent = ref('');
const transferAmount = ref('');
const initialFeedback = 'Take the large beaker from inventory, then insert it in the dispenser.';
const feedback = ref('');
const benchStatus = computed(() => feedback.value || (freeform.value ? '' : initialFeedback));
const beakerVolume = computed(() => volume(beaker.value));
const bufferVolume = computed(() => volume(buffer.value));
const activeItem = computed(() => held.value[activeHand.value]);
const heldSample = computed(() => activeItem.value?.startsWith('sample:') ? activeItem.value.slice(7) : '');
const canRunHeater = computed(() => socket.value === 'heater' && beakerVolume.value > 0
  && validTemperature(heaterTarget.value) && heaterTarget.value !== beakerTemperature.value);
const hopperSummary = computed(() => {
  const counts = {};
  for (const name of hopper.value) counts[name] = (counts[name] || 0) + 1;
  return Object.entries(counts).map(([name, count]) => `${name} ×${count}`).join(' · ');
});
const otherHand = computed(() => activeHand.value === 'left' ? 'right' : 'left');
const handEmpty = computed(() => !activeItem.value);
const holdingBeaker = computed(() => activeItem.value === 'beaker');
const heldBottle = computed(() => bottles.value[activeItem.value] ? activeItem.value : null);
const heldLiquid = computed(() => liquidBottles.value[activeItem.value]);
const heldBox = computed(() => pillBoxes.value[activeItem.value]);
const refillableBottle = computed(() => heldLiquid.value?.refillable && !volume(heldLiquid.value.mixture));
const canPour = computed(() => !drawMode.value && heldLiquid.value && volume(heldLiquid.value.mixture) && pourAmount.value >= 0.01
  && beakerVolume.value < beakerCapacity && (socket.value || held.value[otherHand.value] === 'beaker'));
const canDraw = computed(() => drawMode.value && heldLiquid.value && beakerVolume.value > 0 && pourAmount.value >= 0.01
  && volume(heldLiquid.value.mixture) < packageCapacity && (socket.value || held.value[otherHand.value] === 'beaker'));
const transferReagents = computed(() => [...new Set([...Object.keys(beaker.value), ...Object.keys(buffer.value)])].sort());
watch(transferReagents, (names) => { if (!names.includes(transferReagent.value)) transferReagent.value = ''; });
const allBottlesSelected = computed(() => rack.value.length === selectedBottles.value.length);
const freePillSlots = computed(() => selectedBottles.value.reduce((total, id) => total + pillBottleCapacity - bottles.value[id].count, 0));
const benchUsed = computed(() => Boolean(feedback.value));
const pillDose = computed(() => Number.isInteger(pillCount.value) && pillCount.value >= 1 && pillCount.value <= 20
  ? Math.min(packageCapacity, Math.floor(bufferVolume.value / pillCount.value)) : 0);
const completed = computed(() => !freeform.value && completedRecipes.value.has(exercise.value.name));
const describe = (mixture) => Object.entries(mixture).map(([name, quantity]) => `${name} ${units(quantity)}`).join(' · ');
const bottleName = (id) => bottles.value[id].label || `Pill bottle ${id}`;
const pillCountLabel = (count) => `${count} ${count === 1 ? 'pill' : 'pills'}`;

function itemName(id) {
  if (!id) return 'Empty';
  if (id === 'beaker') return 'Large beaker';
  if (id.startsWith('sample:')) return id.slice(7);
  if (pillBoxes.value[id]) return 'Pill bottle box';
  if (liquidBottles.value[id]) return `${liquidBottles.value[id].name} bottle`;
  return bottleName(id);
}

function itemDetail(id) {
  if (bottles.value[id]) return pillCountLabel(bottles.value[id].count);
  if (pillBoxes.value[id]) return `${pillBoxes.value[id].remaining} left`;
  if (liquidBottles.value[id]) return volume(liquidBottles.value[id].mixture) ? units(volume(liquidBottles.value[id].mixture)) : 'Empty bottle';
  return '';
}

function filterMedicines(value, update) {
  const query = value.trim().toLowerCase();
  update(() => { filteredExercises.value = practiceOptions.filter(({ name, effect }) => `${name} ${effect}`.toLowerCase().includes(query)); });
}

function socketText(machine) {
  if (socket.value === machine) return `Large beaker · ${units(beakerVolume.value)} · ${beakerVolume.value ? beakerTemperature.value : roomTemperature} °C`;
  if (socket.value) return `Beaker in ${machineNames[socket.value]}`;
  const hand = hands.find((side) => held.value[side] === 'beaker');
  return hand ? `Beaker in ${handNames[hand].toLowerCase()}` : 'Beaker in inventory';
}

function swapInventory(index) {
  const hand = activeHand.value;
  const item = inventory.value[index];
  inventory.value[index] = held.value[hand];
  held.value[hand] = item;
  feedback.value = item ? `${handNames[hand]} now holds ${itemName(item)}.` : `${handNames[hand]} is empty.`;
}

function insertBeaker(machine) {
  held.value[activeHand.value] = null;
  socket.value = machine;
  feedback.value = `Beaker inserted in ${machineNames[machine]}.`;
}

function ejectBeaker() {
  heaterRunning.value = false;
  held.value[activeHand.value] = 'beaker';
  socket.value = null;
  feedback.value = `Large beaker moved to your ${handNames[activeHand.value].toLowerCase()}.`;
}

function dispense(name) {
  const quantity = Math.min(amount.value * 100, beakerCapacity - beakerVolume.value);
  addToBeaker({ [name]: quantity });
  reportReaction(`Dispensed ${units(quantity)} of ${name}.`);
}

function addToBeaker(mixture, temperature = roomTemperature) {
  const added = volume(mixture);
  if (!added) return;
  beakerTemperature.value = blendTemperature(beakerVolume.value, beakerTemperature.value, added, temperature);
  combine(beaker.value, mixture);
}

function emptyBeaker() {
  beaker.value = {};
  beakerTemperature.value = roomTemperature;
  feedback.value = 'Beaker emptied.';
}

function availableToTransfer(mixture) {
  return transferReagent.value ? mixture[transferReagent.value] || 0 : volume(mixture);
}

function takeTransfer(mixture, capacity) {
  const name = transferReagent.value;
  const requested = name && typeof transferAmount.value === 'number' ? Math.max(0, Math.round(transferAmount.value * 100)) : Infinity;
  const quantity = Math.min(availableToTransfer(mixture), capacity, requested);
  if (!quantity) return {};
  if (!name) return withdraw(mixture, quantity);
  mixture[name] -= quantity;
  if (!mixture[name]) delete mixture[name];
  return { [name]: quantity };
}

function transferToBuffer() {
  const moved = takeTransfer(beaker.value, bufferCapacity - bufferVolume.value);
  const quantity = volume(moved);
  bufferTemperature.value = blendTemperature(bufferVolume.value, bufferTemperature.value, quantity, beakerTemperature.value);
  combine(buffer.value, moved);
  react(buffer.value, bufferTemperature.value);
  feedback.value = `Transferred ${units(quantity)} to the buffer.`;
}

function transferToBeaker() {
  const moved = takeTransfer(buffer.value, beakerCapacity - beakerVolume.value);
  addToBeaker(moved, bufferTemperature.value);
  reportReaction(`Returned ${units(volume(moved))} to the beaker.`);
}

function disposeBuffer() {
  const removed = takeTransfer(buffer.value, bufferCapacity);
  feedback.value = `Sent ${units(volume(removed))} to disposal.`;
}

function reportReaction(message, created = react(beaker.value, beakerTemperature.value)) {
  const finished = Object.fromEntries(Object.entries(created).filter(([name]) => beaker.value[name]));
  feedback.value = volume(finished) ? `Reaction produced ${describe(finished)}.` : message;
}

watch(heaterRunning, (running, _, onCleanup) => {
  if (!running) return;
  const timer = setInterval(() => {
    if (!canRunHeater.value) {
      heaterRunning.value = false;
      return;
    }
    const previous = beakerTemperature.value;
    const difference = heaterTarget.value - previous;
    beakerTemperature.value = Math.abs(difference) <= 5 ? heaterTarget.value : previous + Math.sign(difference) * 5;
    reportReaction(`Mixture at ${beakerTemperature.value} °C.`, reactDuringTemperatureChange(beaker.value, previous, beakerTemperature.value));
    if (beakerTemperature.value === heaterTarget.value) heaterRunning.value = false;
  }, 100);
  onCleanup(() => clearInterval(timer));
});

function takeGrinderSample() {
  held.value[activeHand.value] = `sample:${grinderSample.value}`;
  feedback.value = `Picked up ${grinderSample.value}.`;
}

function loadGrinder() {
  hopper.value.push(heldSample.value);
  feedback.value = `Loaded ${heldSample.value} into the grinder.`;
  held.value[activeHand.value] = null;
}

function unloadGrinder() {
  const name = hopper.value.pop();
  held.value[activeHand.value] = `sample:${name}`;
  feedback.value = `Removed ${name} from the grinder.`;
}

function sampleFits(name, action) {
  const sample = grinderSamples[name];
  return sample.action === action && volume(sample.yields) <= beakerCapacity - beakerVolume.value;
}

function canProcessSample(action) {
  return socket.value === 'grinder' && hopper.value.some((name) => sampleFits(name, action));
}

function processGrinder(action) {
  let count = 0;
  const processed = {};
  hopper.value = hopper.value.filter((name) => {
    if (!sampleFits(name, action)) return true;
    addToBeaker(grinderSamples[name].yields);
    combine(processed, grinderSamples[name].yields);
    count++;
    return false;
  });
  reportReaction(`${action === 'grind' ? 'Ground' : 'Juiced'} ${count} · ${describe(processed)}.`);
}

function vendLiquid(name, refillable) {
  const id = `liquid-${Object.keys(liquidBottles.value).length + 1}`;
  liquidBottles.value[id] = { name, refillable, mixture: { [name]: packageCapacity } };
  held.value[activeHand.value] = id;
  feedback.value = `${name} bottle received from ${refillable ? 'Wey-Chem Plus' : 'the ATM'}.`;
}

function refillBottle() {
  const bottle = heldLiquid.value;
  bottle.mixture = { [bottle.name]: packageCapacity };
  feedback.value = `Refilled the ${bottle.name} bottle with ${units(packageCapacity)}.`;
}

function emptyLiquidBottle() {
  heldLiquid.value.mixture = {};
  feedback.value = 'Held bottle emptied.';
}

function pourBottle() {
  const mixture = heldLiquid.value.mixture;
  const quantity = Math.min(volume(mixture), beakerCapacity - beakerVolume.value, Math.round(pourAmount.value * 100));
  addToBeaker(withdraw(mixture, quantity));
  reportReaction(`Poured ${units(quantity)} into the beaker.`);
}

function drawBottle() {
  const bottle = heldLiquid.value;
  const quantity = Math.min(beakerVolume.value, packageCapacity - volume(bottle.mixture), Math.round(pourAmount.value * 100));
  combine(bottle.mixture, withdraw(beaker.value, quantity));
  reportReaction(`Drew ${units(quantity)} from the beaker into the held bottle.`);
}

function vendBox() {
  const id = `box-${Object.keys(pillBoxes.value).length + 1}`;
  pillBoxes.value[id] = { remaining: 7 };
  held.value[activeHand.value] = id;
  feedback.value = 'Pill bottle box received from Wey-Chem Plus.';
}

function takeFromBox() {
  const id = String(Object.keys(bottles.value).length + 1);
  bottles.value[id] = { label: '', count: 0, mixture: {} };
  heldBox.value.remaining -= 1;
  held.value[otherHand.value] = id;
  feedback.value = `Took a pill bottle into your ${handNames[otherHand.value].toLowerCase()}.`;
}

function loadBottle() {
  const id = heldBottle.value;
  rack.value.push(id);
  held.value[activeHand.value] = null;
  feedback.value = `${bottleName(id)} loaded.`;
}

function toggleBottleSelection() {
  selectedBottles.value = allBottlesSelected.value ? [] : [...rack.value];
}

function startBottleLabel(id) {
  editingBottle.value = id;
  pillBottleLabel.value = bottles.value[id].label;
}

function saveBottleLabel(id) {
  bottles.value[id].label = pillBottleLabel.value;
  editingBottle.value = '';
}

function ejectBottle(id) {
  const { mixture } = bottles.value[id];
  const names = Object.keys(mixture);
  if (!freeform.value && names.length === 1) completedRecipes.value.add(names[0]);
  rack.value = rack.value.filter((entry) => entry !== id);
  selectedBottles.value = selectedBottles.value.filter((entry) => entry !== id);
  if (editingBottle.value === id) editingBottle.value = '';
  held.value[activeHand.value] = id;
  feedback.value = `${bottleName(id)} moved to your ${handNames[activeHand.value].toLowerCase()}.`;
}

function createPills() {
  const dose = pillDose.value;
  let remaining = pillCount.value;
  for (const id of rack.value.filter((id) => selectedBottles.value.includes(id))) {
    const bottle = bottles.value[id];
    const count = Math.min(remaining, pillBottleCapacity - bottle.count);
    bottle.count += count;
    if (count) combine(bottle.mixture, withdraw(buffer.value, count * dose));
    remaining -= count;
  }
  feedback.value = `Filled selected bottles with ${pillCountLabel(pillCount.value)} at ${units(dose)} each.`;
}

function createLiquidBottle() {
  const mixture = withdraw(buffer.value, Math.min(packageCapacity, bufferVolume.value));
  packages.value.unshift({ id: packages.value.length, label: bottleLabel.value || 'Reagent bottle', mixture, icon: 'science' });
  feedback.value = `Packaged ${describe(mixture)}.`;
}

function reset() {
  socket.value = null;
  heaterRunning.value = false;
  beakerTemperature.value = roomTemperature;
  bufferTemperature.value = roomTemperature;
  heaterTarget.value = roomTemperature;
  grinderSample.value = defaultSample;
  hopper.value = [];
  activeHand.value = 'left';
  held.value = { left: null, right: null };
  inventory.value = startingInventory();
  bottles.value = emptyBottles();
  rack.value = [];
  selectedBottles.value = [];
  editingBottle.value = '';
  pillBottleLabel.value = '';
  completedRecipes.value = new Set();
  amount.value = 10;
  beaker.value = {};
  buffer.value = {};
  packages.value = [];
  pillCount.value = 5;
  bottleLabel.value = '';
  liquidBottles.value = {};
  pillBoxes.value = {};
  stockedMedicine.value = stockedMedicines[0];
  pourAmount.value = 10;
  drawMode.value = false;
  transferReagent.value = '';
  transferAmount.value = '';
  feedback.value = '';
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
.chem-medicine-picker { width:min(100%, 320px); }
.chem-effect,.chem-supply-note { margin-top:var(--space-3); }
.chem-dose-note { display:grid; gap:var(--space-1); margin-top:var(--space-2); font-size:.875rem; }
.chem-dose-note strong { color:var(--color-text-primary); }
.chem-dose-note a { color:var(--color-positive-outline); }
.chem-steps { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:var(--space-4); margin:var(--space-4) 0; padding:0; list-style:none; }
.chem-steps > li { display:grid; align-content:start; gap:var(--space-1); padding-inline-start:var(--space-3); border-inline-start:2px solid var(--color-positive-selected); font-size:.875rem; }
.chem-steps span { color:var(--color-text-soft); }
.chem-ingredients { margin:0; padding-inline-start:var(--space-4); }
.chem-status { padding:var(--space-2) var(--space-3); color:var(--color-positive-outline); background:var(--color-surface-control); border-radius:var(--radius-control); }
.chem-supply-note + .chem-status { margin-top:var(--space-3); }
.chem-carry { position:sticky; top:51px; z-index:2; margin-bottom:var(--space-4); }
.chem-machines { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); align-items:start; gap:var(--space-4); }
.chem-machine { display:grid; gap:var(--space-4); padding:var(--space-4); }
.chem-machine-heading { display:flex; align-items:center; gap:var(--space-2); padding-bottom:var(--space-3); border-bottom:1px solid var(--color-border-divider); }
.chem-machine-heading :deep(.q-icon) { color:var(--color-positive-outline); font-size:22px; }
.chem-socket,.chem-vessel { padding:var(--space-3); border-radius:var(--radius-control); border:1px solid var(--color-border-subtle); background:var(--color-map-background); }
.chem-socket span,.chem-output li span { display:block; font-size:.8125rem; }
.chem-fieldset { display:grid; gap:var(--space-3); margin:0; padding:0; min-width:0; border:0; }
.chem-fieldset legend { margin-bottom:var(--space-2); padding:0; font-size:.9rem; font-weight:650; }
.chem-options,.chem-controls { display:flex; align-items:center; gap:var(--space-2); flex-wrap:wrap; }
.chem-reagent-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--space-2); max-height:211px; overflow-y:auto; }
.chem-options button,.chem-reagent-grid button,.chem-package input,.chem-controls select { padding:var(--space-2) var(--space-field); min-height:var(--height-control-action); color:var(--color-text-primary); background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); }
.chem-controls select { max-width:100%; color-scheme:dark; }
.chem-controls.chem-package { display:flex; }
.chem-options button,.chem-reagent-grid button { cursor:pointer; }
.chem-options button[aria-pressed="true"] { color:var(--color-on-positive); background:var(--color-positive); border-color:var(--color-positive); font-weight:700; }
.chem-reagent-grid button { display:flex; align-items:center; justify-content:center; gap:var(--space-2); }
.chem-reagent-grid button:disabled { opacity:.5; cursor:default; }
.chem-options button:focus-visible,.chem-reagent-grid button:focus-visible,.chem-package input:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
.chem-machine :deep(.q-btn),.chem-heading :deep(.q-btn) { min-height:var(--height-control-action); }
.reagent-dot { display:inline-block; flex:none; width:9px; height:9px; border-radius:var(--radius-circle); background:var(--reagent-color,var(--color-text-muted)); }
.chem-meter { display:flex; height:8px; margin:var(--space-2) 0; overflow:hidden; border-radius:var(--radius-control); background:var(--color-surface-control); }
.chem-vessel header span,.chem-mixture dd { font-family:'IBM Plex Mono',monospace; font-variant-numeric:tabular-nums; font-size:.8125rem; color:var(--color-text-soft); }
.chem-vessel p,.chem-mixture { font-size:.875rem; }
.chem-vessel .chem-controls,.chem-vessel > :deep(.q-btn) { margin-top:var(--space-2); }
.chem-mixture > div { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); padding:var(--space-1) 0; }
.chem-mixture dt { display:flex; align-items:center; gap:var(--space-2); }
.chem-package { display:grid; align-content:start; gap:var(--space-1); }
.chem-package label { font-size:.8125rem; color:var(--color-text-soft); }
.chem-rack-note { margin-top:var(--space-2); }
.chem-bottle-rack { margin:var(--space-2) 0 0; padding:0; list-style:none; }
.chem-bottle-rack li { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:var(--space-1); border-top:1px solid var(--color-border-divider); padding-block:var(--space-1); }
.chem-bottle-rack li .chem-controls { margin-top:0; }
.chem-bottle-rack form { grid-column:1 / -1; display:flex; }
.chem-bottle-choice { display:flex; align-items:center; gap:var(--space-2); min-height:var(--height-control-action); cursor:pointer; }
.chem-bottle-choice input { accent-color:var(--color-positive); margin:0; }
.chem-bottle-choice small { display:block; }
.chem-package input[type="number"] { width:5rem; }
.chem-package input[type="text"] { width:10rem; max-width:100%; }
.chem-output { margin-top:var(--space-4); padding:var(--space-4); }
.chem-output ul { margin:var(--space-2) 0 0; padding:0; list-style:none; }
.chem-output li { display:flex; align-items:center; gap:var(--space-2); padding:var(--space-2) 0; border-top:1px solid var(--color-border-divider); }
.chem-output li :deep(.q-icon) { color:var(--color-positive-outline); font-size:22px; }
.chem-footnote { margin-top:var(--space-3); font-size:.8125rem; }
@media (max-width:760px) { .chem-steps,.chem-machines { grid-template-columns:minmax(0,1fr); } }
@media (max-width:420px) { .chem-reagent-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
.chem-heading-actions { display:flex; flex-wrap:wrap; gap:var(--space-2); }
</style>
