<template>
  <section class="medical-reference" aria-labelledby="medical-reference-title">
    <header>
      <h2 id="medical-reference-title">Medicines and patient care</h2>
      <p>Keep the HF2 open during treatment. Read Chemical Contents, confirm what was given, and check the live readings before repeating a dose.</p>
    </header>

    <section class="reference-callout" aria-labelledby="handoff-title">
      <h3 id="handoff-title">Communicate, communicate, communicate</h3>
      <p>When several medics are treating a patient, agree on who’s leading and what each person is doing. Ask the treating medic before giving anything. They may have just given a pill or injection, and a second dose or a mix with the same drug can push the patient into overdose.</p>
      <p>Pills take about 10 seconds to appear in Chemical Contents. If you have to leave before a dose shows on the HF2, tell the medic taking over what you gave.</p>
      <p>Give the treating medic room to finish an action. Help with bandaging, grafting, or blood when it fits their plan. If you have no go-ahead for a drug or surgery step, restock or help another patient.</p>
    </section>

    <MedicalBloodMatching />

    <section class="reference-callout" aria-labelledby="suture-treatment-title">
      <h3 id="suture-treatment-title">Surgical line and synth-graft</h3>
      <p>{{ sutureTreatment }}</p>
      <p>A Surgical Line treatment that completes also stops external bleeding on that limb. Recheck the HF2 to see what damage remains.</p>
    </section>

    <section class="reference-callout" aria-labelledby="cold-injury-title">
      <h3 id="cold-injury-title">Cold injuries</h3>
      <p>Read the body temperature and limb flags in the examine window or health analyzer. The cold bands begin below 36.4°C (chilly), 35.2°C (cold), 33.4°C (freezing), and 31°C (hypothermic). Cold cuts movement and accuracy by 10%; freezing cuts both by 25%. Hypothermia leaves movement at 55% and accuracy at 50%, blurs vision, builds toward a knockout, and can make the patient drop items. Below 28°C, the heart stops.</p>
      <ul>
        <li><strong>Hypothermia.</strong> Get the patient out of wind and wet clothing, add warm gear, and move them beside a fire, heater, or warm-air source. A cold core only warms from environmental heat; coffee and hearty meals slow cooling but do not warm a hypothermic core.</li>
        <li><strong>Frostnip.</strong> Cover or warm the affected area first. Once it is warm, the small burn heals on its own; ointment or a burn kit speeds it up. Treat the exposure too, or the burn can return and progress to frostbite.</li>
        <li><strong>Frostbite.</strong> Warm the limb first. Then debride it and graft it, or give Leporazine through the bloodstream; a short course treats all warm frostbitten limbs together. If it remains frozen, frostbite can become necrosis after about six minutes.</li>
        <li><strong>Necrosis.</strong> A necrotic limb keeps deteriorating even after warming and can fall off after about eight minutes. To save it, remove the dead tissue, restore circulation, and graft it; otherwise amputate it. Necrosis also adds toxin damage over time. The scanner reports frostbite or necrosis and treatment progress.</li>
      </ul>
      <p>On yourself, right-click and choose Examine to inspect the paper doll. The TEMPERATURE tab shows how each area feels against the warmth of the clothing that covers it. A green WARMING chip and the HEAT row confirm that a nearby fire, radiator, or vehicle heater is warming you.</p>
    </section>

    <section aria-labelledby="drug-reference-title">
      <h3 id="drug-reference-title">Drug reference</h3>
      <p>Stock doses are amounts per pill or injector use. Doses suggested by community players are labeled. OD and OD Critical are thresholds for the total units of each reagent in the bloodstream. Where no stock dose is listed, check the actual item or formula.</p>
      <label class="reference-filter" for="drug-search">Find a drug, mix, or use</label>
      <input id="drug-search" v-model.trim="search" type="search" placeholder="Dex+, IB+, toxin damage" />
      <section v-for="group in matchingGroups" :key="group.title" class="drug-group">
        <h4>{{ group.title }}</h4>
        <ul class="reference-grid">
          <li v-for="{ name, alias, use, advice, reference } in group.drugs" :key="name" class="reference-card">
            <h5>{{ name }} <span v-if="alias">· {{ alias }}</span></h5>
            <p>{{ use }}</p>
            <p v-if="advice">{{ advice }}</p>
            <p v-if="reference.note">{{ reference.note }}<template v-if="reference.source">{{ ' ' }}<a :href="reference.source" target="_blank" rel="noopener">Gruntz patch notes</a></template></p>
            <dl class="drug-values">
              <div v-if="reference.stock"><dt>Stock dose</dt><dd>{{ units(reference.stock[0]) }} per {{ reference.stock[1] }}</dd></div>
              <div v-if="reference.playerStart"><dt>Community-reported starting dose</dt><dd>{{ units(reference.playerStart) }}</dd></div>
              <div><dt>OD</dt><dd>{{ threshold(reference.overdose) }}</dd></div>
              <div><dt>OD Critical</dt><dd>{{ threshold(reference.criticalOverdose) }}</dd></div>
            </dl>
          </li>
        </ul>
      </section>
      <p v-if="!matchingGroups.length && !matchingBlends.length" role="status">No matching drugs or mixes.</p>
    </section>

    <section v-if="matchingBlends.length" aria-labelledby="guide-mixes-title">
      <h3 id="guide-mixes-title">Common community mixes</h3>
      <p>These amounts come from community players. Count each ingredient against its own OD threshold and include anything already in the patient. Check the label for the amount per pill or injection.</p>
      <dl class="reference-grid">
        <div v-for="[name, contents, use] in matchingBlends" :key="name" class="reference-card">
          <dt>{{ name }}</dt><dd><strong>{{ contents }}</strong></dd><dd>{{ use }}</dd>
        </div>
      </dl>
    </section>

    <section class="reference-callout" aria-labelledby="administration-title">
      <h3 id="administration-title">Pick the delivery method</h3>
      <ul>
        <li><strong>Pills.</strong> Give needed pills early in triage so absorption can begin while you bandage or splint. Read the label and wait for the live HF2 to show the dose.</li>
        <li><strong>Syringes and injectors.</strong> The standard syringe has 5, 10, and 15 U presets. Check the selected transfer amount on any injector and the ingredients in any canister mix.</li>
        <li><strong>Stock and refills.</strong> Share dispenser time. If equipment is refillable, return the empty injector or medicine bottle to its compatible vendor.</li>
      </ul>
    </section>

    <section class="reference-callout" aria-labelledby="monitoring-title">
      <h3 id="monitoring-title">What to recheck after treatment</h3>
      <ul>
        <li><strong>Oxygen and blood.</strong> If oxygen damage is rising, check for damaged lungs and ongoing blood loss. Treat bleeding and give compatible blood through a transfusion line. Blood in a pill does not restore the patient’s blood volume.</li>
        <li><strong>Overdose and toxin damage.</strong> Hold the flagged reagent. Dialysis clears excess reagent at the cost of blood. Dylovene treats toxin damage. Follow both the OD flag and the TOXIN reading.</li>
        <li><strong>Organs and fractures.</strong> Confirm that the organ finding or fracture is improving. Continue monitoring even after the other readings improve.</li>
        <li><strong>Repeated blackouts.</strong> Check thirst and drug effects on the HUD, then look for low blood, IB, rising oxygen damage, and lung or heart injury on the HF2. Soporific can put you to sleep at 2.5 U in the bloodstream; Ketamine has a separate knockout check starting at 10 U.</li>
      </ul>
    </section>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import MedicalBloodMatching from './MedicalBloodMatching.vue';
import { sutureTreatment } from './medical-training.js';
import { doseReferences, medicineEffects } from './chemistry-medicines.js';
import { units } from './chemistry-practice.js';

const search = ref('');
const threshold = (amount) => amount ? units(amount) : 'None defined';

const groups = [
  ['Breathing, bleeding, and circulation', [
    ['Dexalin', 'Dex', 'Give early for damaged lungs and monitor blood and oxygen. Regular Dex and Dex+ clear at the same rate per unit. The 15 U stock Dexalin pill lasts longer than a 1 U Dex+ shot because it contains more.'],
    ['Dexalin Plus', 'Dex+', 'Some community medics reserve it for acute oxygen damage and make 7.5 U pills. Watch the lower OD threshold.'],
    ['Coagulex', 'Coag', 'A 1 U dose covers five live metabolism cycles and a 1.5 U dose covers eight in the checked build. Scan again to confirm the bleed closed. A stock injector delivers 15 U.'],
    ['Inaprovaline', 'Inap', 'Check pain and oxygen separately. A stronger painkiller takes precedence for pain reduction.'],
    ['Epinephrine', 'Epi', 'Use the labeled injection amount and check how much the patient already has. The OD threshold is low.'],
  ]],
  ['Wounds, organs, and fractures', [
    ['Bicaridine', 'Bica', 'Use for brute damage. Check local bleeding and fractures separately.'],
    ['Meralyne', 'Mera', 'Useful for brute damage. Check the lower OD threshold before repeating it.'],
    ['Kelotane', 'Kelo', 'Check the burn source and whether the patient already has Kelotane or a burn mix on board.'],
    ['Dermaline', 'Derm', 'The stock injector amount reaches the listed OD threshold. Check current levels before using it.'],
    ['Tricordrazine', 'Tricord', 'Useful for mixed damage. The community ATD recipe uses 7.5 U per pill.'],
    ['Peridaxon', 'Peri', 'Some community medics pair it with Dexalin during longer lung-injury care. Check the HF2 organ readout to see what still needs repair.'],
    ['Imidazoline', 'Imi', 'The community IA recipe uses 10 U per pill. Check the Eyes row before repeating.'],
    ['Alkysine', 'Alk', 'The community IA recipe uses 5 U per pill. Check the Brain row before repeating.'],
    ['Osteracil', 'Oste'],
  ]],
  ['Toxins and radiation', [
    ['Dylovene', 'Dylo', 'Use for toxin damage. Check active OD flags separately and consider dialysis when needed.'],
    ['Arithrazine', 'Ari', 'The community ATD recipe uses 3.75 U per pill.'],
    ['Potassium Iodide', '', 'Use the in-game Codex for the available form and amount.'],
  ]],
  ['Pain and suppression', [
    ['Oxycodone', 'Oxy', 'Check existing pain medicine before dosing. Higher levels can knock a patient unconscious.'],
    ['Tramadol', 'Tram', 'Useful for pain before surgery. Check Chemical Contents before repeating.'],
    ['Ketamine', 'Ket', 'Some players make 5 U pills for suppression in Incursion. Check for other sedating drugs, especially Oxycodone.'],
    ['Paracetamol', '', 'Check the amount in the item before using it.'],
  ]],
  ['Cryo and other reagents', [
    ['Cryoxadone', '', 'Check the cryo cell supply and monitor the patient’s scan.'],
    ['Clonexadone', '', 'Check the cryo cell supply and monitor the patient’s scan.'],
    ['Leporazine', '', 'Confirm the body-temperature reading before using it.'],
    ['Ethylredoxrazine'],
    ['Rezadone', '', 'Monitor TOXIN alongside BRUTE if using it.'],
    ['Iron', '', 'Iron does not restore blood. It is only a recipe ingredient in the current game definitions.'],
    ['Coffee', '', 'Makes every body area feel 12°C warmer while it is in the bloodstream. It cannot rewarm a hypothermic core and also acts as a stimulant; watch the total dose.'],
  ]],
];

const blends = [
  ['IB+ · Coag + Dex+', 'About 1 U Coagulex + 1 U Dexalin Plus', 'Coag treats internal bleeding (IB) and Dex+ treats oxygen damage. A player reports putting the mix in a blood bag, setting it to the lowest flow, and disconnecting after one game tick. The amount delivered that way is unverified. Check Chemical Contents on the HF2 before repeating.'],
  ['Keta + Coag', 'Ketamine + Coagulex', 'One community medic reports using this in the field for suppression and bleeding. They proposed adding Tricord and trying the mix alongside Inaprovaline. Another player suggested replacing Tricord with MeraBica and a small amount of Dex+. Neither suggestion came with a tested dose. Check the HF2 for existing doses and watch for sedation, especially with Oxycodone.'],
  ['IA · Imi + Alk', '10 U Imidazoline + 5 U Alkysine', 'This is one community pill recipe. Players report that as little as 1–2 U of each can be effective. Check the live Eyes and Brain readings before giving more.'],
  ['ATD · AriTricaDylo', '3.75 U Arithrazine + 7.5 U Tricordrazine + 7.5 U Dylovene', 'The guide uses it when toxin damage follows an overdose. Keep checking the OD flag.'],
  ['BiMe · MeraBica', '7.5 U Meralyne + 7.5 U Bicaridine', 'Pairs two brute-damage treatments. Check both ingredients before giving another pill.'],
  ['KD · KeloDerm', '7.5 U Kelotane + 7.5 U Dermaline', 'Pairs two burn treatments. Dermaline has the lower OD threshold.'],
];

const matchingBlends = computed(() => blends.filter((blend) => blend.join(' ').toLowerCase().includes(search.value.toLowerCase())));

const matchingGroups = computed(() => {
  const query = search.value.toLowerCase();
  return groups.map(([title, entries]) => ({
    title,
    drugs: entries.map(([name, alias = '', advice = '']) => ({
      name, alias, advice, use: medicineEffects[name] || 'In-game stimulant and drink.', reference: doseReferences[name],
    })).filter(({ name, alias, advice, use }) => `${name} ${alias} ${advice} ${use}`.toLowerCase().includes(query)),
  })).filter(({ drugs }) => drugs.length);
});
</script>

<style scoped>
.medical-reference { display:grid; gap:24px; }
.medical-reference :is(h2,h3,h4,h5,p,dd) { margin:0; }
.medical-reference h2 { font-size:1.35rem; line-height:1.3; }
.medical-reference h3 { font-size:1.15rem; line-height:1.3; }
.medical-reference h4 { font-size:1rem; }
.medical-reference h5,.reference-card > dt { font-size:1rem; font-weight:750; line-height:1.3; color:var(--color-positive-outline); }
.medical-reference p,.reference-card > dd { color:var(--color-text-soft); }
.medical-reference :is(h2,h3,h5,p) + p,.reference-card > dd { margin-top:var(--space-2); }
.reference-callout,.reference-card { padding:var(--space-3); background:var(--color-surface-card); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); }
.reference-callout ul { margin-bottom:0; padding-inline-start:1.35em; }
.reference-callout li + li { margin-top:var(--space-2); }
.reference-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr)); gap:var(--space-2); padding:0; margin:var(--space-2) 0 0; list-style:none; }
.drug-group { margin-top:var(--space-4); }
.reference-filter { display:block; margin-top:var(--space-3); font-weight:650; }
#drug-search { display:block; width:min(100%,380px); margin-top:var(--space-1); padding:var(--space-2); color:var(--color-text-primary); background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); font:inherit; }
.drug-values { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2); margin:var(--space-3) 0 0; }
.drug-values dt { color:var(--color-text-soft); font-size:.8rem; }
.drug-values dd { font-weight:650; }
</style>
