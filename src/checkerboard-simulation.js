// Tick-based checkerboard estimates derived from the local game definitions and
// Core.Sim movement, GunMath, and projectile rules. It models a clear,
// same-floor lane and applies known target armor, but follows the selected route
// exactly rather than running the enemy AI. Projectiles travel through the lane
// each tick so moving targets can cross their path before the shot arrives.
export const GAME_TICKS_PER_SECOND = 20;

const weaponProfiles = {
  // The tripod's MountedGun range is 12 tiles. The belt's ammo can travel 24,
  // but that does not extend the emplacement's target range.
  'checkerboard-m2': { label: 'M2 Browning', damage: 80, damageVariancePct: 3, ammoAccuracy: -10, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 14, accuracyMult: 1, accuracyFalloff: 10, shotTicks: 3, damageRange: 7, damageFalloff: 3, scatter: 5, autoMaxScatter: 6.5, burstScatterMult: 4, shotsToMaxScatter: 4, projectileSpeed: 100, maxRange: 12, wieldedScatterFactor: 1 },
  'checkerboard-m60': { label: 'M60D', damage: 40, damageVariancePct: 2, ammoAccuracy: 20, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 16, accuracyMult: 1, accuracyFalloff: 10, shotTicks: 2, damageRange: 7, damageFalloff: 4, scatter: 3, autoMaxScatter: 1, burstScatterMult: 3, shotsToMaxScatter: 4, projectileSpeed: 60, maxRange: 12, wieldedScatterFactor: 1 },
  'checkerboard-heavy-pulse': { label: 'M41AE2 heavy pulse rifle', damage: 40, damageVariancePct: 2, ammoAccuracy: 20, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 16, accuracyMult: 1, accuracyFalloff: 10, shotTicks: 4, damageRange: 7, damageFalloff: 4, scatter: 5, autoMaxScatter: 6.5, burstScatterMult: 6, shotsToMaxScatter: 4, projectileSpeed: 60, maxRange: 24, wieldedScatterFactor: 1 },
  'checkerboard-pulse-mk2': { label: 'M41A pulse rifle Mk2', damage: 40, damageVariancePct: 2, ammoAccuracy: 20, accuracyVarianceLow: 2, accuracyVarianceHigh: 2, accurateRange: 16, accuracyMult: 1.3, accuracyFalloff: 10, shotTicks: 5, damageRange: 7, damageFalloff: 4, scatter: 3, autoMaxScatter: 6.5, burstScatterMult: 1, shotsToMaxScatter: 4, projectileSpeed: 60, maxRange: 24, damageMult: 1.1, wieldedScatterFactor: 1 },
};

const movementTicks = {
  'east-rifleman': 4, 'east-leader': 4, 'east-corpsman': 4, 'east-engineer': 4,
  'east-flamer': 4, 'east-commando': 4,
  zombie: 8, 'old-one': 6, skitter: 3, behemoth: 9, venator: 5, archon: 5,
  facehugger: 3, larva: 2, drone: 4, queen: 4, 'royal-guard': 4,
};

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

export function estimatePathTicks(unit, from, to, columns) {
  const distance = Math.abs((from % columns) - (to % columns))
    + Math.abs(Math.floor(from / columns) - Math.floor(to / columns));
  return { distance, ticks: distance * (movementTicks[unit?.id] ?? 4) };
}

export function positionAtTick(unit, from, to, columns, tick) {
  const sourceCol = from % columns;
  const sourceRow = Math.floor(from / columns);
  const goalCol = to % columns;
  const goalRow = Math.floor(to / columns);
  const horizontalDistance = Math.abs(goalCol - sourceCol);
  const tilesMoved = Math.floor(tick / (movementTicks[unit?.id] ?? 4));
  const horizontalMoved = Math.min(tilesMoved, horizontalDistance);
  const col = sourceCol + Math.sign(goalCol - sourceCol) * horizontalMoved;
  const verticalMoved = Math.min(tilesMoved - horizontalMoved, Math.abs(goalRow - sourceRow));
  const row = sourceRow + Math.sign(goalRow - sourceRow) * verticalMoved;
  return { col, row };
}

export function estimateCombatTicks(friendly, enemy, scenario, seed = 7331, samples = 500) {
  const weapon = weaponProfiles[friendly?.id];
  if (!weapon || !enemy) return null;
  const target = profileForTarget(enemy);
  const outcomes = [];
  const rounds = [];
  const deathLocations = new Map();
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
  let roundsMedian = [];
  const movementDelay = movementTicks[enemy.id] ?? 4;

  for (let sample = 0; sample < samples; sample++) {
    let health = target.hp;
    let tick = 0;
    let fired = 0;
    let targetCol = sourceCol, targetRow = sourceRow;
    let stoppedAtEmplacement = false;
    const projectiles = [];
    let killed = false;
    let escaped = false;
    const goalDistance = hasGoal ? Math.abs(goalCol - sourceCol) + Math.abs(goalRow - sourceRow) : 0;
    const tickLimit = hasGoal ? (goalDistance * movementDelay + 400) : 12000;

    while (tick < tickLimit && !killed && !escaped) {
      tick += 1;

      if (hasGoal && !stoppedAtEmplacement && tick % movementDelay === 0 && (targetCol !== goalCol || targetRow !== goalRow)) {
        if (targetCol !== goalCol) {
          const nextCol = targetCol + Math.sign(goalCol - targetCol);
          if (denseEmplacement && targetRow === shooterRow && nextCol === shooterCol) stoppedAtEmplacement = true;
          else targetCol = nextCol;
        } else targetRow += Math.sign(goalRow - targetRow);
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
          const accuracy = Math.max(5, Math.floor((85 + weapon.ammoAccuracy) * accuracyVariation * weapon.accuracyMult)
            - Math.max(0, distanceTiles - weapon.accurateRange) * weapon.accuracyFalloff);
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
