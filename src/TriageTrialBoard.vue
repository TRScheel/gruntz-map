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
      <p v-if="!finished" class="trial-instructions">Select a patient to work on. Press T to talk locally. Send <kbd>cpr</kbd>, then Shift+middle-click the recipient to assign a conscious helper. Send <kbd>good to go</kbd>, then Shift+click a conscious patient to send them to the frontline.</p>
      <form v-if="talking && !finished" class="trial-talk" @submit.prevent="$emit('talk', phrase)">
        <label>Talk locally <input ref="talkBox" v-model="phrase" autocomplete="off" @keydown.esc.stop="$emit('close-talk')" /></label>
        <button type="submit">Say</button>
      </form>
      <p v-if="emote && !finished">Local emote <strong>{{ emote }}</strong></p>
      <ul class="trial-patients">
        <li v-for="entry in patients" :key="entry.id">
          <button type="button" :disabled="entry.sentAt !== null || finished"
            :aria-pressed="entry.id === selected" @click="$emit('select', entry, $event)"
            @auxclick.middle.prevent="$emit('auxclick', entry, $event)"
            @pointerdown.middle.prevent>
            <strong>{{ entry.patient.name }}</strong>
            <span>{{ status(entry) }}</span>
          </button>
        </li>
      </ul>
    </template>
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
.trial-patients button span,.trial-instructions { color:var(--console-muted); }
.trial-board a { color:var(--console-accent); }
</style>
