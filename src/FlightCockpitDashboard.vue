<template>
  <main v-if="fullScreen" class="cockpit-explorer">
    <header class="cockpit-explorer-header">
      <a href="/flight-school#cockpit-dashboard">Back to Flight School</a>
      <h1>Cockpit Dashboard</h1>
    </header>
    <div class="cockpit-scene" role="group" aria-label="Huey instruments and caution lights">
      <img :src="screenshot" alt="Huey cockpit with flight instruments above a bank of caution lights." width="1280" height="786" />
      <button v-for="instrument in instruments" :key="instrument.name" type="button"
        class="cockpit-hotspot" :class="{ 'cockpit-hotspot-active': activeInstrument === instrument }"
        :style="hotspotStyle(instrument.crop)" :aria-label="instrument.name"
        :aria-pressed="selected === instrument.name" aria-controls="cockpit-callout"
        @mouseenter="hovered = instrument.name" @mouseleave="hovered = ''"
        @focus="focusInstrument(instrument.name)" @blur="focused = ''" @click="selected = instrument.name" />
    </div>
    <div class="cockpit-callout">
      <div id="cockpit-callout" role="status">
        <template v-if="activeInstrument">
          <h2>{{ activeInstrument.name }}</h2>
          <p>{{ activeInstrument.reading }}</p>
        </template>
        <p v-else>Hover over a gauge to read it. Click or tap to keep its explanation open.</p>
      </div>
      <div class="cockpit-picker">
        <label for="cockpit-instrument">Find an instrument</label>
        <select id="cockpit-instrument" v-model="selected" @change="clearInstrumentPreview">
          <option value="">Choose a gauge or light</option>
          <optgroup v-for="group in instrumentGroups" :key="group.title" :label="group.title">
            <option v-for="instrument in group.gauges" :key="instrument.name" :value="instrument.name">{{ instrument.name }}</option>
          </optgroup>
        </select>
      </div>
    </div>
  </main>
  <section v-else class="cockpit-dashboard">
    <header>
      <h2>Cockpit Dashboard</h2>
      <p>Read the Huey’s gauges one at a time. The close-ups come from the same in-game screenshot. <a href="/flight-school/cockpit">Open the full dashboard</a></p>
    </header>

    <section v-for="group in gaugeGroups" :key="group.title" class="cockpit-group" :aria-label="group.title">
      <h3>{{ group.title }}</h3>
      <div class="cockpit-gauges">
        <article v-for="gauge in group.gauges" :key="gauge.name" class="cockpit-gauge">
          <div class="cockpit-crop" :style="cropStyle(gauge.crop)">
            <img :src="screenshot" alt="" width="1280" height="786" loading="lazy" />
          </div>
          <div>
            <h4>{{ gauge.name }}</h4>
            <p>{{ gauge.reading }}</p>
          </div>
        </article>
      </div>
    </section>

    <section class="cockpit-group" aria-labelledby="cockpit-cautions">
      <h3 id="cockpit-cautions">Caution panel</h3>
      <div class="cockpit-lamps">
        <div class="cockpit-crop" :style="cropStyle([514, 542, 705, 181])">
          <img :src="screenshot" alt="" width="1280" height="786" loading="lazy" />
        </div>
        <dl>
          <div v-for="[label, meaning] in cautions" :key="label">
            <dt>{{ label }}</dt>
            <dd>{{ meaning }}</dd>
          </div>
        </dl>
      </div>
    </section>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';

defineProps({ fullScreen: Boolean });
const screenshot = '/guides/flight-school/instruments.jpg';
const screenshotWidth = 1280;
const screenshotHeight = 786;

function hotspotStyle([left, top, width, height]) {
  return {
    left: `${left / screenshotWidth * 100}%`,
    top: `${top / screenshotHeight * 100}%`,
    width: `${width / screenshotWidth * 100}%`,
    height: `${height / screenshotHeight * 100}%`,
  };
}

function cropStyle([left, top, width, height]) {
  return {
    aspectRatio: `${width} / ${height}`,
    '--image-width': `${screenshotWidth / width * 100}%`,
    '--image-left': `${-left / width * 100}%`,
    '--image-top': `${-top / height * 100}%`,
  };
}

const gaugeGroups = [
  {
    title: 'Flight readings',
    gauges: [
      { name: 'Airspeed', crop: [36, 0, 294, 294], reading: 'Your horizontal speed in knots. Check how much speed you’re still carrying as you approach a landing spot.' },
      { name: 'Altimeter', crop: [348, 0, 294, 294], reading: 'Read actual height in feet on the counter. The amber pointer marks the height you’ve requested. The green band ends at 20 ft, the limit for airborne exits. The amber band ends at 10 ft, below which the helicopter tries to land.' },
      { name: 'Heading and coordinates', crop: [660, 0, 295, 294], reading: 'The card and bottom counter give the direction the nose points. The X and Y counters show your position on the map.' },
      { name: 'Vertical speed (VSI)', crop: [1104, 309, 164, 164], reading: 'Shows whether you’re climbing, holding height, or sinking. The scale is in tens of feet per minute, so −100 reads as a descent of 1,000 ft/min.' },
    ],
  },
  {
    title: 'Engine, load, and power',
    gauges: [
      { name: 'Throttle', crop: [1126, 151, 146, 147], reading: 'The percent you’ve set. After changing it, watch rotor RPM and EGT to see how the helicopter responds. The colored bands are guides and the actual lift requirement depends on the aircraft and load.' },
      { name: 'Rotor RPM', crop: [213, 309, 166, 165], reading: 'Actual rotor speed. The dial is red below about 292 RPM and the green band starts around 318 RPM. See whether RPM recovers after a throttle change or drops as you add load.' },
      { name: 'Exhaust gas temperature (EGT)', crop: [391, 309, 165, 165], reading: 'Engine exhaust temperature. Multiply the dial marks by 100, so 6 means 600°C. Amber starts at 624°C and red at 640°C. If it keeps climbing, check whether you can ease off the throttle while maintaining lift.' },
      { name: 'Fuel pressure', crop: [569, 309, 165, 165], reading: 'Fuel feed pressure in PSI. Wait for about 24 PSI before starting. A running engine can fail below about 7.5 PSI. A tank with fuel can still lose pressure if the pump loses power.' },
      { name: 'Fuel quantity', crop: [747, 309, 165, 165], reading: 'Fuel remaining. The dial is in hundreds of pounds and the inset counter shows pounds. Use the reserve band to spot low fuel. The fuel pressure dial shows feed pressure separately.' },
      { name: 'Weight', crop: [1133, 25, 132, 82], reading: 'The load in kilograms from fuel and what’s aboard. If a heavy Huey or Little Bird struggles to lift, check this readout alongside rotor RPM.' },
      { name: 'Gas producer (N1)', crop: [35, 309, 165, 165], reading: 'How fast the engine’s gas producer is turning, as a percent. Watch it rise during startup. Use the separate rotor RPM dial to check lift.' },
      { name: 'DC voltage', crop: [925, 309, 165, 165], reading: 'Voltage on the electrical bus. The green band spans 26–29 V and red runs up to 22 V. If voltage drops, check the generator and battery.' },
      { name: 'Switch indicators', crop: [969, 0, 148, 297], reading: 'BAT is battery, PUMP is fuel pump, GEN is generator, and CABIN and NAV are lights. The indicators light on a powered bus when those switches are on. Check the gauges for pressure and voltage.' },
    ],
  },
];

const cautions = [
  ['MASTER', 'Read the individual lamp to identify the problem.'],
  ['ENGINE OUT', 'Engine power is gone. Prepare for a forced landing if airborne.'],
  ['DECK FIRE', 'Alert the crew and locate a clear place to land.'],
  ['EGT OVER', 'Exhaust temperature is over the redline. Reduce throttle if lift allows.'],
  ['LZ OBST', 'Check the footprint and reposition before descending.'],
  ['STALL', 'Watch rotor RPM and vertical speed for a loss of lift.'],
  ['TERRAIN', 'Check nearby obstacles and the tail’s clearance.'],
  ['TAIL', 'The tail rotor is lost. Make room for a landing away from obstacles.'],
  ['LOW RPM', 'Give the rotor time to spool up and check the load and throttle.'],
  ['DECK HOT', 'Watch the heat trend and back off if you have enough lift.'],
  ['GEN OFF', 'Check the generator switch and DC voltage.'],
  ['FUEL PRESS', 'Check pump power and the fuel pressure gauge.'],
  ['LOW FUEL', 'Check the quantity gauge and plan where to refuel.'],
  ['BATTERY', 'Check DC voltage and the generator.'],
  ['STARTER', 'Amber means the starter is turning. Green means the engine can sustain itself.'],
];

const cautionColumns = [659, 798, 936, 1074];
const cautionRows = [551, 592, 633, 675];
const cautionLights = cautions.map(([name, reading], index) => ({
  name,
  reading,
  crop: index === 0 ? [519, 551, 137, 163] : [cautionColumns[(index - 1) % 4], cautionRows[Math.floor((index - 1) / 4)], 136, 38],
}));
const instrumentGroups = [...gaugeGroups, { title: 'Caution lights', gauges: cautionLights }];
const instruments = instrumentGroups.flatMap(({ gauges }) => gauges);
const selected = ref('');
const hovered = ref('');
const focused = ref('');
const activeInstrument = computed(() => instruments.find(({ name }) => name === (hovered.value || focused.value || selected.value)));

function focusInstrument(name) {
  hovered.value = '';
  focused.value = name;
}

function clearInstrumentPreview() {
  hovered.value = '';
  focused.value = '';
}
</script>

<style scoped>
:global(body:has(.cockpit-explorer)) { min-width:0; }
.cockpit-explorer {
  min-height:100dvh;
  display:grid;
  justify-items:center;
  align-content:start;
  gap:12px;
  padding:clamp(8px,2vw,20px);
  background:var(--color-app-background);
  color:var(--color-text-primary);
}
.cockpit-explorer-header,.cockpit-callout { width:min(100%,88rem); }
.cockpit-explorer-header { display:flex; flex-wrap:wrap; align-items:center; gap:4px 18px; }
.cockpit-explorer-header a { display:inline-flex; align-items:center; min-height:36px; }
.cockpit-explorer-header h1 { margin:0; font-size:clamp(1.2rem,3vw,1.6rem); line-height:1.2; }
.cockpit-scene {
  position:relative;
  width:min(100%,calc((100dvh - 185px) * 1280 / 786));
  isolation:isolate;
  box-shadow:0 0 0 1px var(--color-border-divider);
}
.cockpit-scene img { display:block; width:100%; height:auto; }
.cockpit-hotspot {
  position:absolute;
  border:1px solid rgb(185 235 189 / 68%);
  background:rgb(185 235 189 / 5%);
  border-radius:4px;
  cursor:pointer;
  padding:0;
}
.cockpit-hotspot-active,.cockpit-hotspot:focus-visible {
  z-index:1;
  border-color:var(--color-positive-outline);
  outline:2px solid var(--color-positive-outline);
  outline-offset:-2px;
  background:rgb(185 235 189 / 18%);
  box-shadow:inset 0 0 14px rgb(185 235 189 / 44%);
}
.cockpit-callout {
  display:grid;
  grid-template-columns:minmax(0,1fr) minmax(12rem,25%);
  align-items:start;
  gap:8px 20px;
  min-height:96px;
  padding:12px clamp(10px,2vw,18px);
  border:1px solid var(--color-border-divider);
  border-radius:var(--radius-control);
  background:var(--color-surface-panel);
}
.cockpit-callout h2 { margin:0 0 4px; font-size:1.1rem; font-weight:700; line-height:1.25; }
.cockpit-callout p { margin:0; color:var(--color-text-soft); overflow-wrap:anywhere; }
.cockpit-picker { display:grid; gap:4px; min-width:0; }
.cockpit-picker label { font-weight:700; }
.cockpit-picker select {
  min-width:0;
  min-height:40px;
  padding:4px 8px;
  border:1px solid var(--color-border-control);
  border-radius:var(--radius-control);
  background:var(--color-surface-control);
  color:var(--color-text-primary);
  font:inherit;
}
@media (max-width:640px) {
  .cockpit-callout { grid-template-columns:minmax(0,1fr); }
}
@media (max-height:520px) { .cockpit-scene { width:min(100%,1280px); } }
.cockpit-dashboard,.cockpit-group { display:grid; gap:12px; min-width:0; }
.cockpit-dashboard > header p { margin-top:4px; }
.cockpit-dashboard h2 { font-size:clamp(1.4rem,4vw,1.8rem); font-weight:700; line-height:1.2; }
.cockpit-group h3 { font-size:1.12rem; font-weight:700; line-height:1.3; margin:8px 0 0; }
.cockpit-gauges { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.cockpit-gauge,.cockpit-lamps {
  border:1px solid var(--color-border-divider);
  border-radius:var(--radius-control);
  background:var(--color-surface-panel);
  padding:clamp(10px,2vw,16px);
}
.cockpit-gauge { display:grid; grid-template-columns:minmax(72px, min(35%, 162px)) minmax(0,1fr); gap:clamp(8px,2vw,16px); align-items:center; }
.cockpit-gauge h4 { font-size:1rem; font-weight:700; line-height:1.3; margin:0 0 4px; }
.cockpit-gauge p,.cockpit-lamps dd { overflow-wrap:anywhere; }
.cockpit-crop { overflow:hidden; position:relative; border-radius:4px; background:var(--color-surface-control); }
.cockpit-crop img { position:absolute; width:var(--image-width); max-width:none; height:auto; inset:var(--image-top) auto auto var(--image-left); }
.cockpit-lamps { display:grid; gap:12px; }
.cockpit-lamps > .cockpit-crop { width:min(100%,705px); justify-self:center; }
.cockpit-lamps dl { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px 18px; }
.cockpit-lamps dl > div { padding-top:8px; border-top:1px solid var(--color-border-divider); }
.cockpit-lamps dt { color:var(--color-positive-outline); font-weight:700; }
@media (max-width:740px) { .cockpit-gauges { grid-template-columns:minmax(0,1fr); } }
@media (max-width:490px) { .cockpit-lamps dl { grid-template-columns:minmax(0,1fr); } }
</style>
