#!/usr/bin/env node
import { createReadStream, existsSync, renameSync, rmSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { isErtName, isErtUnit } from '../src/replay-identity.mjs';
import { readNetworkAssignment } from './replay-assignment.mjs';
import { getItemCatalog, getLoadoutIndex, getMapIndex, getReplayVehicleSprites, getRoundEndDefinitionIndexes, getTerrainInfo, getTurfDefinitionIndex, getVehicleFootprints } from './game-data.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const captureDir = path.join(root, 'packet-log/captures');
const activeBuildTempDirs = new Set();
const activeBuildBackups = new Map();
function removeActiveBuildTemps() {
  for (const directory of activeBuildTempDirs) {
    try { rmSync(directory, { recursive: true, force: true }); } catch { /* Best-effort shutdown cleanup. */ }
  }
  activeBuildTempDirs.clear();
  for (const [backup, original] of activeBuildBackups) {
    try {
      if (existsSync(backup)) {
        if (existsSync(original)) rmSync(backup, { recursive: true, force: true });
        else renameSync(backup, original);
      }
    } catch { /* Best-effort recovery of the previous replay directory. */ }
  }
  activeBuildBackups.clear();
}
process.on('SIGINT', () => { removeActiveBuildTemps(); process.exit(130); });
process.on('SIGTERM', () => { removeActiveBuildTemps(); process.exit(143); });
if (process.platform === 'win32') process.on('SIGBREAK', () => { removeActiveBuildTemps(); process.exit(130); });
const actorPattern = /^(?:Character\.|Mob\.|Enemy\.|Creature\.|Zombie\.|Xeno\.|Pavn\.|PAVN\.|Anomaly\.)/i;
const enemyPattern = /(?:\.East(?:\.|$)|Zombie|Xeno|Anomaly|Pavn|PAVN|Enemy\.)/i;
const zombiePattern = /Zombie/i;
const removedEmbryoDefinition = /(?:^|\.)Xeno\.Embryo\.Removed(?:\.|$)/i;
const sampleMs = 200;
const eventLifeMs = 10_000;
const smokeMarkLifetimeMs = 70_000;
const unitStaleAfterMs = 60_000;
const unitFadeMs = 10_000;
const trailLifeMs = 10_000;
const frameChunkMs = 10_000;
const eventChunkMs = 30_000;
const characterSnapshotMs = 5_000;
const interpretedMessages = new Set([137, 138, 140, 141, 151, 152, 153, 154, 172, 182, 202, 203, 206, 207, 209, 212, 221, 222, 223, 232, 236, 243]);
const phaseNames = ['Lobby', 'Preparation', 'Wave Assault', 'Extraction', 'End of Round', 'Containment'];
const phaseLabels = ['Lobby', 'Prep starts', 'Prep ends · Assault starts', 'Extraction starts', 'Round ends', 'Containment starts'];
const modeNames = ['Extended', 'Zombie Survival', 'Xeno Survival', 'Anomaly', 'Incursion'];
const modeIds = ['Extended', 'ZombieSurvival', 'XenoSurvival', 'Anomaly', 'Incursion'];

function fail(message) { console.error(message); process.exitCode = 1; }
function parseTime(value) { const time = Date.parse(value); return Number.isFinite(time) ? time : null; }
function friendlyDefinitionName(value) {
  const tail = String(value || 'item').split('.').filter(Boolean).at(-1) || 'item';
  return tail.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function explosiveItemName(definition, itemNames) {
  const normalized = String(definition || '').replace(/\.(?:Armed|Active|Lit)$/i, '');
  const name = itemNames.get(normalized);
  if (!name) return null;
  return /\.Upp(?:\.|$)/i.test(normalized) && /type\s*6/i.test(name) ? `PAVN ${name}` : name;
}
function isExplosiveItem(definition = '') {
  return /(?:Grenade|Explosive|Charge|Landmine|Rocket|FuelCell|FuelTank|AmmoBox)/i.test(definition);
}
function detonationTileMatch(left, right) {
  return left.layer === right.layer && left.x === right.x && left.y === right.y
    && Math.abs(left.t - right.t) <= 1_500;
}
function explosionLabelFromItem(definition, itemNames) {
  const name = explosiveItemName(definition, itemNames);
  return name ? `${name} explosion` : 'Explosion';
}
function entityId(value) { return Number.isSafeInteger(value) ? String(value) : null; }
function spawnedEntityId(index, generation) {
  if (!Number.isSafeInteger(index) || !Number.isSafeInteger(generation)) return null;
  return String(generation === 0 ? index | 0 : generation * 0x100000000 + index);
}
function layerValue(value) { return Number.isInteger(value) && value !== 255 ? value : null; }

function decodeRoundEndLooks(payload) {
  let cursor = 0;
  const need = (length) => {
    if (cursor + length > payload.length) throw new Error('truncated RoundEndLooks packet');
  };
  const u8 = () => { need(1); return payload[cursor++]; };
  const u16 = () => { need(2); const value = payload.readUInt16LE(cursor); cursor += 2; return value; };
  const u32 = () => { need(4); const value = payload.readUInt32LE(cursor); cursor += 4; return value; };
  const color = () => `#${u32().toString(16).padStart(8, '0')}`;
  const count = u8();
  const looks = [];
  for (let row = 0; row < count; row++) {
    const boardId = u16();
    const sourceId = u8();
    if (!boardId || sourceId > 3) throw new Error(`invalid RoundEndLooks row ${row}`);
    const source = ['None', 'Body', 'Extracted', 'Fallen'][sourceId];
    if (sourceId === 0) {
      looks.push({ boardId, source, mobDef: null });
      continue;
    }
    const mobDef = u16();
    const appearance = {
      body: u8(), size: u8(), build: u8(), skin: u8(), hair: u8(), gradient: u8(), facial: u8(),
      underwear: u8(), undershirt: u8(), hairColor: color(), gradientColor: color(), facialColor: color(),
      eyeColor: color(), limbs: u32(),
    };
    const wornMask = u32();
    const worn = [];
    for (let slot = 0; slot < 17; slot++) if (wornMask & (1 << slot)) worn.push({ slot, definitionId: u16() });
    const hostCount = u8();
    if (hostCount > 15) throw new Error(`invalid accessory host count in RoundEndLooks row ${row}`);
    const hosts = Array.from({ length: hostCount }, () => ({ slot: u8(), count: u8() }));
    const accessoryCount = hosts.reduce((total, host) => total + host.count, 0);
    if (accessoryCount > 64) throw new Error(`invalid accessory count in RoundEndLooks row ${row}`);
    const accessories = Array.from({ length: accessoryCount }, u16);
    const garbCount = u8();
    if (garbCount > 12) throw new Error(`invalid garb count in RoundEndLooks row ${row}`);
    const garb = Array.from({ length: garbCount }, () => ({ definitionId: u16(), host: u8() }));
    const wounds = Array.from({ length: 11 }, u8);
    const chestGate = u8();
    const headGate = u8();
    const decay = { husk: u16(), bone: u16() };
    looks.push({ boardId, source, mobDef, appearance, worn, hosts, accessories, garb, wounds, chestGate, headGate, decay });
  }
  if (cursor !== payload.length) throw new Error(`RoundEndLooks has ${payload.length - cursor} trailing bytes`);
  return looks;
}

function projectVehicleActor(actor, vehicles, mapLayers) {
  if (actor?.layer == null || actor.layer < mapLayers || actor.x == null || actor.y == null) return actor;
  const slot = actor.layer - mapLayers;
  const vehicle = vehicles.find((item) => item.key.startsWith(`${slot}:`));
  if (!vehicle) return null;
  // Vehicle interiors are small local maps. Their Y coordinate is sometimes
  // serialized with the signed-map origin (32768) and sometimes already local.
  const localY = actor.y >= 32768 ? actor.y - 32768 : actor.y;
  const x = Math.floor(actor.x), y = Math.floor(localY);
  if (x < 0 || y < 0 || x >= vehicle.width || y >= vehicle.height) return null;
  const world = vehicleTileWorldPosition(vehicle, x, y);
  return { ...actor, x: world.x, y: world.y, layer: vehicle.layer };
}

function vehicleRotation(vehicle) {
  const step = Number.isInteger(vehicle.headingStep) ? ((vehicle.headingStep % 32) + 32) % 32
    : ((Number(vehicle.heading) & 3) * 8);
  const angle = step * Math.PI / 16;
  return { cosine: Math.cos(angle), sine: Math.sin(angle) };
}

function rotateVehicleOffset(vehicle, localX, localY) {
  const { cosine, sine } = vehicleRotation(vehicle);
  return { x: localX * cosine - localY * sine, y: localX * sine + localY * cosine };
}

function vehicleTileWorldPosition(vehicle, tileX, tileY) {
  const localX = tileX + 0.5 - vehicle.width / 2;
  const localY = tileY + 0.5 - vehicle.height / 2;
  const rotated = rotateVehicleOffset(vehicle, localX, localY);
  return { x: Math.floor(vehicle.x + rotated.x), y: Math.floor(vehicle.y + rotated.y) };
}

function vehicleRectangleWorldPolygon(vehicle, localX, localY, width, height) {
  if (![localX, localY, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return [];
  const corners = [
    [localX, localY], [localX + width, localY],
    [localX, localY + height], [localX + width, localY + height],
  ];
  return corners.map(([localX, localY]) => {
    const rotated = rotateVehicleOffset(vehicle, localX, localY);
    return { x: vehicle.x + rotated.x, y: vehicle.y + rotated.y };
  });
}

function vehicleFootprintMarkup(vehicle) {
  const width = Math.max(1, Number(vehicle.width) || 1);
  const height = Math.max(1, Number(vehicle.height) || 1);
  const polygon = (points, fill, opacity, stroke, strokeWidth, dash = '') =>
    `<polygon points="${points.map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ')}" fill="${fill}" fill-opacity="${opacity}" stroke="${stroke}" stroke-width="${strokeWidth}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  const hull = vehicleRectangleWorldPolygon(vehicle, -width / 2, -height / 2, width, height);
  const interiorTiles = (vehicle.interiorTiles || []).map((tile) =>
    vehicleRectangleWorldPolygon(vehicle, tile.x - width / 2, tile.y - height / 2, 1, 1));
  const tailBounds = vehicle.tailStrikeBounds;
  const tailStrike = tailBounds
    ? vehicleRectangleWorldPolygon(vehicle, tailBounds.x, tailBounds.y, tailBounds.width, tailBounds.height) : [];
  const symbol = /M113/i.test(vehicle.definition || '') ? 'M'
    : /AH1G/i.test(vehicle.definition || '') ? 'C'
      : /(?:MH6J|AH6J)/i.test(vehicle.definition || '') ? 'L' : 'H';
  let markup = tailStrike.length ? polygon(tailStrike, '#ffbf47', '.34', '#ffdc83', '.095', '.16 .1') : '';
  if (hull.length) markup += polygon(hull, '#68c9ef', '.68', '#f4f6f2', '.075');
  markup += interiorTiles.map((tile) => polygon(tile, '#656b6d', '.96', '#f4f6f2', '.075')).join('');
  if (interiorTiles.length) {
    const centers = interiorTiles.map((tile) => ({
      x: tile.reduce((sum, point) => sum + point.x, 0) / tile.length,
      y: tile.reduce((sum, point) => sum + point.y, 0) / tile.length,
    }));
    const centerX = centers.reduce((sum, point) => sum + point.x, 0) / centers.length;
    const centerY = centers.reduce((sum, point) => sum + point.y, 0) / centers.length;
    markup += `<text x="${centerX.toFixed(3)}" y="${centerY.toFixed(3)}" fill="#fff" font-family="Arial,sans-serif" font-size=".72" font-weight="800" text-anchor="middle" dominant-baseline="central" stroke="#414748" stroke-width=".035" paint-order="stroke">${symbol}</text>`;
  }
  return markup;
}
function pct(value) { return Math.max(0, Math.min(1, value)); }
function replayGroundColor(mapId, turf) {
  const definition = turf?.def || '';
  if ((mapId === 'BR135' || mapId === 'LV976')
    && /^Turf\.Open\.(?:AutoTurf\.StrataGrass|VineFloor)(?:\.|$)/i.test(definition)) {
    return /\.Layer0Mud/i.test(definition) ? '#596341' : '#4b673a';
  }
  if (/^(?:Turf\.Open\.Space|Turf\.Closed\.Cordon)(?:\.|$)/i.test(definition)) return '#101811';
  if (/^Turf\.Open\..*(?:River|Water)/i.test(definition)) return '#3979bd';
  if (/^Turf\.Open\..*HotLava/i.test(definition)) return '#bc4739';
  if (/\.(?:RampTop|RampBottom|Stairs)(?:\.|$)/i.test(definition)) return '#8c8a70';
  if (/\.(?:Street|Road|Asphalt)(?:\.|$)/i.test(definition)) return '#565a5a';
  if (turf?.digging === 'pickaxe') return '#a38456';
  if (turf?.digging === 'trenchable' || /\.(?:Dirt|Mud|Sand\w*)(?:\.|$)/i.test(definition)) return '#92704c';
  return '#465649';
}
function isReplayFortification(definition = '') {
  return /^(?:Obj\.)?Structure\.(?:Barricade\.(?:Sandbags|Palisade|Metal|Wooden|Plasteel)(?:\.|$)|Bunker(?:LowWall|Passage|Back|Door|Large|Wall)?(?:\.|$)|Pillbox(?:Passage|Wall|Slit|LowWall)?(?:\.|$)|Hedgehog(?:\.|$)|Wire\.(?:Barbed|Razor)(?:\.|$)|M2Browning\.Tripod(?:\.|$)|M60\.(?:Loaded|Empty)(?:\.|$))/i.test(definition);
}
function replayStructureFootprint(definition = '') {
  if (/^Obj\.Structure\.BunkerLarge(?:\.|$)/i.test(definition)) return { width: 5, height: 4 };
  if (/^Obj\.Structure\.Bunker\.(?:Footing|HalfWalls|Walls|Roofed)(?:\.|$)/i.test(definition)
    || /^Obj\.Structure\.Bunker$/i.test(definition)) return { width: 3, height: 4 };
  if (/^Obj\.Structure\.Pillbox\.(?:Footing|HalfWalls|Walls|Roofed|Wreck)(?:\.|$)/i.test(definition)) return { width: 2, height: 2 };
  return { width: 1, height: 1 };
}
function replayStructureGeometry(structure) {
  const footprint = replayStructureFootprint(structure.definition || '');
  const bunkerAnchorAtSouth = /^Obj\.Structure\.(?:Bunker(?:Large|(?:\.(?:Footing|HalfWalls|Walls|Roofed))?)(?:\.|$))/i.test(structure.definition || '');
  return { ...structure, ...footprint,
    y: Number(structure.y) - (bunkerAnchorAtSouth ? Math.max(0, footprint.height - 1) : 0) };
}
function replayLifeState(event = {}, observedHealth = null) {
  const keyframeState = event.life_state;
  if (keyframeState === 'Dead' || keyframeState === 'Unconscious' || keyframeState === 'Critical' || keyframeState === 'Alive') {
    return keyframeState === 'Unconscious' || keyframeState === 'Critical' ? 'Downed' : keyframeState;
  }
  const state = event.life?.state;
  if (state === 'Dead' || event.health_state === 3) return 'Dead';
  if (state === 'Crit' || state === 'Critical' || state === 'Unconscious' || event.health_state === 1 || event.health_state === 2) return 'Downed';
  if (state === 'Alive' || event.health_state === 0) return 'Alive';
  if (observedHealth) {
    const limbDamage = Object.values(observedHealth.limbs || {}).reduce((total, limb) => total
      + Math.max(0, Number(limb.brute) || 0) + Math.max(0, Number(limb.burn) || 0), 0);
    const systemic = observedHealth.systemic || {};
    const otherDamage = Math.max(0, Number(systemic.toxin) || 0) + Math.max(0, Number(systemic.oxygen) || 0);
    if (limbDamage + otherDamage >= 200 || (Number.isFinite(Number(systemic.blood_u)) && Number(systemic.blood_u) <= 122)) return 'Dead';
    if (limbDamage + otherDamage > 150 || (Number(systemic.oxygen) || 0) >= 50) return 'Downed';
  }
  return null;
}
function isBuiltMetalWall(definition = '') {
  return /^Turf\.Closed\.Wall\.Metal(?:\.|$)/i.test(definition);
}
function isHoleTurf(definition = '') {
  return /(?:\.Hole(?:\.|$)|NaturalHole(?:\.|$)|OpenSpace(?:\.|$))/i.test(definition);
}
function terrainIndexAt(terrain, index) {
  return Buffer.isBuffer(terrain) ? terrain.readUInt16LE(index * 2) : Number(terrain?.[index]);
}
function groupMedicalMilestones(milestones) {
  const groups = [];
  for (const milestone of milestones) {
    let group = groups.at(-1);
    if (!group || milestone.at - group.startAt > 180_000) {
      group = { at: milestone.at, startAt: milestone.at, endAt: milestone.at, counts: {} };
      groups.push(group);
    }
    group.endAt = milestone.at;
    group.counts[milestone.kind] = (group.counts[milestone.kind] || 0) + 1;
  }
  return groups.map((group) => {
    const parts = Object.entries(group.counts).map(([kind, count]) => `${kind === 'Downed' ? '↓' : kind === 'Revived' ? '↟' : '†'} ${count > 1 ? `${count}× ` : ''}${kind.toLowerCase()}`);
    return { at: group.at, endAt: group.endAt, category: 'medical', kind: parts.join(' · '), symbol: '✚', counts: group.counts };
  });
}
function priority(kind) {
  if (/Explosion|Detonation|Mortar|Blast|Fire|Flame|Ignite|Cook.?off/i.test(kind)) return 100;
  if (/Gunshot|Shot|Bullet|Projectile|Attack|Melee|Bite|Acid|Spit/i.test(kind)) return 85;
  if (/Health|Blood|Revive|Dead|Fall|Down|Revival|Surgery|DrugAdministered/i.test(kind)) return 70;
  if (/Spawn|Despawn|Enter|Leave|Move|Step|Climb|Throw|Pickup|Drop/i.test(kind)) return 40;
  return 20;
}
function eventMark(event, now, map) {
  const { t, kind, layer, x, y } = event;
  const isSmoke = /SmokeDelta|Smoke/i.test(kind);
  const lifeMs = isSmoke ? smokeMarkLifetimeMs : eventLifeMs;
  if (['Enter', 'NeedsDelta', 'ReagentDelta', 'HealthDelta', 'SnowCleared', 'SootDelta', 'BloodDelta', 'Facing'].includes(kind)) return null;
  const hasVisual = /Explosion|Detonation|Mortar|Blast|Fire|Flame|Ignite|Cook.?off|Gunshot|Shot|Bullet|Projectile|Attack|Melee|Bite|Acid|Spit|Smoke|Surgery|Transfusion|DrugAdministered|Revive|Dead|Down|Spawn|Throw|Pickup|Drop/i.test(kind);
  if (!hasVisual) return null;
  if (kind === 'Move' || event.playerMove || now - t > lifeMs || layer == null || x == null || y == null || x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
  const age = now - t;
  const encodedSmoke = Number(event.smoke) || 0;
  const smokeDensity = encodedSmoke >= 48 ? encodedSmoke - 48 : encodedSmoke;
  const alpha = isSmoke
    ? pct(0.16 + Math.min(11, smokeDensity) / 11 * 0.72)
    : pct(1 - age / lifeMs);
  const color = /Explosion|Detonation|Mortar|Blast|Fire|Flame|Ignite|Cook.?off/i.test(kind) ? '#ff765e'
    : /Gunshot|Shot|Bullet|Projectile|Attack|Melee|Bite|Acid|Spit/i.test(kind) ? '#ffd166'
      : /Health|Blood|Revive|Dead|Fall|Down|Revival|Surgery|DrugAdministered/i.test(kind) ? '#f07ac3' : '#72d8f1';
  const icon = /SmokeDelta|Smoke/i.test(kind)
    ? 'M.25 .8c-.11-.1-.16-.21-.16-.34 0-.16.1-.29.22-.42.1-.12.17-.23.15-.37.15.11.21.23.18.38-.02.11-.08.19-.14.26.18-.07.31-.19.36-.36.06-.2-.03-.38-.16-.53.22.12.34.3.34.52 0 .17-.08.31-.2.43.22-.07.4-.22.46-.44.1-.36-.13-.59-.31-.8.4.15.64.43.64.8 0 .49-.43.87-.94.87z'
    : /Explosion|Detonation|Mortar|Blast/i.test(kind)
    ? 'M.44 .02h.12l.03.27.18-.19.08.08-.19.18.27.03v.12l-.27.03.19.18-.08.08-.18-.19-.03.27h-.12l-.03-.27-.18.19-.08-.08.19-.18-.27-.03v-.12l.27-.03-.19-.18.08-.08.18.19z'
    : /Fire|Flame|Ignite|Cook.?off/i.test(kind)
      ? 'M.55 .03C.66 .22 .84 .32 .87 .51c.05 .26-.12 .43-.28 .46.02-.18-.04-.32-.17-.44.02 .24-.1 .39-.25 .44.02-.21-.06-.33-.19-.47C-.01 .77.02 .53.17 .38c.07 .15.14 .2.22 .25-.02-.21.04-.42.16-.6z'
      : /Gunshot|Shot|Bullet|Projectile|Attack|Melee|Bite|Acid|Spit/i.test(kind)
        ? 'M.06 .43h.55l.3 .07-.3 .07H.06zM.16 .31v.12M.28 .31v.12M.4 .31v.12'
        : /Health|Blood|Revive|Dead|Fall|Down|Revival|Surgery|DrugAdministered/i.test(kind)
          ? 'M.4 .08h.2v.32h.32v.2H.6v.32H.4V.6H.08V.4H.4z'
          : /Spawn|Enter/i.test(kind)
            ? 'M.43 .05h.14v.49h.2L.5 .84.23 .54h.2zM.28 .88h.44v.08H.28z'
            : 'M.5 .04l.12 .32.34-.02-.27 .2.1 .34L.5 .67l-.29 .21.1-.34-.27-.2.34.02z';
  return { ...event, alpha, color, icon };
}

function makeSvg(map, floor, marks, trails, vehicles, enemies, friendlies, own, deadMarkers = [], structures = [], armedItems = [], holes = [], terrainMarks = [], removedWalls = [], now = 0) {
  const tags = [];
  const enemyDeathTags = [];
  const fills = new Map();
  const fillColors = { wall: '#ff6b6b', sandbagTrench: '#ffd166', concreteTrench: '#48cae4' };
  const addFill = (kind, x, y) => {
    const cells = fills.get(kind) || new Set();
    cells.add(`${x},${y}`);
    fills.set(kind, cells);
  };
  for (const removed of removedWalls) if (removed.layer === floor) {
    tags.push(`<rect x="${removed.x}" y="${removed.y}" width="1" height="1" fill="${removed.groundColor}" fill-opacity=".9"/>`);
  }
  for (const hole of holes) if (hole.layer === floor) {
    tags.push(`<rect x="${hole.x}" y="${hole.y}" width="1" height="1" fill="#030504" stroke="#788477" stroke-width=".065"/>`);
  }
  for (const terrain of terrainMarks) if (terrain.layer === floor) {
    if (/trench/i.test(terrain.definition)) {
      addFill(/concrete/i.test(terrain.definition) ? 'concreteTrench' : 'sandbagTrench', terrain.x, terrain.y);
    } else if (isBuiltMetalWall(terrain.definition)) addFill('wall', terrain.x, terrain.y);
  }
  const groups = new Map();
  for (const item of marks) {
    if (item.layer !== floor) continue;
    const x = item.x + 0.5, y = item.y + 0.5;
    tags.push(`<path d="${item.icon}" transform="translate(${(x - 0.38).toFixed(2)} ${(y - 0.38).toFixed(2)}) scale(0.76)" fill="${item.color}" opacity="${item.alpha.toFixed(3)}"/>`);
  }
  const largeBunkers = structures.filter((structure) => structure.layer === floor
    && /^Obj\.Structure\.BunkerLarge(?:\.|$)/i.test(structure.definition || ''))
    .map(replayStructureGeometry);
  const completeFortifications = structures.filter((structure) => structure.layer === floor
    && /^(?:Obj\.)?Structure\.(?:Pillbox\.(?:Footing|HalfWalls|Walls|Roofed|Wreck)|Bunker(?:\.|$)|Bunker\.(?:Footing|HalfWalls|Walls|Roofed)|BunkerLarge)(?:\.|$)/i.test(structure.definition || ''))
    .map(replayStructureGeometry);
  const drawnStructures = new Set();
  for (const structure of structures) {
    if (structure.layer !== floor) continue;
    const geometry = replayStructureGeometry(structure);
    const x = geometry.x, y = geometry.y;
    const name = structure.definition || '';
    const isBunkerPart = /^Obj\.Structure\.Bunker(?:Back|Wall|Door|LowWall|Passage)(?:\.|$)/i.test(name);
    const isPillboxPart = /^Obj\.Structure\.Pillbox(?:Wall|Door|LowWall|Passage|Slit)(?:\.|$)/i.test(name);
    const isBunkerAssemblyPart = /^Obj\.Structure\.Bunker(?:\.|$)/i.test(name);
    if ((isBunkerPart && largeBunkers.some((bunker) => x >= bunker.x && y >= bunker.y
      && x < bunker.x + bunker.width && y < bunker.y + bunker.height))
      || ((isPillboxPart || isBunkerAssemblyPart) && completeFortifications.some((fortification) => fortification.entity !== structure.entity
        && x >= fortification.x && y >= fortification.y && x < fortification.x + fortification.width
        && y < fortification.y + fortification.height))) continue;
    const structureKey = `${x}:${y}:${name}:${structure.facing ?? ''}:${structure.visualDirection ?? ''}`;
    if (drawnStructures.has(structureKey)) continue;
    drawnStructures.add(structureKey);
    if (/wire/i.test(name)) {
      const color = /razor/i.test(name) ? '#42d7e9' : '#ed7373';
      tags.push(`<path d="M${x + .1},${y + .76} l.2,-.52 .2,.52 .2,-.52 .2,.52" fill="none" stroke="${color}" stroke-width=".1"/>`);
    } else if (/trench/i.test(name)) {
      addFill(/concrete/i.test(name) ? 'concreteTrench' : 'sandbagTrench', x, y);
    } else {
      const color = /sandbag/i.test(name) ? '#ff6b6b' : /concrete|palisade/i.test(name) ? '#48cae4'
        : /wood/i.test(name) ? '#ffd166' : /metal|plasteel/i.test(name) ? '#c77dff' : '#cbd5c8';
      if (/M2Browning\.Tripod|M60\.(?:Loaded|Empty)/i.test(name)) {
        // visual_direction uses FrameDirection (South, North, East, West); facing uses North, East, South, West.
        const frameAngles = [Math.PI / 2, -Math.PI / 2, 0, Math.PI];
        const facingAngles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
        const angle = Number.isFinite(structure.visualDirection)
          ? frameAngles[((structure.visualDirection % 4) + 4) % 4]
          : facingAngles[((Number.isFinite(structure.facing) ? structure.facing : 0) % 4 + 4) % 4];
        const centerX = x + .5, centerY = y + .52;
        const endX = centerX + Math.cos(angle) * .47, endY = centerY + Math.sin(angle) * .47;
        tags.push(`<g stroke-linecap="round"><path d="M${centerX},${centerY + .05} L${centerX - .25},${y + .91} M${centerX},${centerY + .05} L${centerX + .25},${y + .91} M${centerX - .25},${y + .91} L${centerX + .25},${y + .91}" fill="none" stroke="#111812" stroke-width=".18"/><path d="M${centerX},${centerY} L${endX},${endY}" fill="none" stroke="#111812" stroke-width=".2"/><path d="M${centerX},${centerY} L${endX},${endY}" fill="none" stroke="#f1d26a" stroke-width=".1"/><circle cx="${centerX}" cy="${centerY}" r=".12" fill="#d7d7cf" stroke="#111812" stroke-width=".07"/></g>`);
      } else if (/hedgehog|tank.?trap/i.test(name)) {
        tags.push(`<path d="M${x + .2},${y + .2} L${x + .8},${y + .8} M${x + .8},${y + .2} L${x + .2},${y + .8}" stroke="${color}" stroke-width=".13" stroke-linecap="round"/>`);
      } else if (/pillbox|bunker/i.test(name)) {
        const footprint = replayStructureFootprint(name);
        if (footprint.width > 1 || footprint.height > 1) {
          const right = x + footprint.width, bottom = y + footprint.height;
          const roofed = /Roofed/i.test(name);
          const isPillbox = /pillbox/i.test(name);
          let facing = Number.isFinite(structure.visualDirection)
            ? ['south', 'north', 'east', 'west'][((structure.visualDirection % 4) + 4) % 4]
            : ['north', 'east', 'south', 'west'][((Number.isFinite(structure.facing) ? structure.facing : 0) % 4 + 4) % 4];
          const suffixFacing = name.match(/\.(North|East|South|West)$/i)?.[1]?.toLowerCase();
          if (suffixFacing) facing = suffixFacing;
          const cx = x + footprint.width / 2, cy = y + footprint.height / 2;
          const facingDelta = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }[facing];
          const orientationMark = isPillbox
            ? `<path d="M${cx},${cy} L${cx + facingDelta[0] * .62},${cy + facingDelta[1] * .62} M${cx + facingDelta[0] * .62},${cy + facingDelta[1] * .62} l${facing === 'east' ? '-.18,-.12 .18,.12 -.18,.12' : facing === 'west' ? '.18,-.12 -.18,.12 .18,.12' : facing === 'north' ? '-.12,.18 .12,-.18 .12,.18' : '-.12,-.18 .12,.18 .12,-.18'}" fill="none" stroke="#f4f0d7" stroke-width=".12" stroke-linecap="round" stroke-linejoin="round"/>`
            : `<path d="M${x + footprint.width * .25},${y + footprint.height * .52} H${x + footprint.width * .75} M${cx},${y + footprint.height * .28} V${y + footprint.height * .76}" fill="none" stroke="${color}" stroke-width=".12"/>`;
          tags.push(`<rect x="${x + .05}" y="${y + .05}" width="${footprint.width - .1}" height="${footprint.height - .1}" rx=".1" fill="#172019" fill-opacity="${roofed ? '.72' : '.48'}" stroke="#101510" stroke-width=".2"/><path d="M${x + .12},${y + .12} H${right - .12} V${bottom - .12} H${x + .12} Z M${x + .28},${y + .28} H${right - .28} V${bottom - .28} H${x + .28} Z" fill="none" stroke="${color}" stroke-width=".1"/>${orientationMark}`);
        } else tags.push(`<path d="M${x + .22},${y + .72} V${y + .38} L${x + .5},${y + .2} L${x + .78},${y + .38} V${y + .72} Z M${x + .34},${y + .48} H${x + .66}" fill="none" stroke="${color}" stroke-width=".12"/>`);
      } else if (/sandbag|concrete|palisade|wood|metal|plasteel/i.test(name)) {
        const facingEdges = ['north', 'east', 'south', 'west'];
        const frameEdges = ['south', 'north', 'east', 'west'];
        const edge = Number.isFinite(structure.visualDirection)
          ? frameEdges[((structure.visualDirection % 4) + 4) % 4]
          : facingEdges[((Number.isFinite(structure.facing) ? structure.facing : 0) % 4 + 4) % 4];
        const thickness = .28, inset = .04;
        const rect = edge === 'north' ? [x + inset, y + inset, 1 - inset * 2, thickness]
          : edge === 'south' ? [x + inset, y + 1 - thickness - inset, 1 - inset * 2, thickness]
            : edge === 'east' ? [x + 1 - thickness - inset, y + inset, thickness, 1 - inset * 2]
              : [x + inset, y + inset, thickness, 1 - inset * 2];
        const [rx, ry, rw, rh] = rect;
        tags.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx=".04" fill="${color}" stroke="#111812" stroke-width=".09"/><path d="${edge === 'north' || edge === 'south' ? `M${rx + .08},${ry + rh * .5} H${rx + rw - .08}` : `M${rx + rw * .5},${ry + .08} V${ry + rh - .08}`}" fill="none" stroke="#f4f0d7" stroke-opacity=".72" stroke-width=".045"/>`);
      }
    }
  }
  for (const [kind, cells] of fills) {
    const color = fillColors[kind];
    const fillPath = [...cells].map((key) => {
      const [x, y] = key.split(',').map(Number);
      return `M${x},${y}h1v1h-1z`;
    }).join('');
    const edgePath = [];
    for (const key of cells) {
      const [x, y] = key.split(',').map(Number);
      if (!cells.has(`${x},${y - 1}`)) edgePath.push(`M${x},${y}h1`);
      if (!cells.has(`${x + 1},${y}`)) edgePath.push(`M${x + 1},${y}v1`);
      if (!cells.has(`${x},${y + 1}`)) edgePath.push(`M${x + 1},${y + 1}h-1`);
      if (!cells.has(`${x - 1},${y}`)) edgePath.push(`M${x},${y + 1}v-1`);
    }
    tags.push(`<path d="${fillPath}" fill="${color}" fill-opacity=".34"/>`);
    tags.push(`<path d="${edgePath.join('')}" fill="none" stroke="${color}" stroke-width=".07" stroke-linejoin="round"/>`);
  }
  for (const item of armedItems) {
    if (item.layer !== floor) continue;
    const pulse = Math.floor(now / 500) % 2 === 0;
    const x = item.x + .5, y = item.y + .5;
    tags.push(`<path d="M${x},${y - .32} L${x + .3},${y} L${x},${y + .32} L${x - .3},${y} Z" fill="#ff725e" stroke="#101510" stroke-width=".08"/>`);
    if (pulse) tags.push(`<rect x="${item.x}" y="${item.y}" width="1" height="1" fill="none" stroke="#ff3c32" stroke-width=".12"/>`);
  }
  for (const trail of trails) {
    if (trail.layer !== floor) continue;
    for (const segment of trail.segments) {
      tags.push(`<path d="M${segment.from.x + 0.5},${segment.from.y + 0.5} L${segment.to.x + 0.5},${segment.to.y + 0.5}" fill="none" stroke="#44ee87" stroke-width="0.12" stroke-linecap="round" stroke-linejoin="round" opacity="${segment.alpha.toFixed(3)}"/>`);
    }
    for (const point of trail.isolated) {
      const x = point.x + 0.5, y = point.y + 0.5;
      tags.push(`<path d="M${x},${y - 0.13} L${x + 0.13},${y} L${x},${y + 0.13} L${x - 0.13},${y} Z" fill="#44ee87" opacity="${point.alpha.toFixed(3)}"/>`);
    }
  }
  for (const vehicle of vehicles) {
    if (vehicle.layer !== floor) continue;
    tags.push(vehicleFootprintMarkup(vehicle));
  }
  const addUnit = (item, color, team = item.team) => {
    if (item.layer !== floor) return;
    const key = `${item.x}:${item.y}`;
    if (!groups.has(key)) groups.set(key, { x: item.x + 0.5, y: item.y + 0.5, states: [], zombies: 0 });
    const group = groups.get(key);
    const state = item.state || 'Alive';
    const player = team === 'friendly' || team === 'own';
    group.states.push({ state, color, alpha: item.alpha ?? 1, player,
      priority: team === 'own' ? 0 : player ? 1 : team === 'enemy' ? 3 : 2,
      greenSprout: Boolean(Number(item.rosterFlags || 0) & 1),
      isErt: isErtUnit({ rosterLoadoutId: item.rosterLoadoutId, rosterName: item.rosterName }) });
    if (state === 'Alive' && zombiePattern.test(item.definition || '')) group.zombies++;
  };
  for (const item of enemies) addUnit(item, '#ff6268', 'enemy');
  for (const item of friendlies) addUnit(item, item.team === 'unknown' ? '#aeb7ac'
    : item.team === 'guard' ? '#c77dff' : '#62aaff');
  if (own?.layer === floor) addUnit(own, '#44ee87', 'own');
  for (const item of deadMarkers) {
    if (item.layer !== floor) continue;
    const key = `${item.x}:${item.y}`;
    if (!groups.has(key)) groups.set(key, { x: item.x + 0.5, y: item.y + 0.5, states: [], zombies: 0 });
    groups.get(key).states.push({ state: 'Dead', color: item.player ? '#62aaff' : '#ff6268', alpha: item.alpha ?? 1,
      playerDeath: Boolean(item.player), enemyDeath: !item.player, priority: item.player ? 1 : 4 });
  }
  for (const group of groups.values()) {
    const { x, y } = group;
    const count = group.states.length;
    if (group.zombies >= 5) tags.push(`<rect x="${(x - .47).toFixed(2)}" y="${(y - .47).toFixed(2)}" width=".94" height=".94" rx=".08" fill="#bd252788" stroke="#ff554d" stroke-width=".09"/><path d="M${(x - .2).toFixed(2)},${(y - .16).toFixed(2)} Q${x.toFixed(2)},${(y - .29).toFixed(2)} ${(x + .2).toFixed(2)},${(y - .16).toFixed(2)} L${(x + .16).toFixed(2)},${(y + .13).toFixed(2)} L${(x - .16).toFixed(2)},${(y + .13).toFixed(2)} Z" fill="#fff1dc" stroke="#320a0a" stroke-width=".07"/>`);
    const states = [...group.states].sort((left, right) => left.priority - right.priority).slice(0, 3);
    const offsets = count === 1 ? [[0, 0]] : count === 2 ? [[-0.18, 0.1], [0.18, -0.1]] : [[0, -0.2], [-0.2, 0.16], [0.2, 0.16]];
    const radius = count === 1 ? 0.46 : 0.36;
    const renderStates = states.map((state, index) => ({ state, index })).sort((left, right) => right.state.priority - left.state.priority);
    renderStates.forEach(({ state, index }) => {
      const [dx, dy] = offsets[index];
      const { state: unitState, color, alpha = 1 } = states[index];
      const cx = x + dx, cy = y + dy;
      const isDowned = unitState === 'Downed';
      const isDead = unitState === 'Dead';
      const markerColor = (isDowned || isDead) && color === '#44ee87' ? '#62aaff' : color;
      if (states[index].playerDeath) return;
      const markerTag = `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${radius}" fill="${markerColor}" fill-opacity="${alpha.toFixed(3)}" stroke="#07100a" stroke-width="0.08" stroke-opacity="${alpha.toFixed(3)}"/>`;
      (states[index].enemyDeath ? enemyDeathTags : tags).push(markerTag);
      if (count === 1 && states[index].greenSprout && color === '#62aaff') {
        tags.push(`<path d="M${cx},${(cy + .25).toFixed(2)} L${cx},${(cy - .25).toFixed(2)} M${cx},${(cy - .08).toFixed(2)} Q${(cx - .25).toFixed(2)},${(cy - .3).toFixed(2)} ${(cx - .29).toFixed(2)},${(cy - .12).toFixed(2)} Q${(cx - .16).toFixed(2)},${(cy + .02).toFixed(2)} ${cx},${(cy - .08).toFixed(2)} M${cx},${(cy - .18).toFixed(2)} Q${(cx + .21).toFixed(2)},${(cy - .4).toFixed(2)} ${(cx + .27).toFixed(2)},${(cy - .22).toFixed(2)} Q${(cx + .15).toFixed(2)},${(cy - .08).toFixed(2)} ${cx},${(cy - .18).toFixed(2)}" fill="#9be78c" stroke="#9be78c" stroke-width=".035"/>`);
      }
      if (states[index].isErt && color === '#62aaff') {
        tags.push(`<path d="M${(cx - radius * .65).toFixed(2)},${(cy + radius * .65).toFixed(2)} L${(cx + radius * .65).toFixed(2)},${(cy - radius * .65).toFixed(2)}" stroke="#c77dff" stroke-width=".11"/>`);
      }
      if (isDowned || isDead) {
        const diagonal = radius * 0.62;
        const paths = [`M${(cx - diagonal).toFixed(2)},${(cy + diagonal).toFixed(2)} L${(cx + diagonal).toFixed(2)},${(cy - diagonal).toFixed(2)}`];
        if (isDead) paths.push(`M${(cx - diagonal).toFixed(2)},${(cy - diagonal).toFixed(2)} L${(cx + diagonal).toFixed(2)},${(cy + diagonal).toFixed(2)}`);
        (states[index].enemyDeath ? enemyDeathTags : tags).push(`<path d="${paths.join(' ')}" stroke="#ffe34d" stroke-width="0.12" stroke-linecap="round"/>`);
      }
    });
  }
  tags.unshift(...enemyDeathTags);
  if (own?.layer === floor) {
    const x = own.x + 0.5, y = own.y + 0.5, radius = 0.49;
    tags.push(`<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${radius}" fill="none" stroke="#44ee87" stroke-width="0.09" opacity="0.8"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${map.width} ${map.height}" width="${map.width}" height="${map.height}">${tags.join('')}</svg>`;
}

function movementTrails(events, now, map) {
  const byEntity = new Map();
  for (const event of events) {
      if (!event.playerMove || now - event.t > trailLifeMs || event.layer == null || event.entity == null
      || event.x == null || event.y == null || event.x < 0 || event.y < 0 || event.x >= map.width || event.y >= map.height) continue;
    if (!byEntity.has(`${event.entity}:${event.layer}`)) byEntity.set(`${event.entity}:${event.layer}`, { entity: event.entity, layer: event.layer, points: [] });
    const points = byEntity.get(`${event.entity}:${event.layer}`).points;
    if (!points.length || points.at(-1).t !== event.t || points.at(-1).x !== event.x || points.at(-1).y !== event.y) points.push(event);
  }
  return [...byEntity.values()].map(({ layer, points }) => {
    points.sort((a, b) => a.t - b.t);
    const segments = [];
    const connected = new Set();
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1], to = points[index];
      if (to.t - from.t > 2000 || (from.x === to.x && from.y === to.y)) continue;
      const age = now - to.t;
      segments.push({ from, to, alpha: pct(0.78 * (1 - age / trailLifeMs)) });
      connected.add(index - 1); connected.add(index);
    }
    const isolated = points.filter((_, index) => !connected.has(index)).map((point) => ({
      x: point.x, y: point.y, alpha: pct(0.78 * (1 - (now - point.t) / trailLifeMs)),
    }));
    return { layer, segments, isolated };
  }).filter((trail) => trail.segments.length || trail.isolated.length);
}

function decodeProblem(row) {
  if (row.kind === 'summary' && ((row.game_fragment_sets_dropped || 0) > 0 || (row.incomplete_game_fragment_sets || []).length)) {
    return 'capture ended with incomplete or dropped game-message fragments';
  }
  if (row.kind === 'decode_error' || row.decode_error || row.message === 'UnknownMessage') return row.message || 'decode error';
  if (row.kind === 'message' && Number.isInteger(Number(row.message_id)) && !interpretedMessages.has(Number(row.message_id))) {
    return `message ${row.message || row.message_id} payload is retained raw but not field-decoded`;
  }
  if (Number.isInteger(row.trailing_bytes) && row.trailing_bytes > 0) return `${row.trailing_bytes} keyframe bytes remain unparsed`;
  for (const chunk of row.chunks || []) {
    if (chunk.event_decode_stopped || chunk.unparsed_event_tail_b64 || chunk.world_state_bytes_unparsed) return 'chunk event bytes were not fully decoded';
    for (const event of chunk.events || []) if (/^Unknown(?:World)?\(/.test(event.event || '')) return event.event;
  }
  return null;
}
function readPayloadU32(row, offset) {
  if (!row.payload_b64) return null;
  const payload = Buffer.from(row.payload_b64, 'base64');
  return payload.length >= offset + 4 ? payload.readUInt32LE(offset) : null;
}
async function detectCaptureMap(input, maps, turfIndex, mapOverride = null) {
  if (mapOverride) return { id: mapOverride, source: 'manual map assignment' };
  let assigned = null, hasStrataGrass = false, hasHybrisaAssets = false;
  let maxChunkX = -1, maxChunkY = -1;
  const lines = readline.createInterface({ input: createReadStream(input, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (row.message === 'MapAssigned' || row.message === 'JoinResponse') {
      const assignment = readNetworkAssignment(row);
      const id = row.map_id || assignment?.mapId
        || Buffer.from(row.payload_b64 || '', 'base64').toString('latin1').match(/\b[A-Z]{2,}\d{2,}\b/)?.[0];
      if (id) assigned = id;
    }
    const turfDefinitions = [
      ...(row.tile_sections?.turf || []).map((tile) => turfIndex.get(Number(tile.definition)) || ''),
      ...(row.chunks || []).flatMap((chunk) => chunk.events || [])
        .filter((event) => event.event === 'TurfDelta')
        .map((event) => event.turf_definition_name || turfIndex.get(Number(event.turf_definition)) || ''),
    ];
    if (turfDefinitions.some((definition) => /^Turf\.Open\.AutoTurf\.StrataGrass(?:\.|$)/i.test(definition))) hasStrataGrass = true;
    for (const chunk of row.chunks || []) {
      maxChunkX = Math.max(maxChunkX, Number(chunk.cx) || 0);
      maxChunkY = Math.max(maxChunkY, Number(chunk.cy) || 0);
    }
    if ((row.entities || []).some((entity) => /\.Hybrisa\./i.test(entity.entity_name || ''))
      || (row.chunks || []).some((chunk) => (chunk.events || []).some((event) => /\.Hybrisa\./i.test(event.entity_name || '')))) hasHybrisaAssets = true;
  }
  if (assigned) return { id: assigned, source: 'captured network assignment' };
  if (hasStrataGrass) {
    const stratalMaps = [...maps.values()].filter((map) => ['BR135', 'LV976'].includes(map.id));
    const fittingMaps = stratalMaps.filter((map) => maxChunkX < Math.ceil(map.width / 16)
      && maxChunkY < Math.ceil(map.height / 16));
    if (fittingMaps.length === 1) return { id: fittingMaps[0].id, source: 'captured StrataGrass terrain and chunk bounds' };
  }
  if (hasHybrisaAssets) return { id: 'LV759', source: 'Hybrisa asset fingerprint' };
  return null;
}

async function writeJsonGz(file, value) {
  const temp = `${file}.tmp`;
  await writeFile(temp, gzipSync(JSON.stringify(value), { level: 6 }));
  await rename(temp, file);
}

async function readCaptureIdentity(input) {
  let latest = null;
  const lines = readline.createInterface({ input: createReadStream(input, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of lines) {
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (row.message !== 'MapAssigned' && row.message !== 'JoinResponse') continue;
    const assignment = readNetworkAssignment(row);
    if (assignment?.roundNumber == null) continue;
    const timestamp = parseTime(row.time) ?? 0;
    if (!latest || timestamp >= latest.timestamp) latest = { mapId: row.map_id || assignment.mapId || null,
      roundNumber: assignment.roundNumber, timestamp };
  }
  return latest;
}

async function buildRound(inputs, maps, itemNames, vehicleProfiles, vehicleSpriteProfiles, loadoutIndex, turfIndex, roundEndDefinitions, mapOverride = null, replayId = null) {
  const sources = [...inputs];
  const info = await Promise.all(sources.map((input) => stat(input)));
  const id = replayId || path.basename(sources[0]).replace(/\.jsonl$/, '');
  const sourceBytes = info.reduce((sum, file) => sum + file.size, 0);
  let lastProgress = -1;
  const reportProgress = (percent, phase = 'Building replay', force = false) => {
    const complete = Math.max(0, Math.min(100, Math.floor(percent)));
    if (!force && complete < lastProgress + 5) return;
    lastProgress = complete;
    console.log(`LOGGER_STATUS: ${phase} · ${id} · ${complete}%`);
  };
  reportProgress(0, 'Preparing replay', true);
  let mapEvidence = null;
  for (const input of sources) {
    mapEvidence = await detectCaptureMap(input, maps, turfIndex, mapOverride);
    if (mapEvidence) break;
  }
  reportProgress(5, 'Building replay', true);
  const outDir = path.join(captureDir, `${id}.replay`);
  const tempDir = `${outDir}.tmp`;
  activeBuildTempDirs.add(tempDir);
  await rm(tempDir, { recursive: true, force: true });
  await mkdir(path.join(tempDir, 'frames'), { recursive: true });
  await mkdir(path.join(tempDir, 'events'), { recursive: true });
  await mkdir(path.join(tempDir, 'items'), { recursive: true });
  await mkdir(path.join(tempDir, 'characters'), { recursive: true });
  let start = null, startSource = null, end = null, mapId = mapEvidence?.id || null, mapSource = mapEvidence?.source || null, modeInfo = null, ownId = null, ended = false, parseErrors = 0;
  let unknownCount = 0;
  const unknownSamples = [];
  const roundEndSummary = { verdict: null, roundSeconds: null, waves: null, manifestTotal: null,
    lookTotal: null, personalStats: null, honors: [], manifest: [], promotions: [], awards: [], lastWords: [], looks: [] };
  const modeEvidence = new Map();
  const recordModeEvidence = (definition = '') => {
    const mode = /Zombie/i.test(definition) ? 1 : /Xeno/i.test(definition) ? 2
      : /Anomaly|Skitter|Behemoth|Venator|Archon/i.test(definition) ? 3
        : /(?:\.East(?:\.|$)|PAVN|Pavn)/i.test(definition) ? 4 : null;
    if (mode != null) modeEvidence.set(mode, (modeEvidence.get(mode) || 0) + 1);
  };
  const actors = new Map();
  const lastKnownPositions = new Map();
  const healthEvidence = new Map();
  const deadMarkers = new Map();
  const structures = new Map();
  const holes = new Map();
  const terrainChanges = new Map();
  const removedWalls = new Map();
  const currentTerrain = new Map();
  const definitions = new Map();
  const definitionNamesByIndex = new Map();
  const vehicles = new Map();
  const vehicleDefinitions = new Map();
  const vehicleDefinitionsBySlot = new Map();
  const aircraftByDefinition = new Map(vehicleProfiles.map((profile) => [profile.def, profile]));
  const vehicleSpritesByDefinition = new Map(vehicleSpriteProfiles.map((profile) => [profile.def, profile]));
  let ownLastPosition = null;
  let ownVehicleKey = null;
  const roster = new Map();
  const rosterStats = new Map();
  const loadoutsByIndex = new Map(loadoutIndex.map((loadout) => [loadout.index, loadout]));
  const loadoutsById = new Map(loadoutIndex.map((loadout) => [loadout.id, loadout]));
  const playerDirectory = new Map();
  const characterState = new Map();
  function recordRosterUpsert(event) {
    const playerId = Number(event.player);
    if (!Number.isSafeInteger(playerId) || playerId <= 0) return;
    const personId = Number.isSafeInteger(event.body_entity) && event.body_entity > 0
      ? String(event.body_entity)
      : [...playerDirectory.values()].find((player) => Number(player.playerId) === playerId)?.entity;
    const previous = (personId ? roster.get(personId) : null) || rosterStats.get(playerId);
    const loadoutValue = Number(event.loadout);
    const loadout = Number.isInteger(loadoutValue) && loadoutValue !== 65535
      ? loadoutsByIndex.get(loadoutValue) || loadoutsById.get(String(event.loadout)) || null
      : null;
    const rankPin = Number.isInteger(Number(event.rank_pin)) && Number(event.rank_pin) !== 65535
      ? Number(event.rank_pin) : previous?.rankPin ?? null;
    const roleHours = Number.isInteger(Number(event.role_hours)) && Number(event.role_hours) !== 65535
      ? Number(event.role_hours) : previous?.roleHours ?? null;
    const person = {
      ...(previous || {}), playerId,
      name: event.name || previous?.name || `Player ${playerId}`,
      loadout: loadout ? loadoutValue : previous?.loadout ?? null,
      loadoutId: loadout?.id || previous?.loadoutId || null,
      className: loadout?.name || previous?.className || null,
      status: event.status ?? previous?.status ?? null,
      flags: event.flags ?? previous?.flags ?? null,
      rankPin,
      roleHours,
    };
    rosterStats.set(playerId, person);
    if (!personId) return;
    roster.set(personId, person);
    playerDirectory.set(personId, { entity: personId, playerId: person.playerId, name: person.name,
      loadout: person.loadout, loadoutId: person.loadoutId, className: person.className,
      status: person.status, flags: person.flags, rankPin: person.rankPin, roleHours: person.roleHours });
    if (!characterState.has(personId)) characterState.set(personId, {});
  }
  const objects = new Map();
  const recentExplosiveDespawns = [];
  const recentDetonations = [];
  const recentOwnItemCallouts = new Map();
  const events = [];
  const phases = [];
  let lastPhase = null;
  const milestones = [];
  const playerActions = [];
  const lastPlayerFire = { at: -Infinity, label: '', action: null };
  let lastOwnInteractAt = -Infinity;
  let ownVitalsState = null;
  const activeWeapon = () => {
    const hand = characterState.get(ownId)?.activeHand;
    const inventory = [...objects.values()].filter((item) => item.holder === ownId);
    return inventory.find((item) => item.slot === hand && /(?:Weapon|Gun|Rifle|Pistol|Flamer|Shotgun|MachineGun)/i.test(item.definition || ''))
      || inventory.find((item) => /(?:Weapon|Gun|Rifle|Pistol|Flamer|Shotgun|MachineGun)/i.test(item.definition || ''))
      || inventory.find((item) => item.slot === hand);
  };
  const recordFireInput = (t) => {
    const weapon = activeWeapon();
    const weaponName = (weapon?.name || weapon?.definition || 'weapon').split('.').at(-1).replaceAll('_', ' ');
    const label = `Shooting ${weaponName}`;
    if (lastPlayerFire.label !== label || t - lastPlayerFire.at > 10_000 || t - lastPlayerFire.at >= 8_000) {
      lastPlayerFire.action = { at: t, endAt: t, kind: 'weapon', label,
        layer: actors.get(ownId)?.layer ?? null, x: actors.get(ownId)?.x ?? null, y: actors.get(ownId)?.y ?? null };
      playerActions.push(lastPlayerFire.action);
    }
    lastPlayerFire.at = t;
    lastPlayerFire.label = label;
  };
  let ownLifeState = null;
  const eventTypes = [];
  const eventTypeIds = new Map();
  const typeId = (name) => {
    if (!eventTypeIds.has(name)) { eventTypeIds.set(name, eventTypes.length); eventTypes.push(name); }
    return eventTypeIds.get(name);
  };
  let frameBatch = [];
  let eventBatch = [];
  let itemBatch = [];
  let characterBatch = [];
  let frameBatchIndex = -1;
  let eventBatchIndex = -1;
  let itemBatchIndex = -1;
  let characterBatchIndex = -1;
  let nextFrame = null;
  let activeMap = null;
  async function ensureActiveMap() {
    if (activeMap || !mapId) return activeMap;
    const header = maps.get(mapId);
    if (!header) return null;
    activeMap = { ...header, ...await getTerrainInfo(mapId) };
    for (let offset = 0; offset + 8 <= activeMap.placements.length; offset += 8) {
      const x = activeMap.placements.readUInt16LE(offset);
      const y = activeMap.placements.readUInt16LE(offset + 2);
      const layer = activeMap.placements.readUInt16LE(offset + 4);
      const paletteIndex = activeMap.placements.readUInt16LE(offset + 6);
      const definition = activeMap.palette[paletteIndex]?.def || '';
      if (isReplayFortification(definition)) {
        structures.set(`map:${layer}:${x}:${y}:${definition}`, { definition, x, y, layer });
      }
    }
    for (let layer = 0; layer < activeMap.layers; layer++) {
      for (let y = 0; y < activeMap.height; y++) for (let x = 0; x < activeMap.width; x++) {
        const index = layer * activeMap.width * activeMap.height + y * activeMap.width + x;
        const definition = activeMap.terrainPalette[terrainIndexAt(activeMap.terrain, index)]?.def || '';
        if (/^Turf\.Open\.Trench(?:\.|$)/i.test(definition)) {
          const key = `${layer}:${x}:${y}`;
          currentTerrain.set(key, definition);
          terrainChanges.set(key, { layer, x, y, definition });
        }
      }
    }
    return activeMap;
  }
  let lastTimestamp = null;
  const dataGaps = [];
  let processedRows = 0;
  let processedInputBytes = 0;
  let totalEvents = 0;
  const updateBuildProgress = (line) => {
    processedInputBytes += Buffer.byteLength(line, 'utf8') + 1;
    reportProgress(5 + Math.min(1, processedInputBytes / Math.max(1, sourceBytes)) * 85);
  };

  async function flushFrames() {
    if (!frameBatch.length) return;
    const index = frameBatchIndex;
    await writeJsonGz(path.join(tempDir, 'frames', `${String(index).padStart(6, '0')}.json.gz`), frameBatch);
    frameBatch = [];
  }
  async function flushEvents() {
    if (!eventBatch.length) return;
    const index = eventBatchIndex;
    await writeJsonGz(path.join(tempDir, 'events', `${String(index).padStart(6, '0')}.json.gz`), eventBatch);
    eventBatch = [];
  }
  async function flushItems() {
    if (!itemBatch.length) return;
    const index = itemBatchIndex;
    await writeJsonGz(path.join(tempDir, 'items', `${String(index).padStart(6, '0')}.json.gz`), itemBatch);
    itemBatch = [];
  }
  async function flushCharacters() {
    if (!characterBatch.length) return;
    const index = characterBatchIndex;
    await writeJsonGz(path.join(tempDir, 'characters', `${String(index).padStart(6, '0')}.json.gz`), characterBatch);
    characterBatch = [];
  }
  function inventoryFor(ownerId, childrenByHolder, depth = 0, ancestors = new Set()) {
    if (depth > 4 || ancestors.has(ownerId)) return [];
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(ownerId);
    return (childrenByHolder.get(ownerId) || []).map(([id, item]) => ({
      id, definition: item.definition || 'Unknown item', name: item.name || null,
      slot: item.slot ?? null, rounds: item.rounds ?? null, count: item.count ?? null,
      reagents: item.reagents || null,
      contents: inventoryFor(id, childrenByHolder, depth + 1, nextAncestors),
    })).sort((left, right) => (left.slot ?? 255) - (right.slot ?? 255));
  }
  async function appendCharacterSnapshot(t, playerList) {
    if (t % characterSnapshotMs !== 0 || !playerList.length) return;
    const chunkIndex = Math.floor(t / eventChunkMs);
    if (characterBatchIndex !== chunkIndex) { await flushCharacters(); characterBatchIndex = chunkIndex; }
    const childrenByHolder = new Map();
    for (const [id, item] of objects) {
      if (!item.holder) continue;
      if (!childrenByHolder.has(item.holder)) childrenByHolder.set(item.holder, []);
      childrenByHolder.get(item.holder).push([id, item]);
    }
    const players = playerList.map((player) => {
      const state = characterState.get(player.entity) || {};
      return {
        entity: player.entity, playerId: player.playerId, name: player.name,
        loadout: player.loadout ?? null, loadoutId: player.loadoutId ?? null, className: player.className ?? null,
        rosterStatus: player.rosterStatus ?? null,
        rosterFlags: player.flags ?? null, rankPin: player.rankPin ?? null,
        rankName: itemNames.get(definitionNamesByIndex.get(Number(player.rankPin)))
          || (definitionNamesByIndex.has(Number(player.rankPin)) ? friendlyDefinitionName(definitionNamesByIndex.get(Number(player.rankPin))) : null),
        roleHours: player.roleHours ?? null,
        position: { floor: player.layer + 1, x: player.x, y: player.y },
        activeHand: state.activeHand ?? null, health: state.health || null,
        compactHealth: state.compactHealth || null, needs: state.needs || null,
        appearance: state.appearance || null, wielded: state.wielded ?? null,
        inventory: inventoryFor(player.entity, childrenByHolder),
      };
    });
    characterBatch.push({ t, players });
  }
  async function appendFrame(t) {
    if (!activeMap) return;
    const frameIndex = Math.floor(t / frameChunkMs);
    if (frameBatchIndex !== frameIndex) { await flushFrames(); frameBatchIndex = frameIndex; }
    const marks = [];
    const trails = movementTrails(events, t, activeMap);
    const best = new Map();
    const latestSmoke = new Map();
    for (const event of events) {
      if (/SmokeDelta|Smoke/i.test(event.kind)) {
        if (event.t <= t) latestSmoke.set(`${event.layer}:${event.x},${event.y}`, event);
        continue;
      }
      const mark = eventMark(event, t, activeMap);
      if (!mark) continue;
      const key = `${mark.layer}:${mark.x},${mark.y}:${mark.t}`;
      const previous = best.get(key);
      if (!previous || priority(mark.kind) > priority(previous.kind) || (priority(mark.kind) === priority(previous.kind) && mark.t > previous.t)) best.set(key, mark);
    }
    for (const event of latestSmoke.values()) {
      if (!(Number(event.smoke) > 0)) continue;
      const mark = eventMark(event, t, activeMap);
      if (mark) best.set(`${mark.layer}:${mark.x},${mark.y}:smoke`, mark);
    }
    marks.push(...best.values());
    const vehicleList = [...vehicles.values()];
    const enemyList = [], friendlyList = [], enemyEntries = [], friendlyEntries = [];
    let own = null;
    for (const [entity, actor] of actors) {
      const age = Math.max(0, t - (actor.lastSeen ?? t));
      if (age >= unitStaleAfterMs + unitFadeMs) continue;
      const projectedActor = projectVehicleActor(actor, vehicleList, activeMap.layers);
      if (!projectedActor || projectedActor.layer == null || projectedActor.layer >= activeMap.layers
        || projectedActor.x == null || projectedActor.y == null || projectedActor.x < 0 || projectedActor.y < 0
        || projectedActor.x >= activeMap.width || projectedActor.y >= activeMap.height) continue;
      projectedActor.alpha = age <= unitStaleAfterMs ? 1 : 1 - (age - unitStaleAfterMs) / unitFadeMs;
      if (entity === ownId) own = projectedActor;
      else if (enemyPattern.test(projectedActor.definition)) { enemyList.push(projectedActor); enemyEntries.push([entity, projectedActor]); }
      else {
        const person = roster.get(entity);
        const team = person ? 'friendly' : /^(?:Character\.Human\.Guard(?:\.|$))/i.test(projectedActor.definition || '') ? 'guard' : 'unknown';
        friendlyList.push({ ...projectedActor, team, rosterName: person?.name || null, rosterFlags: person?.flags ?? null, rosterLoadoutId: person?.loadoutId || null });
        friendlyEntries.push([entity, projectedActor]);
      }
    }
    let projectedOwn = own && own.layer != null && own.layer < activeMap.layers ? own : null;
    if (projectedOwn) {
      ownLastPosition = { layer: projectedOwn.layer, x: projectedOwn.x, y: projectedOwn.y };
      ownVehicleKey = null;
    } else if (ownLifeState !== 'Dead' && ownLastPosition && ownVehicleKey == null) {
      const nearby = vehicleList.map((vehicle) => ({ vehicle, distance: Math.max(Math.abs(vehicle.x - ownLastPosition.x), Math.abs(vehicle.y - ownLastPosition.y)) }))
        .filter(({ vehicle, distance }) => vehicle.layer === ownLastPosition.layer && distance <= 3)
        .sort((left, right) => left.distance - right.distance)[0];
      if (nearby) ownVehicleKey = nearby.vehicle.key;
    }
    if (!projectedOwn && ownLifeState !== 'Dead' && ownVehicleKey != null) {
      const vehicle = vehicles.get(ownVehicleKey);
      if (vehicle) projectedOwn = { layer: vehicle.layer, x: vehicle.x, y: vehicle.y, definition: 'Character.Player' };
      else ownVehicleKey = null;
    }
    const playerList = [];
    for (const [entity, actor] of actors) {
      if (t - (actor.lastSeen ?? t) > unitStaleAfterMs) continue;
      const person = roster.get(entity);
      const projectedActor = projectVehicleActor(actor, vehicleList, activeMap.layers);
      if (!person || !projectedActor || projectedActor.layer == null || projectedActor.layer >= activeMap.layers
        || projectedActor.x == null || projectedActor.y == null || projectedActor.x < 0 || projectedActor.y < 0
        || projectedActor.x >= activeMap.width || projectedActor.y >= activeMap.height) continue;
      playerList.push({ entity, playerId: person.playerId, name: person.name,
        loadout: person.loadout, loadoutId: person.loadoutId, className: person.className,
        rosterStatus: person.status, flags: person.flags,
        rankPin: person.rankPin, rankName: definitionNamesByIndex.has(Number(person.rankPin)) ? friendlyDefinitionName(definitionNamesByIndex.get(Number(person.rankPin))) : null,
        roleHours: person.roleHours, x: projectedActor.x, y: projectedActor.y, layer: projectedActor.layer });
    }
    if (projectedOwn && !playerList.some((player) => player.entity === ownId)) {
      const person = roster.get(ownId) || {};
      playerList.push({ entity: ownId, playerId: person.playerId ?? null, name: person.name || 'You',
        loadout: person.loadout ?? null, loadoutId: person.loadoutId ?? null, className: person.className ?? null,
        rosterStatus: person.status ?? null, flags: person.flags ?? null,
        rankPin: person.rankPin ?? null, rankName: definitionNamesByIndex.has(Number(person.rankPin)) ? friendlyDefinitionName(definitionNamesByIndex.get(Number(person.rankPin))) : null,
        roleHours: person.roleHours ?? null,
        x: projectedOwn.x, y: projectedOwn.y, layer: projectedOwn.layer });
    }
    const playerByEntity = new Map(playerList.map((player) => [player.entity, player]));
    const unitEntries = [...enemyEntries.map(([entity, actor]) => [entity, actor, 'enemy']),
      ...friendlyEntries.map(([entity, actor]) => [entity, actor, String(entity) === String(ownId) ? 'own'
        : roster.has(entity) ? 'friendly'
          : /^(?:Character\.Human\.Guard(?:\.|$))/i.test(actor.definition || '') ? 'guard' : 'unknown'])];
    const units = unitEntries.map(([entity, actor, team]) => {
      const person = playerByEntity.get(String(entity));
      return [entity, actor.x, actor.y, actor.layer, actor.definition, person?.name || null, person?.playerId ?? null, team, actor.state || 'Unknown', person?.flags ?? null, person?.loadoutId || null, actor.alpha ?? 1];
    });
    const floors = {};
    const counts = {};
    const visibleDead = [...deadMarkers.values()].flatMap((marker) => {
      if (marker.player) return [{ ...marker, alpha: 1 }];
      const age = Math.max(0, t - marker.at);
      if (age >= unitStaleAfterMs + unitFadeMs) return [];
      return [{ ...marker, alpha: age <= unitStaleAfterMs ? 1 : 1 - (age - unitStaleAfterMs) / unitFadeMs }];
    });
    for (let layer = 0; layer < activeMap.layers; layer++) {
      const armedItems = [...objects.values()].filter((item) => item.holder == null && item.layer != null && item.x != null
        && /(?:grenade|explosive|c4|armed)/i.test(item.definition || '') && /armed/i.test(item.definition || ''));
      floors[layer] = makeSvg(activeMap, layer, marks, trails, vehicleList, enemyList, friendlyList, projectedOwn,
        visibleDead, [...structures.values()], armedItems, [...holes.values()], [...terrainChanges.values()], [...removedWalls.values()], t);
      counts[layer] = { enemies: enemyList.filter((item) => item.layer === layer).length,
        friendlies: friendlyList.filter((item) => item.layer === layer).length,
        vehicles: vehicleList.filter((item) => item.layer === layer).length };
    }
    frameBatch.push({ t, floors, own: projectedOwn ? { layer: projectedOwn.layer, x: projectedOwn.x, y: projectedOwn.y } : null, ownVitals: ownVitalsState, counts, units,
      deadMarkers: visibleDead.map((marker) => ({ entity: marker.entity ?? null, x: marker.x, y: marker.y, layer: marker.layer,
        player: Boolean(marker.player), alpha: marker.alpha })),
      structures: [...structures.values()].map(replayStructureGeometry),
      terrainTiles: [...terrainChanges.values()], holes: [...holes.values()],
      players: playerList.map(({ entity, x, y, layer }) => [entity, x, y, layer]) });
    await appendCharacterSnapshot(t, playerList);
  }

  async function appendEvent(t, chunk, event, offset, chunkIndex, eventIndex, actorFallback = null) {
    const kind = event.event || 'Unknown event';
    const idValue = entityId(event.entity);
    const priorItem = idValue == null ? null : objects.get(idValue);
    let drugWasAdministered = false;
    const actor = idValue == null ? null : actors.get(idValue) || actorFallback;
    const layer = layerValue(event.layer) ?? layerValue(chunk.layer) ?? actor?.layer ?? null;
    const x = Number.isFinite(event.x) ? event.x : Number.isFinite(event.chunk_tile_x) && Number.isFinite(event.chunk_x) ? event.chunk_x * 16 + event.chunk_tile_x : actor?.x ?? null;
    const y = Number.isFinite(event.y) ? event.y : Number.isFinite(event.chunk_tile_y) && Number.isFinite(event.chunk_y) ? event.chunk_y * 16 + event.chunk_tile_y : actor?.y ?? null;
    if (idValue != null && actor && layer != null && activeMap && layer < activeMap.layers
      && Number.isFinite(x) && Number.isFinite(y)) {
      actor.layer = layer;
      actor.x = x;
      actor.y = y;
      actor.lastSeen = t;
    }
    if (idValue != null && layer != null && x != null && y != null) lastKnownPositions.set(idValue, { layer, x, y, at: t });
    if (idValue === ownId && kind === 'HealthDelta') {
      ownVitalsState = { ...(ownVitalsState || {}), ...(event.limbs ? { limbs: { ...(ownVitalsState?.limbs || {}), ...event.limbs } } : {}),
        ...(event.systemic ? { systemic: event.systemic } : {}), ...(event.organs ? { organs: event.organs } : {}),
        ...(event.life ? { life: event.life } : {}), ...(event.pain_tail ? { pain: event.pain_tail } : {}) };
    }
    const summaryKeys = ['entity_name', 'definition', 'name', 'text', 'rounds', 'count', 'fire_level', 'smoke', 'capacity_u', 'temperature_c', 'impact_kind', 'zone', 'gun_definition', 'ammo_definition', 'explosion_definition', 'life', 'life_state', 'health_state_id', 'health_component_format', 'health_flags', 'shock_level', 'revive_until_tick', 'limb_health', 'systemic', 'organs', 'limbs', 'limb_updates', 'limb_mask', 'health_state', 'pain_tail', 'needs', 'hunger_level', 'hydration_level', 'alcohol_level', 'appearance_colors', 'holder', 'body_entity', 'player', 'loadout', 'status', 'flags', 'rank_pin', 'role_hours', 'slot', 'facing', 'move_ticks', 'phase', 'reason', 'kind', 'surgery_gates'];
    const details = {};
    const definitionKeys = new Set(['entity_name', 'definition', 'gun_definition', 'ammo_definition']);
    for (const key of summaryKeys) if (event[key] != null) {
      const value = event[key];
      details[key] = definitionKeys.has(key) && typeof value === 'string'
        ? itemNames.get(value) || friendlyDefinitionName(value)
        : value;
    }
    if (kind === 'Detonation') details.explosion_name = 'Explosion';
    const itemReference = [event.entity_name, event.entity_definition_name, event.definition]
      .find((value) => typeof value === 'string' && /^Obj\.Item\./.test(value));
    if (itemReference) details.item_reference_id = itemReference;
    const isPlayerMove = kind === 'Move' && actor && !enemyPattern.test(actor.definition)
      && (actor.layer !== layer || actor.x !== x || actor.y !== y);
    const entry = [t, typeId(kind), idValue, layer, x, y, details];
    const batchIndex = Math.floor(t / eventChunkMs);
    if (eventBatchIndex !== batchIndex) { await flushEvents(); eventBatchIndex = batchIndex; }
    eventBatch.push(entry);
    totalEvents++;
    if (kind === 'RosterUpsert') recordRosterUpsert(event);
    // Containment must see the previous holder before we apply this event. If
    // it passes through this generic item update first, a ground-to-player
    // transfer already looks like an inventory-to-inventory move below.
    if (idValue && kind !== 'Containment' && /^(?:Obj\.|Item\.)/.test(event.entity_name || event.entity_definition_name || '')) {
      const item = objects.get(idValue) || {};
      item.definition = event.entity_name || event.entity_definition_name || item.definition;
      if (event.holder != null) item.holder = Number(event.holder) === 0 ? null : entityId(event.holder);
      if (event.slot != null) item.slot = event.slot;
      objects.set(idValue, item);
    }
    if (idValue && kind === 'Containment') {
      const item = objects.get(idValue) || { definition: event.entity_name || definitions.get(idValue) || 'Unknown item' };
      const previousHolder = item.holder;
      item.holder = event.holder == null ? null : entityId(event.holder);
      item.slot = event.slot ?? null;
      objects.set(idValue, item);
      const previousOwnCallout = recentOwnItemCallouts.get(idValue) ?? -Infinity;
      // A world item becoming contained by the local character is the pickup;
      // inventory rearrangements already have a non-null previous holder.
      if (idValue !== ownId && previousHolder === null && item.holder === ownId
        && t - previousOwnCallout >= 2_000) {
        const itemName = itemNames.get(item.definition) || itemNames.get(event.entity_name) || itemNames.get(event.entity_definition_name)
          || (item.name && !/^(?:open|empty|closed|full|loaded|unloaded)$/i.test(item.name) ? item.name : null)
          || friendlyDefinitionName(item.definition || event.entity_name || event.entity_definition_name);
        playerActions.push({ at: t, endAt: t, kind: 'pickup', label: `Picked up ${itemName}`, layer, x, y });
        recentOwnItemCallouts.set(idValue, t);
      }
    } else if (idValue && kind === 'NameDelta') {
      const item = objects.get(idValue) || { definition: event.entity_name || definitions.get(idValue) || 'Unknown item' };
      item.name = event.name;
      objects.set(idValue, item);
    } else if (idValue && ['StackDelta', 'MagazineDelta', 'ReagentDelta'].includes(kind)) {
      const item = objects.get(idValue) || { definition: event.entity_name || definitions.get(idValue) || 'Unknown item' };
      const previousMix = item.reagents || [];
      if (kind === 'StackDelta') item.count = event.count;
      if (kind === 'MagazineDelta') item.rounds = event.rounds;
      if (kind === 'ReagentDelta') item.reagents = event.reagents || null;
      objects.set(idValue, item);
      if (kind === 'ReagentDelta' && (idValue === ownId || roster.has(idValue)) && Array.isArray(event.reagents)) {
        const previous = new Map(previousMix.map((reagent) => [String(reagent.definition), Number(reagent.amount_u) || 0]));
        const added = event.reagents.map((reagent) => ({ ...reagent,
          delta: Math.max(0, (Number(reagent.amount_u) || 0) - (previous.get(String(reagent.definition)) || 0)) }))
          .filter((reagent) => reagent.delta >= 0.1);
        if (idValue !== ownId && added.length) drugWasAdministered = true;
        const recipient = idValue === ownId ? 'self' : roster.get(idValue)?.name || 'teammate';
        if (added.length && (recipient === 'self' || (t - lastOwnInteractAt >= 0 && t - lastOwnInteractAt < 3_000))) {
          const concise = added.slice(0, 2).map((reagent) => {
            const name = String(reagent.name || friendlyDefinitionName(String(reagent.definition))).replace(/\s*\[[^\]]+\]\s*/g, '').trim();
            return `${name} ${reagent.delta.toFixed(1)}U`;
          }).join(' + ');
          playerActions.push({ at: t, endAt: t, kind: recipient === 'self' ? 'consume' : 'administer',
            label: recipient === 'self' ? `${concise} · self` : `${concise} → ${recipient}`, layer, x, y });
        }
      }
    }
    const trackedItem = idValue ? objects.get(idValue) : null;
    if (idValue && trackedItem && (/^(?:Obj\.|Item\.)/.test(trackedItem.definition || '')
      || /^(?:Obj\.|Item\.)/.test(event.entity_name || event.entity_definition_name || ''))
      && ['Spawn', 'Containment', 'DefChange', 'NameDelta', 'Move', 'Throw', 'Parachuting', 'Despawn'].includes(kind)) {
      if (event.holder != null) trackedItem.holder = Number(event.holder) === 0 ? null : entityId(event.holder);
      else if (trackedItem.holder === '0') trackedItem.holder = null;
      if (event.slot != null) trackedItem.slot = event.slot;
      if (event.name != null) trackedItem.name = event.name;
      if (x != null && y != null && layer != null) {
        trackedItem.x = x;
        trackedItem.y = y;
        trackedItem.layer = layer;
      }
      if (kind === 'Throw' && event.to_x != null && event.to_y != null) {
        trackedItem.x = Number(event.to_x);
        trackedItem.y = Number(event.to_y);
        trackedItem.layer = layer ?? trackedItem.layer;
      }
      const batchIndex = Math.floor(t / eventChunkMs);
      if (itemBatchIndex !== batchIndex) { await flushItems(); itemBatchIndex = batchIndex; }
      itemBatch.push({ t, event: kind, entity: idValue, definition: event.entity_name || event.entity_definition_name || trackedItem.definition || null,
        name: event.name ?? trackedItem.name ?? null, holder: trackedItem.holder ?? null, slot: trackedItem.slot ?? null,
        layer, x, y, from_x: event.from_x ?? null, from_y: event.from_y ?? null, to_x: event.to_x ?? null, to_y: event.to_y ?? null });
    }
    if (idValue && kind === 'Despawn') {
      const item = objects.get(idValue);
      const definition = event.entity_name || event.entity_definition_name || item?.definition || '';
      while (recentDetonations.length && t - recentDetonations[0].t > 1_500) recentDetonations.shift();
      if (item && isExplosiveItem(definition) && item.layer != null && item.x != null && item.y != null) {
        const despawn = { t, layer: item.layer, x: item.x, y: item.y, definition };
        recentExplosiveDespawns.push(despawn);
        while (recentExplosiveDespawns.length && t - recentExplosiveDespawns[0].t > 1_500) recentExplosiveDespawns.shift();
        for (const detonation of recentDetonations) if (detonationTileMatch(despawn, detonation)) {
          const matches = recentExplosiveDespawns.filter((candidate) => detonationTileMatch(candidate, detonation));
          const names = new Set(matches.map((candidate) => explosiveItemName(candidate.definition, itemNames)).filter(Boolean));
          if (names.size === 1) {
            const label = explosionLabelFromItem(matches[0].definition, itemNames);
            detonation.action.label = label;
            detonation.details.explosion_name = label;
          }
        }
      }
      objects.delete(idValue);
    }
    const priorCharacterState = idValue ? characterState.get(idValue) || {} : {};
    const previousHealth = priorCharacterState.health || {};
    const previousCompactHealth = priorCharacterState.compactHealth || {};
    const previousSurgeryGates = { ...(priorCharacterState.surgeryGates || {}) };
    if (idValue && roster.has(idValue)) {
      const state = characterState.get(idValue) || {};
      if (kind === 'ActiveHand') state.activeHand = event.slot;
      else if (kind === 'HealthDelta') state.health = { ...(state.health || {}), ...(event.limbs ? { limbs: { ...(state.health?.limbs || {}), ...event.limbs } } : {}),
        ...(event.systemic ? { systemic: event.systemic } : {}), ...(event.organs ? { organs: event.organs } : {}),
        ...(event.life ? { life: event.life } : {}), ...(event.pain_tail ? { pain: event.pain_tail } : {}) };
      else if (kind === 'CompactHealthDelta') state.compactHealth = { state: event.health_state, shockLevel: event.shock_level,
        resting: event.resting, sleeping: event.sleeping, burst: event.burst, limbUpdates: event.limb_updates || {} };
      else if (kind === 'NeedsDelta') state.needs = { hunger: event.hunger_level, hydration: event.hydration_level, alcohol: event.alcohol_level, flags: event.flags };
      else if (kind === 'Appearance') state.appearance = { colors: event.appearance_colors || null, limbs: event.limbs || null };
      else if (kind === 'Wield') state.wielded = event.wielded ?? event.slot ?? null;
      else if (kind === 'SurgeryDelta') state.surgeryGates = { ...(state.surgeryGates || {}), ...(event.surgery_gates || {}) };
      characterState.set(idValue, state);
    }
    if (kind === 'SurgeryDelta' && idValue !== ownId && roster.has(idValue)
      && Object.keys(event.surgery_gates || {}).length && t - lastOwnInteractAt >= 0 && t - lastOwnInteractAt < 3_000) {
      const zones = ['chest', 'head', 'groin', 'left arm', 'right arm', 'left hand', 'right hand', 'left leg', 'right leg', 'left foot', 'right foot'];
      const changed = Object.keys(event.surgery_gates).find((zone) => String(previousSurgeryGates[zone] ?? 0) !== String(event.surgery_gates[zone]));
      const held = [...objects.values()].find((item) => item.holder === ownId && item.slot === characterState.get(ownId)?.activeHand);
      if (changed != null) playerActions.push({ at: t, endAt: t, kind: 'administer',
        label: `${held?.name || friendlyDefinitionName(held?.definition || 'Surgery')} ${zones[Number(changed)] || 'patient'} · ${roster.get(idValue)?.name || 'patient'}`,
        layer, x, y });
    }
    if (layer != null && x != null && y != null) events.push({ t, kind: drugWasAdministered ? 'DrugAdministered' : kind, layer, x, y, entity: idValue,
      ...(kind === 'SmokeDelta' ? { smoke: event.smoke } : {}), playerMove: isPlayerMove });
    if (kind === 'Detonation' && layer != null && x != null && y != null) {
      const detonation = { t, layer, x, y };
      while (recentExplosiveDespawns.length && t - recentExplosiveDespawns[0].t > 1_500) recentExplosiveDespawns.shift();
      while (recentDetonations.length && t - recentDetonations[0].t > 1_500) recentDetonations.shift();
      const matches = recentExplosiveDespawns.filter((item) => detonationTileMatch(item, detonation));
      const names = new Set(matches.map((item) => explosiveItemName(item.definition, itemNames)).filter(Boolean));
      const detailsLabel = names.size === 1 ? explosionLabelFromItem(matches[0].definition, itemNames) : 'Explosion';
      details.explosion_name = detailsLabel;
      const action = { at: t, endAt: t, kind: 'explosion', label: detailsLabel, layer, x, y };
      playerActions.push(action);
      if (detailsLabel === 'Explosion') recentDetonations.push({ ...detonation, action, details });
    }
    if (kind === 'RoundPhase' && (!end || t <= end - start) && event.phase !== lastPhase) {
      phases.push({ at: t, phase: event.phase, name: phaseNames[event.phase] || `Phase ${event.phase}`,
        label: phaseLabels[event.phase] || `Phase ${event.phase}`, deadlineTick: event.phase_deadline_tick, markerTile: event.marker_tile });
      lastPhase = event.phase;
    }
    if (['HealthDelta', 'CompactHealthDelta'].includes(kind) && idValue === ownId && (!end || t <= end - start)) {
      const state = event.life?.state || ({ 0: 'Alive', 1: 'Unconscious', 2: 'Critical', 3: 'Dead' })[event.health_state] || null;
      const wasDown = ownLifeState === 'Unconscious' || ownLifeState === 'Critical';
      const isDown = state === 'Unconscious' || state === 'Critical';
      if (isDown && !wasDown) milestones.push({ at: t, kind: 'Downed', source: kind });
      else if (state === 'Alive' && wasDown) milestones.push({ at: t, kind: 'Revived', source: kind });
      else if (state === 'Dead' && ownLifeState !== 'Dead') milestones.push({ at: t, kind: 'Dead', source: kind });
      ownLifeState = state;
      const priorLifeState = previousHealth.life?.state
        || ({ 0: 'Alive', 1: 'Unconscious', 2: 'Critical', 3: 'Dead' })[previousCompactHealth.state];
      if (state && state !== priorLifeState
        && (state !== 'Alive' || wasDown)) {
        const label = state === 'Dead' ? 'Dead' : state === 'Alive' ? 'Revived' : 'Downed';
        if (state === 'Dead' || state === 'Alive' || state === 'Unconscious' || state === 'Critical') {
          playerActions.push({ at: t, endAt: t, kind: 'life', label, layer, x, y });
        }
      }
      const previousLimbs = previousHealth.limbs || {};
      for (const [limb, values] of Object.entries(event.limbs || {})) {
        const previous = previousLimbs[limb] || {};
        const label = values.broken && !previous.broken ? `Fracture: ${limb.replaceAll('_', ' ')}`
          : previous.broken && !values.broken ? `Fracture fixed: ${limb.replaceAll('_', ' ')}`
            : values.internal_bleeding && !previous.internal_bleeding ? 'Internal bleeding'
              : previous.internal_bleeding && !values.internal_bleeding ? 'Internal bleeding fixed'
                : (values.brute > (previous.brute || 0) + 5 || values.burn > (previous.burn || 0) + 5) ? 'Major injury'
                  : (values.brute < (previous.brute || 0) - 5 || values.burn < (previous.burn || 0) - 5) ? 'Major injury treated' : null;
        if (label) playerActions.push({ at: t, endAt: t, kind: 'injury', label, layer, x, y });
      }
      for (const [organ, damage] of Object.entries(event.organs || {})) {
        const previous = previousHealth.organs?.[organ] || 0;
        if (damage >= previous + 10) playerActions.push({ at: t, endAt: t, kind: 'injury', label: `Organ injury: ${organ}`, layer, x, y });
        else if (damage <= previous - 10) playerActions.push({ at: t, endAt: t, kind: 'injury', label: `Organ injury treated: ${organ}`, layer, x, y });
      }
    } else if (['HealthDelta', 'CompactHealthDelta'].includes(kind) && idValue !== ownId
      && (previousHealth.life?.state || ({ 0: 'Alive', 1: 'Unconscious', 2: 'Critical', 3: 'Dead' })[previousCompactHealth.state]) !== 'Alive'
      && (event.life?.state || ({ 0: 'Alive', 1: 'Unconscious', 2: 'Critical', 3: 'Dead' })[event.health_state]) === 'Alive'
      && t - lastOwnInteractAt >= 0 && t - lastOwnInteractAt < 3_000
      && idValue != null) {
      const patient = actors.get(idValue) || lastKnownPositions.get(idValue);
      const patientLayer = layer ?? patient?.layer;
      const patientX = x ?? patient?.x;
      const patientY = y ?? patient?.y;
      const ownPosition = actors.get(ownId);
      if (ownPosition?.layer === patientLayer && patientX != null && patientY != null
        && Math.max(Math.abs((ownPosition.x ?? Infinity) - patientX), Math.abs((ownPosition.y ?? Infinity) - patientY)) <= 1) {
        const targetName = roster.get(idValue)?.name || 'teammate';
        playerActions.push({ at: t, endAt: t, kind: 'revive-other', label: `Revived ${targetName}`,
          layer: patientLayer, x: patientX, y: patientY });
      }
    }
    if (idValue === ownId && ['GunshotCue', 'GunAudio'].includes(kind)) {
      const weapon = activeWeapon();
      const weaponName = (weapon?.name || weapon?.definition || 'weapon').split('.').at(-1).replaceAll('_', ' ');
      const label = `Shooting ${weaponName}`;
      if (lastPlayerFire.label !== label || t - lastPlayerFire.at > 10_000) {
        lastPlayerFire.action = { at: t, endAt: t, kind: 'weapon', label, layer, x, y };
        playerActions.push(lastPlayerFire.action);
      } else if (t - lastPlayerFire.at >= 8_000) {
        lastPlayerFire.action = { at: t, endAt: t, kind: 'weapon', label, layer, x, y };
        playerActions.push(lastPlayerFire.action);
      }
      lastPlayerFire.at = t;
      lastPlayerFire.label = label;
    }
    if (idValue === ownId && /^(?:Melee|Attack|WeaponUse|Throw)$/.test(kind)) {
      const weapon = activeWeapon();
      const tool = (weapon?.name || weapon?.definition || 'weapon').split('.').at(-1).replaceAll('_', ' ');
      playerActions.push({ at: t, endAt: t, kind: 'weapon', label: `Used ${tool}`, layer, x, y });
    }
    if (idValue && kind === 'MagazineDelta' && Number(event.rounds) > Number(priorItem?.rounds ?? -1)) {
      const magazine = objects.get(idValue);
      let holder = magazine?.holder;
      for (let depth = 0; holder && depth < 5; depth++) {
        if (holder === ownId) {
          playerActions.push({ at: t, endAt: t, kind: 'reload', label: `Reloaded ${magazine?.definition?.split('.').at(-1) || 'weapon'}`, layer, x, y });
          break;
        }
        holder = objects.get(holder)?.holder;
      }
    }
    if (idValue && /(?:Station|Dispenser|Cooker|ATM|Vendor|Sleeper|Heater|ChemCharge)/i.test(kind)) {
      const own = actors.get(ownId);
      if (own && t - lastOwnInteractAt >= 0 && t - lastOwnInteractAt < 3_000 && layer === own.layer
        && x != null && y != null && Math.max(Math.abs(x - own.x), Math.abs(y - own.y)) <= 1) {
        const station = (event.entity_name || definitions.get(idValue) || kind).split('.').at(-1).replaceAll('_', ' ');
        playerActions.push({ at: t, endAt: t, kind: 'station', label: `Used ${station}`, layer, x, y });
      }
    }
  }

  for (let sourceIndex = 0; sourceIndex < sources.length; sourceIndex++) {
    const stream = createReadStream(sources[sourceIndex], { encoding: 'utf8' });
    const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
    let sourceBoundaryPending = sourceIndex > 0;
    for await (const line of lines) {
      if (!line) { updateBuildProgress(line); continue; }
      let row;
      try { row = JSON.parse(line); } catch { parseErrors++; updateBuildProgress(line); continue; }
      processedRows++;
      const timestamp = parseTime(row.time);
      if (timestamp == null) { updateBuildProgress(line); continue; }
      if (sourceIndex > 0 && lastTimestamp != null && timestamp <= lastTimestamp) { updateBuildProgress(line); continue; }
      if (sourceBoundaryPending && lastTimestamp != null && start != null) {
        const from = Math.max(0, lastTimestamp - start);
        const to = Math.max(from, timestamp - start);
        if (to > from) {
          dataGaps.push({ from, to });
          nextFrame = Math.ceil((timestamp - start) / sampleMs) * sampleMs;
          actors.clear(); lastKnownPositions.clear(); healthEvidence.clear(); deadMarkers.clear();
          structures.clear(); holes.clear(); terrainChanges.clear(); removedWalls.clear(); currentTerrain.clear();
          vehicles.clear(); objects.clear(); events.length = 0; ownLastPosition = null; ownVehicleKey = null;
          ownId = null; ownLifeState = null;
        }
        sourceBoundaryPending = false;
      }
      lastTimestamp = timestamp;
      if (start == null && (row.message === 'MapAssigned' || row.message === 'SpawnGrant')) {
        start = timestamp;
        startSource = 'network round-start marker';
      } else if (start == null && ['ChunkDeltas', 'ChunkDeltasReplay', 'ChunkKeyframe', 'ChunkKeyframeLz4', 'VehiclePoses'].includes(row.message)) {
        start = timestamp;
        startSource = 'first captured world update';
      }
      const problem = decodeProblem(row);
      if (problem) { unknownCount++; if (unknownSamples.length < 12) unknownSamples.push({ at: timestamp, message: row.message, problem }); }
      if (row.message === 'MapAssigned' || row.message === 'JoinResponse') {
        const assignment = readNetworkAssignment(row);
        if (assignment?.modeIndex != null) modeInfo = assignment;
        const found = row.map_id || assignment?.mapId
          || Buffer.from(row.payload_b64 || '', 'base64').toString('latin1').match(/\b[A-Z]{2,}\d{2,}\b/)?.[0];
        if (found) { mapId = found; mapSource = 'captured network assignment'; }
      }
      if (!mapId && (row.entities || []).some((entity) => /\.Hybrisa\./i.test(entity.entity_name || ''))) {
        mapId = 'LV759';
        mapSource = 'Hybrisa asset fingerprint';
      }
      if (row.message === 'SpawnGrant') {
        const index = readPayloadU32(row, 1);
        const payload = Buffer.from(row.payload_b64 || '', 'base64');
        const generation = payload.length >= 7 ? payload.readUInt16LE(5) : 0;
        if (index != null) ownId = spawnedEntityId(index, generation);
      }
      if (row.message === 'RoundEndReport' && row.direction === 'server>client') { ended = true; end = timestamp; }
      if (row.direction === 'server>client' && row.payload_b64) {
        const payload = Buffer.from(row.payload_b64, 'base64');
        const id = Number(row.message_id);
        try {
          if (id === 182 && payload.length >= 217) {
            let cursor = 1;
            roundEndSummary.verdict = ['Colony lost', 'Partial extraction', 'Full extraction', 'Anomaly overrun', 'Operatives lost', 'Anomaly contained', 'Anomaly contained without extraction'][payload[cursor++]] || `Verdict ${payload[1]}`;
            roundEndSummary.roundSeconds = payload.readUInt32LE(cursor); cursor += 4;
            roundEndSummary.waves = payload[cursor++];
            const statsStart = cursor;
            // Older reports put the honor count here. Newer reports first insert a
            // four-byte counter, so the count moves forward four bytes. Validate
            // every known layout against packet size and honor definition ids.
            // The current report adds JungleSeconds and a look count after the
            // manifest count; older reports have 52 stats and no look count.
            const layouts = [];
            for (const statsCount of [53, 52]) {
              for (const countPrefixBytes of [0, 4]) {
                const countAt = statsStart + statsCount * 4 + countPrefixBytes;
                if (countAt >= payload.length) continue;
                const count = payload[countAt];
                if (count > 12) continue;
                const recordsAt = countAt + 1;
                const tailAt = recordsAt + count * 8;
                if (tailAt + 2 <= payload.length && tailAt + 2 === payload.length) {
                  layouts.push({ statsCount, count, recordsAt, tailAt, lookBytes: 0 });
                }
                if (tailAt + 4 === payload.length) {
                  layouts.push({ statsCount, count, recordsAt, tailAt, lookBytes: 2 });
                }
              }
            }
            const validLayouts = layouts.filter(({ count, recordsAt }) =>
              Array.from({ length: count }, (_, index) => payload.readUInt16LE(recordsAt + index * 8))
                .every((definitionId) => definitionId < roundEndDefinitions.honors.size));
            const layout = validLayouts.sort((a, b) => b.statsCount - a.statsCount || a.lookBytes - b.lookBytes)[0];
            if (!layout) throw new Error('no supported round-end report layout matched');
            roundEndSummary.personalStats = Array.from({ length: layout.statsCount }, (_, index) => payload.readUInt32LE(statsStart + index * 4));
            cursor = layout.recordsAt;
            const { count } = layout;
            for (let index = 0; index < count && cursor + 8 <= payload.length; index++, cursor += 8) {
              const definitionId = payload.readUInt16LE(cursor);
              roundEndSummary.honors.push({ definitionId, name: roundEndDefinitions.honors.get(definitionId)?.name || null,
                playerId: payload.readUInt16LE(cursor + 2), value: payload.readUInt32LE(cursor + 4) });
            }
            roundEndSummary.manifestTotal = payload.readUInt16LE(layout.tailAt);
            if (layout.lookBytes) roundEndSummary.lookTotal = payload.readUInt16LE(layout.tailAt + 2);
          } else if (id === 202 && payload.length >= 2) {
            const count = payload[1];
            for (let index = 0, cursor = 2; index < count && cursor + 8 <= payload.length; index++, cursor += 8) {
              roundEndSummary.manifest.push({ playerId: payload.readUInt16LE(cursor), loadout: payload.readUInt16LE(cursor + 2),
                status: ['Survived', 'Extracted', 'Died'][payload[cursor + 4]] || `Status ${payload[cursor + 4]}`,
                cause: ['None', 'Mauled', 'Shot', 'Burned', 'Bled out', 'Blast', 'Other', 'Delimbed', 'Burst', 'Overdose', 'Fell', 'Irradiated', 'Unmade', 'Crushed', 'Alcohol', 'Decapitated', 'Gibbed', 'Suffocated', 'Froze', 'Rotted'][payload[cursor + 5]] || 'Unknown',
                deathSeconds: payload.readUInt16LE(cursor + 6) });
            }
          } else if (id === 221 && payload.length >= 2) {
            const count = payload[1];
            for (let index = 0, cursor = 2; index < count && cursor + 12 <= payload.length; index++, cursor += 12) {
              roundEndSummary.promotions.push({ boardId: payload.readUInt16LE(cursor), playerId: payload.readUInt16LE(cursor + 2), loadout: payload.readUInt16LE(cursor + 4), from: payload[cursor + 6], to: payload[cursor + 7], seconds: payload.readUInt32LE(cursor + 8) });
            }
          } else if (id === 236 && payload.length >= 2) {
            const count = payload[1];
            for (let index = 0, cursor = 2; index < count && cursor + 9 <= payload.length; index++, cursor += 9) {
              const awardId = payload.readUInt16LE(cursor + 6);
              roundEndSummary.awards.push({ boardId: payload.readUInt16LE(cursor), playerId: payload.readUInt16LE(cursor + 2), loadout: payload.readUInt16LE(cursor + 4), awardId,
                name: roundEndDefinitions.awards.get(awardId)?.name || null, count: payload[cursor + 8] });
            }
          } else if (id === 243 && payload.length >= 1) {
            roundEndSummary.looks = decodeRoundEndLooks(payload);
          } else if (id === 203 && payload.length >= 2) {
            const count = payload[1];
            for (let index = 0, cursor = 2; index < count && cursor + 4 <= payload.length; index++) {
              const playerId = payload.readUInt16LE(cursor); const length = payload.readUInt16LE(cursor + 2); cursor += 4;
              if (cursor + length > payload.length) break;
              roundEndSummary.lastWords.push({ playerId, text: payload.toString('utf8', cursor, cursor + length) }); cursor += length;
            }
          }
        } catch (error) {
          unknownSamples.push({ at: timestamp, message: row.message, problem: `end-of-round summary parse failed: ${error.message}` });
        }
      }
      if (start == null) { updateBuildProgress(line); continue; }
      const rel = Math.max(0, timestamp - start);
      await ensureActiveMap();
      if (row.direction === 'client>server' && row.message === 'Interact') lastOwnInteractAt = rel;
      if (row.direction === 'client>server' && (row.message === 'FireInput' || row.message_id === 151)) recordFireInput(rel);
      if (row.direction === 'client>server' && [162, 166, 174, 176, 186].includes(Number(row.message_id))) {
        const labels = { 162: 'Used chemistry dispenser', 166: 'Used cooking station', 174: 'Used ATM',
          176: 'Used slot machine', 186: 'Used ATM' };
        const player = actors.get(ownId);
        playerActions.push({ at: rel, endAt: rel, kind: 'station', label: labels[Number(row.message_id)],
          layer: player?.layer ?? null, x: player?.x ?? null, y: player?.y ?? null });
      }

      if (row.message === 'VehiclePoses') {
        for (const pose of row.vehicle_poses || []) {
          const key = `${pose.slot}:${pose.generation}`;
          const entity = spawnedEntityId(pose.slot, pose.generation);
          const layer = layerValue(pose.layer);
          if (layer == null || !activeMap || layer >= activeMap.layers) continue;
          const x = Number(pose.position_x_raw) / 8192, y = Number(pose.position_y_raw) / 8192;
          if (x < 0 || y < 0 || x >= activeMap.width || y >= activeMap.height) { vehicles.delete(key); continue; }
          const definition = vehicleDefinitionsBySlot.get(Number(pose.slot)) || vehicleDefinitions.get(key) || definitions.get(entity) || '';
          const normalizedDefinition = definition.replace(/^Obj\./, '').replace(/\.Hull$/, '');
          const profile = aircraftByDefinition.get(normalizedDefinition)
            || (normalizedDefinition === 'Vehicle.UH1H.M60' ? aircraftByDefinition.get('Vehicle.UH1H') : null);
          const spriteProfile = vehicleSpritesByDefinition.get(normalizedDefinition)
            || (normalizedDefinition === 'Vehicle.UH1H.M60' ? vehicleSpritesByDefinition.get('Vehicle.UH1H') : null)
            || (normalizedDefinition === 'Vehicle.AH6J' ? vehicleSpritesByDefinition.get('Vehicle.MH6J') : null);
          vehicles.set(key, { key, layer, x, y, heading: pose.heading || 0, headingStep: pose.heading_step, rotorRpm: pose.rotor_rpm_percent || 0, definition,
            width: profile?.width || 1, height: profile?.height || 1, interiorTiles: profile?.interiorTiles || [],
            tailStrikeBounds: profile?.tailStrikeBounds || null,
            pivotRow: spriteProfile?.pivotRow ?? null });
        }
      }
      if (row.message === 'ChunkKeyframe' || row.message === 'ChunkKeyframeLz4') {
        await ensureActiveMap();
        for (const turfTile of row.tile_sections?.turf || []) {
          const tileIndex = Number(turfTile.tile_index);
          const layer = layerValue(row.layer);
          if (layer == null || !Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= 256) continue;
          const x = Number(row.cx) * 16 + tileIndex % 16;
          const y = Number(row.cy) * 16 + Math.floor(tileIndex / 16);
          if (x < 0 || y < 0 || x >= activeMap.width || y >= activeMap.height) continue;
          const definition = turfIndex.get(Number(turfTile.definition)) || '';
          if (!definition) continue;
          const key = `${layer}:${x}:${y}`;
          currentTerrain.set(key, definition);
          if (/^Turf\.Open\.Trench(?:\.|$)/i.test(definition) || isBuiltMetalWall(definition)) {
            terrainChanges.set(key, { layer, x, y, definition });
          } else terrainChanges.delete(key);
          if (isHoleTurf(definition)) holes.set(key, { layer, x, y });
          else holes.delete(key);
        }
        for (const entity of row.entities || []) {
          const definition = entity.entity_name || String(entity.definition ?? '');
          recordModeEvidence(definition);
          if (Number.isInteger(entity.definition) && entity.entity_name) definitionNamesByIndex.set(entity.definition, entity.entity_name);
          const key = entityId(entity.entity);
          if (key != null && /^Obj\.Vehicle\.(?:UH1H(?:\.M60)?|MH6J|AH6J|AH1G)(?:\.Hull)?$/i.test(definition)) {
            const vehicleKey = `${Number(key) >>> 0}:${Math.floor(Number(key) / 0x100000000)}`;
            const vehicleDefinition = definition.replace(/^Obj\./, '').replace(/\.Hull$/, '');
            vehicleDefinitions.set(vehicleKey, vehicleDefinition);
            const layer = layerValue(row.layer);
            if (layer != null && layer >= activeMap.layers) vehicleDefinitionsBySlot.set(layer - activeMap.layers, vehicleDefinition);
          }
          if (key != null && /^(?:Obj\.|Item\.)/.test(definition)) {
            const item = objects.get(key) || {};
            item.definition = definition;
            if (entity.holder != null) item.holder = Number(entity.holder) === 0 ? null : entityId(entity.holder);
            else if (entity.contained === false) item.holder = null;
            else if (entity.contained === true && item.holder == null) item.holder = '__contained__';
            if (entity.holder_slot != null) item.slot = entity.holder_slot;
            objects.set(key, item);
          }
          if (key != null && isReplayFortification(definition) && Number.isFinite(entity.x) && Number.isFinite(entity.y)) {
            structures.set(key, {
              entity: key, definition, x: entity.x, y: entity.y, layer: layerValue(row.layer),
              facing: entity.facing, visualDirection: entity.visual_direction,
            });
          }
          if (key == null || (!actorPattern.test(definition) && !roster.has(key)) || /Character\.Ghost/i.test(definition)
            || !Number.isFinite(entity.x) || !Number.isFinite(entity.y)) continue;
          const life = removedEmbryoDefinition.test(definition) ? 'Dead' : replayLifeState(entity);
          if (life === 'Dead') {
            deadMarkers.set(key, { entity: key, ...(actors.get(key) || {}), layer: layerValue(row.layer), x: entity.x, y: entity.y,
              definition, at: rel, player: roster.has(key) });
            actors.delete(key);
          } else {
            if (life === 'Alive') deadMarkers.delete(key);
            if (!deadMarkers.has(key)) actors.set(key, { ...(actors.get(key) || {}), layer: layerValue(row.layer), x: entity.x, y: entity.y,
              definition, state: life || actors.get(key)?.state || 'Unknown', lastSeen: rel });
            else {
              const marker = deadMarkers.get(key);
              deadMarkers.set(key, { ...marker, layer: layerValue(row.layer), x: entity.x, y: entity.y });
            }
          }
          definitions.set(key, definition);
        }
      }
      for (let chunkIndex = 0; chunkIndex < (row.chunks || []).length; chunkIndex++) {
        const chunk = row.chunks[chunkIndex];
        for (let eventIndex = 0; eventIndex < (chunk.events || []).length; eventIndex++) {
          const event = chunk.events[eventIndex];
          const key = entityId(event.entity);
          const kind = event.event;
          let actor = key == null ? null : actors.get(key);
          const definition = event.entity_name || definitions.get(key) || actor?.definition || '';
          recordModeEvidence(definition);
          const x = Number.isFinite(event.x) ? event.x
            : Number.isFinite(event.chunk_tile_x) && Number.isFinite(event.chunk_x) ? event.chunk_x * 16 + event.chunk_tile_x : null;
          const y = Number.isFinite(event.y) ? event.y
            : Number.isFinite(event.chunk_tile_y) && Number.isFinite(event.chunk_y) ? event.chunk_y * 16 + event.chunk_tile_y : null;
          const layer = layerValue(event.layer) ?? layerValue(chunk.layer);
          if (kind === 'TurfDelta' && x != null && y != null && layer != null) {
            const turf = String(event.turf_definition_name || turfIndex.get(Number(event.turf_definition)) || '');
            const key = `${layer}:${x}:${y}`;
            const cellIndex = layer * activeMap.width * activeMap.height + y * activeMap.width + x;
            const previousIndex = terrainIndexAt(activeMap.terrain, cellIndex);
            const previous = currentTerrain.get(key) || terrainChanges.get(key)?.definition
              || activeMap.terrainPalette?.[previousIndex]?.def || '';
            if (turf) currentTerrain.set(key, turf);
            const nextTerrain = activeMap.terrainPalette?.find((entry) => entry.def === turf);
            const wasWall = /^Turf\.Closed\./i.test(previous);
            const isWall = /^Turf\.Closed\./i.test(turf);
            if (wasWall && !isWall && !isHoleTurf(turf)) {
              removedWalls.set(key, { layer, x, y, groundColor: replayGroundColor(mapId, nextTerrain) });
            } else if (isWall || isHoleTurf(turf)) removedWalls.delete(key);
            if (isHoleTurf(turf)) holes.set(key, { layer, x, y });
            else if (turf) holes.delete(key);
            if (/^Turf\.Open\.Trench(?:\.|$)/i.test(turf) || isBuiltMetalWall(turf)) terrainChanges.set(key, { layer, x, y, definition: turf });
            else if (turf) terrainChanges.delete(key);
          }
          if (key != null && (kind === 'Spawn' || kind === 'Enter' || kind === 'DefChange') && definition) {
            definitions.set(key, definition);
            if (/^Obj\.Vehicle\./i.test(definition)) {
              const vehicleKey = `${Number(key) >>> 0}:${Math.floor(Number(key) / 0x100000000)}`;
              const vehicleDefinition = definition.replace(/^Obj\./, '').replace(/\.Hull$/, '');
              vehicleDefinitions.set(vehicleKey, vehicleDefinition);
              if (layer != null && layer >= activeMap.layers) vehicleDefinitionsBySlot.set(layer - activeMap.layers, vehicleDefinition);
            }
            actor = actors.get(key) || { layer, x, y, definition };
            actor.definition = definition;
          }
          if (key != null && (actorPattern.test(definition) || roster.has(key)) && !/Character\.Ghost/i.test(definition)) {
            let observedHealth = healthEvidence.get(key);
            if (kind === 'HealthDelta') {
              observedHealth = { ...(observedHealth || {}),
                limbs: { ...(observedHealth?.limbs || {}), ...(event.limbs || {}) },
                systemic: { ...(observedHealth?.systemic || {}), ...(event.systemic || {}) } };
              healthEvidence.set(key, observedHealth);
            }
            const removedEmbryo = removedEmbryoDefinition.test(definition)
              || (kind === 'Removed' && /(?:^|\.)Xeno\.Embryo(?:\.|$)/i.test(definition));
            const life = removedEmbryo ? 'Dead' : replayLifeState(event, observedHealth);
            if (deadMarkers.has(key) && life !== 'Alive') {
              const marker = deadMarkers.get(key);
              deadMarkers.set(key, { ...marker, layer: layer ?? marker.layer, x: x ?? marker.x, y: y ?? marker.y });
              actors.delete(key);
            } else if (life === 'Dead') {
              deadMarkers.set(key, { entity: key, ...(actor || {}), layer: layer ?? actor?.layer, x: x ?? actor?.x, y: y ?? actor?.y, definition, at: rel, player: roster.has(key) });
              actors.delete(key);
            } else if (life === 'Alive') {
              deadMarkers.delete(key);
              if (x != null && y != null) actors.set(key, { ...actor, layer: layer ?? actor?.layer, x, y, definition, state: 'Alive', lastSeen: rel });
              else if (actor) actors.set(key, { ...actor, layer: layer ?? actor.layer, definition, state: 'Alive', lastSeen: rel });
            } else if (kind === 'Leave' || kind === 'Despawn') actors.delete(key);
            else if (x != null && y != null) actors.set(key, { ...actor, layer: layer ?? actor?.layer, x, y, definition, state: life || actor?.state || 'Unknown', lastSeen: rel });
            else if (actor) actors.set(key, { ...actor, layer: layer ?? actor.layer, definition, state: life || actor.state || 'Unknown', lastSeen: rel });
          }
          if (key != null && isReplayFortification(definition)) {
            if (kind === 'Despawn') structures.delete(key);
            else if (['Spawn', 'Enter'].includes(kind) && x != null && y != null) {
              structures.set(key, {
                entity: key, definition, x, y, layer: layer ?? chunk.layer,
                facing: event.facing, visualDirection: event.visual_direction,
              });
            } else if (structures.has(key)) structures.set(key, {
              ...structures.get(key), definition, layer: layer ?? structures.get(key).layer,
              facing: event.facing ?? structures.get(key).facing,
              visualDirection: event.visual_direction ?? structures.get(key).visualDirection,
            });
          }
          await appendEvent(rel, chunk, event, null, chunkIndex, eventIndex, actor);
        }
      }
      if (nextFrame == null && start != null) nextFrame = 0;
      if (nextFrame != null && activeMap) {
        const frameThrough = ended && end != null ? Math.min(rel, end - start) : rel;
        while (nextFrame <= frameThrough) {
          await appendFrame(nextFrame);
          nextFrame += sampleMs;
        }
      }
      if (events.length) {
        const oldest = rel - Math.max(eventLifeMs, smokeMarkLifetimeMs, trailLifeMs);
        while (events.length && events[0].t < oldest) events.shift();
      }
      updateBuildProgress(line);
    }
  }
  if (start == null) throw new Error(`${path.basename(sources[0])} has no captured world updates; no replay start could be established.`);
  if (!end) end = lastTimestamp || start;
  reportProgress(92, 'Writing replay files', true);
  await flushFrames();
  await flushEvents();
  await flushItems();
  await flushCharacters();
  reportProgress(96, 'Finalizing replay', true);
  const inferredMode = [...modeEvidence].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
  const modeIndex = modeInfo?.modeIndex ?? inferredMode;
  const peopleByPlayerId = new Map([...rosterStats.values()].map((player) => [Number(player.playerId), player]));
  for (const player of playerDirectory.values()) peopleByPlayerId.set(Number(player.playerId), { ...peopleByPlayerId.get(Number(player.playerId)), ...player });
  const withRecipientName = (entry) => ({ ...entry,
    recipientName: peopleByPlayerId.get(Number(entry.playerId))?.name || `Player ${entry.playerId}` });
  roundEndSummary.honors = roundEndSummary.honors.map(withRecipientName);
  roundEndSummary.awards = roundEndSummary.awards.map(withRecipientName);
  roundEndSummary.promotions = roundEndSummary.promotions.map(withRecipientName);
  roundEndSummary.lastWords = roundEndSummary.lastWords.map(withRecipientName);
  const manifestRows = roundEndSummary.manifest.map((entry) => ({ ...entry, player: peopleByPlayerId.get(Number(entry.playerId)) || null }));
  const hasManifest = manifestRows.length > 0;
  const participantRows = hasManifest ? manifestRows : [...peopleByPlayerId.values()].map((player) => ({ playerId: player.playerId, status: null, player }));
  const isErtPlayer = (player) => isErtUnit(player || {}) || isErtName(player?.name);
  const ertRows = participantRows.filter((entry) => isErtPlayer(entry.player));
  const playerRows = participantRows.filter((entry) => !isErtPlayer(entry.player));
  const knownPlayerRows = playerRows.filter((entry) => entry.player);
  const unidentifiedRows = participantRows.filter((entry) => !entry.player?.name);
  const greenSproutRows = knownPlayerRows.filter((entry) => Number(entry.player.flags ?? 0) & 1);
  const greySproutRows = knownPlayerRows.filter((entry) => !(Number(entry.player.flags ?? 0) & 1)
    && Number.isFinite(Number(entry.player.roleHours)) && Number(entry.player.roleHours) >= 0 && Number(entry.player.roleHours) < 1);
  const extractedRows = playerRows.filter((entry) => entry.status === 'Extracted');
  roundEndSummary.manifest = manifestRows.map(({ player, ...entry }) => ({ ...entry, name: player?.name || null, className: player?.className || null }));
  roundEndSummary.population = {
    playerCount: knownPlayerRows.length,
    ertCount: ertRows.length,
    greenSproutCount: greenSproutRows.length,
    greySproutCount: greySproutRows.length,
    extractedCount: extractedRows.filter((entry) => entry.player).length,
    greenSproutPercent: knownPlayerRows.length ? greenSproutRows.length / knownPlayerRows.length * 100 : null,
    extractedPercent: knownPlayerRows.length ? extractedRows.filter((entry) => entry.player).length / knownPlayerRows.length * 100 : null,
    unidentifiedCount: unidentifiedRows.length,
    rosterNamesKnown: participantRows.length - unidentifiedRows.length,
    rosterTotal: participantRows.length,
  };
  if (!roundEndSummary.manifestTotal && roundEndSummary.manifest.length) roundEndSummary.manifestTotal = roundEndSummary.manifest.length;
  const metadata = {
    id, source: path.basename(sources[0]), sources: sources.map((source) => path.basename(source)),
    sourceBytes, dataGaps, mapId, mapSource, mapName: activeMap?.name || mapId,
    modeIndex, modeName: modeInfo?.modeName || (modeIndex == null ? null : modeNames[modeIndex] || `Mode ${modeIndex}`),
    modeId: modeIndex == null ? null : modeIds[modeIndex] || null,
    modeSource: modeInfo?.source || (modeIndex == null ? null : 'captured enemy-unit definitions'),
    roundNumber: modeInfo?.roundNumber ?? null,
    width: activeMap?.width || null, height: activeMap?.height || null, layers: activeMap?.layers || null,
    start: new Date(start).toISOString(), startSource, end: new Date(end).toISOString(), durationMs: Math.max(0, end - start),
    ownCharacter: ownId == null ? null : Number(ownId), eventCount: totalEvents,
    playerActions: playerActions.sort((a, b) => a.at - b.at),
    eventTypes,
    frameFormatVersion: 6, frameIntervalMs: sampleMs, eventIconDurationMs: eventLifeMs, smokeMarkLifetimeMs, unitStaleAfterMs, unitFadeMs, itemHistoryChunkMs: eventChunkMs,
    trailFadeDurationMs: trailLifeMs, characterSnapshotMs, phases, milestones,
    playerDirectory: [...playerDirectory.values()].map((player) => ({ ...player,
      rankName: player.rankPin == null || Number(player.rankPin) === 65535 ? null
        : definitionNamesByIndex.has(Number(player.rankPin)) ? friendlyDefinitionName(definitionNamesByIndex.get(Number(player.rankPin))) : null })),
    roundEndSummary: ended ? roundEndSummary : null,
    timelineMarkers: [
      ...phases.map((phase) => ({ at: phase.at, kind: phase.label, category: 'phase' })),
      ...groupMedicalMilestones(milestones),
    ].sort((a, b) => a.at - b.at),
    completeRound: ended, parseErrors, unknownCount, unknownSamples,
    safeToPruneRaw: ended && startSource === 'network round-start marker' && parseErrors === 0 && unknownCount === 0 && Boolean(activeMap),
    layersOrder: ['enemy-death-markers', 'events-and-vehicles', 'enemies', 'friendlies', 'own-player'],
  };
  await writeFile(path.join(tempDir, 'meta.json'), JSON.stringify(metadata, null, 2) + '\n');
  const backupDir = `${outDir}.previous`;
  await rm(backupDir, { recursive: true, force: true });
  activeBuildBackups.set(backupDir, outDir);
  let movedOld = false;
  try { await rename(outDir, backupDir); movedOld = true; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  try {
    await rename(tempDir, outDir);
    activeBuildTempDirs.delete(tempDir);
    await rm(backupDir, { recursive: true, force: true });
    activeBuildBackups.delete(backupDir);
  } catch (error) {
    if (movedOld) await rename(backupDir, outDir).catch(() => {});
    activeBuildBackups.delete(backupDir);
    throw error;
  }
  reportProgress(100, 'Replay ready', true);
  return metadata;
}

async function main() {
  const args = process.argv.slice(2);
  let cleanup = false, prerender = false, mapOverride = null;
  const inputs = [];
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--cleanup') cleanup = true;
    else if (args[index] === '--prerender') prerender = true;
    else if (args[index] === '--map-id') mapOverride = args[++index];
    else inputs.push(path.resolve(args[index]));
  }
  if (!inputs.length && !cleanup) { console.error('Usage: node scripts/build-replay.mjs [--map-id MAP_ID] [--prerender] [--cleanup] [round.jsonl ...]'); process.exit(2); }
  const [mapIndex, itemCatalog, vehicleProfiles, vehicleSpriteProfiles, loadoutIndex, turfIndex, roundEndDefinitions] = inputs.length
    ? await Promise.all([getMapIndex(), getItemCatalog(), getVehicleFootprints(), getReplayVehicleSprites(), getLoadoutIndex(), getTurfDefinitionIndex(), getRoundEndDefinitionIndexes()])
    : [[], { items: [] }, [], [], [], new Map(), { honors: new Map(), awards: new Map() }];
  const maps = new Map(mapIndex.map((map) => [map.id, map]));
  const itemNames = new Map(itemCatalog.items.map((item) => [item.id, item.name]));
  for (const input of inputs) {
    if (!input.startsWith(captureDir + path.sep)) throw new Error(`Capture must be inside ${captureDir}`);
  }
  const groupedInputs = new Map();
  const standalone = [];
  for (const input of inputs) {
    const identity = await readCaptureIdentity(input);
    if (identity?.roundNumber == null) { standalone.push({ sources: [input], id: null }); continue; }
    const key = `${identity.mapId || 'unknown'}:${identity.roundNumber}`;
    if (!groupedInputs.has(key)) groupedInputs.set(key, { identity, sources: new Set(), id: null, previousIds: new Set() });
    groupedInputs.get(key).sources.add(input);
  }
  for (const group of groupedInputs.values()) {
    for (const name of await readdir(captureDir)) {
      if (!name.endsWith('.replay')) continue;
      const replayId = name.slice(0, -'.replay'.length);
      try {
        const metadata = JSON.parse(await readFile(path.join(captureDir, name, 'meta.json'), 'utf8'));
        if (Number(metadata.roundNumber) !== Number(group.identity.roundNumber)
          || (group.identity.mapId && metadata.mapId && metadata.mapId !== group.identity.mapId)) continue;
        const retainedSources = [];
        let allSourcesAvailable = true;
        for (const sourceName of metadata.sources || [metadata.source].filter(Boolean)) {
          let retained = null;
          for (const source of [path.join(captureDir, sourceName), path.join(captureDir, 'sessions', sourceName)]) {
            if (!await exists(source)) continue;
            retained = source;
            break;
          }
          if (retained) retainedSources.push(retained);
          else allSourcesAvailable = false;
        }
        if (!allSourcesAvailable) continue;
        group.id ||= metadata.id || replayId;
        group.previousIds.add(metadata.id || replayId);
        for (const source of retainedSources) group.sources.add(source);
      } catch { /* Ignore incomplete artifact metadata. */ }
    }
  }
  const buildGroups = [...groupedInputs.values()].map((group) => ({
    sources: [...group.sources].sort((left, right) => path.basename(left).localeCompare(path.basename(right))),
    id: group.id || path.basename([...group.sources].sort((left, right) => path.basename(left).localeCompare(path.basename(right)))[0]).replace(/\.jsonl$/, ''),
    previousIds: group.previousIds,
  })).concat(standalone).sort((left, right) => left.sources[0].localeCompare(right.sources[0]));
  const built = [];
  for (const group of buildGroups) {
    const metadata = await buildRound(group.sources, maps, itemNames, vehicleProfiles, vehicleSpriteProfiles, loadoutIndex, turfIndex, roundEndDefinitions, mapOverride, group.id);
    built.push(metadata);
    for (const duplicateId of group.previousIds || []) {
      if (duplicateId !== metadata.id) await rm(path.join(captureDir, `${duplicateId}.replay`), { recursive: true, force: true });
    }
    console.log(`${metadata.id}: ${metadata.mapName || 'unknown map'}, ${Math.round(metadata.durationMs / 1000)}s, ${metadata.completeRound ? 'round end received' : 'incomplete'}, ${metadata.unknownCount} decode warnings; ${metadata.sources.length} capture segment(s), ${metadata.dataGaps.length} timeline gap(s); artifacts ready${metadata.safeToPruneRaw ? '' : '; raw retained'}`);
  }
  if (prerender) {
    const { spawn } = await import('node:child_process');
    for (const metadata of built) {
      const child = spawn(process.execPath, [path.join(root, 'scripts/prerender-replay.mjs'), metadata.id], { cwd: root, stdio: 'inherit' });
      const exitCode = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
      if (exitCode !== 0) throw new Error(`Additive MP4 render failed for ${metadata.id} (exit ${exitCode}).`);
    }
  }
  if (!cleanup) return;
  const metadataFiles = (await readdir(captureDir)).filter((name) => name.endsWith('.replay'));
  const all = [];
  for (const directory of metadataFiles) {
    try { all.push({ directory, metadata: JSON.parse(await readFile(path.join(captureDir, directory, 'meta.json'), 'utf8')) }); }
    catch { /* Ignore incomplete artifact directories. */ }
  }
  all.sort((a, b) => b.metadata.start.localeCompare(a.metadata.start));
  const preserve = new Set(all.slice(0, 5).map((entry) => entry.directory));
  for (const entry of all) {
    if (preserve.has(entry.directory)) continue;
    await rm(path.join(captureDir, entry.directory), { recursive: true, force: true });
    console.log(`Removed replay artifacts outside five-round retention: ${entry.directory}`);
    if (entry.metadata.safeToPruneRaw) {
      for (const sourceName of entry.metadata.sources || [entry.metadata.source].filter(Boolean)) {
        await rm(path.join(captureDir, sourceName), { force: true });
        console.log(`Removed processed raw round outside five-round retention: ${sourceName}`);
      }
    }
  }
  const sessionsDir = path.join(captureDir, 'sessions');
  for (const name of await readdir(sessionsDir).catch(() => [])) {
    if (!name.endsWith('.jsonl')) continue;
    const sessionId = name.slice(0, -'.jsonl'.length);
    const roundFiles = (await readdir(captureDir)).filter((candidate) => new RegExp(`^${sessionId}-round-\\d+\\.jsonl$`).test(candidate));
    if (!roundFiles.length) continue;
    let safe = true;
    for (const roundFile of roundFiles) {
      const artifact = all.find((entry) => (entry.metadata.sources || [entry.metadata.source]).includes(roundFile));
      safe &&= Boolean(artifact?.metadata.safeToPruneRaw && preserve.has(artifact.directory));
    }
    if (!safe) continue;
    await rm(path.join(sessionsDir, name), { force: true });
    await rm(path.join(sessionsDir, `${sessionId}.pcap`), { force: true });
    console.log(`Removed original session raw capture after all ${roundFiles.length} round artifacts passed validation: ${name}`);
  }
}

main().catch((error) => {
  removeActiveBuildTemps();
  fail(error.stack || error.message);
});
