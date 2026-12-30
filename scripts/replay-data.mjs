import { createReadStream } from 'node:fs';
import { access, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { getTerrainInfo } from './game-data.mjs';
import { readNetworkAssignment } from './replay-assignment.mjs';
import { isErtUnit } from '../src/replay-identity.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const captureDirectory = path.join(projectRoot, 'packet-log/captures');
const cache = new Map();
const itemHistoryCache = new Map();
const playerTimelineCache = new Map();

function groupMedicalMilestones(milestones = []) {
  const groups = [];
  for (const milestone of milestones) {
    let group = groups.at(-1);
    if (!group || milestone.at - group.startAt > 180_000) {
      group = { at: milestone.at, endAt: milestone.at, startAt: milestone.at, counts: {} };
      groups.push(group);
    }
    group.endAt = milestone.at;
    group.counts[milestone.kind] = (group.counts[milestone.kind] || 0) + 1;
  }
  return groups.map((group) => ({
    at: group.at,
    endAt: group.endAt,
    category: 'medical',
    symbol: '✚',
    counts: group.counts,
    kind: Object.entries(group.counts).map(([kind, count]) => `${kind === 'Downed' ? '↓' : kind === 'Revived' ? '↟' : '†'} ${count > 1 ? `${count}× ` : ''}${kind.toLowerCase()}`).join(' · '),
  }));
}
const actorDefinition = /^(?:Character\.|Mob\.|Enemy\.|Creature\.|Zombie\.|Xeno\.|Pavn\.|PAVN\.|Anomaly\.)/i;
const phaseNames = ['Lobby', 'Preparation', 'Wave Assault', 'Extraction', 'End of Round', 'Containment'];
const phaseLabels = ['Lobby', 'Prep starts', 'Prep ends · Assault starts', 'Extraction starts', 'Round ends', 'Containment starts'];

function capturePath(id) {
  if (!/^[\w-]+$/.test(id)) return null;
  return path.join(captureDirectory, `${id}.jsonl`);
}

function replayPath(id) {
  if (!/^[\w-]+$/.test(id)) return null;
  return path.join(captureDirectory, `${id}.replay`);
}

async function exists(file) {
  try { await access(file); return true; } catch { return false; }
}

function localCaptureStamp(value) {
  const date = new Date(value);
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}`;
}

async function readReplayMeta(id) {
  const folder = replayPath(id);
  if (!folder) return null;
  try { return JSON.parse(await readFile(path.join(folder, 'meta.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function readArtifactChunks(id, kind, fromMs, toMs, chunkMs) {
  const folder = replayPath(id);
  if (!folder) return null;
  const first = Math.floor(Math.max(0, fromMs) / chunkMs);
  const last = Math.floor(Math.max(0, toMs) / chunkMs);
  const rows = [];
  for (let index = first; index <= last; index++) {
    const filename = path.join(folder, kind, `${String(index).padStart(6, '0')}.json.gz`);
    try { rows.push(...JSON.parse(gunzipSync(await readFile(filename)).toString('utf8'))); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return rows;
}

async function readItemHistory(id, metadata) {
  if (itemHistoryCache.has(id)) return itemHistoryCache.get(id);
  const entries = await readArtifactChunks(id, 'items', 0, metadata.durationMs || 0, metadata.itemHistoryChunkMs || 30_000) || [];
  itemHistoryCache.set(id, entries);
  while (itemHistoryCache.size > 3) itemHistoryCache.delete(itemHistoryCache.keys().next().value);
  return entries;
}

export async function listReplayCaptures() {
  let names;
  try {
    names = await readdir(captureDirectory);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const entries = await Promise.all(names.filter((name) => /^gruntz-[\w-]+\.replay$/.test(name)).map(async (name) => {
    const id = name.slice(0, -'.replay'.length);
    const metadata = await readReplayMeta(id);
    if (!metadata) return null;
    let bytes = 0;
    for (const folder of ['frames', 'events', 'items', 'characters']) {
      for (const file of await readdir(path.join(captureDirectory, name, folder)).catch(() => [])) {
        bytes += (await stat(path.join(captureDirectory, name, folder, file))).size;
      }
    }
    try { bytes += (await stat(path.join(captureDirectory, name, 'video.mp4'))).size; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const modified = (await stat(path.join(captureDirectory, name, 'meta.json'))).mtime;
    let rawRetainedBytes = 0;
    for (const sourceName of metadata.sources || [metadata.source].filter(Boolean)) {
      for (const file of [capturePath(path.basename(sourceName)), path.join(captureDirectory, 'sessions', path.basename(sourceName))]) {
        if (!file) continue;
        try { rawRetainedBytes += (await stat(file)).size; break; }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
    const rawRetained = rawRetainedBytes > 0;
    return { id, start: metadata.start, label: `${localCaptureStamp(metadata.start)} ${metadata.modeName || 'Unknown mode'} - ${metadata.mapName || metadata.mapId || 'Unknown map'}`,
      bytes, artifactBytes: bytes, sourceBytes: rawRetainedBytes,
      modified: modified.toISOString(), mapId: metadata.mapId, modeName: metadata.modeName, durationMs: metadata.durationMs,
      completeRound: metadata.completeRound, rawRetained };
  }));
  return entries.filter(Boolean).sort((left, right) => left.start.localeCompare(right.start));
}

export async function readReplayCapture(id) {
  const metadata = await readReplayMeta(id);
  if (metadata) {
    const start = Date.parse(metadata.start);
    const phases = (metadata.phases || []).map((phase) => ({ ...phase, name: phaseNames[phase.phase] || `Phase ${phase.phase}`,
      label: phaseLabels[phase.phase] || `Phase ${phase.phase}` }));
    const timelineMarkers = [
      ...phases.map((phase) => ({ at: phase.at, kind: phase.label, category: 'phase' })),
      ...groupMedicalMilestones(metadata.milestones),
    ].sort((left, right) => left.at - right.at);
    return { id, start, end: Date.parse(metadata.end), durationMs: metadata.durationMs,
      eventCount: metadata.eventCount, eventTypes: metadata.eventTypes || [], ownCharacter: metadata.ownCharacter,
      modeId: metadata.modeId || null, modeName: metadata.modeName || null,
      roundEndSummary: metadata.roundEndSummary || null,
      playerActions: metadata.playerActions || [],
      players: metadata.playerDirectory || [],
      dataGaps: metadata.dataGaps || [],
      mapAssignments: metadata.mapId ? [{ at: 0, mapId: metadata.mapId, source: metadata.mapSource || 'captured round assignment' }] : [],
      phases, milestones: metadata.milestones || [], timelineMarkers,
      sampleIntervalMs: metadata.frameIntervalMs,
      mapId: metadata.mapId, mapName: metadata.mapName, artifact: true };
  }
  const file = capturePath(id);
  if (!file) return null;
  let info;
  try {
    info = await stat(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const cached = cache.get(id);
  if (cached?.size === info.size && cached.mtime === info.mtimeMs) return cached.data;

  const input = createReadStream(file, { encoding: 'utf8', end: Math.max(0, info.size - 1) });
  const lines = createInterface({ input, crlfDelay: Infinity });
  const definitions = new Map();
  const positions = new Map();
  const deadActors = new Set();
  const events = [];
  const logEvents = [];
  const eventTypes = [];
  const mapAssignments = [];
  let ownCharacter = null;
  const eventTypeIds = new Map();
  const typeId = (name) => {
    if (!eventTypeIds.has(name)) {
      eventTypeIds.set(name, eventTypes.length);
      eventTypes.push(name);
    }
    return eventTypeIds.get(name);
  };
  const summary = (event) => {
    const keys = ['entity_name', 'definition', 'name', 'text', 'rounds', 'capacity_u', 'temperature_c', 'impact_kind', 'zone', 'gun_definition', 'ammo_definition', 'life', 'life_state', 'health_state_id', 'health_component_format', 'health_flags', 'limb_health', 'systemic', 'organs', 'limbs', 'reagents', 'amount_u', 'holder', 'slot', 'facing', 'move_ticks', 'phase', 'reason', 'kind'];
    const values = [];
    for (const key of keys) {
      if (event[key] === undefined || event[key] === null) continue;
      let value = typeof event[key] === 'string' ? event[key] : JSON.stringify(event[key]);
      if (value.length > 160) value = `${value.slice(0, 157)}…`;
      values.push(`${key}: ${value}`);
      if (values.length === 4) break;
    }
    return values.join(' · ');
  };
  let captureStart = Infinity;
  let captureEnd = -Infinity;
  let byteOffset = 0;
  for await (const line of lines) {
    const rowOffset = byteOffset;
    byteOffset += Buffer.byteLength(line, 'utf8') + 1;
    if (!line) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    const timestamp = Date.parse(row.time);
    if (!Number.isFinite(timestamp)) continue;
    captureStart = Math.min(captureStart, timestamp);
    captureEnd = Math.max(captureEnd, timestamp);
    if (row.message === 'MapAssigned' || row.message === 'JoinResponse') {
      const assignment = readNetworkAssignment(row);
      const payload = Buffer.from(row.payload_b64 || '', 'base64').toString('latin1');
      const mapId = row.map_id || assignment?.mapId || payload.match(/\b[A-Z]{2,}\d{2,}\b/)?.[0];
      if (mapId) mapAssignments.push({ time: timestamp, mapId, source: assignment?.source || 'network assignment' });
    } else if (row.message === 'SpawnGrant' && row.payload_b64) {
      const payload = Buffer.from(row.payload_b64, 'base64');
      if (payload.length >= 11) {
        const index = payload.readUInt32LE(1);
        const generation = payload.readUInt16LE(5);
        ownCharacter = generation * 0x100000000 + index;
      }
    } else if ((row.message === 'ChunkKeyframe' || row.message === 'ChunkKeyframeLz4') && Array.isArray(row.entities)) {
      const hasHybrisaAssets = row.entities.some((entity) => /\.Hybrisa\./i.test(entity.entity_name || ''));
      if (hasHybrisaAssets && !mapAssignments.some((assignment) => assignment.source === 'world fingerprint')) {
        mapAssignments.push({ time: timestamp, mapId: 'LV759', source: 'world fingerprint' });
      }
      for (const entity of row.entities) {
        const definition = entity.entity_name || String(entity.definition ?? '');
        if (!actorDefinition.test(definition) || /Character\.Ghost/i.test(definition)
          || !Number.isFinite(entity.x) || !Number.isFinite(entity.y)) continue;
        events.push([timestamp, 0, entity.entity, row.layer, entity.x, entity.y, definition,
          entity.facing ?? null, entity.visual_state ?? 0]);
      }
    }
    if (row.kind === 'message' && !Array.isArray(row.chunks)) {
      const name = `Network · ${row.message || `message ${row.message_id}`}`;
      logEvents.push([timestamp, typeId(name), 0, 0, null, null, `message id ${row.message_id}`]);
    }
    if (!Array.isArray(row.chunks)) continue;
    for (let chunkIndex = 0; chunkIndex < row.chunks.length; chunkIndex++) {
      const chunk = row.chunks[chunkIndex];
      for (let eventIndex = 0; eventIndex < (chunk.events || []).length; eventIndex++) {
        const event = chunk.events[eventIndex];
        const entity = event.entity;
        const kind = event.event;
        const definition = entity == null ? '' : event.entity_name || definitions.get(entity) || '';
        const directX = Number.isFinite(event.x) && Number.isFinite(event.y) ? event.x
          : Number.isFinite(event.chunk_tile_x) && Number.isFinite(event.chunk_x) ? event.chunk_x * 16 + event.chunk_tile_x : null;
        const directY = Number.isFinite(event.x) && Number.isFinite(event.y) ? event.y
          : Number.isFinite(event.chunk_tile_y) && Number.isFinite(event.chunk_y) ? event.chunk_y * 16 + event.chunk_tile_y : null;
        if (entity != null && (kind === 'Spawn' || kind === 'Enter' || kind === 'DefChange') && Number.isInteger(event.definition)) {
          definitions.set(entity, event.entity_name || String(event.definition));
        }
        if (entity != null && directX != null && directY != null) {
          positions.set(entity, { x: directX, y: directY, layer: event.layer ?? chunk.layer });
        }
        const previousPosition = entity == null ? null : positions.get(entity);
        const eventX = directX ?? previousPosition?.x ?? null;
        const eventY = directY ?? previousPosition?.y ?? null;
        const eventLayer = event.layer ?? previousPosition?.layer ?? (chunk.layer === 255 ? null : chunk.layer);
        const eventName = kind || 'Unknown event';
        logEvents.push([timestamp, typeId(eventName), entity || 0, eventLayer, eventX, eventY,
          summary({ ...event, entity_name: definition || event.entity_name }), rowOffset, chunkIndex, eventIndex]);
        if (entity != null && (kind === 'Leave' || kind === 'Despawn')) positions.delete(entity);

        const actorName = definition || event.entity_name || '';
        const reportsDeath = (kind === 'HealthDelta' && event.life?.state === 'Dead')
          || (kind === 'CompactHealthDelta' && event.health_state === 3)
          || /(?:^|\.)Xeno\.Embryo\.Removed(?:\.|$)/i.test(actorName)
          || (kind === 'Removed' && /(?:^|\.)Xeno\.Embryo(?:\.|$)/i.test(actorName));
        if (entity != null && reportsDeath && actorDefinition.test(actorName)) {
          events.push([timestamp, 2, entity, eventLayer, eventX, eventY, actorName, null, null]);
          positions.delete(entity);
          deadActors.add(entity);
          continue;
        }

        if (entity == null || !['Spawn', 'Enter', 'Move', 'Leave', 'Despawn', 'DefChange'].includes(kind)) continue;
        const actorDefinitionName = event.entity_name || definitions.get(entity) || '';
        if (deadActors.has(entity)) {
          if (kind === 'Spawn' || kind === 'Enter') deadActors.delete(entity);
          else continue;
        }
        if (actorDefinitionName && !actorDefinition.test(actorDefinitionName)) {
          if (kind === 'Leave' || kind === 'Despawn') definitions.delete(entity);
          continue;
        }
        const x = directX;
        const y = directY;
        const action = ({ Spawn: 0, Enter: 0, Move: 1, Leave: 2, Despawn: 2, DefChange: 3 })[kind];
        events.push([timestamp, action, entity, event.layer ?? chunk.layer, x, y,
          event.entity_name || definitions.get(entity) || '', event.facing ?? null, event.visual_state ?? null]);
        if (kind === 'Leave' || kind === 'Despawn') definitions.delete(entity);
      }
    }
  }
  events.sort((a, b) => a[0] - b[0]);
  logEvents.sort((a, b) => a[0] - b[0]);
  if (!Number.isFinite(captureStart)) return { id, events: [], logEvents: [], eventTypes: [], mapAssignments: [], durationMs: 0 };
  const data = {
    id, start: captureStart, end: captureEnd, durationMs: captureEnd - captureStart, events, logEvents, eventTypes,
    ownCharacter,
    mapAssignments: mapAssignments.map(({ time, mapId, source }) => ({ at: time - captureStart, mapId, source })),
    eventCount: logEvents.length,
  };
  cache.clear();
  cache.set(id, { size: info.size, mtime: info.mtimeMs, data });
  return data;
}

export async function readReplayFrames(id, fromMs, toMs, floor, { includeUnits = false } = {}) {
  const metadata = await readReplayMeta(id);
  if (!metadata) return null;
  const start = Math.max(0, Number(fromMs) || 0);
  const end = Math.max(start, Number(toMs) || start);
  if (!Number.isInteger(floor) || floor < 0 || floor >= (metadata.layers || 0)) return { from: start, to: end, frames: [] };
  const frames = await readArtifactChunks(id, 'frames', start, end, 10_000);
  const playerDirectory = new Map((metadata.playerDirectory || []).map((player) => [String(player.entity), player]));
  return { from: start, to: end, intervalMs: metadata.frameIntervalMs,
    frames: frames.filter((frame) => frame.t >= start && frame.t <= end).map((frame) => {
      let svg = frame.floors[floor] || '';
      if ((metadata.frameFormatVersion || 1) < 2) {
        svg = svg.replace(/(<circle cx=")([0-9.]+)(" cy=")([0-9.]+)(" r=")(0\.31|0\.36)(")/g,
          (_match, beforeX, x, beforeY, y, radiusPrefix, radius, afterRadius) => `${beforeX}${(Number(x) + 0.5).toFixed(3)}${beforeY}${(Number(y) + 0.5).toFixed(3)}${radiusPrefix}${radius}${afterRadius}`);
      }
      const players = (frame.players || []).map((player) => {
        if (!Array.isArray(player)) return player;
        const identity = playerDirectory.get(String(player[0])) || {};
        return { ...identity, entity: String(player[0]), x: player[1], y: player[2], layer: player[3] };
      });
      const result = { t: frame.t, svg, own: frame.own, ownVitals: frame.ownVitals || null, count: frame.counts, players,
        structures: frame.structures || [], terrainTiles: frame.terrainTiles || [], holes: frame.holes || [] };
      if (includeUnits) result.units = (frame.units || []).map((unit) => Array.isArray(unit)
        ? { entity: String(unit[0]), x: unit[1], y: unit[2], layer: unit[3], definition: unit[4],
          name: unit[5] || null, playerId: unit[6] ?? null, team: unit[7] || 'friendly', state: unit[8] || 'Unknown',
          rosterFlags: unit[9] ?? null, loadoutId: unit[10] || null, alpha: unit[11] ?? 1 }
        : unit);
      return result;
    }) };
}

export async function readReplayVideoFrames(id, fromMs, toMs) {
  const metadata = await readReplayMeta(id);
  if (!metadata) return null;
  const start = Math.max(0, Number(fromMs) || 0);
  const end = Math.max(start, Number(toMs) || start);
  const frames = await readArtifactChunks(id, 'frames', start, end, 10_000);
  return { from: start, to: end, intervalMs: metadata.frameIntervalMs,
    frames: frames.filter((frame) => frame.t >= start && frame.t <= end).map((frame) => ({
      t: frame.t, floors: frame.floors || [], own: frame.own || null, ownVitals: frame.ownVitals || null,
      units: frame.units || [], deadMarkers: frame.deadMarkers || [],
    })) };
}

export async function readReplayCharacter(id, entityId, atMs) {
  const metadata = await readReplayMeta(id);
  if (!metadata || !Number.isSafeInteger(Number(entityId)) || !Number.isFinite(Number(atMs))) return null;
  const directory = replayPath(id);
  if (!directory || !(await exists(path.join(directory, 'characters')))) return null;
  const entity = String(entityId);
  const at = Math.max(0, Math.min(metadata.durationMs || 0, Number(atMs)));
  const snapshots = await readArtifactChunks(id, 'characters', Math.max(0, at - 5_000), Math.min(metadata.durationMs || at, at + 5_000), 30_000);
  const matches = snapshots.flatMap((snapshot) => {
    const player = snapshot.players?.find((candidate) => String(candidate.entity) === entity);
    return player ? [{ at: snapshot.t, player }] : [];
  });
  return matches.filter((match) => match.at <= at).sort((left, right) => right.at - left.at)[0]
    || matches.filter((match) => match.at > at).sort((left, right) => left.at - right.at)[0]
    || null;
}

export async function readReplayItemTrace(id, itemEntityId, atMs) {
  const metadata = await readReplayMeta(id);
  if (!metadata || !Number.isSafeInteger(Number(itemEntityId)) || !Number.isFinite(Number(atMs))) return null;
  const at = Math.max(0, Math.min(metadata.durationMs || 0, Number(atMs)));
  const history = await readItemHistory(id, metadata);
  const byEntity = new Map();
  for (const entry of history || []) {
    if (entry.t > at) continue;
    const key = String(entry.entity);
    if (!byEntity.has(key)) byEntity.set(key, []);
    byEntity.get(key).push(entry);
  }
  const directory = new Map((metadata.playerDirectory || []).map((player) => [String(player.entity), player]));
  const seen = new Set();
  const ancestors = [];
  let cursor = String(itemEntityId);
  for (let depth = 0; depth < 8 && !seen.has(cursor); depth++) {
    seen.add(cursor);
    const records = (byEntity.get(cursor) || []).sort((left, right) => left.t - right.t);
    if (!records.length) break;
    const first = records.find((entry) => entry.event === 'Spawn') || records[0];
    const current = records.at(-1);
    const player = directory.get(cursor);
    ancestors.push({ entity: cursor, definition: first.definition || current.definition || 'Unknown item',
      name: first.name || current.name || player?.name || null, player: player || null,
      firstSeenAt: first.t, firstEvent: first.event, firstHolder: first.holder ?? null,
      currentHolder: current.holder ?? null, history: records.filter((entry) => ['Spawn', 'Containment', 'DefChange', 'NameDelta', 'Throw', 'Parachuting', 'Despawn'].includes(entry.event)) });
    const parent = first.holder ?? null;
    if (parent == null || directory.has(String(parent))) {
      if (parent != null && directory.has(String(parent))) {
        const owner = directory.get(String(parent));
        ancestors.push({ entity: String(parent), definition: 'Character.Human', name: owner.name, player: owner,
          firstSeenAt: first.t, firstEvent: 'Held by player', firstHolder: null, currentHolder: null, history: [] });
      }
      break;
    }
    cursor = String(parent);
  }
  const item = ancestors[0];
  if (!item) return null;
  const lineage = ancestors.slice(1);
  const namedContainer = ancestors.find((entry) => entry.name && !entry.player);
  const owner = ancestors.find((entry) => entry.player);
  let assessment = 'The capture does not establish where this item was acquired or who later moved it.';
  if (owner) {
    const ownerEvents = await readArtifactChunks(id, 'events', Math.max(0, owner.firstSeenAt - 1_000), owner.firstSeenAt + 1_000, 30_000) || [];
    const parachuteType = (metadata.eventTypes || []).indexOf('Parachuting');
    const parachute = ownerEvents.some((event) => String(event[2]) === String(owner.entity) && event[1] === parachuteType);
    assessment = `First observed in ${owner.player.name}’s carried gear${parachute ? ' when they parachuted into the map' : ''}. This is the item’s initial recorded holder chain; the capture does not show who later moved it to its selected location or whether it came from a purchase.`;
  } else if (namedContainer) assessment = `First observed inside ${namedContainer.name}. The capture does not establish who later moved it or whether it came from a purchase.`;

  const release = item.history.filter((event) => event.event === 'Containment' && event.holder == null && event.x != null && event.y != null).at(-1);
  let localFire = null;
  if (release) {
    const eventRows = await readArtifactChunks(id, 'events', Math.max(0, release.t - 3_000), release.t + 3_000, 30_000) || [];
    const fireType = (metadata.eventTypes || []).indexOf('FireDelta');
    localFire = eventRows.filter((event) => event[1] === fireType && event[3] === release.layer
      && event[4] === release.x && event[5] === release.y && Math.abs(event[0] - release.t) <= 3_000
      && Number(event[6]?.fire_level) > 0).sort((left, right) => Math.abs(left[0] - release.t) - Math.abs(right[0] - release.t))[0] || null;
  }
  if (localFire) assessment += ' Fire was also recorded on the release tile at the time of the spill; that supports an environmental spill, but it does not identify who left the container there or started the fire.';
  return { entity: item.entity, definition: item.definition, name: item.name, selectedAt: at,
    history: item.history, lineage, assessment };
}

export async function readReplayTileContents(id, layer, x, y, atMs) {
  const metadata = await readReplayMeta(id);
  if (!metadata || !Number.isInteger(layer) || layer < 0 || layer >= (metadata.layers || 0)
    || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isFinite(Number(atMs))) return null;
  const at = Math.max(0, Math.min(metadata.durationMs || 0, Number(atMs)));
  const frameData = await readReplayFrames(id, Math.max(0, at - (metadata.frameIntervalMs || 200)), at, layer, { includeUnits: true });
  const frame = frameData?.frames?.filter((candidate) => candidate.t <= at).at(-1) || null;
  const map = metadata.mapId ? await getTerrainInfo(metadata.mapId) : null;
  const cellIndex = map && x >= 0 && y >= 0 && x < map.width && y < map.height ? layer * map.width * map.height + y * map.width + x : -1;
  const terrainIndex = cellIndex >= 0 && Buffer.isBuffer(map.terrain) ? map.terrain.readUInt16LE(cellIndex * 2) : cellIndex >= 0 ? Number(map.terrain?.[cellIndex]) : -1;
  const baseTerrain = map?.terrainPalette?.[terrainIndex]?.def || 'Unknown terrain';
  const changedTerrain = frame?.terrainTiles?.find((tile) => tile.layer === layer && tile.x === x && tile.y === y)?.definition;
  const terrain = changedTerrain || baseTerrain;
  const hole = (frame?.holes || []).some((tile) => tile.layer === layer && tile.x === x && tile.y === y);
  const structures = (frame?.structures || []).filter((structure) => structure.layer === layer
    && x >= structure.x && y >= structure.y && x < structure.x + (structure.width || 1) && y < structure.y + (structure.height || 1))
    .map((structure) => ({ definition: structure.definition, x: structure.x, y: structure.y,
      width: structure.width || 1, height: structure.height || 1, facing: structure.facing ?? null }));
  const units = (frame?.units || []).filter((unit) => unit.layer === layer && unit.x === x && unit.y === y)
    .map((unit) => ({ entity: unit.entity, definition: unit.definition, name: unit.name || null,
      playerId: unit.playerId ?? null, team: unit.team || null, state: unit.state || 'Unknown',
      rosterFlags: unit.rosterFlags ?? null, loadoutId: unit.loadoutId || null,
      isGreenSprout: Boolean(Number(unit.rosterFlags || 0) & 1),
      isErt: isErtUnit(unit) }));
  const latestItems = new Map();
  for (const entry of await readItemHistory(id, metadata)) {
    if (entry.t > at) break;
    latestItems.set(String(entry.entity), entry);
  }
  const items = [...latestItems.values()].filter((item) => item.event !== 'Despawn' && item.holder == null
    && item.layer === layer && item.x === x && item.y === y)
    .map((item) => ({ entity: String(item.entity), definition: item.definition || 'Unknown item',
      name: item.name || null, layer, x, y, at: item.t }));
  return { at, layer, x, y, terrain: { base: baseTerrain, current: terrain, changed: terrain !== baseTerrain, hole }, structures, units, items };
}

export async function readReplayPlayerTimeline(id, playerEntityId) {
  const metadata = await readReplayMeta(id);
  if (!metadata || !Number.isSafeInteger(Number(playerEntityId))) return null;
  const entity = String(playerEntityId);
  const person = (metadata.playerDirectory || []).find((player) => String(player.entity) === entity);
  if (!person) return null;
  const key = `${id}:${entity}`;
  if (playerTimelineCache.has(key)) return playerTimelineCache.get(key);

  const snapshotMs = metadata.characterSnapshotMs || 5_000;
  const snapshots = await readArtifactChunks(id, 'characters', 0, metadata.durationMs || 0, 30_000) || [];
  const samples = snapshots.flatMap((snapshot) => {
    const player = snapshot.players?.find((candidate) => String(candidate.entity) === entity);
    return player?.position ? [{ at: snapshot.t, floor: player.position.floor, x: player.position.x, y: player.position.y }] : [];
  }).sort((left, right) => left.at - right.at);
  const margin = Math.max(1_000, Math.floor(snapshotMs / 2));
  const unknown = [];
  const addUnknown = (from, to) => {
    const start = Math.max(0, Math.round(from)), end = Math.min(metadata.durationMs || 0, Math.round(to));
    if (end > start) unknown.push({ from: start, to: end });
  };
  if (samples.length) {
    addUnknown(0, samples[0].at - margin);
    for (let index = 1; index < samples.length; index++) {
      const previous = samples[index - 1], current = samples[index];
      if (current.at - previous.at > snapshotMs * 2) addUnknown(previous.at + margin, current.at - margin);
    }
    addUnknown(samples.at(-1).at + margin, metadata.durationMs || 0);
  } else addUnknown(0, metadata.durationMs || 0);

  const eventTypes = metadata.eventTypes || [];
  const events = await readArtifactChunks(id, 'events', 0, metadata.durationMs || 0, 30_000) || [];
  const markers = [];
  let priorLife = null;
  for (const event of events) {
    if (String(event[2]) !== entity) continue;
    const kind = eventTypes[event[1]] || '';
    const state = event[6]?.life?.state;
    if (kind === 'HealthDelta' && state) {
      const wasDown = priorLife === 'Unconscious' || priorLife === 'Critical';
      const isDown = state === 'Unconscious' || state === 'Critical';
      if (isDown && !wasDown) markers.push({ at: event[0], kind: 'Downed', category: 'player-medical' });
      else if (state === 'Alive' && wasDown) markers.push({ at: event[0], kind: 'Revived', category: 'player-medical' });
      else if (state === 'Dead' && priorLife !== 'Dead') markers.push({ at: event[0], kind: 'Died', category: 'player-medical' });
      priorLife = state;
    } else if (kind === 'Spawn' || kind === 'Parachuting' || /Vehicle|Eject|Respawn/i.test(kind)) {
      const label = kind === 'Spawn' ? 'Spawned' : kind === 'Parachuting' ? 'Parachuted' : kind.replace(/([a-z])([A-Z])/g, '$1 $2');
      markers.push({ at: event[0], kind: label, category: 'player' });
    }
  }
  const result = { player: person, samples, unknown, markers };
  playerTimelineCache.set(key, result);
  while (playerTimelineCache.size > 6) playerTimelineCache.delete(playerTimelineCache.keys().next().value);
  return result;
}

export async function readReplayEventWindow(id, fromMs, toMs) {
  const metadata = await readReplayMeta(id);
  if (metadata) {
    const from = Math.max(0, Number(fromMs) || 0), to = Math.max(from, Number(toMs) || from);
    const events = await readArtifactChunks(id, 'events', from, to, 30_000);
    return { from, to, eventTypes: metadata.eventTypes || [], total: events.filter((event) => event[0] >= from && event[0] <= to).length,
      events: events.filter((event) => event[0] >= from && event[0] <= to) };
  }
  const capture = await readReplayCapture(id);
  if (!capture) return null;
  const from = capture.start + Math.max(0, Number(fromMs) || 0);
  const to = capture.start + Math.max(fromMs || 0, Number(toMs) || 0);
  let low = 0, high = capture.logEvents.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (capture.logEvents[mid][0] < from) low = mid + 1;
    else high = mid;
  }
  const start = low;
  high = capture.logEvents.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (capture.logEvents[mid][0] <= to) low = mid + 1;
    else high = mid;
  }
  const end = low;
  return {
    from: Math.max(0, Number(fromMs) || 0),
    to: Math.max(fromMs || 0, Number(toMs) || 0),
    eventTypes: capture.eventTypes,
    total: end - start,
    events: capture.logEvents.slice(start, end).map((event) => [event[0] - capture.start, ...event.slice(1)]),
  };
}

export async function readReplayEventDetail(id, offset, chunkIndex, eventIndex) {
  const file = capturePath(id);
  if (!file || !Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(chunkIndex) || chunkIndex < 0
    || !Number.isInteger(eventIndex) || eventIndex < 0) return null;
  let info;
  try { info = await stat(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (offset >= info.size) return null;
  const input = createReadStream(file, { encoding: 'utf8', start: offset, end: Math.min(info.size - 1, offset + 2_000_000) });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      const row = JSON.parse(line);
      const event = row.chunks?.[chunkIndex]?.events?.[eventIndex];
      if (!event) return null;
      return { time: row.time, message: row.message, messageId: row.message_id, event };
    }
  } catch { return null; }
  return null;
}
