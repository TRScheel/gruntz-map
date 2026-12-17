// Aircraft limits and gauge behavior below are based on the installed vehicle
// definitions and selected runtime rules excerpted in the ignored
// .worklog/game-flight/ scratchpad. Interactions outside this flying model
// remain simplified and are identified in the simulator's Codex panel.
// Footprint dimensions are the map collision bounds; sprite dimensions model
// the larger rendered helicopter shown over several tile squares in-game.
export const aircraft = {
  huey: { name: 'UH-1H Huey', fuel: 100, reserve: 10, idleBurn: 2, flightBurn: 8, fuelMass: 620, footprintWidth: 2, footprintHeight: 5, spriteWidth: 3, spriteHeight: 6, droop: 1, idleRpm: 70, liftRpm: 90, flyRpm: 98, maxRpm: 100, idleEgt: 420, liftEgt: 540, maxEgt: 660, egtPerTonne: 20, heatBudget: 44, fireFailSeconds: 90, climbRate: 24, descendRate: 32, sinkRate: 6, turnDegreesPerSecond: 60, turnAtTopSpeedPercent: 80, maxSpeed: 8, backwardSpeedPercent: 50, sidewaysSpeedPercent: 65, minSpeedPercent: 40, acceleration: 0.35, idleDragPercent: 8, throttleTravel: 6 },
  littlebird: { name: 'MH-6J Little Bird', fuel: 40, reserve: 10, idleBurn: 1, flightBurn: 6, fuelMass: 240, footprintWidth: 2, footprintHeight: 3, spriteWidth: 3, spriteHeight: 5, droop: 2, idleRpm: 70, liftRpm: 90, flyRpm: 98, maxRpm: 100, idleEgt: 420, liftEgt: 540, maxEgt: 660, egtPerTonne: 20, heatBudget: 44, fireFailSeconds: 90, climbRate: 24, descendRate: 32, sinkRate: 6, turnDegreesPerSecond: 120, turnAtTopSpeedPercent: 80, maxSpeed: 16, backwardSpeedPercent: 38, sidewaysSpeedPercent: 49, minSpeedPercent: 40, acceleration: 0.7, idleDragPercent: 8, throttleTravel: 6 },
  cobra: { name: 'AH-1G Cobra', fuel: 200, reserve: 30, idleBurn: 8, flightBurn: 32, fuelMass: 800, footprintWidth: 1, footprintHeight: 4, spriteWidth: 2, spriteHeight: 5, droop: 0, idleRpm: 70, liftRpm: 90, flyRpm: 98, maxRpm: 100, idleEgt: 420, liftEgt: 490, maxEgt: 648, egtPerTonne: 10, heatBudget: 20, fireFailSeconds: 90, climbRate: 24, descendRate: 32, sinkRate: 6, turnDegreesPerSecond: 90, turnAtTopSpeedPercent: 80, maxSpeed: 12, backwardSpeedPercent: 45, sidewaysSpeedPercent: 55, minSpeedPercent: 40, acceleration: 0.45, idleDragPercent: 8, throttleTravel: 6 },
};

const gameTicksPerSecond = 20;
const gamePixelsPerTile = 64;
const pilotMassKg = 100;
const cruiseAltitude = 96;
const hoverFloor = 10;
const lowAltitudeBand = 20;
const lowAltitudeSpeedFactor = 0.67;
const headingStepsPerCircle = 32;
const headingDegreesPerStep = 360 / headingStepsPerCircle;
const turnRollPerHeadingStep = 120;

export function turnRollPerTick(frame, speed) {
  const baseRoll = Math.round(frame.turnDegreesPerSecond * turnRollPerHeadingStep * headingStepsPerCircle / (360 * gameTicksPerSecond));
  const maxSpeedSub = Math.max(1, Math.round(frame.maxSpeed * 256));
  const speedSub = Math.min(Math.floor(Math.abs(speed || 0) * 256), maxSpeedSub);
  return Math.max(1, Math.floor(baseRoll * (100 * maxSpeedSub - (100 - frame.turnAtTopSpeedPercent) * speedSub) / (100 * maxSpeedSub)));
}

export function turnRateDegreesPerSecond(frame, speed) {
  return turnRollPerTick(frame, speed) * gameTicksPerSecond * headingDegreesPerStep / turnRollPerHeadingStep;
}

export function createFlightState(aircraftId = 'huey') {
  const frame = aircraft[aircraftId];
  return {
    aircraftId, seconds: 0, battery: false, pump: false, generator: false, cabinLights: true, navLights: true, heaterOn: false,
    starterHeld: false, starterSeconds: 0, engine: false, n1: 0, throttle: 84, throttleCommand: 0, throttleTarget: null,
    rotor: 0, egt: 20, pressure: 0, fuel: frame.fuel, altitude: 0, altitudeLimit: 0,
    verticalSpeed: 0, speed: 0, velocityX: 0, velocityY: 0, heading: 180, headingStep: 16, turnRemainder: 0, turnCommand: 0, moveX: 0, moveY: 0, x: 287, y: 186, airborne: false,
    overheatAccum: 0, deckFire: false, message: 'Preflight · switch on BAT, PUMP, and GEN',
    status: 'PARKED',
  };
}

const approach = (value, target, amount) => value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function stepFlight(state, dt) {
  const frame = aircraft[state.aircraftId];
  // Count the pilot plus fuel. Cargo and passengers are not selectable in
  // this lesson, so do not invent an additional cabin payload.
  const loadKg = pilotMassKg + frame.fuelMass * state.fuel / frame.fuel;
  const next = { ...state, seconds: state.seconds + dt };
  const engineWasRunning = state.engine;
  const throttleTarget = state.throttleCommand > 0 ? 100 : state.throttleCommand < 0 ? 0 : state.throttleTarget ?? state.throttle;
  next.throttle = approach(state.throttle, throttleTarget, dt * 100 / frame.throttleTravel);
  const pumpPowered = state.pump && state.fuel > 0 && (state.battery || (state.engine && state.generator));
  next.pressure = approach(state.pressure, pumpPowered ? 100 : 0, dt * (pumpPowered ? 20 : 100 / 6));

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
    if (state.fuel <= 0 || (!pumpPowered && state.pressure <= 25)) {
      next.engine = false;
      next.message = 'ENGINE OUT · establish a safe landing';
    }
  }

  const targetRpm = next.engine
    ? next.n1 < frame.idleRpm
      ? frame.idleRpm * next.n1 / frame.idleRpm
      : Math.max(0, Math.min(frame.maxRpm, frame.idleRpm + (frame.maxRpm - frame.idleRpm) * next.throttle / 100 - (loadKg / 1000) * frame.droop))
    : Math.max(0, state.rotor - dt * (100 / (state.airborne ? 8 : 3)));
  next.rotor = approach(state.rotor, targetRpm, dt * (100 / 6));
  const targetEgt = next.engine
    ? (next.throttle <= 80
      ? frame.idleEgt + (frame.liftEgt - frame.idleEgt) * next.throttle / 80
      : frame.liftEgt + (frame.maxEgt - frame.liftEgt) * (next.throttle - 80) / 20) + (state.airborne ? (loadKg / 1000) * frame.egtPerTonne : 0)
    : 20;
  next.egt = approach(state.egt, targetEgt, dt * (targetEgt > state.egt ? (660 - 420) / 20 : (660 - 420) / 8));

  // Normal-flight RPM is the point at which this lesson allows the defined
  // 96 ft cruise ceiling. Lift RPM permits takeoff, but not full altitude.
  const powerFraction = clamp((next.rotor - frame.liftRpm) / (frame.flyRpm - frame.liftRpm), 0, 1);
  const altitudeLimit = next.engine ? cruiseAltitude * powerFraction : 0;
  next.altitudeLimit = altitudeLimit > hoverFloor ? altitudeLimit : 0;
  if (state.airborne) {
    // VehicleTurnRules advances one of 32 headings after its 120-unit turn
    // remainder fills. Step this accumulator at the game's 20 Hz tick rate.
    let turnTickProgress = (state.turnTickProgress || 0) + dt * gameTicksPerSecond;
    const turnTicks = Math.floor(turnTickProgress + 1e-8);
    turnTickProgress -= turnTicks;
    next.turnTickProgress = turnTickProgress;
    for (let tick = 0; tick < turnTicks; tick += 1) {
      const pilotTurn = state.turnCommand || 0;
      const roll = turnRollPerTick(frame, state.speed);
      let turn = 0;
      let left = 0;
      if (!next.turnRemainder) {
        turn = pilotTurn;
      } else {
        const remainderDirection = Math.sign(next.turnRemainder);
        left = Math.abs(next.turnRemainder) - roll;
        if (left > 0) next.turnRemainder = remainderDirection * left;
        else {
          next.turnRemainder = 0;
          if (pilotTurn === remainderDirection) turn = remainderDirection;
        }
      }
      if (turn) {
        next.headingStep = (next.headingStep + turn + headingStepsPerCircle) % headingStepsPerCircle;
        next.turnRemainder = turn * Math.max(0, turnRollPerHeadingStep + left);
      }
    }
    next.heading = next.headingStep * headingDegreesPerStep;
    const descending = state.verticalCommand === 'descend';
    const altitudeError = next.altitudeLimit - state.altitude;
    const lifting = state.verticalCommand === 'climb' && altitudeError > 0;
    let targetVerticalSpeed = 0;
    if (descending) targetVerticalSpeed = -frame.descendRate;
    else if (altitudeError < 0) targetVerticalSpeed = frame.sinkRate * clamp(altitudeError / 4, -1, 0);
    else if (lifting) targetVerticalSpeed = frame.climbRate * clamp(altitudeError / 12, 0, 1);

    next.verticalSpeed += (targetVerticalSpeed - state.verticalSpeed) * (1 - Math.exp(-dt / 0.25));
    next.altitude = clamp(state.altitude + next.verticalSpeed * dt, 0, cruiseAltitude);
    if (!descending && next.altitudeLimit > 0
      && (lifting || altitudeError < 0)
      && (next.altitudeLimit - next.altitude) * altitudeError <= 0) {
      next.altitude = next.altitudeLimit;
      next.verticalSpeed = 0;
    }
    if (next.altitude === 0 || (next.altitudeLimit === 0 && next.altitude < 0.1 && next.verticalSpeed < 0)) {
      next.airborne = false;
      next.altitude = 0;
      next.verticalSpeed = 0;
      next.message = 'Landed · reduce throttle before shutdown';
    }
  } else {
    next.verticalSpeed = 0;
    if (state.verticalCommand === 'climb' && next.altitudeLimit > 0 && state.fuel > frame.reserve) {
      next.airborne = true;
      next.altitude = 0.5;
      next.verticalSpeed = 2;
      next.message = 'Lifting · check rotor RPM and surroundings';
    }
  }

  if (next.airborne) {
    const rotorSpeedFactor = frame.minSpeedPercent / 100 + (1 - frame.minSpeedPercent / 100) * powerFraction;
    const altitudeSpeedFactor = next.altitude <= lowAltitudeBand ? lowAltitudeSpeedFactor : 1;
    const speedLimit = frame.maxSpeed * rotorSpeedFactor * altitudeSpeedFactor;
    const inputLength = Math.hypot(state.moveX || 0, state.moveY || 0);
    const inputScale = inputLength > 1 ? 1 / inputLength : 1;
    // Vehicle input is relative to the nose: forward is full speed, while
    // sideways and reverse movement use the aircraft's defined reductions.
    const headingRadians = state.heading * Math.PI / 180;
    const noseX = Math.sin(headingRadians), noseY = -Math.cos(headingRadians);
    const rightX = Math.cos(headingRadians), rightY = Math.sin(headingRadians);
    const forwardInput = (state.moveY || 0) * inputScale;
    const sidewaysInput = (state.moveX || 0) * inputScale;
    const forwardSpeed = forwardInput >= 0 ? 1 : frame.backwardSpeedPercent / 100;
    const desiredX = (noseX * forwardInput * forwardSpeed + rightX * sidewaysInput * frame.sidewaysSpeedPercent / 100) * speedLimit;
    const desiredY = (noseY * forwardInput * forwardSpeed + rightY * sidewaysInput * frame.sidewaysSpeedPercent / 100) * speedLimit;
    const velocityX = state.velocityX || 0;
    const velocityY = state.velocityY || 0;
    if (inputLength > 0) {
      // AccelPxPerTick is applied once per game tick. Velocity is kept in
      // px/tick, matching the vehicle definition rather than tiles/second.
      const drag = (1 - frame.idleDragPercent / 100) ** (gameTicksPerSecond * dt);
      const baseX = velocityX * drag;
      const baseY = velocityY * drag;
      const deltaX = desiredX - baseX;
      const deltaY = desiredY - baseY;
      const deltaLength = Math.hypot(deltaX, deltaY);
      const acceleration = frame.acceleration * gameTicksPerSecond * dt;
      const fraction = deltaLength > acceleration ? acceleration / deltaLength : 1;
      next.velocityX = baseX + deltaX * fraction;
      next.velocityY = baseY + deltaY * fraction;
      const speed = Math.hypot(next.velocityX, next.velocityY);
      if (speed > frame.maxSpeed) {
        next.velocityX *= frame.maxSpeed / speed;
        next.velocityY *= frame.maxSpeed / speed;
      }
    } else {
      // IdleDragPercent damps each axis each game tick, so releasing a key
      // eases the aircraft to rest instead of applying abrupt linear braking.
      const drag = (1 - frame.idleDragPercent / 100) ** (gameTicksPerSecond * dt);
      next.velocityX = velocityX * drag;
      next.velocityY = velocityY * drag;
      if (Math.hypot(next.velocityX, next.velocityY) < 0.02) {
        next.velocityX = 0;
        next.velocityY = 0;
      }
    }
    next.speed = Math.hypot(next.velocityX, next.velocityY);
    // The game runs at 20 ticks/second; map tiles are 64 game pixels wide.
    next.x += next.velocityX * gameTicksPerSecond * dt / gamePixelsPerTile;
    next.y += next.velocityY * gameTicksPerSecond * dt / gamePixelsPerTile;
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
  next.moveX = state.moveX;
  next.moveY = state.moveY;
  next.turnCommand = state.turnCommand;
  next.battery = state.battery;
  next.pump = state.pump;
  next.generator = state.generator;
  next.cabinLights = state.cabinLights;
  next.navLights = state.navLights;
  next.heaterOn = state.heaterOn;
  next.throttleCommand = state.throttleCommand;
  next.throttleTarget = state.throttleTarget;
  next.starterHeld = state.starterHeld;
  if (engineWasRunning && !next.engine && !next.deckFire) next.message = 'ENGINE OUT · establish a safe landing';
  return next;
}
