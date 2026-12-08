<template>
  <section class="trial-board" aria-label="Triage Trials">
    <template v-if="!trial">
      <h2>Set up a trial</h2>
      <div class="trial-settings">
        <label>Difficulty
          <select v-model="difficulty">
            <option v-for="(count, level) in trialDifficulties" :key="level" :value="level">{{ level[0].toUpperCase() + level.slice(1) }} · {{ count }} to start</option>
          </select>
        </label>
        <label>Seed <input v-model.trim="seed" maxlength="64" autocomplete="off" required /></label>
      </div>
      <p>Start with Play. New patients arrive every {{ difficulty === 'easy' || difficulty === 'medium' ? 'two minutes' : 'minute' }} during the 10-minute trial.</p>
      <p>Use the HF2 to decide who to treat first. Hard and Impossible open with severe trauma and broken hearts that require surgery before revival. Impossible has more urgent surgery than one medic can finish.</p>
    </template>
    <template v-else>
      <div class="trial-score" :aria-label="finished ? 'Final score' : 'Trial score'">
        <strong v-if="finished">Trial complete</strong>
        <strong v-else>Time left {{ stopwatch(trialDuration - trial.tick) }}</strong>
        <span v-if="nextArrival">Next patient {{ stopwatch(nextArrival.arrival - trial.tick) }}</span>
        <span>{{ score.saved }} saved · {{ score.lost }} lost</span>
        <span>{{ score.guns }} on the frontline · {{ stopwatch(score.gunTicks, false) }} gun-minutes</span>
      </div>
      <form v-if="talking && !finished" class="trial-talk" @submit.prevent="$emit('talk', phrase)">
        <label>Talk locally <input ref="talkBox" v-model="phrase" autocomplete="off" @keydown.esc.stop="$emit('close-talk')" /></label>
        <button type="submit">Say</button>
      </form>
      <p v-if="emote && !finished">Local emote <strong>{{ emote }}</strong></p>
      <ul class="trial-patients">
        <li v-for="entry in patients" :key="entry.id">
          <button type="button" :disabled="entry.sentAt !== null || finished"
            :aria-pressed="entry.id === selected" @click="$emit('select', entry)"
            @auxclick.middle.prevent="$emit('auxclick', entry, $event)"
            @pointerdown.middle.prevent>
            <strong>{{ entry.patient.name }}</strong>
            <span>{{ status(entry) }}</span>
          </button>
        </li>
      </ul>
    </template>
    <details v-if="!finished" class="trial-orders" :open="!trial">
      <summary>How to assign CPR or send someone to the frontline</summary>
      <section>
        <h3>Assign a patient to CPR</h3>
        <ol>
          <li>Click a conscious patient in the roster to choose them as the helper. If they’re unavailable, the trial picks another available conscious patient.</li>
          <li>Press <kbd>T</kbd> to talk locally, type <kbd>cpr</kbd>, and press <kbd>Enter</kbd>.</li>
          <li>Hold <kbd>Shift</kbd> and <strong>middle-click the patient who needs CPR</strong> in the roster.</li>
        </ol>
        <p>The helper repeats CPR while the patient needs it. On a deceased patient, CPR extends the revive window. Finish treatment and use the defibrillator to revive them.</p>
      </section>
      <section>
        <h3>Send a patient to the frontline</h3>
        <ol>
          <li>Press <kbd>T</kbd>, type <kbd>good to go</kbd> or <kbd>ok</kbd>, and press <kbd>Enter</kbd>.</li>
          <li>Hold <kbd>Shift</kbd> and <strong>middle-click a conscious patient</strong> in the roster. Finish any treatment in progress on that patient first.</li>
        </ol>
        <p>The patient leaves the treatment area and stops any CPR they were doing. They earn one gun-minute per game minute on the frontline.</p>
      </section>
    </details>
    <div v-if="!trial || finished" class="trial-share">
      <a :href="shareUrl">Share this trial seed</a>
      <button type="button" @click="copySeedLink">Copy link</button>
      <span v-if="copyStatus" role="status">{{ copyStatus }}</span>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { formatSimulationTime, isConscious, ticksPerSecond } from './medical-simulation.js';
import { currentTrialPatients, trialDifficulties, trialDuration, trialScore } from './triage-trials.js';

const props = defineProps({ trial: Object, selected: Number, shareUrl: String, talking: Boolean, emote: String });
defineEmits(['select', 'auxclick', 'talk', 'close-talk']);
const difficulty = defineModel('difficulty', { type: String, required: true });
const seed = defineModel('seed', { type: String, required: true });
const phrase = ref('');
const talkBox = ref();
const copyStatus = ref('');
const patients = computed(() => props.trial ? currentTrialPatients(props.trial) : []);
const finished = computed(() => props.trial?.tick >= trialDuration);
const score = computed(() => trialScore(props.trial));
const nextArrival = computed(() => props.trial?.roster.find(({ arrival }) => arrival > props.trial.tick));
const stopwatch = (ticks, roundUp = true) => formatSimulationTime((roundUp ? Math.ceil : Math.floor)(ticks / ticksPerSecond));
watch(() => props.shareUrl, () => { copyStatus.value = ''; });
watch(() => props.talking, async (talking) => {
  if (!talking) return;
  phrase.value = '';
  await nextTick();
  talkBox.value?.focus();
});
function status(entry) {
  const { patient } = entry;
  if (entry.sentAt !== null) return 'On frontline';
  if (patient.dead) return patient.tick >= patient.reviveUntil ? 'Lost' : `Revive ${stopwatch(patient.reviveUntil - patient.tick)}`;
  if (entry.assignment) return `Helping ${props.trial.roster[entry.assignment.targetId - 1].patient.name}`;
  return isConscious(patient) ? 'Conscious' : 'Incapacitated';
}
async function copySeedLink() {
  try {
    await navigator.clipboard.writeText(new URL(props.shareUrl, location.origin).href);
    copyStatus.value = 'Trial link copied.';
  } catch {
    copyStatus.value = 'Copy the address from the seed link.';
  }
}
</script>

<style scoped>
.trial-board { display:grid; gap:8px; padding:10px; border:1px solid var(--console-line); border-radius:6px; background:var(--console-panel); color:var(--console-ink); }
.trial-board h2,.trial-board p { margin:0; }
.trial-board h2 { font-size:1rem; }
.trial-settings,.trial-score,.trial-patients,.trial-share { display:flex; flex-wrap:wrap; gap:6px 10px; }
.trial-share { align-items:center; }
.trial-settings label,.trial-talk label { display:grid; gap:3px; min-width:0; }
.trial-board :is(button,input,select) { min-width:0; border:1px solid var(--console-line); border-radius:4px; padding:4px 6px; background:var(--console-key); color:var(--console-ink); font:inherit; }
.trial-board button:enabled { cursor:pointer; }
.trial-board button[aria-pressed='true'] { border-color:var(--console-highlight); }
.trial-talk { display:flex; align-items:end; gap:6px; }
.trial-patients { margin:0; padding:0; list-style:none; }
.trial-patients button { display:grid; text-align:start; }
.trial-patients button span,.trial-orders section { color:var(--console-muted); }
.trial-orders { padding:6px 0; border-block-start:1px solid var(--console-line); }
.trial-orders summary { color:var(--console-accent); cursor:pointer; }
.trial-orders section { margin-block-start:10px; }
.trial-orders h3 { margin:0; color:var(--console-ink); font-size:.875rem; line-height:1.3; }
.trial-orders ol { margin:4px 0; padding-inline-start:1.5em; }
.trial-orders li + li { margin-block-start:3px; }
.trial-board a { color:var(--console-accent); }
</style>
