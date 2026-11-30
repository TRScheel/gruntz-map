import { readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export const gameRoot = process.env.AHWOO_GAME_DIR || path.join(os.homedir(), 'Games/Ahwoo/Gruntz');
const mapRoot = path.join(gameRoot, 'Content/Core/Maps');
const defsRoot = path.join(gameRoot, 'Content/Core/Defs');
const mapIds = ['BR135', 'LV376', 'LV759', 'LV976'];
const mapCache = new Map();

const attribute = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? '';

function xmlElements(xml, section, itemTag) {
  const body = xml.match(new RegExp(`<${section}\\b[^>]*>([\\s\\S]*?)<\\/${section}>`))?.[1];
  if (!body) return [];
  return [...body.matchAll(new RegExp(`<${itemTag}\\b[^>]*\\/?\\s*>`, 'g'))]
    .map(([tag]) => Object.fromEntries([...tag.matchAll(/([\w]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])));
}

function parseMapHeader(xml) {
  const tag = xml.match(/<Map\b[^>]*>/)?.[0];
  if (!tag) throw new Error('Map XML is missing its root Map element');
  return {
    id: attribute(tag, 'Id'),
    name: attribute(tag, 'Name'),
    width: Number(attribute(tag, 'Width')),
    height: Number(attribute(tag, 'Height')),
    layers: Number(attribute(tag, 'Layers')),
    defaultLayer: Number(attribute(tag, 'DefaultLayer') || 1),
    grid: attribute(tag, 'Grid'),
  };
}

function classify(def) {
  if (/Obj\.Item\.Spacecash|Obj\.Item\.Moneybag/i.test(def)) return 'cash';
  if (/^Obj\.Item\./i.test(def)) return 'items';
  if (/Obj\.Effect\.Decal|Obj\.Effect\./i.test(def)) return 'details';
  if (/Obj\.Structure\.Water\./i.test(def)) return 'water';
  if (/Flora|Grass|Plant|Tree|Vines|Mushroom|Reeds|Bush/i.test(def)) return 'vegetation';
  return 'structures';
}

async function parseLandmarks(id) {
  let xml;
  try {
    xml = await readFile(path.join(defsRoot, `Spawns.${id}.xml`), 'utf8');
  } catch {
    return [];
  }
  const landmarks = [];
  for (const [, spawnTag, body] of xml.matchAll(/<Spawn\b([^>]*)>([\s\S]*?)<\/Spawn>/g)) {
    const tiles = [...body.matchAll(/<Tile\b([^>]*)\/>/g)].map(([, tile]) => ({
      x: Number(attribute(tile, 'X')),
      y: Number(attribute(tile, 'Y')),
      layer: Number(attribute(tile, 'Layer')),
    }));
    if (!tiles.length) continue;
    landmarks.push({
      id: attribute(spawnTag, 'Id'),
      name: attribute(spawnTag, 'Name') || attribute(spawnTag, 'Id'),
      tiles,
      layers: [...new Set(tiles.map((tile) => tile.layer))].sort((a, b) => a - b),
      x: tiles.reduce((sum, tile) => sum + tile.x, 0) / tiles.length,
      y: tiles.reduce((sum, tile) => sum + tile.y, 0) / tiles.length,
    });
  }
  return landmarks;
}

function decodeGrid(bytes, map, palette) {
  if (bytes.toString('ascii', 0, 4) !== 'GMAP' || bytes.readUInt32LE(4) !== 3) {
    throw new Error(`${map.id} uses an unsupported grid format`);
  }

  // GMAP v3 stores placed palette entries as <x, y, floor, palette index>
  // uint16 tuples at EOF, followed by a six-byte trailer.
  let offset = bytes.length - 14;
  while (offset >= 12) {
    const x = bytes.readUInt16LE(offset);
    const y = bytes.readUInt16LE(offset + 2);
    const layer = bytes.readUInt16LE(offset + 4);
    const paletteIndex = bytes.readUInt16LE(offset + 6);
    if (x >= map.width || y >= map.height || layer >= map.layers || paletteIndex >= palette.length) break;
    offset -= 8;
  }
  const start = offset + 8;
  if (start >= bytes.length - 6 || (bytes.length - 6 - start) % 8 !== 0) {
    throw new Error(`Could not find the GMAP v3 placement block for ${map.id}`);
  }
  return bytes.subarray(start, bytes.length - 6);
}

function decodeTerrain(bytes, map, placementStart) {
  const cellCount = map.width * map.height;
  const layers = Array.from({ length: map.layers }, () => {
    const cells = new Uint16Array(cellCount);
    cells.fill(0xffff);
    return cells;
  });
  let found = 0;

  // GMAP v3 stores each present floor as a run count followed by
  // <run length, turf palette index> uint16 pairs. Other map sections sit
  // between these streams, so locate each complete width-by-height stream.
  for (let offset = 8; offset + 8 < placementStart && found < map.layers; offset += 2) {
    const runCount = bytes.readUInt32LE(offset);
    const end = offset + 4 + runCount * 4;
    if (!runCount || runCount > cellCount || end > placementStart) continue;
    const firstLength = bytes.readUInt16LE(offset + 4);
    const firstTurf = bytes.readUInt16LE(offset + 6);
    const lastLength = bytes.readUInt16LE(end - 4);
    const lastTurf = bytes.readUInt16LE(end - 2);
    if (!firstLength || !lastLength || firstTurf >= map.terrainPalette.length || lastTurf >= map.terrainPalette.length) continue;

    let total = 0;
    let valid = true;
    for (let run = 0, cursor = offset + 4; run < runCount; run++, cursor += 4) {
      const length = bytes.readUInt16LE(cursor);
      const turf = bytes.readUInt16LE(cursor + 2);
      total += length;
      if (!length || turf >= map.terrainPalette.length || total > cellCount) { valid = false; break; }
    }
    if (!valid || total !== cellCount) continue;

    const cells = layers[found++];
    let cursor = 0;
    for (let run = 0, source = offset + 4; run < runCount; run++, source += 4) {
      const length = bytes.readUInt16LE(source);
      cells.fill(bytes.readUInt16LE(source + 2), cursor, cursor + length);
      cursor += length;
    }
    offset = end - 2;
  }
  // Maps with a single terrain stream use it for their declared default floor.
  // Keep it at that floor instead of treating the stream as floor 0 and later
  // falling back to it when the default floor is selected.
  const terrainFloors = found === 1 && map.defaultLayer > 0 && map.defaultLayer < map.layers
    ? [map.defaultLayer]
    : layers.map((_, layer) => layer).slice(0, found);
  const allCells = new Uint16Array(cellCount * map.layers);
  allCells.fill(0xffff);
  layers.slice(0, found).forEach((cells, index) => allCells.set(cells, terrainFloors[index] * cellCount));
  return Buffer.from(allCells.buffer);
}

async function loadMap(id) {
  if (mapCache.has(id)) return mapCache.get(id);
  if (!mapIds.includes(id)) throw new Error(`Unknown map: ${id}`);
  const promise = (async () => {
    const xml = await readFile(path.join(mapRoot, `${id}.xml`), 'utf8');
    const metadata = parseMapHeader(xml);
    const terrainPalette = xmlElements(xml, 'TurfPalette', 'T').map((entry) => ({ def: entry.Def || 'Unknown' }));
    const palette = xmlElements(xml, 'SpawnPalette', 'S').map((entry) => ({
      def: entry.Def || 'Unknown',
      category: classify(entry.Def || ''),
    }));
    const grid = await readFile(path.join(mapRoot, metadata.grid));
    const placements = decodeGrid(grid, metadata, palette);
    const terrain = decodeTerrain(grid, { ...metadata, terrainPalette }, grid.length - 6 - placements.length);
    const countsByLayer = Array.from({ length: metadata.layers }, () => ({
      structures: 0, vegetation: 0, details: 0, items: 0, cash: 0, water: 0,
    }));
    const cashTypes = new Map();
    for (let offset = 0; offset < placements.length; offset += 8) {
      const layer = placements.readUInt16LE(offset + 4);
      const entry = palette[placements.readUInt16LE(offset + 6)];
      if (!entry || !countsByLayer[layer]) continue;
      countsByLayer[layer][entry.category]++;
      if (entry.category === 'cash') cashTypes.set(entry.def, (cashTypes.get(entry.def) || 0) + 1);
    }
    const landmarks = await parseLandmarks(id);
    return {
      metadata,
      terrainPalette,
      terrain,
      palette,
      placements,
      landmarks,
      countsByLayer,
      itemCount: placements.length / 8,
      cashCount: countsByLayer.reduce((sum, count) => sum + count.cash, 0),
      cashTypes: [...cashTypes].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    };
  })();
  mapCache.set(id, promise);
  try {
    return await promise;
  } catch (error) {
    mapCache.delete(id);
    throw error;
  }
}

function summary(map) {
  return {
    ...map.metadata,
    itemCount: map.itemCount,
    cashCount: map.cashCount,
    countsByLayer: map.countsByLayer,
    landmarks: map.landmarks,
  };
}

export async function getMaps() {
  return Promise.all(mapIds.map(async (id) => summary(await loadMap(id))));
}

export async function getMapDetails(id) {
  const map = await loadMap(id);
  return {
    ...summary(map),
    palette: map.palette,
    terrainPalette: map.terrainPalette,
    cashTypes: map.cashTypes,
  };
}

export async function getPlacements(id) {
  return (await loadMap(id)).placements;
}

export async function getTerrain(id) {
  return (await loadMap(id)).terrain;
}

export function getHealth() {
  return { ok: true, gameRoot };
}
