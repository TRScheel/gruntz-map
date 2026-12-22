import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const captureDirectory = path.join(projectRoot, 'packet-log/captures');
const cache = new Map();
const actorDefinition = /^(?:Character\.|Mob\.|Enemy\.|Creature\.|Zombie\.|Xeno\.|Pavn\.|PAVN\.|Anomaly\.)/i;

function capturePath(id) {
  if (!/^[\w-]+$/.test(id)) return null;
  return path.join(captureDirectory, `${id}.jsonl`);
}

export async function listReplayCaptures() {
  let names;
  try {
    names = await readdir(captureDirectory);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const entries = await Promise.all(names.filter((name) => /^gruntz-[\w-]+\.jsonl$/.test(name)).map(async (name) => {
    const info = await stat(path.join(captureDirectory, name));
    return {
      id: name.slice(0, -'.jsonl'.length),
      label: name.replace(/^gruntz-/, '').replace(/\.jsonl$/, '').replace(/T/, ' '),
      bytes: info.size,
      modified: info.mtime.toISOString(),
    };
  }));
  return entries.sort((left, right) => right.modified.localeCompare(left.modified));
}

export async function readReplayCapture(id) {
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
    const keys = ['entity_name', 'definition', 'name', 'text', 'rounds', 'capacity_u', 'temperature_c', 'impact_kind', 'zone', 'gun_definition', 'ammo_definition', 'life', 'systemic', 'organs', 'limbs', 'reagents', 'amount_u', 'holder', 'slot', 'facing', 'move_ticks', 'phase', 'reason', 'kind'];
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
    if (row.message === 'MapAssigned') {
      const payload = Buffer.from(row.payload_b64 || '', 'base64').toString('latin1');
      const mapId = row.map_id || payload.match(/\b[A-Z]{2,}\d{2,}\b/)?.[0];
      if (mapId) mapAssignments.push({ time: timestamp, mapId, source: 'network assignment' });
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

        if (entity == null || !['Spawn', 'Enter', 'Move', 'Leave', 'Despawn', 'DefChange'].includes(kind)) continue;
        const actorDefinitionName = event.entity_name || definitions.get(entity) || '';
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

export async function readReplayEventWindow(id, fromMs, toMs) {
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
