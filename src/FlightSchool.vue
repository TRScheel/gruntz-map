<template>
  <main class="flight-school">
    <header class="flight-hero">
      <h1>Ground School</h1>
      <p>Start, fly, and land a helicopter in Gruntz. Learn which gauges matter when you’re heavy, running hot, or short on fuel.</p>
      <a class="simulator-link" href="/flight-simulator">Open Flight Simulator</a>
      <nav v-if="activeTab === 'guide'" class="flight-jumps" aria-label="On this page">
        <a href="#first-flight">First flight</a>
        <a href="#instruments">Instruments</a>
        <a href="#land-and-refuel">Land &amp; refuel</a>
        <a href="#heat-and-weight">Heat &amp; weight</a>
        <a href="#warnings">Warnings</a>
      </nav>
    </header>

    <q-tabs id="flight-tabs" :model-value="activeTab" align="left" no-caps active-color="positive" indicator-color="positive"
      aria-label="Ground School sections" class="flight-tabs" @update:model-value="selectTab">
      <q-tab id="flight-guide-tab" name="guide" label="Ground Guide" aria-controls="flight-guide" />
      <q-tab id="flight-dashboard-tab" name="dashboard" label="Cockpit Dashboard" aria-controls="cockpit-dashboard" />
    </q-tabs>

    <div v-show="activeTab === 'guide'" id="flight-guide" class="flight-guide" role="tabpanel" aria-labelledby="flight-guide-tab">
      <section id="first-flight" class="flight-section" aria-labelledby="first-flight-title">
        <h2 id="first-flight-title">First flight</h2>
        <div class="flight-columns">
          <div class="flight-panel">
            <h3>Startup checklist</h3>
            <ol class="flight-checklist">
              <li>Buckle into a front control seat. Agree on who is flying if both seats can send inputs.</li>
              <li>Switch on <strong>BAT</strong>, <strong>PUMP</strong>, and <strong>GEN</strong>. Watch fuel pressure rise. The start gate is 80% pressure, about 24 PSI on the gauge.</li>
              <li>Hold <kbd>I</kbd> to start the engine. The <strong>STARTER</strong> light goes amber, then green as the engine sustains itself. Let the rotor spool up.</li>
              <li>Raise throttle toward <strong>85%</strong> as a starting point. Around <strong>81%</strong> is a pilot-reported minimum for lift in a lightly loaded helicopter. Check rotor RPM, fuel, and clearance, then press <kbd>C</kbd> to climb.</li>
            </ol>
          </div>
          <div class="flight-panel">
            <h3>Default controls</h3>
            <dl class="key-list">
              <div><dt>Fly forward / backward along the nose</dt><dd><kbd>W</kbd> / <kbd>S</kbd></dd></div>
              <div><dt>Steer left / right through 32 headings</dt><dd><kbd>A</kbd> / <kbd>D</kbd></dd></div>
              <div><dt>Sidestep left / right</dt><dd><kbd>Q</kbd> / <kbd>E</kbd></dd></div>
              <div><dt>Climb / descend</dt><dd><kbd>C</kbd> / <kbd>X</kbd></dd></div>
              <div><dt>Throttle up / down</dt><dd><kbd>↑</kbd> / <kbd>↓</kbd></dd></div>
              <div><dt>Start engine</dt><dd>Hold <kbd>I</kbd></dd></div>
              <div><dt>Fire / safety / weapon toggle</dt><dd><kbd>Space</kbd> / <kbd>B</kbd> / <kbd>V</kbd></dd></div>
            </dl>
            <p>Hold <kbd>A</kbd> or <kbd>D</kbd> to steer. The aircraft advances through 32 headings in 11.25° steps; at low speed, the UH-1H turns at 60°/s, the AH-1G at 90°/s, and the Little Birds at 120°/s. The turn rate falls with speed and is 80% of its low-speed rate at top speed. <kbd>Space</kbd> fires mounted hardpoints. <kbd>B</kbd> toggles weapon safety; <kbd>V</kbd> alternates which mounted hardpoints are active. For example, with an XM27 and Hydra mounted, switch off the Hydras in the console, then press <kbd>V</kbd> to swap between the two sets. Use the Flight Console for electrical power, hover settle, doors, lights, the cabin heater, and individual hardpoint controls. HEAT warms the cabin while the electrical bus is live and uses battery charge. Check its <strong>Controls</strong> tab if your bindings differ. <a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-5e886af7d.2095/">Read the vehicle controls update</a>.</p>
          </div>
        </div>
      </section>

      <section id="instruments" class="flight-section" aria-labelledby="instruments-title">
        <div class="flight-instruments-header">
          <h2 id="instruments-title">Read the cockpit</h2>
          <q-btn flat no-caps color="positive" label="See each gauge" @click="openDashboard" />
        </div>
        <div class="flight-columns flight-photos">
          <figure class="flight-panel">
            <a href="/guides/flight-school/instruments.jpg" aria-label="Open the full-size instrument and caution panels screenshot">
              <img src="/guides/flight-school/instruments.jpg" width="1280" height="786" loading="lazy" alt="Gruntz cockpit with large airspeed, altitude, and heading dials, smaller engine gauges, and the caution panel below." />
            </a>
            <figcaption><strong>Instrument and caution panels.</strong> Airspeed, altitude, and heading with map coordinates are on top. Check rotor RPM, exhaust gas temperature (EGT), fuel pressure, fuel quantity, and vertical speed below. The weight and throttle readouts are at the right.</figcaption>
          </figure>
          <figure class="flight-panel">
            <a href="/guides/flight-school/flight-console.jpg" aria-label="Open the full-size Flight Console screenshot">
              <img src="/guides/flight-school/flight-console.jpg" width="1146" height="1280" loading="lazy" alt="Huey M60 Flight Console open to Main, showing the aircraft at zero feet in Idle with 83 percent throttle and hover settle on." />
            </a>
            <figcaption><strong>Flight Console.</strong> The Main tab shows flight status, power switches, climb and descend controls, throttle, hover settle, and door and light controls. Tap either screenshot to open it at full size. The current game build also has a HEAT switch for the cabin heater; the reference screenshot predates it.</figcaption>
          </figure>
        </div>
        <div class="flight-panel flight-note">
          <h3>Inspect and load a helicopter</h3>
          <p>Right-click a helicopter, hardpoint, bare pylon, or your cabin to open the vehicle Examine window. It shows each weapon mount and ammunition feed alongside hull damage, fuel, battery, engine, tail, crew, and weapon-switch states. If you can reach the mount, click or drag a weapon or ammunition onto its slot. Load a rocket into a pod from either hand; keep the rocket stack in a hand until loading finishes.</p>
        </div>
      </section>

      <section id="land-and-refuel" class="flight-section" aria-labelledby="landing-title">
        <h2 id="landing-title">Hover, land, and refuel</h2>
        <div class="flight-columns">
          <div class="flight-panel">
            <h3>Keep the tail clear</h3>
            <p>Slow down before the approach and make room behind the tail and to both sides before turning. The game checks heading-specific clearance tiles and separate collision boxes for the tail. Leave an extra tile as a practical buffer and give approaching helicopters room.</p>
            <p>Use <kbd>X</kbd> to descend over a clear footprint. If <strong>LZ OBST</strong> appears, reposition before trying again. If you lose the tail, get away from obstacles and try to land in open space before another collision.</p>
          </div>
          <div class="flight-panel">
            <h3>Boarding and medevac</h3>
            <p>Hold a steady hover around 10–20 ft and confirm altitude before calling passengers over. The game’s airborne door exit band ends at 20 ft. Keep the doorway clear, call turns before making them, and confirm that everyone is aboard before climbing. Dust alone is a poor way to judge height.</p>
            <p>For a medevac, use a crew tracker to locate casualties and tell the medic what’s coming. Bring a defibrillator and trauma supplies. The standard revival window starts at five minutes, so time spent finding and loading a casualty leaves less time to treat them.</p>
          </div>
          <div class="flight-panel">
            <h3>Fuel planning</h3>
            <p>Check quantity before takeoff and leave enough for the pickup, any wait in a hover, and the return. The community’s 50% refill point is a planning rule of thumb. The game also refuses takeoff below the aircraft’s fuel reserve.</p>
            <p>Throttle changes normal fuel burn. The console’s <strong>Loiter</strong> mode uses one-third of the configured full-flight burn, with entry checks for altitude, damage to the tail, and whether you’re turning or losing lift.</p>
          </div>
          <div class="flight-panel">
            <h3>Refuel on the ground</h3>
            <p>Land and use a fuel can on the helicopter. An eligible transfer takes two seconds and moves up to 20 fuel units. Bring spare cans and plan shorter legs if the aircraft is leaking fuel.</p>
            <p>If the engine quits airborne, look for a clear forced-landing area. The game can put a powerless helicopter into autorotation, with terrain and clearance determining whether it lands or crashes. Hull repair requires Vehicle Repair skill, welding, and plasteel.</p>
          </div>
        </div>
      </section>

      <section id="heat-and-weight" class="flight-section" aria-labelledby="heat-title">
        <h2 id="heat-title">Heat and weight</h2>
        <div class="flight-readout flight-panel">
          <div>
            <label for="flight-airframe">Compare airframes</label>
            <select id="flight-airframe" v-model="airframeId">
              <option v-for="frame in airframes" :key="frame.id" :value="frame.id">{{ frame.name }}</option>
            </select>
          </div>
          <dl class="flight-stats">
            <div><dt>Fuel capacity</dt><dd>{{ airframe.fuel }} <small>units</small></dd></div>
            <div><dt>Takeoff reserve</dt><dd>{{ airframe.reserve }} <small>units</small></dd></div>
            <div><dt>Full tank weight</dt><dd>{{ airframe.tankKg }} <small>kg</small></dd></div>
            <div><dt>Rotor RPM drop per tonne</dt><dd>{{ airframe.droop }} <small>percentage points</small></dd></div>
          </dl>
          <p>The Huey figures also apply to the M60 variant. Both Little Bird variants share these values. Fuel, passengers, and loose gear contribute to the <strong>WEIGHT</strong> readout. The default weights are 100 kg for a mob, 10 kg for an item, and 150 kg for a qualifying dense prop. Game-defined weights override those defaults.</p>
            <p>Rated passenger loads are 3 bodies in an AH-1G, 4 in an MH-6J, and 12 in a UH-1H. Over that limit, each additional body adds more load than the last. The rotor droops and the cockpit warns <strong>TOO HEAVY</strong>; reduce the load before takeoff.</p>
        </div>
        <div class="flight-columns">
          <div class="flight-panel">
            <h3>When it won’t lift</h3>
            <p>Load reduces attainable rotor RPM in the Huey and Little Bird. The Cobra’s configured load-related RPM drop is zero, though load still affects its flight temperature. Heavy aircraft can top out below the RPM needed to lift or hold their requested altitude.</p>
            <p>Give the rotor time to reach its target after moving the throttle. If it still can’t lift, check the fuel reserve and offload unnecessary cargo. More throttle increases lift and speed when RPM can rise, but it also increases heat. Around <strong>92%</strong> and above, pilots report EGT beginning to run hot; brief bursts can help in combat, but watch the gauge and ease off when you can.</p>
          </div>
          <div class="flight-panel">
            <h3>When it runs hot</h3>
            <p>All three airframe families use a <strong>640°C</strong> redline. The reported <strong>92%</strong> throttle point is a rule of thumb, not a fixed limit: load, airframe, flight phase, damage, and fire underneath affect EGT. Heat builds toward a deck fire while both actual EGT and the engine’s target EGT are above the redline. The farther above it you go, the faster heat builds.</p>
            <p>At a steady 700°C with a fresh heat budget, the idealized time to ignition is about <strong>{{ ignitionTime }} seconds</strong> for the selected airframe. Time already spent hot counts against that budget. Back off enough to cool the engine while keeping enough RPM to stay airborne.</p>
            <p>Keep an extinguisher where the crew can reach it. Once deck tiles are burning, the game can fail the engine after <strong>90 seconds</strong> of accumulated deck burn.</p>
          </div>
          <div class="flight-panel">
            <h3>Rotor wash and crosswind</h3>
            <p>At low altitude, rotor wash throws dust around the helicopter. People on the ground who have exposed eyes lose sight range (16 tiles down to 12), aim (to 50%), and 10% movement speed. Passengers inside are protected. Wear eye protection over your eyes or pull Marine goggles down from your helmet with <kbd>Alt</kbd>.</p>
            <p>High wind pushes the helicopter downwind. A sideways-facing aircraft takes the full push; facing into or away from the wind reduces it. Hold position by flying into the wind. An empty helicopter left hovering can drift into terrain. The Huey’s hull also takes 25% more damage to destroy than before.</p>
          </div>
        </div>
      </section>

      <section id="warnings" class="flight-section" aria-labelledby="warnings-title">
        <h2 id="warnings-title">When a caution lights up</h2>
        <dl class="flight-warnings flight-panel">
          <div v-for="[lamp, response] in warnings" :key="lamp">
            <dt>{{ lamp }}</dt>
            <dd>{{ response }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <FlightCockpitDashboard v-if="activeTab === 'dashboard'" id="cockpit-dashboard"
      role="tabpanel" aria-labelledby="flight-dashboard-tab" />
    <footer class="flight-sources">
      <p>Startup and crew callouts draw on player-submitted tips and the Ahwoo forum guide. <a href="https://forums.ahwoo.com/forums/gruntz/guides-and-help/saturn-tiberians-introductory-pilot-guide.1498/">Saturn Tiberian’s Introductory Pilot Guide</a></p>
      <p>Aircraft-specific numbers were checked against the installed vehicle and gauge definitions and the official controls update. Flight Simulator is a training model; its Codex panel identifies simplified behavior.</p>
    </footer>
  </main>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import FlightCockpitDashboard from './FlightCockpitDashboard.vue';

const dashboardHash = '#cockpit-dashboard';
const activeTab = ref(location.hash === dashboardHash ? 'dashboard' : 'guide');

function selectTab(tab) {
  activeTab.value = tab;
  const hash = tab === 'dashboard' ? dashboardHash : '';
  history.replaceState(history.state, '', location.pathname + location.search + hash);
}

function syncTabFromHash() {
  activeTab.value = location.hash === dashboardHash ? 'dashboard' : 'guide';
}

async function openDashboard() {
  selectTab('dashboard');
  await nextTick();
  document.getElementById('flight-dashboard-tab')?.focus({ preventScroll: true });
  document.getElementById('flight-tabs')?.scrollIntoView({ block: 'center' });
}

onMounted(() => window.addEventListener('hashchange', syncTabFromHash));
onUnmounted(() => window.removeEventListener('hashchange', syncTabFromHash));

const airframes = [
  { id: 'huey', name: 'UH-1H Huey', fuel: 100, reserve: 10, tankKg: 620, droop: 1, heatBudgetExcess: 44 },
  { id: 'little-bird', name: 'MH-6J / AH-6J Little Bird', fuel: 40, reserve: 10, tankKg: 240, droop: 2, heatBudgetExcess: 44 },
  { id: 'cobra', name: 'AH-1G Cobra', fuel: 200, reserve: 30, tankKg: 800, droop: 0, heatBudgetExcess: 20 },
];
const airframeId = ref(airframes[0].id);
const airframe = computed(() => airframes.find(({ id }) => id === airframeId.value));
// The game budgets two minutes at the airframe’s reference excess. This compares constant EGTs only.
const ignitionTime = computed(() => Math.round(120 * (airframe.value.heatBudgetExcess / (700 - 640)) ** 2));

const warnings = [
  ['LOW RPM', 'Check throttle and the weight readout. Wait for the rotor to spool up before another lift attempt. If already sinking, aim for a clear landing area.'],
  ['EGT OVER / DECK HOT', 'Reduce throttle if you have power to spare and watch the temperature trend. If you can’t cool down and hold altitude, look for a place to land.'],
  ['DECK FIRE', 'Tell the crew and have someone use the extinguisher. Find a clear landing area while you still have power.'],
  ['TAIL / TERRAIN', 'Move clear of obstacles and avoid tight turns. A lost tail can cause uncontrolled yaw.'],
  ['LZ OBST', 'Check the whole footprint, including the tail and the terrain next to the cabin. Move to a clearer spot.'],
  ['LOW FUEL / FUEL PRESS', 'Check the quantity gauge and pump separately. A running engine can fail below 25% pressure, about 7.5 PSI.'],
  ['ENGINE OUT / STALL', 'Use the remaining time to line up a clear forced landing if the aircraft is already descending.'],
  ['GEN OFF / BATTERY', 'Check the generator switch and DC voltage. The starter needs electrical power.'],
];
</script>

<style scoped>
:global(body:has(.flight-school)) { min-width:0; }
.flight-school {
  max-width:1060px;
  margin-inline:auto;
  display:grid;
  gap:clamp(24px,5vw,42px);
}
.flight-guide { display:grid; gap:clamp(24px,5vw,42px); min-width:0; }
.flight-tabs { border-bottom:1px solid var(--color-border-divider); margin-top:calc(-1 * var(--space-3)); }
.flight-tabs :deep(.q-tab) { padding-inline:clamp(7px,2vw,16px); }
.flight-tabs :deep(.q-tab__label) { white-space:nowrap; }
.flight-instruments-header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:4px 12px; }
.flight-school :is(h1,h2,h3,p,figure,dl,dd) { margin:0; }
.flight-school p,.flight-school li,.flight-school dd,.flight-school figcaption { color:var(--color-text-soft); line-height:1.55; }
.flight-hero {
  display:grid;
  gap:12px;
  padding:clamp(16px,4vw,32px);
  border:1px solid var(--color-border-divider);
  border-radius:var(--radius-control);
  background:linear-gradient(125deg,#203527,var(--color-surface-panel) 74%);
}
.flight-hero h1 { font-size:clamp(2.25rem,7vw,3.6rem); font-weight:750; letter-spacing:-.04em; line-height:1.06; }
.flight-hero p { max-width:60ch; }
.simulator-link { width:max-content; display:inline-flex; min-height:40px; align-items:center; padding:0 15px; border:1px solid var(--color-border-divider); border-radius:var(--radius-control); background:#234331; color:var(--color-text-primary); font-weight:700; text-decoration:none; }
.simulator-link:hover { background:#2b523c; }
.flight-jumps { display:flex; flex-wrap:wrap; gap:6px 16px; }
.flight-jumps a { display:inline-flex; min-height:38px; align-items:center; }
.flight-section { display:grid; gap:12px; scroll-margin-top:68px; }
.flight-section h2 { font-size:clamp(1.4rem,4vw,1.8rem); font-weight:700; line-height:1.2; }
.flight-columns { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.flight-panel {
  min-width:0;
  padding:clamp(12px,2vw,20px);
  border:1px solid var(--color-border-divider);
  border-radius:var(--radius-control);
  background:var(--color-surface-panel);
}
.flight-panel h3 { font-size:1.08rem; font-weight:700; line-height:1.35; margin-bottom:8px; }
.flight-panel p + p { margin-top:8px; }
.flight-checklist { margin:0; padding-inline-start:1.4rem; }
.flight-checklist li + li { margin-top:8px; }
.key-list { display:grid; gap:8px; padding-bottom:12px; }
.key-list div { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:4px 12px; }
.flight-school kbd { display:inline-block; padding:1px 6px; border:1px solid var(--color-border-control); border-radius:4px; color:var(--color-text-primary); background:var(--color-surface-control); }
.flight-photos { align-items:start; }
.flight-photos img { display:block; width:100%; height:auto; border-radius:4px; }
.flight-photos figcaption { margin-top:8px; font-size:.875rem; }
.flight-readout { display:grid; gap:12px; }
.flight-readout label { display:block; font-weight:700; margin-bottom:4px; }
.flight-readout select {
  max-width:100%;
  min-height:42px;
  padding:4px 8px;
  border-radius:var(--radius-control);
  border:1px solid var(--color-border-control);
  background:var(--color-surface-control);
  color:var(--color-text-primary);
  font:inherit;
}
.flight-stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; }
.flight-stats div { padding:8px 10px; border-radius:4px; background:var(--color-surface-control); }
.flight-stats dt { font-size:.875rem; }
.flight-stats dd { font-size:1.4rem; font-weight:700; color:var(--color-positive-outline); }
.flight-stats small { font-size:.75rem; font-weight:400; color:var(--color-text-soft); }
.flight-warnings div { display:grid; grid-template-columns:minmax(0,11rem) minmax(0,1fr); gap:4px 12px; padding-block:8px; }
.flight-warnings div + div { border-top:1px solid var(--color-border-divider); }
.flight-warnings dt { font-weight:700; color:var(--color-positive-outline); }
.flight-sources { font-size:.875rem; display:grid; gap:6px; }
@media (max-width:690px) {
  .flight-columns,.flight-warnings div { grid-template-columns:minmax(0,1fr); }
  .flight-stats { grid-template-columns:repeat(2,minmax(0,1fr)); }
}
</style>
