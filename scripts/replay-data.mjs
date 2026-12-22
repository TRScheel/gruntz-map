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
  const events = [];
  let captureStart = Infinity;
  let captureEnd = -Infinity;
  for await (const line of lines) {
    if (!line) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (!Array.isArray(row.chunks)) continue;
    const timestamp = Date.parse(row.time);
    if (!Number.isFinite(timestamp)) continue;
    captureStart = Math.min(captureStart, timestamp);
    captureEnd = Math.max(captureEnd, timestamp);
    for (const chunk of row.chunks) {
      for (const event of chunk.events || []) {
        const entity = event.entity;
        const kind = event.event;
        if (entity == null || !['Spawn', 'Enter', 'Move', 'Leave', 'Despawn', 'DefChange'].includes(kind)) continue;
        if (kind === 'Spawn' || kind === 'Enter' || kind === 'DefChange') {
          if (Number.isInteger(event.definition)) definitions.set(entity, event.entity_name || String(event.definition));
        }
        const definition = event.entity_name || definitions.get(entity) || '';
        if (definition && !actorDefinition.test(definition)) {
          if (kind === 'Leave' || kind === 'Despawn') definitions.delete(entity);
          continue;
        }
        const x = Number.isFinite(event.x) ? event.x
          : Number.isFinite(event.chunk_tile_x) && Number.isFinite(event.chunk_x) ? event.chunk_x * 16 + event.chunk_tile_x : null;
        const y = Number.isFinite(event.y) ? event.y
          : Number.isFinite(event.chunk_tile_y) && Number.isFinite(event.chunk_y) ? event.chunk_y * 16 + event.chunk_tile_y : null;
        const action = ({ Spawn: 0, Enter: 0, Move: 1, Leave: 2, Despawn: 2, DefChange: 3 })[kind];
        events.push([timestamp, action, entity, event.layer ?? chunk.layer, x, y,
          event.entity_name || definitions.get(entity) || '', event.facing ?? null, event.visual_state ?? null]);
        if (kind === 'Leave' || kind === 'Despawn') definitions.delete(entity);
      }
    }
  }
  events.sort((a, b) => a[0] - b[0]);
  if (!Number.isFinite(captureStart)) return { id, events: [], durationMs: 0 };
  const data = { id, start: captureStart, end: captureEnd, durationMs: captureEnd - captureStart, events };
  cache.clear();
  cache.set(id, { size: info.size, mtime: info.mtimeMs, data });
  return data;
}
