<template>
  <section class="aim-doll" aria-label="Aim zone">
    <div class="aim-figure" role="group" aria-label="Patient body zones">
      <button v-for="zone in bodyZones" :key="zone.id" type="button" :class="zone.id"
        :aria-label="zone.label" :title="`${zone.label} (${zoneShortcuts[zone.id]})`" :aria-pressed="zone.id === selected"
        :disabled="locked" @click="$emit('select', zone.id)" />
    </div>
    <output aria-live="polite">{{ selectedName || 'Choose a body part' }}</output>
  </section>
</template>

<script setup>
import { bodyZones, numpadTargets } from './medical-training.js';

defineProps({ selected: String, selectedName: String, locked: Boolean });
defineEmits(['select']);

const zoneShortcuts = Object.fromEntries(Object.entries(numpadTargets).flatMap(([code, targets]) =>
  targets.map((target, index) => [target, `KP${code.at(-1)}${index ? ' again' : ''}`])));
</script>

<style scoped>
.aim-doll { position:relative; width:min(100%,100px); }
.aim-doll output {
  position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap;
}
.aim-figure {
  display:grid;
  grid-template-columns:repeat(6,minmax(0,1fr));
  grid-template-rows:13fr 8fr 25fr 13fr 28fr 9fr;
  gap:2px;
  height:var(--aim-height,190px);
}
.aim-figure button {
  min-width:0;
  padding:0;
  border:1px solid #629d88;
  background:#25473f;
  cursor:pointer;
}
.aim-figure button:disabled { cursor:default; }
.aim-figure button:hover:not(:disabled),.aim-figure button:focus-visible { background:#537f6f; }
.aim-figure button[aria-pressed='true'] { border-color:var(--console-highlight); background:var(--console-highlight); }
.head { grid-area:1 / 3 / 3 / 5; margin-inline:10%; border-radius:30% 30% 24% 24% / 22% 22% 32% 32%; }
.aim-figure .eyes {
  grid-area:1 / 3 / 3 / 5;
  place-self:center;
  z-index:1;
  display:flex;
  align-items:center;
  justify-content:center;
  gap:2px;
  width:70%;
  height:19px;
  border:0;
  background:transparent;
  color:#9ac2ae;
}
.aim-figure .eyes::before,.aim-figure .eyes::after { content:''; width:7px; height:7px; background:currentColor; }
.aim-figure .eyes:hover:not(:disabled),.aim-figure .eyes[aria-pressed='true'],.aim-figure .eyes:focus-visible {
  background:transparent;
  color:var(--console-highlight);
}
.chest { grid-area:3 / 3 / 4 / 5; border-radius:15% 15% 5% 5%; }
.groin { grid-area:4 / 3 / 5 / 5; border-radius:5% 5% 40% 40%; }
.right-arm { grid-area:3 / 1 / 4 / 3; margin-inline-start:48%; transform:skew(-11deg); border-radius:65% 0 0 0; }
.left-arm { grid-area:3 / 5 / 4 / 7; margin-inline-end:48%; transform:skew(11deg); border-radius:0 65% 0 0; }
.right-hand { grid-area:4 / 1 / 5 / 3; margin-inline:28% 21%; border-radius:15% 15% 38% 38%; }
.left-hand { grid-area:4 / 5 / 5 / 7; margin-inline:21% 28%; border-radius:15% 15% 38% 38%; }
.right-leg { grid-area:5 / 2 / 6 / 4; margin-inline-start:37%; transform:skew(-5deg); border-radius:20% 8% 15% 12%; }
.left-leg { grid-area:5 / 4 / 6 / 6; margin-inline-end:37%; transform:skew(5deg); border-radius:8% 20% 12% 15%; }
.right-foot { grid-area:6 / 2 / 7 / 4; margin-inline:18% 13%; border-radius:55% 10% 20% 20%; }
.left-foot { grid-area:6 / 4 / 7 / 6; margin-inline:13% 18%; border-radius:10% 55% 20% 20%; }
</style>
