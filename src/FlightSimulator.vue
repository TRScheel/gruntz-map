<template>
  <main class="flight-sim" aria-labelledby="sim-title">
    <div class="map-world" aria-label="Top-down flight training area">
      <FlightMap ref="flightMap" :x="state.x" :y="state.y" :altitude="state.altitude" />
      <div class="aircraft-ground-shadow" :style="shadowStyle" aria-hidden="true"></div>
      <div class="map-aircraft" :class="{ airborne: state.airborne }" :style="aircraftStyle" aria-label="Your helicopter">
        <LittleBirdSprite :heading="state.heading" :rotor="state.rotor" :animate="!crash" :show-hitbox="Boolean(crash)" />
      </div>
      <div class="map-location">TILE {{ Math.floor(state.x) }}, {{ Math.floor(state.y) }}</div>
    </div>

    <header class="game-topbar">
      <a href="/" class="game-logo" aria-label="Gruntz Mapper home"><img src="/favicon.svg" alt="" /></a>
      <h1 id="sim-title">FLIGHT SIMULATOR <span>// {{ frame.name.toUpperCase() }}</span></h1>
      <div class="mission-clock">PHASE 2 // FLIGHT TRAINING <strong>{{ clock }}</strong></div>
      <div class="sim-transport"><button v-callout="{ title: playing ? 'PAUSE SIMULATION' : 'START SIMULATION', description: 'Starts or pauses the flight lesson clock and aircraft systems.', meaning: playing ? 'The flight model is advancing in real time.' : 'The flight model is paused.' }" type="button" class="play-button" @click="togglePlayback">{{ playing ? 'PAUSE' : 'PLAY' }}</button><button v-callout="{ title: 'RESET FLIGHT', description: 'Returns this aircraft to its initial parked state.', meaning: 'All switches, engine readings, fuel, altitude, and position reset.' }" type="button" @click="reset">RESET</button><button v-callout="{ title: 'FLIGHT CONSOLE', description: 'Opens the in-game style main and controls panels.', meaning: consoleOpen ? 'The console is open.' : 'The console is closed.' }" type="button" @click="consoleOpen = !consoleOpen">{{ consoleOpen ? 'CLOSE CONSOLE' : 'FLIGHT CONSOLE' }}</button><button v-callout="{ title: 'CODEX', description: 'Shows notes about which aircraft rules are modeled and which are simplified.', meaning: showModelNotes ? 'Model notes are visible.' : 'Model notes are hidden.' }" type="button" @click="showModelNotes = !showModelNotes">{{ showModelNotes ? 'CLOSE CODEX' : 'CODEX [F1]' }}</button></div>
    </header>

    <section class="instrument-console" aria-label="Flight instruments">
      <div class="large-gauges" :class="{ unpowered: !state.battery }">
        <FlightGauge size="large" label="Airspeed" :value="airspeed" :max="200" unit="KNOTS" :major-step="20" band-class="band-red" :band="[165, 200]"
          description="Horizontal speed from map movement. Full speed follows the nose; side and reverse travel are reduced by this aircraft's game settings. Throttle and rotor power set the speed ceiling."
          :powered="state.battery" :meaning="airspeedMeaning" />
        <FlightGauge size="large" label="Altimeter" :value="state.altitude" :max="100" unit="FEET" :major-step="10" :label-divisor="10" band-class="band-amber" :band="[0, 10]"
          description="Height above the map floor. The 96-foot cruise ceiling requires normal-flight rotor RPM; a 70% throttle setting cannot reach it."
          :powered="state.battery" :meaning="altitudeMeaning" />
        <FlightGauge size="large" label="Heading" :value="state.heading" :max="360" unit="HDG" :major-step="60" face="compass"
          description="Direction of the helicopter nose. Hold A or D to steer through 32 supported headings; the turn rate depends on the aircraft."
          :powered="state.battery" :meaning="headingMeaning" />
        <div class="switch-console">
          <button v-callout="{ title: 'BATTERY', description: 'Supplies aircraft electrical power to the gauges and starter circuit. Cabin and navigation light switch states are retained while power is off.', meaning: state.battery ? 'ON · gauges and electrical bus are powered.' : 'OFF · gauges are unpowered; switch on before starting.' }" type="button" :class="{ lit: state.battery }" @click="toggle('battery')">BAT</button>
          <button v-callout="{ title: 'FUEL PUMP', description: 'Builds fuel pressure for engine start and operation.', meaning: state.pump ? `ON · pressure is ${Math.round(state.pressure)}%.` : 'OFF · pressure will fall; the engine cannot start.' }" type="button" :class="{ lit: state.pump }" @click="toggle('pump')">PUMP</button>
          <button v-callout="{ title: 'GENERATOR', description: 'Maintains the electrical bus after the engine starts.', meaning: state.generator ? 'ON · generator is maintaining the bus.' : state.engine ? 'OFF · the engine is running without generator support.' : 'OFF · turn on for normal operation.' }" type="button" :class="{ lit: state.generator }" @click="toggle('generator')">GEN</button>
          <button v-callout="{ title: 'CABIN LIGHTS', description: 'Cabin lights start switched on. Their switch setting is remembered when BAT is toggled.', meaning: `${state.cabinLights ? 'SWITCH ON' : 'SWITCH OFF'} · ${state.battery ? 'powered' : 'not powered while BAT is off'}.` }" type="button" :class="{ lit: state.cabinLights }" @click="toggle('cabinLights')">CABIN</button>
          <button v-callout="{ title: 'NAV LIGHTS', description: 'Navigation lights start switched on. Their switch setting is remembered when BAT is toggled.', meaning: `${state.navLights ? 'SWITCH ON' : 'SWITCH OFF'} · ${state.battery ? 'powered' : 'not powered while BAT is off'}.` }" type="button" :class="{ lit: state.navLights }" @click="toggle('navLights')">NAV</button>
          <button v-callout="{ title: 'CABIN HEATER', description: 'Warms the cabin air to 24°C and adds 10°C of warmth to its occupants while the electrical bus is live. It draws 300 centi-units of battery charge per in-game minute.', meaning: `${state.heaterOn ? 'SWITCH ON' : 'SWITCH OFF'} · ${state.battery ? (state.heaterOn ? 'heating while the electrical bus is powered' : 'available') : 'console is unpowered; switch on BAT first'}.` }" type="button" :class="{ lit: state.heaterOn }" :disabled="!state.battery" @click="toggle('heaterOn')">HEAT</button>
        </div>
        <div v-callout="{ title: 'AIRCRAFT WEIGHT', description: 'Estimated game load from one 100 kg pilot and the current fuel load. Cargo and passengers are not selectable in this lesson.', meaning: `${Math.round(weightKg)} kg · load reduces rotor margin and adds engine heat in flight.` }" class="counter-plate"><span>WEIGHT · KG</span><strong>{{ Math.round(weightKg) }}</strong></div>
      </div>
      <div class="small-gauges">
        <FlightGauge label="Gas producer" :value="state.n1" :max="110" unit="N1" :major-step="20"
          description="Engine gas-producer speed. It rises through startup and settles near the configured idle speed."
          :powered="state.battery" :meaning="n1Meaning" />
        <FlightGauge label="Rotor RPM" :value="state.rotor * 3.24" :max="500" unit="ROTOR RPM" :major-step="100" :bands="[{ from: 0, to: frame.liftRpm * 3.24, className: 'band-red' }, { from: frame.flyRpm * 3.24, to: rotorGreenBandEndRpm, className: 'band-green' }]"
          description="Main rotor speed. The game's red band ends at the 90% lift threshold; green begins at normal flight RPM and extends slightly beyond the 100% engine target."
          :powered="state.battery" :meaning="rotorMeaning" />
        <FlightGauge label="EGT" :value="state.egt" :max="1000" unit="EGT · °C" :major-step="200" :label-divisor="100" band-class="band-red" :band="[640, 1000]"
          description="Exhaust gas temperature. Sustained readings above the red line build overheat load."
          :powered="state.battery" :meaning="egtMeaning" />
        <FlightGauge label="Fuel pressure" :value="state.pressure * 0.3" :max="30" unit="FUEL PSI" :major-step="10" band-class="band-red" :band="[0, 24]"
          description="Fuel-line pressure. The game start check requires 80% pressure; the engine can stall below 25%."
          :powered="state.battery" :meaning="pressureMeaning" />
        <FlightGauge label="Fuel" :value="state.fuel * 13.6" :max="1400" unit="LB" :major-step="200" :label-divisor="100" band-class="band-amber" :band="[0, frame.reserve * 13.6]"
          description="Remaining fuel, converted using the game's 13.6-pound gauge multiplier. The reserve is not usable for takeoff."
          :powered="state.battery" :meaning="fuelMeaning" />
        <FlightGauge label="DC volts" :value="volts" :min="0" :max="30" unit="DC VOLTS" :major-step="5" band-class="band-red" :band="[0, 16]"
          description="Electrical bus voltage. BAT powers instruments and starter systems; GEN maintains the running bus."
          :powered="state.battery" :meaning="voltsMeaning" />
        <FlightGauge label="Vertical speed" :value="state.verticalSpeed * 6" :min="-200" :max="200" unit="10 FT/MIN" :major-step="100"
          description="Vertical climb or descent rate, shown in tens of feet per minute."
          :powered="state.battery" :meaning="verticalSpeedMeaning" />
        <FlightGauge label="Throttle" :value="state.throttle" :max="100" unit="THROTTLE %" :major-step="20" band-class="band-amber" :band="[95, 100]"
          description="Engine throttle position. Arrow Up/Down changes it; full travel takes six seconds in the game definition."
          :powered="state.battery" :meaning="throttleMeaning" />
      </div>
      <div class="warning-panel">
        <button v-callout="{ title: 'MASTER CAUTION', description: 'Summarizes active modeled aircraft warnings.', meaning: cautionActive ? activeCautions.join(' · ') : 'No modeled caution conditions are active.' }" class="master-lamp" :class="{ warning: cautionActive }" type="button">MASTER CAUTION</button>
        <div class="warning-grid">
          <span v-for="light in cautionLights" :key="light.label" v-callout="{ title: light.label, description: light.description, meaning: light.active ? `ON · ${light.reason}` : `OFF · ${light.clear}` }" :class="{ danger: light.severity === 'danger' && light.active, warning: light.severity === 'warning' && light.active, success: light.severity === 'success' && light.active }">{{ light.label }}</span>
        </div>
      </div>
      <div class="scenario-readout" :class="messageTone">{{ state.message }}</div>
    </section>

    <aside v-if="consoleOpen" class="flight-console" aria-label="Flight console controls">
      <div class="console-title">▼ FLIGHT CONSOLE</div>
      <div class="console-content">
        <div class="console-tabs"><button v-callout="{ title: 'MAIN TAB', description: 'Shows flight status, aircraft controls, and current system readings.', meaning: consoleTab === 'main' ? 'Selected.' : 'Click to view.' }" :class="{ selected: consoleTab === 'main' }" @click="consoleTab = 'main'">MAIN</button><button v-callout="{ title: 'CONTROLS TAB', description: 'Lists default aircraft key bindings.', meaning: consoleTab === 'controls' ? 'Selected.' : 'Click to view.' }" :class="{ selected: consoleTab === 'controls' }" @click="consoleTab = 'controls'">CONTROLS</button></div>
        <div class="aircraft-picker-row"><label for="sim-aircraft">AIRCRAFT TYPE</label><select v-callout="{ title: 'AIRCRAFT TYPE', description: 'Select which vehicle definition drives the gauges, fuel, engine, and flight response.', meaning: `Current aircraft: ${frame.name}. Changing aircraft resets the lesson.` }" id="sim-aircraft" :value="state.aircraftId" @change="changeAircraft" @keydown.stop @keyup.stop><option v-for="(item, id) in aircraft" :key="id" :value="id">{{ item.name }}</option></select></div>
        <template v-if="consoleTab === 'main'"><section><h2>FLIGHT STATUS</h2><div class="console-row"><span>PHASE</span><b>{{ state.status }}</b><span>ALT {{ Math.round(state.altitude) }} FT</span></div><div class="console-row"><span>HEADING</span><b>{{ String(Math.round(state.heading)).padStart(3, '0') }}°</b><span>{{ airspeed.toFixed(0) }} KTS</span></div></section>
        <section><h2>FLIGHT CONTROLS</h2><div class="console-actions">
          <button v-callout="{ title: 'DESCEND · X', description: 'Lower the collective to descend while airborne.', meaning: state.airborne ? 'Press and hold to descend.' : 'Aircraft is on the ground; collective input will not move it vertically.' }" type="button" @pointerdown="setVertical('descend')" @pointerup="releaseVertical" @pointerleave="releaseVertical" @pointercancel="releaseVertical">DESCEND <kbd>X</kbd></button>
          <button v-callout="{ title: 'CLIMB · C', description: 'Raise the collective to climb after rotor RPM reaches lift capability.', meaning: state.altitudeLimit > 0 ? `Current power supports up to ${Math.floor(state.altitudeLimit)} feet.` : 'Increase throttle until rotor RPM can sustain a hover.' }" type="button" @pointerdown="setVertical('climb')" @pointerup="releaseVertical" @pointerleave="releaseVertical" @pointercancel="releaseVertical">CLIMB <kbd>C</kbd></button>
          <button v-callout="{ title: 'ENGINE START · HOLD I', description: 'Hold the starter through engine light-off.', meaning: canStart ? 'Start conditions are met.' : 'Requires BAT and PUMP on, 80% fuel pressure, fuel above reserve, and engine off.' }" type="button" :disabled="!canStart" @pointerdown="startHold" @pointerup="endHold" @pointerleave="endHold" @pointercancel="endHold">HOLD TO START <kbd>I</kbd></button>
          <button v-callout="{ title: 'TURN LEFT · A', description: 'Hold to steer left through the aircraft’s supported headings. The turn slows as the aircraft approaches top speed.', meaning: state.airborne ? `Current turn rate about ${turnRate.toFixed(1)}° per second; heading ${Math.round(state.heading)}°.` : 'Lift off before turning.' }" type="button" @pointerdown="setKey('a', true)" @pointerup="setKey('a', false)" @pointerleave="setKey('a', false)" @pointercancel="setKey('a', false)">TURN LEFT <kbd>A</kbd></button>
          <button v-callout="{ title: 'TURN RIGHT · D', description: 'Hold to steer right through the aircraft’s supported headings. The turn slows as the aircraft approaches top speed.', meaning: state.airborne ? `Current turn rate about ${turnRate.toFixed(1)}° per second; heading ${Math.round(state.heading)}°.` : 'Lift off before turning.' }" type="button" @pointerdown="setKey('d', true)" @pointerup="setKey('d', false)" @pointerleave="setKey('d', false)" @pointercancel="setKey('d', false)">TURN RIGHT <kbd>D</kbd></button>
          <button v-callout="{ title: 'SIDESTEP LEFT · Q', description: 'Hold to move left across the helicopter’s nose direction.', meaning: state.airborne ? `${airspeed.toFixed(0)} knots indicated; sideways travel is slower than forward travel.` : 'Lift off before moving.' }" type="button" @pointerdown="setKey('q', true)" @pointerup="setKey('q', false)" @pointerleave="setKey('q', false)" @pointercancel="setKey('q', false)">SIDESTEP LEFT <kbd>Q</kbd></button>
          <button v-callout="{ title: 'SIDESTEP RIGHT · E', description: 'Hold to move right across the helicopter’s nose direction.', meaning: state.airborne ? `${airspeed.toFixed(0)} knots indicated; sideways travel is slower than forward travel.` : 'Lift off before moving.' }" type="button" @pointerdown="setKey('e', true)" @pointerup="setKey('e', false)" @pointerleave="setKey('e', false)" @pointercancel="setKey('e', false)">SIDESTEP RIGHT <kbd>E</kbd></button>
        </div></section>
        <section><h2>SIMULATION</h2><div class="console-row"><span>FUEL</span><b>{{ state.fuel.toFixed(1) }} / {{ frame.fuel }}</b><span>RESERVE {{ frame.reserve }}</span></div><div class="console-row"><span>OVERHEAT LOAD</span><b>{{ overheatPercent }}%</b></div></section>
        </template>
        <section v-else><h2>DEFAULT FLIGHT BINDINGS</h2><div class="console-row"><span>TURN LEFT / RIGHT</span><b>A / D</b></div><div class="console-row"><span>FORWARD / BACKWARD</span><b>W / S</b></div><div class="console-row"><span>SIDESTEP LEFT / RIGHT</span><b>Q / E</b></div><div class="console-row"><span>CLIMB / DESCEND</span><b>C / X</b></div><div class="console-row"><span>THROTTLE UP / DOWN</span><b>↑ / ↓</b></div><div class="console-row"><span>VEHICLE IGNITION</span><b>HOLD I</b></div><p class="codex-note">Hold the control while the sim is playing. Switch BAT, PUMP, and GEN on in Main. Wait for fuel pressure, then hold ignition until the rotor spools. Increase throttle before climbing. The game supports 32 headings; turn rate varies by aircraft.</p></section>
        <p v-if="showModelNotes" class="codex-note">Gauge scales, bands, fuel reserves, N1-gated rotor targets, throttle travel, EGT targets, overheat accumulation and deck fire duration follow the installed vehicle and gauge definitions. Gauges go dark when BAT is off. Cabin and NAV light switch states start on and are retained while BAT power is toggled. The HEAT switch warms cabin air to 24°C and adds 10°C of warmth while the electrical bus is live; it draws 300 centi-units of battery charge per in-game minute, but battery charge is not depleted in this lesson. Throttle starts at 84%; 70% cannot reach the 96-foot cruise ceiling, while increasing throttle raises rotor RPM and the available altitude and speed. The game advances through 32 headings in 11.25° steps. Its runtime turn rate uses the aircraft’s configured speed-scaled fixed-point roll and 120-unit remainder; the browser simulator follows that same rule on 20 Hz ticks. Its speed input is quantized from the simulator’s displayed movement speed rather than the game’s raw fixed-point velocity. W/S moves along the nose; Q/E sidesteps. Movement starts only after lift-off, accelerates using the vehicle's per-tick value, and eases under its 8% per-tick idle drag; 16 px/tick maps to 5 tiles/second. Forward movement follows the nose at full speed; each aircraft uses its defined lower side and reverse percentages. Horizontal speed is also reduced at or below 20 feet. The airspeed face maps movement speed to its 0–200 display. This lesson does not model weather-driven wind drift, rotor wash, passenger overload, or the recent increase to Huey hull durability. Walls, barriers and pink hover obstacles on the active floor can cause a crash. The collision check uses a simplified aircraft footprint and does not reproduce all angled-hull collision behavior.</p>
      </div>
      <div class="console-foot">HF2 FLIGHT TRAINER // CODEX [F1] <span>MODEL: {{ state.aircraftId.toUpperCase() }}</span></div>
    </aside>

    <div class="sim-map-controls"><span>FLIGHT CONTROLS</span><button v-for="control in mapControls" :key="control.key" v-callout="{ title: `${control.action} · ${control.key}`, description: control.description, meaning: state.airborne ? `${airspeed.toFixed(0)} knots indicated.` : 'Ground movement and steering are disabled; lift off first.' }" type="button" @pointerdown="setKey(control.key.toLowerCase(), true)" @pointerup="setKey(control.key.toLowerCase(), false)" @pointerleave="setKey(control.key.toLowerCase(), false)" @pointercancel="setKey(control.key.toLowerCase(), false)">{{ control.key }}</button></div>
    <footer class="sim-help">GRUNTZ FLIGHT TRAINING // ↑ ↓ THROTTLE · HOLD I ENGINE · C/X COLLECTIVE · A/D TURN · W/S FORWARD/BACK · Q/E SIDESTEP <span>F1 CODEX</span></footer>
    <div class="small-screen-warning"><section><strong>FLIGHT DISPLAY TOO SMALL</strong><p>The recreated cockpit is designed for a screen at least 900 × 600 pixels wide. Open the Flight Simulator on a larger display to read the gauges and console.</p><a href="/flight-school">RETURN TO GROUND SCHOOL</a></section></div>
    <dialog ref="crashDialog" class="crash-dialog" aria-labelledby="crash-title" aria-describedby="crash-description" @cancel.prevent>
      <h2 id="crash-title">Helicopter crashed</h2>
      <div id="crash-description">
        <p>You hit {{ crash?.kind }} on floor {{ crash?.floor }}.</p>
        <p>The outline shows the helicopter’s hitbox. The dashed section extends one square behind the visible tail rotor. Leave room for that extra square when turning near obstacles.</p>
      </div>
      <button type="button" autofocus @click="resetAfterCrash">Reset simulation</button>
    </dialog>
  </main>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import FlightGauge from './FlightGauge.vue';
import FlightMap from './FlightMap.vue';
import LittleBirdSprite from './LittleBirdSprite.vue';
import { spriteFrameSize } from './flight-hitbox.js';
import { vCallout } from './flight-callout.js';
import { aircraft, createFlightState, stepFlight, turnRateDegreesPerSecond } from './flight-simulation.js';

const state = ref(createFlightState('littlebird'));
const playing = ref(true);
const flightMap = ref(null);
const crashDialog = ref(null);
const crash = ref(null);
const showModelNotes = ref(false);
const consoleTab = ref('main');
const consoleOpen = ref(false);
const viewport = ref({ width: window.innerWidth, height: window.innerHeight });
let raf = 0;
let lastFrame = 0;
let previousTime = 0;
const heldFlightKeys = new Set();
const frame = computed(() => aircraft[state.value.aircraftId]);
const turnRate = computed(() => turnRateDegreesPerSecond(frame.value, state.value.speed));
// GaugeCluster.UH1H defines its rotor green band as 317.52–339 RPM.
const rotorGreenBandEndRpm = 339;
const airspeed = computed(() => state.value.airborne
  ? Math.min(200, state.value.speed / frame.value.maxSpeed * 200)
  : 0);
const aircraftStyle = computed(() => {
  const width = spriteFrameSize;
  const height = spriteFrameSize;
  const left = Math.min(viewport.value.width - width / 2, Math.max(width / 2, viewport.value.width / 2));
  const top = Math.min(viewport.value.height - height / 2, Math.max(height / 2, viewport.value.height / 2 - state.value.altitude * 1.15));
  return { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, transform: 'translate(-50%,-50%)' };
});
const shadowStyle = computed(() => {
  const altitude = state.value.altitude;
  return {
    left: `${viewport.value.width / 2}px`, top: `${viewport.value.height / 2}px`,
    width: `${Math.max(56, 150 - altitude * 0.7)}px`, height: `${Math.max(18, 42 - altitude * 0.2)}px`,
    opacity: `${Math.max(0.12, 0.48 - altitude * 0.0037)}`,
  };
});
const volts = computed(() => state.value.battery ? 28 : 0);
const weightKg = computed(() => Math.round(100 + frame.value.fuelMass * state.value.fuel / frame.value.fuel));
const overheatPercent = computed(() => Math.min(100, Math.round(state.value.overheatAccum / (frame.value.heatBudget ** 2 * 120) * 100)));
const canStart = computed(() => state.value.battery && state.value.pump && state.value.pressure >= 80 && state.value.fuel > frame.value.reserve && !state.value.engine);
const clock = computed(() => `${String(Math.floor(state.value.seconds / 60)).padStart(2, '0')}:${String(Math.floor(state.value.seconds % 60)).padStart(2, '0')}`);
const cautionActive = computed(() => (!state.value.engine && state.value.seconds > 0) || state.value.deckFire || state.value.egt >= 624 || state.value.rotor < frame.value.liftRpm && state.value.rotor > 0 || state.value.pressure < 24 || state.value.fuel <= frame.value.reserve || !state.value.generator || !state.value.battery);
const cautionLights = computed(() => [
  { label: 'ENGINE OUT', severity: 'danger', active: !state.value.engine && state.value.seconds > 0, description: 'Indicates the engine is not running after the simulation has started.', reason: 'engine is not running', clear: state.value.engine ? 'engine is running' : 'not active before starting the sim' },
  { label: 'DECK FIRE', severity: 'danger', active: state.value.deckFire, description: 'Indicates an engine-deck fire after sustained overheat.', reason: 'overheat has triggered fire', clear: 'no deck fire' },
  { label: 'EGT OVER', severity: 'danger', active: state.value.egt > 640, description: 'Indicates exhaust temperature above the 640°C redline.', reason: `EGT is ${Math.round(state.value.egt)}°C`, clear: `EGT is ${Math.round(state.value.egt)}°C, at or below 640°C` },
  { label: 'LZ OBST', severity: 'danger', active: false, description: 'Landing-zone obstacle warning.', reason: 'obstacle detected', clear: 'obstacle detection is not modeled here' },
  { label: 'STALL', severity: 'danger', active: state.value.airborne && state.value.rotor < frame.value.liftRpm, description: 'Indicates rotor RPM below the lift-capable threshold while airborne.', reason: `rotor is ${Math.round(state.value.rotor)}%, below ${frame.value.liftRpm}%`, clear: state.value.airborne ? 'rotor RPM is lift-capable' : 'aircraft is on the ground' },
  { label: 'TERRAIN', severity: 'danger', active: false, description: 'Terrain proximity warning.', reason: 'terrain hazard detected', clear: 'terrain warning is not modeled here' },
  { label: 'TAIL', severity: 'danger', active: false, description: 'Tail-rotor or tail damage warning.', reason: 'tail warning detected', clear: 'aircraft damage is not modeled here' },
  { label: 'LOW RPM', severity: 'warning', active: state.value.rotor < frame.value.liftRpm && state.value.rotor > 0, description: 'Indicates rotor speed below the 90% lift threshold.', reason: `rotor is ${Math.round(state.value.rotor)}%`, clear: state.value.rotor <= 0 ? 'rotor is stopped' : 'rotor is at lift RPM' },
  { label: 'DECK HOT', severity: 'warning', active: state.value.egt >= 624 && state.value.egt < 640, description: 'Amber high-temperature warning before the 640°C redline.', reason: `EGT is ${Math.round(state.value.egt)}°C`, clear: `EGT is ${Math.round(state.value.egt)}°C, below the 624°C caution band` },
  { label: 'GEN OFF', severity: 'warning', active: !state.value.generator && state.value.engine, description: 'Indicates the engine is running without the generator online.', reason: 'generator is off while the engine runs', clear: state.value.generator ? 'generator is on' : 'engine is not running' },
  { label: 'FUEL PRESS', severity: 'warning', active: state.value.pressure < 24, description: 'Indicates very low fuel pressure.', reason: `pressure is ${Math.round(state.value.pressure)}%`, clear: `pressure is ${Math.round(state.value.pressure)}%` },
  { label: 'LOW FUEL', severity: 'warning', active: state.value.fuel <= frame.value.reserve, description: 'Indicates fuel at or below the protected takeoff reserve.', reason: `${state.value.fuel.toFixed(1)} units remain`, clear: `${state.value.fuel.toFixed(1)} units remain, above ${frame.value.reserve}-unit reserve` },
  { label: 'BATTERY', severity: 'warning', active: !state.value.battery, description: 'Indicates the battery is switched off.', reason: 'battery is off', clear: 'battery is on' },
  { label: 'STARTER', severity: state.value.engine && state.value.n1 >= 40 ? 'success' : 'warning', active: state.value.starterHeld || state.value.engine && state.value.n1 >= 40, description: 'Amber while cranking; green once the engine reaches self-sustaining speed.', reason: state.value.engine && state.value.n1 >= 40 ? 'engine is self-sustaining' : 'starter is being held', clear: 'starter is released and the engine is stopped' },
]);
const activeCautions = computed(() => cautionLights.value.filter((light) => light.active && light.severity !== 'success').map((light) => `${light.label}: ${light.reason}`));
const mapControls = [
  { key: 'W', action: 'FORWARD', description: 'Move forward along the helicopter nose.' },
  { key: 'A', action: 'TURN LEFT', description: 'Hold to steer left through the aircraft headings.' },
  { key: 'S', action: 'BACKWARD', description: 'Move backward from the helicopter nose.' },
  { key: 'D', action: 'TURN RIGHT', description: 'Hold to steer right through the aircraft headings.' },
  { key: 'Q', action: 'SIDESTEP LEFT', description: 'Move left across the helicopter nose direction.' },
  { key: 'E', action: 'SIDESTEP RIGHT', description: 'Move right across the helicopter nose direction.' },
];
const messageTone = computed(() => state.value.deckFire || state.value.message.includes('ENGINE OUT') ? 'message-danger' : state.value.message.includes('LOW') || state.value.message.includes('blocked') || state.value.message.includes('OVER') ? 'message-warning' : '');
const airspeedMeaning = computed(() => !state.value.airborne
  ? 'Grounded: horizontal airspeed should be zero. WASD movement is enabled only after lift-off.'
  : state.value.speed < 0.1 ? 'Airborne but stationary over the map; use WASD to move.'
    : airspeed.value >= 165 ? 'At the gauge red band. The map should now be scrolling quickly beneath the aircraft.'
      : 'Horizontal motion is active; the map scrolls with the aircraft.');
const altitudeMeaning = computed(() => state.value.altitude <= 0
  ? 'At ground level. Hold C once rotor RPM can sustain a hover.'
  : state.value.altitudeLimit > 0
    ? `Current rotor RPM supports up to ${Math.floor(state.value.altitudeLimit)} feet. Add throttle to raise that limit.`
    : 'Rotor RPM is too low to sustain a hover. The helicopter is losing altitude.');
const headingMeaning = computed(() => {
  const points = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const direction = points[Math.round(state.value.heading / 45) % 8];
  return `The nose is pointing ${direction} (${Math.round(state.value.heading)}°). A/D turns at about ${turnRate.value.toFixed(1)}°/s at this speed, in 11.25° steps.`;
});
const n1Meaning = computed(() => !state.value.engine
  ? state.value.starterHeld ? 'Starter is turning the gas producer; keep holding I through light-off.' : 'Engine is not running.'
  : state.value.n1 < 70 ? 'Engine is still spooling toward idle.' : 'Engine is at or near its 70% idle target.');
const rotorMeaning = computed(() => state.value.rotor < frame.value.liftRpm
  ? `Below lift capability (${(frame.value.liftRpm * 3.24).toFixed(0)} RPM / 90%). Increase throttle and wait for rotor response.`
  : state.value.rotor < frame.value.flyRpm ? `Lift-capable, but below the ${frame.value.flyRpm}% normal-flight band.`
    : state.value.rotor >= frame.value.maxRpm - 0.1 ? `At the ${frame.value.maxRpm}% maximum target. The red band is the 90% lift threshold, not an overspeed redline; the green band starts at 98% and extends slightly above the target. Load keeps this setup near ${state.value.rotor.toFixed(1)}%.`
      : `In the normal-flight band (${frame.value.flyRpm}–${frame.value.maxRpm}%). The game caps target RPM at ${frame.value.maxRpm}%, with load-dependent droop.`);
const egtMeaning = computed(() => state.value.egt > 640
  ? 'Above the 640°C redline. Continued excess adds heat toward a deck fire.'
  : state.value.egt >= 624 ? 'In the high-temperature caution band; watch how long it stays here.'
    : 'Below the 624°C high-temperature band. Sustained heat matters more than a brief peak.');
const pressureMeaning = computed(() => state.value.pressure < 25
  ? 'Below the 25% sustain threshold; a running engine can flame out.'
  : state.value.pressure < 80 ? 'Engine sustain pressure is available, but startup requires 80%.'
    : 'At or above the 80% startup pressure requirement.');
const fuelMeaning = computed(() => state.value.fuel <= frame.value.reserve
  ? 'At reserve. The game blocks takeoff at or below this amount.'
  : `${state.value.fuel.toFixed(1)} fuel units remain before the ${frame.value.reserve}-unit reserve.`);
const voltsMeaning = computed(() => state.value.battery
  ? state.value.generator ? 'Battery and generator are online; the bus is powered.' : 'Battery is powering the bus; the generator is not maintaining it.'
  : 'Bus is unpowered. Switch BAT on before starting the aircraft.');
const verticalSpeedMeaning = computed(() => state.value.verticalSpeed > 0.5
  ? `Climbing at about ${Math.round(state.value.verticalSpeed * 60)} feet per minute.`
  : state.value.verticalSpeed < -0.5 ? `Descending at about ${Math.round(Math.abs(state.value.verticalSpeed) * 60)} feet per minute.`
    : state.value.airborne ? 'Holding altitude; vertical movement is nearly zero.' : 'On the ground; there is no vertical movement.');
const throttleMeaning = computed(() => state.value.throttle < 80
  ? 'Below the typical lift range; use rotor RPM and engine load to judge lift capability.'
  : state.value.throttle < 95 ? 'In the normal lift/flight range. Watch rotor RPM and EGT.'
    : 'High throttle. Useful briefly when needed, but sustained heat above the EGT redline builds fire risk.');

function tick(now) {
  if (playing.value) {
    const dt = previousTime ? Math.min(0.1, Math.max(0, (now - previousTime) / 1000)) : 0;
    if (dt > 0) {
      const next = stepFlight(state.value, dt);
      const hit = (state.value.airborne || next.airborne) && flightMap.value?.collisionAt(next);
      state.value = next;
      if (hit) {
        crash.value = hit;
        playing.value = false;
        crashDialog.value.showModal();
      }
    }
    previousTime = now;
  } else previousTime = 0;
  raf = requestAnimationFrame(tick);
}
function togglePlayback() { if (!crash.value) playing.value = !playing.value; }
function reset() { playing.value = false; state.value = createFlightState(state.value.aircraftId); }
function resetAfterCrash() {
  reset();
  crash.value = null;
  previousTime = 0;
  crashDialog.value.close();
  playing.value = true;
}
function changeAircraft(event) { state.value = createFlightState(event.target.value); }
function toggle(key) {
  const label = { battery: 'BAT', pump: 'PUMP', generator: 'GEN', cabinLights: 'CABIN', navLights: 'NAV', heaterOn: 'HEAT' }[key];
  state.value = { ...state.value, [key]: !state.value[key], message: `${label} ${state.value[key] ? 'OFF' : 'ON'}` };
}
function setVertical(command) { state.value = { ...state.value, verticalCommand: command }; }
function releaseVertical() { state.value = { ...state.value, verticalCommand: '' }; }
function startHold() { state.value = { ...state.value, starterHeld: true }; }
function endHold() { state.value = { ...state.value, starterHeld: false }; }
function setKey(key, down) {
  const stateNow = state.value;
  if (key === 'i') state.value = { ...stateNow, starterHeld: down };
  else if (key === 'arrowup') state.value = { ...stateNow, throttleCommand: down ? 1 : 0, throttleTarget: null };
  else if (key === 'arrowdown') state.value = { ...stateNow, throttleCommand: down ? -1 : 0, throttleTarget: null };
  else if (['w', 'a', 's', 'd', 'q', 'e'].includes(key)) {
    if (down) heldFlightKeys.add(key);
    else heldFlightKeys.delete(key);
    state.value = {
      ...stateNow,
      moveY: Number(heldFlightKeys.has('w')) - Number(heldFlightKeys.has('s')),
      moveX: Number(heldFlightKeys.has('e')) - Number(heldFlightKeys.has('q')),
      turnCommand: Number(heldFlightKeys.has('d')) - Number(heldFlightKeys.has('a')),
    };
  }
}
function onKeyDown(event) {
  if (crash.value) return;
  if (event.target instanceof HTMLElement && (event.target.matches('input, select, textarea') || event.target.isContentEditable)) return;
  const key = event.key.toLowerCase();
  if (key === 'c' || key === 'x') {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) setVertical(key === 'c' ? 'climb' : 'descend');
    return;
  }
  if (key === 'f1') { event.preventDefault(); showModelNotes.value = !showModelNotes.value; return; }
  if (['i', 'q', 'e', 'w', 'a', 's', 'd', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
  if (event.repeat && key !== 'arrowup' && key !== 'arrowdown') return;
  setKey(key, true);
}
function onKeyUp(event) {
  if (crash.value) return;
  if (event.target instanceof HTMLElement && (event.target.matches('input, select, textarea') || event.target.isContentEditable)) return;
  const key = event.key.toLowerCase();
  if (key === 'c' || key === 'x') {
    event.preventDefault();
    event.stopPropagation();
    if (state.value.verticalCommand === (key === 'c' ? 'climb' : 'descend')) releaseVertical();
    return;
  }
  setKey(key, false);
}
function onBlur() {
  heldFlightKeys.clear();
  state.value = { ...state.value, starterHeld: false, throttleCommand: 0, verticalCommand: '', moveX: 0, moveY: 0, turnCommand: 0 };
}
function onResize() { viewport.value = { width: window.innerWidth, height: window.innerHeight }; }
onMounted(() => {
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  raf = requestAnimationFrame(tick);
});
onUnmounted(() => {
  cancelAnimationFrame(raf);
  window.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('keyup', onKeyUp, true);
  window.removeEventListener('blur', onBlur);
  window.removeEventListener('resize', onResize);
});
</script>

<style scoped>
.crash-dialog { inset:auto 0 24px; width:min(420px, calc(100% - 32px)); margin:0 auto; padding:24px; border:1px solid #e68a77; border-radius:8px; background:#17221a; color:#f4f8f2; }
.crash-dialog::backdrop { background:#080d0a66; }
.crash-dialog h2 { margin:0 0 10px; font:700 24px/1.2 system-ui,sans-serif; }
.crash-dialog p { margin:0 0 20px; }
.crash-dialog button { padding:8px 14px; border:1px solid #bae6b5; border-radius:4px; background:#bae6b5; color:#112017; cursor:pointer; }
.crash-dialog button:focus-visible { outline:2px solid #fff; outline-offset:3px; }
:global(html:has(.flight-sim)),:global(body:has(.flight-sim)),:global(body:has(.flight-sim) #q-app) { width:100%; height:100%; min-width:0; min-height:100%; margin:0; overflow:hidden; }
.flight-sim { position:fixed; inset:0; overflow:hidden; background:#191d16; color:#d9e6d1; font:700 11px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace; image-rendering:pixelated; }
.map-world { position:absolute; inset:0; overflow:hidden; background:#101811; }
.map-aircraft { position:absolute; z-index:1; filter:drop-shadow(3px 4px 1px #2229); transition:left .15s linear,top .15s linear; }.map-aircraft.airborne { filter:drop-shadow(8px 9px 3px #171a1b88); animation: hover-bob 1.7s ease-in-out infinite; }
@keyframes hover-bob { 0%,100% { translate:0 0; } 50% { translate:0 -4px; } }
.map-location { position:absolute; right:12px; top:60px; padding:5px 8px; border:1px solid #beb99d; background:#171b16b8; color:#f1ead3; font-size:11px; }
.game-topbar { position:absolute; z-index:3; top:0; left:0; right:0; height:68px; min-height:68px; box-sizing:border-box; display:flex; align-items:center; gap:10px; padding:5px 10px; background:#111a13dc; border-bottom:2px solid #0b0f0c; box-shadow:0 3px 0 #91a7795c; }.game-logo { display:grid; place-items:center; width:33px; height:33px; }.game-logo img { width:28px; }.game-topbar h1 { flex:1; margin:0; color:#7cc28e; font-size:clamp(12px,1.5vw,19px); letter-spacing:.18em; text-shadow:1px 1px #162319; }.game-topbar h1 span { color:#c5d0b6; font-size:.75em; letter-spacing:.08em; }.mission-clock { position:absolute; left:50%; top:4px; transform:translateX(-50%); display:grid; justify-items:center; color:#d6c260; font-size:clamp(10px,1.35vw,20px); letter-spacing:.15em; white-space:nowrap; text-shadow:2px 2px #292217; }.mission-clock strong { font-size:clamp(22px,2.4vw,38px); line-height:1.05; }.sim-transport { display:flex; gap:4px; }.sim-transport button,.sim-map-controls button { min-height:34px; padding:4px 9px; border:2px solid #142018; outline:1px solid #719577; border-radius:0; background:#1b3825; color:#8fe0a2; font:800 10px ui-monospace,monospace; letter-spacing:.08em; }.sim-transport .play-button { background:#75d98c; color:#102115; }.sim-transport button:hover,.sim-map-controls button:hover { filter:brightness(1.25); }
.instrument-console { position:absolute; z-index:2; top:84px; right:8vw; width:min(43vw,760px); padding:4px; }.large-gauges { display:grid; grid-template-columns:repeat(8,minmax(0,1fr)); align-items:center; gap:7px; }.large-gauges > :deep(.gauge-large) { grid-column:span 2; }.large-gauges .switch-console { grid-column:span 1; }.large-gauges .counter-plate { grid-column:span 1; align-self:start; }.switch-console { display:grid; grid-template-columns:1fr; gap:4px; padding:5px; border:3px solid #41494a; border-radius:8px; background:#11191c; box-shadow:inset 0 0 0 2px #222b2d,0 3px 6px #000a; }.switch-console button { min-height:32px; border:2px solid #283036; background:#268d4c; color:#082313; font:900 12px ui-monospace,monospace; text-shadow:0 1px #9fe6a4; box-shadow:inset 0 0 0 1px #51bb72; }.switch-console button:not(.lit) { filter:brightness(.56); }.counter-plate,.throttle-plate { display:grid; gap:2px; padding:5px; border:2px solid #252d30; background:#080c0e; text-align:center; }.counter-plate span,.throttle-plate span { color:#899497; font-size:8px; }.counter-plate strong,.throttle-plate strong { color:#f0f2eb; font-size:16px; letter-spacing:.2em; }.throttle-plate input { width:100%; accent-color:#edaa39; }.small-gauges { display:grid; grid-template-columns:repeat(8,minmax(0,1fr)); align-items:center; gap:6px; margin-top:8px; padding:3px 0; }.throttle-gauge { display:grid; align-items:center; gap:2px; }.throttle-gauge input { width:100%; accent-color:#edaa39; }.warning-panel { display:grid; grid-template-columns:125px 1fr minmax(120px,.7fr); align-items:stretch; gap:5px; margin:110px 0 0 25%; width:75%; padding:5px; border:4px solid #353e42; border-radius:9px; background:linear-gradient(135deg,#151e23,#080d10); box-shadow:0 5px 8px #0009,inset 0 0 0 2px #20292d; }.master-lamp { border:2px solid #283238; background:#11191d; color:#a2afb0; font:800 10px ui-monospace,monospace; }.master-lamp.warning { color:#ffd35c; box-shadow:inset 0 0 10px #d49d3133; }.warning-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:3px; }.warning-grid span { min-height:27px; display:grid; place-items:center; border:2px solid #242d32; border-radius:4px; background:linear-gradient(#1a2227,#10171b); color:#778488; font-size:8px; text-align:center; }.warning-grid span.warning { color:#efb940; border-color:#4a3d20; }.warning-grid span.danger { color:#f05a54; border-color:#60302c; }.scenario-readout { align-self:center; margin:0; padding:6px 10px; border:1px solid #849b6d; background:#19251acc; color:#c7e49b; text-shadow:1px 1px #182017; }.scenario-readout.message-warning { color:#ffdc61; border-color:#b18b36; }.scenario-readout.message-danger { color:#ff625d; border-color:#aa3936; }
.flight-console { position:absolute; z-index:3; right:12px; bottom:48px; width:min(29vw,410px); min-width:300px; max-height:min(72vh,650px); display:grid; grid-template-rows:auto 1fr auto; border:3px solid #28523b; background:#03120c; box-shadow:0 5px 14px #000b,inset 0 0 0 2px #102b1e; color:#8ed6a2; }.console-title { padding:7px 9px; border-bottom:1px solid #2b5940; background:#0a2518; font-size:13px; font-weight:900; letter-spacing:.18em; }.console-content { overflow:auto; padding:10px; background:repeating-linear-gradient(0deg,#07180f 0 2px,#06140c 2px 4px); text-shadow:0 0 4px #5aba7a55; }.console-tabs { display:flex; justify-content:flex-end; gap:4px; margin-bottom:12px; }.console-tabs button { padding:5px 10px; border:1px solid #24513a; background:transparent; color:#5eaa79; font:inherit; font-size:9px; }.console-tabs .selected { background:#7edb9b; color:#062315; }.console-content section { margin:9px 0 14px; }.console-content h2 { margin:0 0 6px; padding-bottom:4px; border-bottom:1px solid #28533d; color:#6cba87; font-size:10px; letter-spacing:.16em; }.console-row { min-height:29px; display:flex; align-items:center; justify-content:space-between; gap:6px; border-bottom:1px solid #153b28; color:#63a879; font-size:9px; }.console-row b { color:#d4f4d7; font-size:11px; }.console-row select { width:155px; border:1px solid #28533d; background:#061a10; color:#b7e7bf; font:9px ui-monospace,monospace; }.aircraft-picker-row { position:relative; z-index:4; display:grid; grid-template-columns:1fr; justify-items:stretch; gap:6px; padding:8px 0; }.aircraft-picker-row label { color:#a0e6b1; font-size:10px; font-weight:900; letter-spacing:.1em; }.aircraft-picker-row select { box-sizing:border-box; width:100%; min-width:0; height:40px; padding:0 10px; border:2px solid #4c9d67; border-radius:3px; background:#0b2417; color:#eff8ec; font:700 12px ui-monospace,monospace; cursor:pointer; pointer-events:auto; }.aircraft-picker-row select:focus-visible { outline:3px solid #b8f7c5; outline-offset:2px; }.aircraft-picker-row option { background:#0b2417; color:#eff8ec; }.console-actions { display:grid; grid-template-columns:repeat(2,1fr); gap:5px; }.console-actions button { min-height:34px; padding:4px; border:1px solid #28543c; background:#0b2818; color:#8fe0a0; font:800 9px ui-monospace,monospace; }.console-actions button:disabled { opacity:.45; }.console-actions kbd { color:#c0dfc5; }.console-foot { display:flex; justify-content:space-between; gap:5px; padding:6px; border-top:1px solid #28533d; color:#4d9a6b; font-size:8px; }.codex-note { padding:8px; border:1px solid #39804d; color:#d1e3d3; font-size:10px; line-height:1.5; }
.warning-grid span.success { color:#5fea8c; border-color:#247541; background:linear-gradient(#173c26,#0d2517); box-shadow:inset 0 0 7px #42ce6c44; }
.warning-grid span:focus-visible,.counter-plate:focus-visible { outline:2px solid #a5f2b4; outline-offset:3px; }
.sim-map-controls { position:absolute; z-index:3; left:10px; bottom:28px; display:flex; align-items:center; gap:4px; padding:5px; border:2px solid #243b2c; background:#0b1710dc; }.sim-map-controls span { padding:0 5px; color:#83c994; font-size:8px; letter-spacing:.12em; }.sim-map-controls button { width:31px; min-height:29px; padding:3px; }.sim-help { position:absolute; z-index:2; left:10px; right:375px; bottom:6px; color:#f0e8bb; font-size:8px; letter-spacing:.12em; text-shadow:1px 1px #111; }.sim-help span { float:right; color:#b1d2a0; }
.small-screen-warning { display:none; }
@media (max-width:1050px) { .instrument-console { right:4vw; width:58vw; }.large-gauges { grid-template-columns:repeat(8,minmax(0,1fr)); gap:4px; }.small-gauges { grid-template-columns:repeat(4,minmax(65px,1fr)); }.small-gauges :nth-child(n+5) { display:grid; }.flight-console { width:29vw; min-width:260px; }.warning-panel { grid-template-columns:1fr; }.master-lamp { min-height:22px; } }
@media (max-width:720px) { .game-topbar { flex-wrap:wrap; }.game-topbar h1 { min-width:40%; }.mission-clock { margin-left:auto; }.sim-transport { width:100%; justify-content:flex-end; }.instrument-console { width:calc(100vw - 16px); top:108px; }.large-gauges { grid-template-columns:repeat(6,minmax(0,1fr)); }.large-gauges > :deep(.gauge-large) { grid-column:span 2; }.large-gauges .switch-console { grid-column:span 3; grid-template-columns:repeat(6,1fr); }.large-gauges .counter-plate { grid-column:span 3; align-self:stretch; }.small-gauges { grid-template-columns:repeat(4,minmax(55px,1fr)); }.large-gauges :deep(.gauge-large) { max-width:170px; }.small-gauges { grid-template-columns:repeat(4,minmax(55px,1fr)); }.small-gauges :nth-child(n+5) { display:grid; }.warning-panel { grid-template-columns:80px 1fr; }.flight-console { top:auto; right:8px; bottom:44px; width:42vw; min-width:230px; max-height:44vh; }.sim-help { display:none; }.sim-map-controls { bottom:8px; }.map-location { top:98px; } }
@media (max-width:899px),(max-height:599px) { .small-screen-warning { position:fixed; z-index:9; inset:0; display:grid; place-items:center; padding:20px; background:repeating-linear-gradient(0deg,#06120c 0 2px,#07170e 2px 4px); color:#a0e6b1; }.small-screen-warning section { width:min(100%,500px); padding:24px; border:3px solid #39804d; background:#03120c; box-shadow:0 0 28px #000; }.small-screen-warning strong { font-size:clamp(16px,4vw,22px); letter-spacing:.16em; }.small-screen-warning p { color:#c2e2c9; line-height:1.6; }.small-screen-warning a { display:inline-block; padding:10px; border:1px solid #4c9d67; color:#8fe0a2; text-decoration:none; } }
@media (max-height:700px) and (min-width:721px) { .instrument-console { top:84px; width:min(43vw,760px); transform:scale(.82); transform-origin:top right; }.large-gauges .gauge-large { max-width:175px; }.small-gauges { margin-top:3px; }.flight-console { bottom:34px; }.warning-grid span { min-height:22px; } }
.instrument-console { top:116px; right:10px; }
.warning-panel { grid-template-columns:125px 1fr; box-sizing:border-box; }
.scenario-readout { display:block; width:75%; box-sizing:border-box; margin:6px 0 0 25%; text-align:right; }
</style>
