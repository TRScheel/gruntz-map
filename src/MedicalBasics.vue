<template>
  <section class="medical-basics" aria-label="General medical training">
    <section aria-labelledby="first-minute">
      <h2 id="first-minute">Your first minute as medic</h2>
      <ol class="medical-basics-first">
        <li><strong>Get to cover.</strong> Move the casualty to safety when you can.</li>
        <li><strong>Scan with the HF2.</strong> Check pulse, blood, oxygen, and Medical Advice. Read the zone and side on each injury.</li>
        <li><strong>Keep the HF2 window open while you treat.</strong> The open scan updates automatically. Watch the injury flags and readings as you treat.</li>
        <li><strong>Stabilize before surgery.</strong> Bandage or use the right kit, splint before the casualty walks, and check whether they need medicine or a transfusion. When patients are waiting, a stable splinted fracture can wait while you treat broken organs.</li>
      </ol>
      <p><strong>Communicate, communicate, communicate.</strong> Agree on who’s treating the patient and where you can help. If you leave before a dose appears on the HF2, tell the medic taking over what you gave.</p>
    </section>
    <section aria-labelledby="common-meds">
      <h2 id="common-meds">Common medicines</h2>
      <p>Keep the HF2 open and read Chemical Contents before dosing. Watch the open scan for changes.</p>
      <dl class="medical-basics-grid">
        <div v-for="[medicine, indication] in medicines" :key="medicine">
          <dt>{{ medicine }}</dt><dd>{{ indication }}</dd>
        </div>
      </dl>
    </section>

    <section aria-labelledby="tool-substitutions">
      <h2 id="tool-substitutions">Surgical tools and substitutes</h2>
      <p>Use HELP intent and match the tool to the operation on the live HF2. If it shows an existing cut or offers Pry Open Broken Bone, you can skip the step that would create that opening.</p>
      <dl class="medical-basics-grid">
        <div v-for="[operation, choice] in substitutions" :key="operation">
          <dt>{{ operation }}</dt><dd>{{ choice }}</dd>
        </div>
      </dl>
    </section>

    <section aria-labelledby="organ-aim-zones">
      <h2 id="organ-aim-zones">Where to aim for organ surgery</h2>
      <p>Keep the HF2 open and match the injured organ to its aim zone.</p>
      <dl class="medical-basics-grid">
        <div v-for="[zone, organs] in organZones" :key="zone">
          <dt>{{ zone }}</dt><dd>{{ organs }}</dd>
        </div>
      </dl>
    </section>

    <section class="medical-basics-revive" aria-labelledby="revive-600">
      <h2 id="revive-600">Why can’t I revive someone with 600% damage?</h2>
      <p>For defibrillation, add the HF2’s BRUTE and BURN readings. If the total is over 200%, treat it until it drops below 200% before trying to shock.</p>
      <ul>
        <li>{{ sutureTreatment }} Check the live total before shocking.</li>
        <li>Check the revive timer and Medical Advice. The standard window is five minutes after death, and successful CPR can extend it.</li>
        <li>Check blood and other blockers, such as a destroyed heart. If blood is critically low, control bleeding and give a compatible transfusion. When the HF2 says GONE FOREVER, move on to another casualty.</li>
      </ul>
    </section>
  </section>
</template>

<script setup>
import { sutureTreatment } from './medical-training.js';

const medicines = [
  ['Bicaridine or Meralyne', 'Treat brute damage. Use a trauma kit for localized wounds or external bleeding.'],
  ['Kelotane or Dermaline', 'Treat burn damage. Get the patient clear of the damage source first.'],
  ['Dexalin (Dex) or Dexalin Plus (Dex+)', 'Treat oxygen damage. Give Dex early for damaged lungs and check blood and breathing.'],
  ['Dylovene', 'Treat toxin damage. For an active overdose, hold the flagged reagent and consider dialysis while monitoring blood.'],
  ['Coagulex (Coag)', 'Treat internal bleeding. Check the IB flag and blood trend on the next scan.'],
  ['Imidazoline (Imi) and Alkysine (Alk)', 'Imi treats eye damage and Alk treats brain damage. Together they’re called IA. As little as 1–2 U of each can be effective in-game. Check the organ readings before giving more.'],
  ['Inaprovaline', 'Prevents oxygen damage from Severe and Horrible pain and provides some pain reduction.'],
  ['Tramadol', 'Manage pain for a conscious patient before surgery. Check for pain medicine already on board.'],
  ['Oxycodone (Oxy)', 'Use for strong pain relief before surgery. Check Chemical Contents before giving more. Too much can knock the patient unconscious.'],
];
const substitutions = [
  ['Glue Bone', 'A regular screwdriver can stand in for Bone Gel. It takes longer but saves gel when you have time. Use Bone Gel when speed matters.'],
  ['Set Bone', 'Use the bone setter after Glue Bone. A wrench is a fallback when the bone setter is unavailable.'],
  ['Incise Skin', 'Use a scalpel if available. A kitchen knife or M5 bayonet can start the incision when you are missing one.'],
  ['Retract Skin', 'Use the retractor if available. A crowbar can open the incision in a pinch.'],
  ['Clamp Vessels', 'Use a hemostat if available. Wirecutters can serve as a fallback.'],
  ['Saw Bone', 'Use the circular saw. The M5 Night Raider bayonet works as a substitute.'],
  ['Close Skin', 'Close any open bone first, then use a cautery. A lit cigarette or lit welding tool can substitute. The self-treatment operation is Field Cauterize.'],
  ['Internal Bleeding Repair (IB)', 'Coagulex can treat IB without surgery. To operate, open the skin on the zone flagged IB and use FixOVein. Surgical line is a slower substitute.'],
  ['Organ Rejuvenation', 'Use a trauma kit on the exposed organ zone. Open bone for Chest or open skin for Groin. A basic bruise pack is a slower substitute. Peridaxon can temporarily suppress organ complications.'],
  ['Brain Repair', 'Aim at Head, open the skull, and use a hemostat. A fork is a slower substitute. Alkysine can treat brain damage without surgery.'],
  ['Eye Repair', 'Aim at Eyes, open the skin, and use a retractor. A hemostat, fork, or wirecutters can substitute. Imidazoline can treat eye damage without surgery.'],
];
const organZones = [
  ['Chest', 'Heart, lungs, and liver'],
  ['Groin', 'Kidneys'],
  ['Head', 'Brain'],
  ['Eyes', 'Eyes use their own aim zone'],
];
</script>

<style scoped>
.medical-basics { display:grid; gap:calc(var(--space-4) + var(--space-2)); }
.medical-basics h2,.medical-basics p { margin:0; }
.medical-basics h2 { font-size:1.25rem; line-height:1.3; }
.medical-basics p { margin-top:var(--space-2); color:var(--color-text-soft); }
.medical-basics-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr)); gap:var(--space-2); margin:var(--space-3) 0 0; }
.medical-basics-grid div,.medical-basics-revive { padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-card); }
.medical-basics-first { padding-inline-start:1.35em; margin:var(--space-2) 0 0; color:var(--color-text-soft); }
.medical-basics-first li + li { margin-top:var(--space-1); }
.medical-basics-first strong { color:var(--color-text-primary); }
.medical-basics-grid dt { color:var(--color-positive-outline); font-weight:750; }
.medical-basics-grid dd { color:var(--color-text-soft); margin:var(--space-1) 0 0; }
.medical-basics-revive ul { margin:var(--space-2) 0 0; padding-inline-start:1.5em; }
.medical-basics-revive li + li { margin-top:var(--space-1); }
</style>
