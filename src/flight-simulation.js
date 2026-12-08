// Aircraft limits and gauge behavior below are based on the installed vehicle
// definitions and selected runtime rules excerpted in the ignored
// .worklog/game-flight/ scratchpad. Interactions outside this flying model
// remain simplified and are identified in the simulator's Codex panel.
// Footprint dimensions are the map collision bounds; sprite dimensions model
// the larger rendered helicopter shown over several tile squares in-game.
export const aircraft = {
  huey: { name: 'UH-1H Huey', fuel: 100, reserve: 10, idleBurn: 2, flightBurn: 8, fuelMass: 620, footprintWidth: 2, footprintHeight: 5, spriteWidth: 3, spriteHeight: 6, droop: 1, liftRpm: 90, flyRpm: 98, idleEgt: 420, liftEgt: 540, maxEgt: 660, egtPerTonne: 20, heatBudget: 44, fireFailSeconds: 90, climbRate: 24, descendRate: 32, sinkRate: 6, turnTicks: 8, maxSpeed: 8, acceleration: 0.35, throttleTravel: 6 },
  littlebird: { name: 'MH-6J Little Bird', fuel: 40, reserve: 10, idleBurn: 1, flightBurn: 6, fuelMass: 240, footprintWidth: 2, footprintHeight: 3, spriteWidth: 3, spriteHeight: 5, droop: 2, liftRpm: 90, flyRpm: 98, idleEgt: 420, liftEgt: 540, maxEgt: 660, egtPerTonne: 20, heatBudget: 44, fireFailSeconds: 90, climbRate: 24, descendRate: 32, sinkRate: 6, turnTicks: 6, maxSpeed: 16, acceleration: 0.7, throttleTravel: 6 },
  cobra: { name: 'AH-1G Cobra', fuel: 200, reserve: 30, idleBurn: 8, flightBurn: 32, fuelMass: 800, footprintWidth: 1, footprintHeight: 4, spriteWidth: 2, spriteHeight: 5, droop: 0, liftRpm: 90, flyRpm: 98, idleEgt: 420, liftEgt: 490, maxEgt: 648, egtPerTonne: 10, heatBudget: 20, fireFailSeconds: 90, climbRate: 24, descendRate: 32, sinkRate: 6, turnTicks: 7, maxSpeed: 12, acceleration: 0.45, throttleTravel: 6 },
};

export function createFlightState(aircraftId = 'huey') {
  const frame = aircraft[aircraftId];
  return {
    aircraftId, seconds: 0, battery: false, pump: false, generator: false, cabinLights: false, navLights: false,
    starterHeld: false, starterSeconds: 0, engine: false, n1: 0, throttle: 0, throttleCommand: 0, throttleTarget: null,
    rotor: 0, egt: 20, pressure: 0, fuel: frame.fuel, altitude: 0,
    verticalSpeed: 0, speed: 0, velocityX: 0, velocityY: 0, heading: 180, x: 287, y: 186, airborne: false,
    overheatAccum: 0, deckFire: false, message: 'Preflight · switch on BAT, PUMP, and GEN',
    status: 'PARKED',
  };
}

const approach = (value, target, amount) => value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

export function stepFlight(state, dt) {
  const frame = aircraft[state.aircraftId];
  // A representative 350 kg cabin load is used because the training page has
  // no passenger/cargo manifest. Fuel mass itself follows the vehicle def.
  const loadKg = 350 + frame.fuelMass * state.fuel / frame.fuel;
  const next = { ...state, seconds: state.seconds + dt };
  const engineWasRunning = state.engine;
  const throttleTarget = state.throttleCommand > 0 ? 100 : state.throttleCommand < 0 ? 0 : state.throttleTarget ?? state.throttle;
  next.throttle = approach(state.throttle, throttleTarget, dt * 100 / frame.throttleTravel);
  next.pressure = approach(state.pressure, state.pump && state.fuel > 0 ? 100 : 0, dt * (state.pump ? 20 : 100 / 6));

  if (state.starterHeld && !state.engine) {
    if (!state.battery || !state.pump || state.pressure < 80 || state.fuel <= frame.reserve) {
      next.message = !state.battery ? 'Start blocked · BAT is off' : !state.pump ? 'Start blocked · PUMP is off' : state.pressure < 80 ? 'Start blocked · fuel pressure below 80%' : 'Start blocked · fuel is at reserve';
      next.starterSeconds = 0;
      next.n1 = approach(state.n1, 0, dt * 25);
    } else {
      next.message = 'Starter engaged · hold I';
      next.starterSeconds += dt;
      next.n1 = Math.min(100, state.n1 + dt * 4);
      if (next.n1 >= 15) {
        next.engine = true;
        next.message = 'Light-off · keep the rotor clear while it spools';
      }
    }
  } else if (!state.engine && state.starterSeconds > 0) {
    next.starterSeconds = 0;
    next.n1 = approach(state.n1, 0, dt * 25);
    next.message = 'Start interrupted';
  }

  if (state.engine || next.engine) {
    next.n1 = approach(state.n1, state.generator && state.fuel > 0 ? 70 : 0, dt * (state.generator ? 10 : 12));
    if (state.fuel <= 0 || (!state.pump && state.pressure <= 25)) {
      next.engine = false;
      next.message = 'ENGINE OUT · establish a safe landing';
    }
  }

  const targetRpm = next.engine
    ? Math.max(0, Math.min(100, 70 + next.throttle * 0.3 - (loadKg / 1000) * frame.droop))
    : Math.max(0, state.rotor - dt * (100 / (state.airborne ? 8 : 3)));
  next.rotor = approach(state.rotor, targetRpm, dt * (100 / 6));
  const targetEgt = next.engine
    ? (next.throttle <= 80
      ? frame.idleEgt + (frame.liftEgt - frame.idleEgt) * next.throttle / 80
      : frame.liftEgt + (frame.maxEgt - frame.liftEgt) * (next.throttle - 80) / 20) + (state.airborne ? (loadKg / 1000) * frame.egtPerTonne : 0)
    : 20;
  next.egt = approach(state.egt, targetEgt, dt * (targetEgt > state.egt ? (660 - 420) / 20 : (660 - 420) / 8));

  const rpmPercent = next.rotor;
  if (state.airborne) {
    if (state.verticalCommand === 'climb' && rpmPercent >= frame.liftRpm && next.engine) next.verticalSpeed = Math.min(frame.climbRate, state.verticalSpeed + dt * 24);
    else if (state.verticalCommand === 'descend') next.verticalSpeed = Math.max(-frame.descendRate, state.verticalSpeed - dt * 32);
    else if (rpmPercent < frame.liftRpm || !next.engine) next.verticalSpeed = Math.max(-frame.sinkRate, state.verticalSpeed - dt * 24);
    else next.verticalSpeed = approach(state.verticalSpeed, 0, dt * 18);
    next.altitude = Math.max(0, Math.min(96, state.altitude + next.verticalSpeed * dt));
    if (next.altitude === 0) {
      next.airborne = false;
      next.verticalSpeed = 0;
      next.message = 'Landed · reduce throttle before shutdown';
    }
  } else {
    next.verticalSpeed = 0;
    if (state.verticalCommand === 'climb' && next.engine && rpmPercent >= frame.liftRpm && state.fuel > frame.reserve) {
      next.airborne = true;
      next.altitude = 0.5;
      next.verticalSpeed = 2;
      next.message = 'Lifting · check rotor RPM and surroundings';
    }
  }

  if (state.headingCommand) next.heading = (state.heading + state.headingCommand * dt * (360 / (frame.turnTicks * 0.6)) + 360) % 360;
  if (next.airborne) {
    const inputLength = Math.hypot(state.moveX || 0, state.moveY || 0);
    const inputScale = inputLength > 1 ? 1 / inputLength : 1;
    const desiredX = (state.moveX || 0) * inputScale * frame.maxSpeed;
    const desiredY = (state.moveY || 0) * inputScale * frame.maxSpeed;
    const acceleration = frame.acceleration * 10 * dt;
    next.velocityX = approach(state.velocityX || 0, desiredX, acceleration);
    next.velocityY = approach(state.velocityY || 0, desiredY, acceleration);
    next.speed = Math.hypot(next.velocityX, next.velocityY);
    // Vehicle defs express flight speed in game pixels per tick. The server
    // runs at 20 ticks/second and map tiles are 32 game pixels wide.
    next.x += next.velocityX * 20 * dt / 32;
    next.y += next.velocityY * 20 * dt / 32;
  } else {
    next.velocityX = 0;
    next.velocityY = 0;
    next.speed = 0;
  }

  if (next.engine && state.fuel > 0) next.fuel = Math.max(0, state.fuel - (frame.idleBurn + (frame.flightBurn - frame.idleBurn) * next.throttle / 100) * dt / 60);
  const excess = Math.floor(next.egt - 640);
  const fireBudget = frame.heatBudget * frame.heatBudget * 120;
  if (next.engine && targetEgt > 640 && next.egt > 640 && excess > 0) next.overheatAccum += excess * excess * dt;
  else next.overheatAccum = Math.max(0, next.overheatAccum - fireBudget / 120 * dt);
  if (!next.deckFire && next.overheatAccum >= fireBudget) {
    next.deckFire = true;
    next.message = 'DECK FIRE · land and extinguish';
  }
  if (next.deckFire && !next.engine) {
    next.overheatAccum = fireBudget;
  }
  if (next.deckFire && state.deckFire && state.deckFireSeconds >= frame.fireFailSeconds) {
    next.engine = false;
    next.message = 'ENGINE FAILURE · deck fire has continued';
  }
  next.deckFireSeconds = next.deckFire ? (state.deckFire ? state.deckFireSeconds + dt : dt) : 0;

  if (next.engine && !next.deckFire) {
    next.status = next.airborne ? (Math.abs(next.verticalSpeed) < 1 ? 'HOVER' : next.verticalSpeed > 0 ? 'CLIMB' : 'DESCENT') : 'IDLE';
    if (next.egt > 640) next.message = 'EGT OVER · reduce throttle if lift allows';
    else if (next.rotor < frame.liftRpm) next.message = 'LOW RPM · increase throttle or reduce load';
    else if (next.fuel <= frame.reserve) next.message = 'LOW FUEL · reserve reached';
  } else if (!next.engine && !next.deckFire) next.status = 'PARKED';
  next.verticalCommand = state.verticalCommand;
  next.headingCommand = state.headingCommand;
  next.moveX = state.moveX;
  next.moveY = state.moveY;
  next.battery = state.battery;
  next.pump = state.pump;
  next.generator = state.generator;
  next.cabinLights = state.cabinLights;
  next.navLights = state.navLights;
  next.throttleCommand = state.throttleCommand;
  next.throttleTarget = state.throttleTarget;
  next.starterHeld = state.starterHeld;
  if (engineWasRunning && !next.engine && !next.deckFire) next.message = 'ENGINE OUT · establish a safe landing';
  return next;
}
