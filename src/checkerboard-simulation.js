// Tick-based checkerboard estimates derived from local game definitions and
// Core.Sim movement, cover, GunMath, and projectile rules. Units follow the
// selected route instead of running enemy AI. Projectiles travel tile by tile
// so moving targets can cross their path before a shot arrives.
export const GAME_TICKS_PER_SECOND = 20;

const weaponProfiles = {
  // The tripod's MountedGun range is 12 tiles. The belt's ammo can travel 24,
  // but that does not extend the emplacement's target range.
  'checkerboard-m2': { label: 'M2 Browning', damage: 80, damageVariancePct: 3, ammoAccuracy: -10, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 14, accuracyMult: 1, accuracyFalloff: 10, shotTicks: 3, damageRange: 7, damageFalloff: 3, scatter: 5, autoMaxScatter: 6.5, burstScatterMult: 4, shotsToMaxScatter: 4, projectileSpeed: 100, maxRange: 12, magazineRounds: 500, wieldedScatterFactor: 1 },
  'checkerboard-m60': { label: 'M60D', damage: 40, damageVariancePct: 2, ammoAccuracy: 20, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 16, accuracyMult: 1, accuracyFalloff: 10, shotTicks: 2, damageRange: 7, damageFalloff: 4, scatter: 3, autoMaxScatter: 1, burstScatterMult: 3, shotsToMaxScatter: 4, projectileSpeed: 60, maxRange: 12, magazineRounds: 300, wieldedScatterFactor: 1 },
  'checkerboard-heavy-pulse': { label: 'M41AE2 heavy pulse rifle', damage: 40, damageVariancePct: 2, ammoAccuracy: 20, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 16, accuracyMult: 1, accuracyFalloff: 10, shotTicks: 4, damageRange: 7, damageFalloff: 4, scatter: 5, autoMaxScatter: 6.5, burstScatterMult: 6, shotsToMaxScatter: 4, projectileSpeed: 60, maxRange: 24, magazineRounds: 300, wieldedScatterFactor: 1 },
  'checkerboard-pulse-mk2': { label: 'M41A pulse rifle Mk2', damage: 40, damageVariancePct: 2, ammoAccuracy: 20, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 16, accuracyMult: 1.3, accuracyFalloff: 10, shotTicks: 5, damageRange: 7, damageFalloff: 4, scatter: 3, autoMaxScatter: 6.5, burstScatterMult: 1, shotsToMaxScatter: 4, projectileSpeed: 60, maxRange: 24, magazineRounds: 40, damageMult: 1.1, wieldedScatterFactor: 1 },
};

const movementTicks = {
  'east-rifleman': 4, 'east-leader': 4, 'east-corpsman': 4, 'east-engineer': 4,
  'east-flamer': 4, 'east-commando': 4,
  zombie: 8, 'old-one': 6, skitter: 3, behemoth: 9, venator: 5, archon: 5,
  facehugger: 3, larva: 2, drone: 4, queen: 4, 'royal-guard': 4,
};
const humanMovementTicks = { crawling: 24, standing: 10, banzai: 4 };
const trenchCover = {
  'dug-trench': { standing: 50, prone: 90 },
  'sandbagged-trench': { standing: 65, prone: 100 },
  'concrete-trench': { standing: 75, prone: 100 },
};
const edgeCover = {
  'sandbag-barricade': { standing: 90, prone: 100 },
  'concrete-barricade': { standing: 95, prone: 100 },
};
const wireSlowdown = {
  'barbed-wire': { run: 1000, standing: 1000, crawling: 2000 },
  'razor-wire': { run: 1000, standing: 1000, crawling: 500 },
};
const barricadeClimbTicks = 40;
const trenchClimbTicks = 40;
const instantClimbers = new Set(['facehugger', 'larva', 'skitter']);
const fastClimbers = new Set(['drone', 'royal-guard', 'venator', 'archon']);

function profileForTarget(unit) {
  const stats = unit?.stats || [];
  const hpLine = stats.find((line) => /\b\d+(?:\.\d+)?\s*HP\b/.test(line));
  // Humanoids die at the game's 200-point damage line; the 100-point baseline
  // often quoted for a human is the starting health reserve, not lethal damage.
  const humanoidRifleman = unit?.id === 'east-rifleman';
  const hp = humanoidRifleman ? 200 : hpLine ? Number(hpLine.match(/\d+(?:\.\d+)?/)[0]) : 100;
  const damageLine = stats.find((line) => /takes\s+\d+%\s+of\s+normal\s+damage/i.test(line));
  // East riflemen wear UPP armor. The game uses the strongest covering piece
  // for a hit zone (15%), rather than adding the helmet, uniform, and vest.
  const takenMultiplier = humanoidRifleman ? 0.85 : damageLine ? Number(damageLine.match(/\d+/)[0]) / 100 : 1;
  return { hp, takenMultiplier };
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function median(values) {
  const middle = Math.floor(values.length / 2);
  const sorted = [...values].sort((a, b) => a - b);
  return values.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

function segmentTileEntry(x1, y1, x2, y2, col, row) {
  let near = 0;
  let far = 1;
  for (const [origin, delta, min, max] of [
    [x1, x2 - x1, col, col + 1],
    [y1, y2 - y1, row, row + 1],
  ]) {
    if (Math.abs(delta) < 1e-9) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const first = (min - origin) / delta;
    const second = (max - origin) / delta;
    near = Math.max(near, Math.min(first, second));
    far = Math.min(far, Math.max(first, second));
    if (near > far) return null;
  }
  return near >= 0 && near <= 1 ? near : null;
}

function proximityWeight(distance) {
  if (distance <= 0.25) return 1;
  if (distance >= 0.65) return 0;
  return (0.65 - distance) / 0.4;
}

function routeTiles(from, to, columns) {
  const tiles = [{ col: from % columns, row: Math.floor(from / columns) }];
  const goalCol = to % columns, goalRow = Math.floor(to / columns);
  let { col, row } = tiles[0];
  while (col !== goalCol) { col += Math.sign(goalCol - col); tiles.push({ col, row }); }
  while (row !== goalRow) { row += Math.sign(goalRow - row); tiles.push({ col, row }); }
  return tiles;
}

function keyForTile({ col, row }) { return `${col}:${row}`; }
function tileState(terrain, tile) { return terrain?.[keyForTile(tile)] || {}; }
function tileGround(terrain, tile) { return tileState(terrain, tile).ground || ''; }
function climbDelayFor(unit, ticks) {
  if (instantClimbers.has(unit?.id)) return 0;
  if (fastClimbers.has(unit?.id)) return Math.floor(ticks / 2);
  return ticks;
}
function barrierOnCrossing(terrain, from, to) {
  const dc = to.col - from.col;
  if (dc === 0) return 0;
  const fromSides = tileState(terrain, from).obstacle;
  const toSides = tileState(terrain, to).obstacle;
  const crossedSide = dc > 0 ? 'east' : 'west';
  const oppositeSide = dc > 0 ? 'west' : 'east';
  const isBarricade = (entry) => entry && ['sandbag-barricade', 'metal-barricade', 'wooden-barricade', 'concrete-barricade'].includes(entry.type);
  return Number(isBarricade(fromSides) && fromSides.sides.includes(crossedSide))
    + Number(isBarricade(toSides) && toSides.sides.includes(oppositeSide));
}
function routeStepDurations(unit, tiles, terrain = {}, mode = 'default') {
  const base = mode === 'default' ? (movementTicks[unit?.id] ?? 4) : (humanMovementTicks[mode] ?? 4);
  return tiles.slice(1).map((tile, index) => {
    const from = tiles[index];
    let ticks = base;
    const obstacle = tileState(terrain, from).obstacle;
    const hazard = wireSlowdown[obstacle?.type]?.[mode === 'default' ? 'run' : mode] || 0;
    if (hazard) ticks = Math.floor((ticks * (1000 + hazard) + 500) / 1000);
    if (Boolean(tileGround(terrain, from)) !== Boolean(tileGround(terrain, tile))) ticks += climbDelayFor(unit, trenchClimbTicks);
    ticks += barrierOnCrossing(terrain, from, tile) * climbDelayFor(unit, barricadeClimbTicks);
    return ticks;
  });
}
function routeTimeline(unit, from, to, columns, terrain, mode) {
  const tiles = routeTiles(from, to, columns);
  const durations = routeStepDurations(unit, tiles, terrain, mode);
  const baseTicks = (mode === 'default' ? (movementTicks[unit?.id] ?? 4) : (humanMovementTicks[mode] ?? 4)) * (tiles.length - 1);
  let ticks = 0;
  const arrivals = durations.map((duration) => (ticks += duration));
  return { tiles, durations, arrivals, ticks, terrainDelayTicks: ticks - baseTicks };
}

export function estimatePathTicks(unit, from, to, columns, terrain = {}, mode = 'default') {
  const distance = Math.abs((from % columns) - (to % columns))
    + Math.abs(Math.floor(from / columns) - Math.floor(to / columns));
  const route = routeTimeline(unit, from, to, columns, terrain, mode);
  return { distance, ticks: route.ticks, terrainDelayTicks: route.terrainDelayTicks };
}

export function positionAtTick(unit, from, to, columns, tick, terrain = {}, mode = 'default') {
  const { tiles, arrivals } = routeTimeline(unit, from, to, columns, terrain, mode);
  let index = 0;
  while (index < arrivals.length && tick >= arrivals[index]) index += 1;
  return tiles[index];
}

export function estimateCombatTicks(friendly, enemy, scenario, seed = 7331, samples = 500) {
  const weapon = weaponProfiles[friendly?.id];
  if (!weapon || !enemy) return null;
  const target = profileForTarget(enemy);
  const outcomes = [];
  const rounds = [];
  const deathLocations = new Map();
  const coverReductions = [];
  const rng = seededRandom(seed);
  const damageTaken = target.takenMultiplier;
  const { shooterCol, shooterRow, sourceCol, sourceRow, goalCol, goalRow } = scenario;
  const hasGoal = Number.isFinite(goalCol) && Number.isFinite(goalRow);
  const stationaryDistance = Math.abs(sourceCol - shooterCol);
  const denseEmplacement = ['checkerboard-m2', 'checkerboard-m60'].includes(friendly?.id);
  const routeBlockedByEmplacement = denseEmplacement && hasGoal
    && sourceRow === shooterRow && goalRow === shooterRow
    && (sourceCol - shooterCol) * (goalCol - shooterCol) <= 0;
  if (!hasGoal && (sourceRow !== shooterRow || sourceCol < shooterCol || stationaryDistance > weapon.maxRange)) {
    return {
      rounds: null, ticks: null, range90: null, samples, weapon: weapon.label,
      targetDamageThreshold: target.hp, routeBlockedByEmplacement,
      killedFirstPercent: 0, reachedGoalFirstPercent: null,
      unresolvedPercent: 100, noLineOfFire: true,
    };
  }
  let reachedGoalFirst = 0;
  let unresolved = 0;
  const movementMode = scenario.movementMode || 'default';
  const route = hasGoal ? routeTimeline(enemy, sourceRow * scenario.columns + sourceCol, goalRow * scenario.columns + goalCol, scenario.columns, scenario.terrain, movementMode) : null;

  for (let sample = 0; sample < samples; sample++) {
    let health = target.hp;
    let tick = 0;
    let fired = 0;
    let targetCol = sourceCol, targetRow = sourceRow;
    let stoppedAtEmplacement = false;
    const projectiles = [];
    let killed = false;
    let escaped = false;
    const tickLimit = hasGoal ? (route.ticks + 400) : 12000;
    let nextMoveTick = route?.arrivals[0] ?? Number.POSITIVE_INFINITY;
    let routeTileIndex = 0;

    while (tick < tickLimit && !killed && !escaped) {
      tick += 1;

      if (hasGoal && !stoppedAtEmplacement && tick >= nextMoveTick && (targetCol !== goalCol || targetRow !== goalRow)) {
        if (targetCol !== goalCol) {
          const nextCol = targetCol + Math.sign(goalCol - targetCol);
          if (denseEmplacement && targetRow === shooterRow && nextCol === shooterCol) stoppedAtEmplacement = true;
          else targetCol = nextCol;
        } else targetRow += Math.sign(goalRow - targetRow);
        routeTileIndex += 1;
        nextMoveTick = route.arrivals[routeTileIndex] ?? Number.POSITIVE_INFINITY;
      }

      for (let index = projectiles.length - 1; index >= 0; index--) {
        const projectile = projectiles[index];
        const nextDistance = projectile.distance + weapon.projectileSpeed / GAME_TICKS_PER_SECOND;
        const nextX = shooterCol + 0.5 + Math.cos(projectile.angle) * nextDistance;
        const nextY = shooterRow + 0.5 + Math.sin(projectile.angle) * nextDistance;
        const hitAt = segmentTileEntry(projectile.x, projectile.y, nextX, nextY, targetCol, targetRow);
        if (hitAt != null) {
          projectiles.splice(index, 1);
          const contactDistance = projectile.distance + (nextDistance - projectile.distance) * hitAt;
          const perpendicular = Math.abs((targetRow + 0.5 - (shooterRow + 0.5)) * Math.cos(projectile.angle)
            - (targetCol + 0.5 - (shooterCol + 0.5)) * Math.sin(projectile.angle));
          const proximity = targetCol === projectile.aimCol && targetRow === projectile.aimRow
            ? 1 : proximityWeight(perpendicular);
          const distanceTiles = Math.round(contactDistance);
          const accuracyVariation = (98 - weapon.accuracyVarianceLow
            + rng() * (7 + weapon.accuracyVarianceLow + weapon.accuracyVarianceHigh)) / 100;
          let accuracy = Math.max(5, Math.floor((85 + weapon.ammoAccuracy) * accuracyVariation * weapon.accuracyMult)
            - Math.max(0, distanceTiles - weapon.accurateRange) * weapon.accuracyFalloff);
          const cover = targetCoverPercent(scenario.terrain, shooterCol, shooterRow, targetCol, targetRow, movementMode, distanceTiles);
          coverReductions.push(cover);
          accuracy = Math.max(0, Math.floor(accuracy * (100 - cover) / 100));
          const damageRoll = weapon.damage * (weapon.damageMult || 1)
            * (1 + (rng() * 2 - 1) * weapon.damageVariancePct / 100);
          const rangeLoss = Math.max(0, distanceTiles - weapon.damageRange) * weapon.damageFalloff;
          const damage = Math.max(0, Math.round((damageRoll - rangeLoss) * 10) / 10) * damageTaken;
          if (rng() * 100 <= accuracy * proximity) health -= damage;
          if (health <= 0) {
            killed = true;
            outcomes.push(tick);
            rounds.push(projectile.round);
            const locationKey = `${targetCol}:${targetRow}`;
            deathLocations.set(locationKey, (deathLocations.get(locationKey) || 0) + 1);
            break;
          }
        } else if (nextDistance > weapon.maxRange) {
          projectiles.splice(index, 1);
        } else {
          projectile.x = nextX;
          projectile.y = nextY;
          projectile.distance = nextDistance;
        }
      }
      if (killed) break;
      if (hasGoal && targetCol === goalCol && targetRow === goalRow) {
        escaped = true;
        reachedGoalFirst += 1;
        continue;
      }

      const shotDistance = Math.abs(targetCol - shooterCol);
      if (tick % weapon.shotTicks === 0 && targetRow === shooterRow
        && targetCol >= shooterCol && shotDistance <= weapon.maxRange) {
        fired += 1;
        // GunMath applies the extra factor of two only while unwielded. These
        // guns are braced or wielded, so use the normal scatter multiplier.
        const halfSpread = weapon.scatter + Math.min((fired - 1) / weapon.shotsToMaxScatter, 1)
          * weapon.autoMaxScatter * weapon.burstScatterMult * weapon.wieldedScatterFactor;
        const angle = (rng() * 2 - 1) * halfSpread * Math.PI / 180;
        projectiles.push({
          x: shooterCol + 0.5,
          y: shooterRow + 0.5,
          angle,
          distance: 0,
          aimCol: targetCol,
          aimRow: targetRow,
          round: fired,
        });
      }
    }
    if (!killed && !escaped) unresolved += 1;
  }
  const summary = (values) => values.length ? {
    median: median(values), min: Math.min(...values), max: Math.max(...values),
  } : null;
  const locationCounts = [...deathLocations].map(([key, count]) => {
    const [col, row] = key.split(':').map(Number);
    return { col, row, count, percent: Math.round(count / outcomes.length * 100) };
  });
  const mostLikelyDeath = locationCounts.reduce((best, location) => (
    !best || location.count > best.count ? location : best
  ), null);
  const deathRange = locationCounts.length ? {
    minCol: Math.min(...locationCounts.map(({ col }) => col)),
    maxCol: Math.max(...locationCounts.map(({ col }) => col)),
    minRow: Math.min(...locationCounts.map(({ row }) => row)),
    maxRow: Math.max(...locationCounts.map(({ row }) => row)),
    observedSquares: locationCounts.length,
  } : null;
  return {
    rounds: summary(rounds),
    ticks: summary(outcomes),
    weapon: weapon.label,
    targetDamageThreshold: target.hp,
    routeBlockedByEmplacement,
    damagePerHit: weapon.damage * (weapon.damageMult || 1),
    shotTicks: weapon.shotTicks,
    magazineKills: rounds.length && weapon.magazineRounds ? {
      rounds: weapon.magazineRounds,
      min: Math.floor(weapon.magazineRounds / Math.max(...rounds)),
      max: Math.floor(weapon.magazineRounds / Math.min(...rounds)),
      median: Math.floor(weapon.magazineRounds / median(rounds)),
    } : null,
    coverReduction: coverReductions.length ? {
      min: Math.min(...coverReductions),
      max: Math.max(...coverReductions),
      median: median(coverReductions),
    } : null,
    samples,
    killedTrials: outcomes.length,
    deathLocations: locationCounts,
    mostLikelyDeath,
    deathRange,
    range90: outcomes.length ? [percentile(outcomes, 0.05), percentile(outcomes, 0.95)] : null,
    killedFirstPercent: Math.round(outcomes.length / samples * 100),
    reachedGoalFirstPercent: hasGoal ? Math.round(reachedGoalFirst / samples * 100) : null,
    unresolvedPercent: Math.round(unresolved / samples * 100),
  };
}

function targetCoverPercent(terrain = {}, shooterCol, shooterRow, targetCol, targetRow, movementMode, distance) {
  if (shooterRow !== targetRow || shooterCol === targetCol) return 0;
  const toward = Math.sign(targetCol - shooterCol);
  const targetTile = { col: targetCol, row: targetRow };
  const ground = tileGround(terrain, targetTile);
  let trenchReduction = 0;
  let wallReduction = 0;
  if (trenchCover[ground]) {
    let entryCol = targetCol;
    for (let col = shooterCol + toward; toward > 0 ? col <= targetCol : col >= targetCol; col += toward) {
      if (tileGround(terrain, { col, row: targetRow })) { entryCol = col; break; }
    }
    const flownPastLip = Math.abs(targetCol - entryCol) + 0.5;
    if (flownPastLip > 1) {
      const fraction = Math.min(1, (flownPastLip - 1) / 2);
      const prone = movementMode === 'crawling';
      trenchReduction = Math.floor(trenchCover[ground][prone ? 'prone' : 'standing'] * fraction);
    }
  }
  // These two barricades have game-defined WallCover that protects a person
  // behind the edge for up to three tiles. Wood and metal barricades do not.
  for (let col = shooterCol + toward; toward > 0 ? col <= targetCol : col >= targetCol; col += toward) {
    const edgeTile = { col, row: targetRow };
    const previous = { col: col - toward, row: targetRow };
    const count = barrierOnCrossing(terrain, previous, edgeTile);
    if (!count) continue;
    const barricade = [tileState(terrain, previous).obstacle, tileState(terrain, edgeTile).obstacle]
      .find((entry) => edgeCover[entry?.type]);
    if (!barricade) continue;
    const wall = edgeCover[barricade.type];
    const nearTiles = Math.max(0.5, Math.abs(col - shooterCol) - 0.5);
    const farTiles = Math.max(0.5, Math.abs(targetCol - col) + 0.5);
    const share = nearTiles / (nearTiles + farTiles);
    if (farTiles <= 3 && share >= 0.3) wallReduction = Math.max(wallReduction, Math.floor(wall[movementMode === 'crawling' ? 'prone' : 'standing'] * share));
  }
  return Math.min(100, 100 - (100 - trenchReduction) * (100 - wallReduction) / 100);
}
