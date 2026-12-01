import { readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { deflateSync, zstdDecompressSync } from 'node:zlib';

export const gameRoot = process.env.AHWOO_GAME_DIR || path.join(os.homedir(), 'Games/Ahwoo/Gruntz');
const mapRoot = path.join(gameRoot, 'Content/Core/Maps');
const defsRoot = path.join(gameRoot, 'Content/Core/Defs');
const atlasRoot = path.join(gameRoot, 'Content/Core/Atlas');
const mapIds = ['BR135', 'LV376', 'LV759', 'LV976'];
const mapCache = new Map();
let atlasStatesPromise;
const atlasPngCache = new Map();
const atlasScale = 2;

const attribute = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? '';

function xmlElements(xml, section, itemTag) {
  const body = xml.match(new RegExp(`<${section}\\b[^>]*>([\\s\\S]*?)<\\/${section}>`))?.[1];
  if (!body) return [];
  return [...body.matchAll(new RegExp(`<${itemTag}\\b[^>]*\\/?\\s*>`, 'g'))]
    .map(([tag]) => Object.fromEntries([...tag.matchAll(/([\w]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])));
}

function parseAttributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
}

async function getAtlasStates() {
  if (!atlasStatesPromise) {
    atlasStatesPromise = readFile(path.join(atlasRoot, 'atlas.xml'), 'utf8').then((xml) => {
      const states = new Map();
      for (const [, attributes, body] of xml.matchAll(/<State\b([^>]*)>([\s\S]*?)<\/State>/g)) {
        const state = parseAttributes(attributes);
        const frames = [...body.matchAll(/<F\b([^>]*)\/>/g)].map(([, frame]) => {
          const values = parseAttributes(frame);
          return Object.fromEntries(Object.entries(values).map(([key, value]) => [key.toLowerCase(), Number(value)]));
        });
        if (state.Key && frames.length) states.set(state.Key, {
          frameWidth: Number(state.FrameW || 32),
          frameHeight: Number(state.FrameH || 32),
          frameCount: Number(state.Frames || 1),
          directions: Number(state.Dirs || 1),
          frames,
        });
      }
      return states;
    });
  }
  return atlasStatesPromise;
}

async function attachSprite(entry) {
  if (!entry.icon || !entry.state) return { ...entry, sprite: null };
  const state = (await getAtlasStates()).get(`${entry.icon}:${entry.state}`);
  if (!state) return { ...entry, sprite: null };
  const direction = ((Number(entry.dir) || 0) % 8 + 8) % 8;
  const directionIndex = state.directions === 1 ? 0 : Math.round(direction * state.directions / 8) % state.directions;
  const frame = state.frames[directionIndex * state.frameCount];
  if (!frame) return { ...entry, sprite: null };
  return {
    ...entry,
    sprite: {
      page: frame.page,
      x: frame.x, y: frame.y, width: frame.w, height: frame.h,
      offsetX: frame.ox || 0, offsetY: frame.oy || 0,
      frameWidth: state.frameWidth, frameHeight: state.frameHeight,
    },
  };
}

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function pngChunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crcInput = Buffer.concat([name, data]);
  let crc = 0xffffffff;
  for (const byte of crcInput) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, name, data, checksum]);
}

function encodePng(pixels, width, height) {
  const rowBytes = width * 4;
  const scanlines = Buffer.alloc((rowBytes + 1) * height);
  for (let row = 0; row < height; row++) pixels.copy(scanlines, row * (rowBytes + 1) + 1, row * rowBytes, (row + 1) * rowBytes);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(scanlines)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export async function getAtlasPagePng(page) {
  if (!Number.isInteger(page) || page < 0 || page > 4) throw new Error(`Unknown atlas page: ${page}`);
  if (!atlasPngCache.has(page)) {
    atlasPngCache.set(page, (async () => {
      const bytes = await readFile(path.join(atlasRoot, `page${page}.ktx2`));
      const width = bytes.readUInt32LE(20), height = bytes.readUInt32LE(24);
      const compression = bytes.readUInt32LE(44);
      if (bytes.readUInt32LE(12) !== 37 || compression !== 2) throw new Error(`Unsupported atlas texture format on page ${page}`);
      const offset = Number(bytes.readBigUInt64LE(80)), length = Number(bytes.readBigUInt64LE(88));
      const source = zstdDecompressSync(bytes.subarray(offset, offset + length));
      const scaledWidth = width / atlasScale, scaledHeight = height / atlasScale;
      const scaled = Buffer.alloc(scaledWidth * scaledHeight * 4);
      for (let y = 0; y < scaledHeight; y++) for (let x = 0; x < scaledWidth; x++) {
        let alpha = 0, red = 0, green = 0, blue = 0;
        for (let dy = 0; dy < atlasScale; dy++) for (let dx = 0; dx < atlasScale; dx++) {
          const from = ((y * atlasScale + dy) * width + x * atlasScale + dx) * 4;
          const a = source[from + 3] / 255;
          alpha += source[from + 3];
          red += source[from] * a; green += source[from + 1] * a; blue += source[from + 2] * a;
        }
        const to = (y * scaledWidth + x) * 4;
        scaled[to + 3] = Math.round(alpha / (atlasScale * atlasScale));
        if (alpha) {
          scaled[to] = Math.round(red * 255 / alpha);
          scaled[to + 1] = Math.round(green * 255 / alpha);
          scaled[to + 2] = Math.round(blue * 255 / alpha);
        }
      }
      return encodePng(scaled, scaledWidth, scaledHeight);
    })());
  }
  return atlasPngCache.get(page);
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
  const allCells = new Uint16Array(cellCount * map.layers);
  layers.forEach((cells, layer) => allCells.set(cells, layer * cellCount));
  return Buffer.from(allCells.buffer);
}

async function loadMap(id) {
  if (mapCache.has(id)) return mapCache.get(id);
  if (!mapIds.includes(id)) throw new Error(`Unknown map: ${id}`);
  const promise = (async () => {
    const xml = await readFile(path.join(mapRoot, `${id}.xml`), 'utf8');
    const metadata = parseMapHeader(xml);
    const terrainPalette = xmlElements(xml, 'TurfPalette', 'T').map((entry) => ({
      def: entry.Def || 'Unknown', icon: entry.Icon || '', state: entry.State || '', dir: Number(entry.Dir || 0),
    }));
    const palette = xmlElements(xml, 'SpawnPalette', 'S').map((entry) => ({
      def: entry.Def || 'Unknown',
      category: classify(entry.Def || ''),
      icon: entry.Icon || '',
      state: entry.State || '',
      dir: Number(entry.Dir || 0),
      pixelX: Number(entry.PixelX || 0),
      pixelY: Number(entry.PixelY || 0),
      color: entry.Color || '',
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
  const palette = await Promise.all(map.palette.map(attachSprite));
  return {
    ...summary(map),
    palette,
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
