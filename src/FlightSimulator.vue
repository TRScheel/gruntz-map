<template>
  <main class="flight-sim" aria-labelledby="sim-title">
    <div class="map-world" aria-label="Top-down flight training area">
      <div class="map-runway"><span>LZ 01</span><i></i><i></i><i></i><i></i></div>
      <div class="map-building hangar"><b>HANGAR</b></div>
      <div class="map-building tower"><b>CONTROL</b></div>
      <div class="map-water"></div>
      <div class="map-tree tree-a"></div><div class="map-tree tree-b"></div><div class="map-tree tree-c"></div>
      <div class="map-landing-zone" :class="{ active: state.altitude < 10 }"><b>LZ</b><span>LANDING ZONE</span></div>
      <div class="map-aircraft" :class="{ airborne: state.airborne }" :style="aircraftStyle" aria-label="Your helicopter">
        <svg viewBox="0 0 96 148" role="img" aria-label="Top-down helicopter sprite">
          <g shape-rendering="crispEdges" stroke="#121719" stroke-width="3" stroke-linejoin="round">
            <path fill="#d7d3b0" d="M44 20h8v24h-8zM47 4h2v18h-2zM20 11h56v4H20z" />
            <path fill="#77837c" d="M39 38h18l5 13v43l-8 16H42l-8-16V51z" />
            <path fill="#bac2b4" d="M39 42h18l3 14H36z" />
            <path fill="#334f55" d="M38 47h20l-2 10H40z" />
            <path fill="#555e55" d="M38 65h20v14H38zM41 82h14v13H41z" />
            <path fill="#a7a58a" d="M42 97h12v10h-3v27h-5v-27h-4z" />
            <path fill="#c2c4b2" d="M45 137h6v5h-6zM45 128h6v3h-6z" />
            <path fill="#252d2b" d="M30 54h7v30h-7zM59 54h7v30h-7z" />
            <path fill="#d2cba6" d="M31 63h5v8h-5zM60 63h5v8h-5z" />
          </g>
        </svg>
        <span class="rotor-blade"></span>
        <span class="tail-rotor"></span>
      </div>
      <div class="map-location">TILE {{ Math.floor(state.x) }}, {{ Math.floor(state.y) }}</div>
    </div>

    <header class="game-topbar">
      <a href="/" class="game-logo" aria-label="Gruntz Mapper home"><img src="/favicon.svg" alt="" /></a>
      <h1 id="sim-title">FLIGHT SIMULATOR <span>// {{ frame.name.toUpperCase() }}</span></h1>
      <div class="mission-clock">PHASE 2 // FLIGHT TRAINING <strong>{{ clock }}</strong></div>
      <div class="sim-transport"><button type="button" class="play-button" @click="togglePlayback">{{ playing ? 'PAUSE' : 'PLAY' }}</button><button type="button" @click="reset">RESET</button><button type="button" @click="consoleOpen = !consoleOpen">{{ consoleOpen ? 'CLOSE CONSOLE' : 'FLIGHT CONSOLE' }}</button><button type="button" @click="showModelNotes = !showModelNotes">{{ showModelNotes ? 'CLOSE CODEX' : 'CODEX [F1]' }}</button></div>
    </header>

    <section class="instrument-console" aria-label="Flight instruments">
      <div class="large-gauges">
        <FlightGauge size="large" label="Airspeed" :value="airspeed" :max="200" unit="KNOTS" :major-step="20" band-class="band-red" :band="[165, 200]" />
        <FlightGauge size="large" label="Altimeter" :value="state.altitude" :max="100" unit="FEET" :major-step="10" :label-divisor="10" band-class="band-amber" :band="[0, 10]" />
        <FlightGauge size="large" label="Heading" :value="state.heading" :max="360" unit="HDG" :major-step="60" face="compass" />
        <div class="switch-console">
          <button type="button" :class="{ lit: state.battery }" @click="toggle('battery')">BAT</button>
          <button type="button" :class="{ lit: state.pump }" @click="toggle('pump')">PUMP</button>
          <button type="button" :class="{ lit: state.generator }" @click="toggle('generator')">GEN</button>
          <button type="button" :class="{ lit: state.cabinLights }" @click="toggle('cabinLights')">CABIN</button>
          <button type="button" :class="{ lit: state.navLights }" @click="toggle('navLights')">NAV</button>
        </div>
        <div class="counter-plate"><span>WEIGHT · KG</span><strong>{{ Math.round(weightKg) }}</strong></div>
      </div>
      <div class="small-gauges">
        <FlightGauge label="Gas producer" :value="state.n1" :max="110" unit="N1" :major-step="20" />
        <FlightGauge label="Rotor RPM" :value="state.rotor * 3.24" :max="500" unit="ROTOR RPM" :major-step="100" band-class="band-red" :band="[0, frame.liftRpm * 3.24]" />
        <FlightGauge label="EGT" :value="state.egt" :max="1000" unit="EGT · °C" :major-step="200" :label-divisor="100" band-class="band-red" :band="[640, 1000]" />
        <FlightGauge label="Fuel pressure" :value="state.pressure * 0.3" :max="30" unit="FUEL PSI" :major-step="10" band-class="band-red" :band="[0, 24]" />
        <FlightGauge label="Fuel" :value="state.fuel * 13.6" :max="1400" unit="LB" :major-step="200" :label-divisor="100" band-class="band-amber" :band="[0, frame.reserve * 13.6]" />
        <FlightGauge label="DC volts" :value="volts" :min="16" :max="30" unit="DC VOLTS" :major-step="2" band-class="band-red" :band="[16, 22]" />
        <FlightGauge label="Vertical speed" :value="state.verticalSpeed * 6" :min="-200" :max="200" unit="10 FT/MIN" :major-step="100" />
        <div class="throttle-gauge"><FlightGauge label="Throttle" :value="state.throttle" :max="100" unit="THROTTLE %" :major-step="20" band-class="band-amber" :band="[95, 100]" /><input aria-label="Throttle" type="range" min="0" max="100" step="1" :value="state.throttle" @input="setThrottle($event.target.value)" /></div>
      </div>
      <div class="warning-panel">
        <button class="master-lamp" :class="{ warning: cautionActive }" type="button">MASTER CAUTION</button>
        <div class="warning-grid">
          <span :class="{ danger: !state.engine && state.seconds > 0 }">ENGINE OUT</span><span :class="{ danger: state.deckFire }">DECK FIRE</span>
          <span :class="{ danger: state.egt >= 640 }">EGT OVER</span><span>LZ OBST</span>
          <span :class="{ danger: state.airborne && state.rotor < frame.liftRpm }">STALL</span><span>TERRAIN</span><span>TAIL</span>
          <span :class="{ warning: state.rotor < frame.liftRpm && state.rotor > 0 }">LOW RPM</span><span :class="{ warning: state.egt >= 624 && state.egt < 640 }">DECK HOT</span>
          <span :class="{ warning: !state.generator && state.engine }">GEN OFF</span><span :class="{ warning: state.pressure < 24 }">FUEL PRESS</span>
          <span :class="{ warning: state.fuel <= frame.reserve }">LOW FUEL</span><span :class="{ warning: !state.battery }">BATTERY</span><span :class="{ warning: state.starterHeld }">STARTER</span>
        </div>
      </div>
      <div class="scenario-readout" :class="messageTone">{{ state.message }}</div>
    </section>

    <aside v-if="consoleOpen" class="flight-console" aria-label="Flight console controls">
      <div class="console-title">▼ FLIGHT CONSOLE</div>
      <div class="console-content">
        <div class="console-tabs"><button :class="{ selected: consoleTab === 'main' }" @click="consoleTab = 'main'">MAIN</button><button :class="{ selected: consoleTab === 'controls' }" @click="consoleTab = 'controls'">CONTROLS</button></div>
        <template v-if="consoleTab === 'main'"><section><h2>FLIGHT STATUS</h2><div class="console-row"><span>PHASE</span><b>{{ state.status }}</b><span>ALT {{ Math.round(state.altitude) }} FT</span></div><div class="console-row"><span>HEADING</span><b>{{ String(Math.round(state.heading)).padStart(3, '0') }}°</b><span>{{ airspeed.toFixed(0) }} KTS</span></div></section>
        <section><h2>FLIGHT CONTROLS</h2><div class="console-actions">
          <button type="button" @pointerdown="setVertical('descend')" @pointerup="releaseVertical" @pointerleave="releaseVertical" @pointercancel="releaseVertical">DESCEND <kbd>X</kbd></button>
          <button type="button" @pointerdown="setVertical('climb')" @pointerup="releaseVertical" @pointerleave="releaseVertical" @pointercancel="releaseVertical">CLIMB <kbd>C</kbd></button>
          <button type="button" :disabled="!canStart" @pointerdown="startHold" @pointerup="endHold" @pointerleave="endHold" @pointercancel="endHold">HOLD TO START <kbd>I</kbd></button>
          <button type="button" @pointerdown="turn(-1)" @pointerup="stopTurn" @pointerleave="stopTurn" @pointercancel="stopTurn">TURN LEFT <kbd>Q</kbd></button>
          <button type="button" @pointerdown="turn(1)" @pointerup="stopTurn" @pointerleave="stopTurn" @pointercancel="stopTurn">TURN RIGHT <kbd>E</kbd></button>
        </div></section>
        <section><h2>SIMULATION</h2><div class="console-row"><label for="sim-aircraft">AIRCRAFT</label><select id="sim-aircraft" :value="state.aircraftId" @change="changeAircraft"><option v-for="(item, id) in aircraft" :key="id" :value="id">{{ item.name }}</option></select></div><div class="console-row"><span>FUEL</span><b>{{ state.fuel.toFixed(1) }} / {{ frame.fuel }}</b><span>RESERVE {{ frame.reserve }}</span></div><div class="console-row"><span>OVERHEAT LOAD</span><b>{{ overheatPercent }}%</b></div></section>
        </template>
        <section v-else><h2>DEFAULT FLIGHT BINDINGS</h2><div class="console-row"><span>VEHICLE TURN LEFT / RIGHT</span><b>Q / E</b></div><div class="console-row"><span>MOVE NORTH / WEST / SOUTH / EAST</span><b>W / A / S / D</b></div><div class="console-row"><span>CLIMB / DESCEND</span><b>C / X</b></div><div class="console-row"><span>THROTTLE UP / DOWN</span><b>↑ / ↓</b></div><div class="console-row"><span>VEHICLE IGNITION</span><b>HOLD I</b></div><p class="codex-note">Hold the control while the sim is playing. Switch BAT, PUMP, and GEN on in Main. Wait for fuel pressure, then hold ignition until the rotor spools. Increase throttle before climbing.</p></section>
        <p v-if="showModelNotes" class="codex-note">Gauge scales, bands, fuel reserves, RPM targets, throttle travel, EGT targets, overheat accumulation and deck fire duration follow the installed vehicle and gauge definitions. This training scene has no cargo manifest, map collision, aircraft damage, wind, or weapon simulation; a representative 350 kg cabin load and simplified movement are used.</p>
      </div>
      <div class="console-foot">HF2 FLIGHT TRAINER // CODEX [F1] <span>MODEL: {{ state.aircraftId.toUpperCase() }}</span></div>
    </aside>

    <div class="sim-map-controls"><span>MOVE AIRCRAFT</span><button type="button" @pointerdown="move(0,-1)" @pointerup="stopMove" @pointerleave="stopMove" @pointercancel="stopMove">W</button><button type="button" @pointerdown="move(-1,0)" @pointerup="stopMove" @pointerleave="stopMove" @pointercancel="stopMove">A</button><button type="button" @pointerdown="move(0,1)" @pointerup="stopMove" @pointerleave="stopMove" @pointercancel="stopMove">S</button><button type="button" @pointerdown="move(1,0)" @pointerup="stopMove" @pointerleave="stopMove" @pointercancel="stopMove">D</button></div>
    <footer class="sim-help">GRUNTZ FLIGHT TRAINING // ↑ ↓ THROTTLE · HOLD I ENGINE · C/X COLLECTIVE · Q/E TURN · WASD MOVE <span>F1 CODEX</span></footer>
    <div class="small-screen-warning"><section><strong>FLIGHT DISPLAY TOO SMALL</strong><p>The recreated cockpit is designed for a screen at least 900 × 600 pixels wide. Open the Flight Simulator on a larger display to read the gauges and console.</p><a href="/flight-school">RETURN TO GROUND SCHOOL</a></section></div>
  </main>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import FlightGauge from './FlightGauge.vue';
import { aircraft, createFlightState, stepFlight } from './flight-simulation.js';

const state = ref(createFlightState('littlebird'));
const playing = ref(false);
const showModelNotes = ref(false);
const consoleTab = ref('main');
const consoleOpen = ref(false);
const viewport = ref({ width: window.innerWidth, height: window.innerHeight });
let raf = 0;
let lastFrame = 0;
let previousTime = 0;
const frame = computed(() => aircraft[state.value.aircraftId]);
const airspeed = computed(() => Math.min(200, state.value.speed * 32));
const aircraftStyle = computed(() => {
  const width = frame.value.spriteWidth * 64;
  const height = frame.value.spriteHeight * 64;
  const left = Math.min(viewport.value.width - width / 2, Math.max(width / 2, viewport.value.width / 2 + (state.value.x - 250) * 64));
  const top = Math.min(viewport.value.height - height / 2, Math.max(height / 2, viewport.value.height / 2 + (state.value.y - 55) * 64));
  return { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, transform: `translate(-50%,-50%) rotate(${state.value.heading}deg)` };
});
const volts = computed(() => state.value.battery ? 28 : 0);
const weightKg = computed(() => Math.round(350 + frame.value.fuelMass * state.value.fuel / frame.value.fuel));
const overheatPercent = computed(() => Math.min(100, Math.round(state.value.overheatAccum / (frame.value.heatBudget ** 2 * 120) * 100)));
const canStart = computed(() => state.value.battery && state.value.pump && state.value.pressure >= 80 && state.value.fuel > frame.value.reserve && !state.value.engine);
const clock = computed(() => `${String(Math.floor(state.value.seconds / 60)).padStart(2, '0')}:${String(Math.floor(state.value.seconds % 60)).padStart(2, '0')}`);
const cautionActive = computed(() => (!state.value.engine && state.value.seconds > 0) || state.value.deckFire || state.value.egt >= 624 || state.value.rotor < frame.value.liftRpm && state.value.rotor > 0 || state.value.pressure < 24 || state.value.fuel <= frame.value.reserve || !state.value.generator || !state.value.battery);
const messageTone = computed(() => state.value.deckFire || state.value.message.includes('ENGINE OUT') ? 'message-danger' : state.value.message.includes('LOW') || state.value.message.includes('blocked') || state.value.message.includes('OVER') ? 'message-warning' : '');

function tick(now) {
  if (playing.value) {
    const dt = previousTime ? Math.min(0.1, Math.max(0, (now - previousTime) / 1000)) : 0;
    if (dt > 0) state.value = stepFlight(state.value, dt);
    previousTime = now;
  } else previousTime = 0;
  raf = requestAnimationFrame(tick);
}
function togglePlayback() { playing.value = !playing.value; }
function reset() { playing.value = false; state.value = createFlightState(state.value.aircraftId); }
function changeAircraft(event) { state.value = createFlightState(event.target.value); }
function toggle(key) {
  const label = { battery: 'BAT', pump: 'PUMP', generator: 'GEN', cabinLights: 'CABIN', navLights: 'NAV' }[key];
  state.value = { ...state.value, [key]: !state.value[key], message: `${label} ${state.value[key] ? 'OFF' : 'ON'}` };
}
function setThrottle(value) { state.value = { ...state.value, throttleTarget: Number(value), throttleCommand: 0 }; }
function setVertical(command) { state.value = { ...state.value, verticalCommand: command }; }
function releaseVertical() { state.value = { ...state.value, verticalCommand: '' }; }
function startHold() { state.value = { ...state.value, starterHeld: true }; }
function endHold() { state.value = { ...state.value, starterHeld: false }; }
function turn(direction) { state.value = { ...state.value, headingCommand: direction }; }
function stopTurn() { state.value = { ...state.value, headingCommand: 0 }; }
function move(x, y) { state.value = { ...state.value, moveX: x, moveY: y }; }
function stopMove() { state.value = { ...state.value, moveX: 0, moveY: 0 }; }
function setKey(key, down) {
  const stateNow = state.value;
  if (key === 'i') state.value = { ...stateNow, starterHeld: down };
  else if (key === 'arrowup') state.value = { ...stateNow, throttleCommand: down ? 1 : 0, throttleTarget: null };
  else if (key === 'arrowdown') state.value = { ...stateNow, throttleCommand: down ? -1 : 0, throttleTarget: null };
  else if (key === 'c') state.value = { ...stateNow, verticalCommand: down ? 'climb' : '' };
  else if (key === 'x') state.value = { ...stateNow, verticalCommand: down ? 'descend' : '' };
  else if (key === 'q') state.value = { ...stateNow, headingCommand: down ? -1 : 0 };
  else if (key === 'e') state.value = { ...stateNow, headingCommand: down ? 1 : 0 };
  else if (key === 'w') state.value = { ...stateNow, moveY: down ? -1 : 0 };
  else if (key === 's') state.value = { ...stateNow, moveY: down ? 1 : 0 };
  else if (key === 'a') state.value = { ...stateNow, moveX: down ? -1 : 0 };
  else if (key === 'd') state.value = { ...stateNow, moveX: down ? 1 : 0 };
}
function onKeyDown(event) {
  const key = event.key.toLowerCase();
  if (key === 'f1') { event.preventDefault(); showModelNotes.value = !showModelNotes.value; return; }
  if (['i', 'c', 'x', 'q', 'e', 'w', 'a', 's', 'd', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
  if (event.repeat && key !== 'arrowup' && key !== 'arrowdown') return;
  setKey(key, true);
}
function onKeyUp(event) { setKey(event.key.toLowerCase(), false); }
function onBlur() {
  state.value = { ...state.value, starterHeld: false, throttleCommand: 0, verticalCommand: '', headingCommand: 0, moveX: 0, moveY: 0 };
}
function onResize() { viewport.value = { width: window.innerWidth, height: window.innerHeight }; }
onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  raf = requestAnimationFrame(tick);
});
onUnmounted(() => {
  cancelAnimationFrame(raf);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('blur', onBlur);
  window.removeEventListener('resize', onResize);
});
</script>

<style scoped>
:global(html:has(.flight-sim)),:global(body:has(.flight-sim)),:global(body:has(.flight-sim) #q-app) { width:100%; height:100%; min-width:0; min-height:100%; margin:0; overflow:hidden; }
.flight-sim { position:fixed; inset:0; overflow:hidden; background:#191d16; color:#d9e6d1; font:700 11px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace; image-rendering:pixelated; }
.map-world { position:absolute; inset:0; overflow:hidden; background-color:#6d7749; background-image:linear-gradient(90deg,#a2a477 1px,transparent 1px),linear-gradient(#a2a477 1px,transparent 1px),repeating-conic-gradient(#778052 0% 25%,#697446 0% 50%); background-size:64px 64px,64px 64px,16px 16px; background-position:calc(50% - 32px) calc(50% - 32px),calc(50% - 32px) calc(50% - 32px),0 0; }
.map-world::before { content:""; position:absolute; inset:-10%; opacity:.45; background-image:linear-gradient(#596442 0 0),linear-gradient(#82764e 0 0),linear-gradient(#596442 0 0),linear-gradient(#83784e 0 0); background-position:18% 24%,28% 68%,76% 25%,67% 72%; background-size:18% 9%,16% 11%,22% 13%,19% 14%; background-repeat:no-repeat; }
.map-world::after { content:""; position:absolute; inset:0; pointer-events:none; background:linear-gradient(#11140d33,#11140d66); }
.map-runway { position:absolute; left:50%; top:50%; width:320px; height:320px; transform:translate(-50%,-50%); display:flex; flex-direction:column; justify-content:space-around; align-items:center; border:8px solid #777669; outline:3px solid #383a32; background:#9b9984; box-shadow:inset 0 0 0 3px #b4b09a; }
.map-runway span { padding:4px 12px; border:2px solid #cbc8af; background:#484b43; color:#d5d5b5; letter-spacing:.15em; }.map-runway i { width:6px; height:10%; background:#ddd9bd; opacity:.75; }
.map-building { position:absolute; display:grid; place-items:center; border:5px solid #353b34; background:repeating-linear-gradient(0deg,#85836c 0 8px,#777561 8px 16px); box-shadow:inset 0 0 0 5px #aaa58a,4px 5px 0 #2f352c; color:#e1d7ad; text-shadow:1px 2px #34382f; }.map-building b { padding:5px; background:#30382e; letter-spacing:.15em; }.hangar { left:8%; top:35%; width:22%; height:25%; }.tower { right:13%; top:18%; width:15%; height:16%; }.map-water { position:absolute; left:-10%; bottom:-28%; width:44%; height:56%; border:10px solid #767766; border-radius:50%; background:repeating-linear-gradient(0deg,#728d87 0 5px,#78958c 5px 9px); box-shadow:inset 0 0 0 5px #b4b196; }
.map-tree { position:absolute; width:70px; height:56px; border:4px solid #394237; background:radial-gradient(circle at 32% 34%,#9c9661 0 14%,transparent 15%),radial-gradient(circle at 65% 62%,#4b6548 0 24%,transparent 25%),#66714c; clip-path:polygon(8% 30%,24% 10%,43% 18%,58% 4%,85% 20%,96% 50%,75% 89%,43% 100%,12% 78%); image-rendering:pixelated; }.tree-a { left:28%; top:23%; }.tree-b { right:32%; top:65%; transform:scale(1.3); }.tree-c { left:14%; bottom:17%; transform:scale(.85); }
.map-landing-zone { position:absolute; left:71%; top:57%; display:grid; justify-items:center; gap:3px; width:88px; height:88px; place-content:center; border:3px dashed #d4c675; border-radius:50%; color:#eee0a0; opacity:.8; }.map-landing-zone b { font-size:28px; }.map-landing-zone span { font-size:7px; white-space:nowrap; }.map-landing-zone.active { border-color:#8fef7d; color:#a4ff9a; box-shadow:0 0 15px #8fef7d66; }
.map-aircraft { position:absolute; z-index:1; filter:drop-shadow(3px 4px 1px #2229); transition:left .15s linear,top .15s linear; }.map-aircraft svg { width:100%; height:100%; image-rendering:pixelated; }.map-aircraft.airborne { filter:drop-shadow(8px 9px 3px #171a1b88); }.rotor-blade { position:absolute; left:50%; top:6%; width:165%; height:5px; margin-left:-82.5%; border:1px solid #252a26; background:#d6d0b5; transform:rotate(-8deg); opacity:.83; }.tail-rotor { position:absolute; left:50%; bottom:-4%; width:4px; height:12px; background:#d0c8a8; }
.map-location { position:absolute; right:12px; top:60px; padding:5px 8px; border:1px solid #beb99d; background:#171b16b8; color:#f1ead3; font-size:11px; }
.game-topbar { position:absolute; z-index:3; top:0; left:0; right:0; height:68px; min-height:68px; box-sizing:border-box; display:flex; align-items:center; gap:10px; padding:5px 10px; background:#111a13dc; border-bottom:2px solid #0b0f0c; box-shadow:0 3px 0 #91a7795c; }.game-logo { display:grid; place-items:center; width:33px; height:33px; border:1px solid #7bbd81; background:#173020; }.game-logo img { width:28px; }.game-topbar h1 { flex:1; margin:0; color:#7cc28e; font-size:clamp(12px,1.5vw,19px); letter-spacing:.18em; text-shadow:1px 1px #162319; }.game-topbar h1 span { color:#c5d0b6; font-size:.75em; letter-spacing:.08em; }.mission-clock { position:absolute; left:50%; top:4px; transform:translateX(-50%); display:grid; justify-items:center; color:#d6c260; font-size:clamp(10px,1.35vw,20px); letter-spacing:.15em; white-space:nowrap; text-shadow:2px 2px #292217; }.mission-clock strong { font-size:clamp(22px,2.4vw,38px); line-height:1.05; }.sim-transport { display:flex; gap:4px; }.sim-transport button,.sim-map-controls button { min-height:34px; padding:4px 9px; border:2px solid #142018; outline:1px solid #719577; border-radius:0; background:#1b3825; color:#8fe0a2; font:800 10px ui-monospace,monospace; letter-spacing:.08em; }.sim-transport .play-button { background:#75d98c; color:#102115; }.sim-transport button:hover,.sim-map-controls button:hover { filter:brightness(1.25); }
.instrument-console { position:absolute; z-index:2; top:84px; right:8vw; width:min(43vw,760px); padding:4px; background:#0b100d70; }.large-gauges { display:grid; grid-template-columns:repeat(8,minmax(0,1fr)); align-items:center; gap:7px; }.large-gauges > :deep(.gauge-large) { grid-column:span 2; }.large-gauges .switch-console { grid-column:span 1; }.large-gauges .counter-plate { grid-column:span 1; align-self:start; }.switch-console { display:grid; grid-template-columns:1fr; gap:4px; padding:5px; border:3px solid #41494a; border-radius:8px; background:#11191c; box-shadow:inset 0 0 0 2px #222b2d,0 3px 6px #000a; }.switch-console button { min-height:32px; border:2px solid #283036; background:#268d4c; color:#082313; font:900 12px ui-monospace,monospace; text-shadow:0 1px #9fe6a4; box-shadow:inset 0 0 0 1px #51bb72; }.switch-console button:not(.lit) { filter:brightness(.56); }.counter-plate,.throttle-plate { display:grid; gap:2px; padding:5px; border:2px solid #252d30; background:#080c0e; text-align:center; }.counter-plate span,.throttle-plate span { color:#899497; font-size:8px; }.counter-plate strong,.throttle-plate strong { color:#f0f2eb; font-size:16px; letter-spacing:.2em; }.throttle-plate input { width:100%; accent-color:#edaa39; }.small-gauges { display:grid; grid-template-columns:repeat(8,minmax(0,1fr)); align-items:center; gap:6px; margin-top:8px; padding:3px 0; }.throttle-gauge { display:grid; align-items:center; gap:2px; }.throttle-gauge input { width:100%; accent-color:#edaa39; }.warning-panel { display:grid; grid-template-columns:125px 1fr; gap:5px; margin:110px 0 0 25%; width:75%; padding:5px; border:4px solid #353e42; border-radius:9px; background:linear-gradient(135deg,#151e23,#080d10); box-shadow:0 5px 8px #0009,inset 0 0 0 2px #20292d; }.master-lamp { border:2px solid #283238; background:#11191d; color:#a2afb0; font:800 10px ui-monospace,monospace; }.master-lamp.warning { color:#ffd35c; box-shadow:inset 0 0 10px #d49d3133; }.warning-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:3px; }.warning-grid span { min-height:27px; display:grid; place-items:center; border:2px solid #242d32; border-radius:4px; background:linear-gradient(#1a2227,#10171b); color:#778488; font-size:8px; text-align:center; }.warning-grid span.warning { color:#efb940; border-color:#4a3d20; }.warning-grid span.danger { color:#f05a54; border-color:#60302c; }.scenario-readout { display:inline-block; margin-top:6px; padding:6px 10px; border:1px solid #849b6d; background:#19251acc; color:#c7e49b; text-shadow:1px 1px #182017; }.scenario-readout.message-warning { color:#ffdc61; border-color:#b18b36; }.scenario-readout.message-danger { color:#ff625d; border-color:#aa3936; }
.flight-console { position:absolute; z-index:3; right:12px; bottom:48px; width:min(29vw,410px); min-width:300px; max-height:min(72vh,650px); display:grid; grid-template-rows:auto 1fr auto; border:3px solid #28523b; background:#03120c; box-shadow:0 5px 14px #000b,inset 0 0 0 2px #102b1e; color:#8ed6a2; }.console-title { padding:7px 9px; border-bottom:1px solid #2b5940; background:#0a2518; font-size:13px; font-weight:900; letter-spacing:.18em; }.console-content { overflow:auto; padding:10px; background:repeating-linear-gradient(0deg,#07180f 0 2px,#06140c 2px 4px); text-shadow:0 0 4px #5aba7a55; }.console-tabs { display:flex; justify-content:flex-end; gap:4px; margin-bottom:12px; }.console-tabs button { padding:5px 10px; border:1px solid #24513a; background:transparent; color:#5eaa79; font:inherit; font-size:9px; }.console-tabs .selected { background:#7edb9b; color:#062315; }.console-content section { margin:9px 0 14px; }.console-content h2 { margin:0 0 6px; padding-bottom:4px; border-bottom:1px solid #28533d; color:#6cba87; font-size:10px; letter-spacing:.16em; }.console-row { min-height:29px; display:flex; align-items:center; justify-content:space-between; gap:6px; border-bottom:1px solid #153b28; color:#63a879; font-size:9px; }.console-row b { color:#d4f4d7; font-size:11px; }.console-row select { width:155px; border:1px solid #28533d; background:#061a10; color:#b7e7bf; font:9px ui-monospace,monospace; }.console-actions { display:grid; grid-template-columns:repeat(2,1fr); gap:5px; }.console-actions button { min-height:34px; padding:4px; border:1px solid #28543c; background:#0b2818; color:#8fe0a0; font:800 9px ui-monospace,monospace; }.console-actions button:disabled { opacity:.45; }.console-actions kbd { color:#c0dfc5; }.console-foot { display:flex; justify-content:space-between; gap:5px; padding:6px; border-top:1px solid #28533d; color:#4d9a6b; font-size:8px; }.codex-note { padding:8px; border:1px solid #39804d; color:#d1e3d3; font-size:10px; line-height:1.5; }
.sim-map-controls { position:absolute; z-index:3; left:10px; bottom:28px; display:flex; align-items:center; gap:4px; padding:5px; border:2px solid #243b2c; background:#0b1710dc; }.sim-map-controls span { padding:0 5px; color:#83c994; font-size:8px; letter-spacing:.12em; }.sim-map-controls button { width:31px; min-height:29px; padding:3px; }.sim-help { position:absolute; z-index:2; left:10px; right:375px; bottom:6px; color:#f0e8bb; font-size:8px; letter-spacing:.12em; text-shadow:1px 1px #111; }.sim-help span { float:right; color:#b1d2a0; }
.small-screen-warning { display:none; }
@media (max-width:1050px) { .instrument-console { right:4vw; width:58vw; }.large-gauges { grid-template-columns:repeat(8,minmax(0,1fr)); gap:4px; }.small-gauges { grid-template-columns:repeat(4,minmax(65px,1fr)); }.small-gauges :nth-child(n+5) { display:grid; }.flight-console { width:29vw; min-width:260px; }.warning-panel { grid-template-columns:1fr; }.master-lamp { min-height:22px; } }
@media (max-width:720px) { .game-topbar { flex-wrap:wrap; }.game-topbar h1 { min-width:40%; }.mission-clock { margin-left:auto; }.sim-transport { width:100%; justify-content:flex-end; }.instrument-console { width:calc(100vw - 16px); top:108px; }.large-gauges { grid-template-columns:repeat(6,minmax(0,1fr)); }.large-gauges > :deep(.gauge-large) { grid-column:span 2; }.large-gauges .switch-console { grid-column:span 3; grid-template-columns:repeat(5,1fr); }.large-gauges .counter-plate { grid-column:span 3; align-self:stretch; }.small-gauges { grid-template-columns:repeat(4,minmax(55px,1fr)); }.large-gauges :deep(.gauge-large) { max-width:170px; }.small-gauges { grid-template-columns:repeat(4,minmax(55px,1fr)); }.small-gauges :nth-child(n+5) { display:grid; }.warning-panel { grid-template-columns:80px 1fr; }.flight-console { top:auto; right:8px; bottom:44px; width:42vw; min-width:230px; max-height:44vh; }.sim-help { display:none; }.sim-map-controls { bottom:8px; }.map-location { top:98px; } }
@media (max-width:899px),(max-height:599px) { .small-screen-warning { position:fixed; z-index:9; inset:0; display:grid; place-items:center; padding:20px; background:repeating-linear-gradient(0deg,#06120c 0 2px,#07170e 2px 4px); color:#a0e6b1; }.small-screen-warning section { width:min(100%,500px); padding:24px; border:3px solid #39804d; background:#03120c; box-shadow:0 0 28px #000; }.small-screen-warning strong { font-size:clamp(16px,4vw,22px); letter-spacing:.16em; }.small-screen-warning p { color:#c2e2c9; line-height:1.6; }.small-screen-warning a { display:inline-block; padding:10px; border:1px solid #4c9d67; color:#8fe0a2; text-decoration:none; } }
@media (max-height:700px) and (min-width:721px) { .instrument-console { top:84px; width:min(43vw,760px); transform:scale(.82); transform-origin:top right; }.large-gauges .gauge-large { max-width:175px; }.small-gauges { margin-top:3px; }.flight-console { bottom:34px; }.warning-grid span { min-height:22px; } }
</style>
