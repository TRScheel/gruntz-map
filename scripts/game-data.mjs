import { open, readFile, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync, zstdDecompressSync } from 'node:zlib';
import { createHazardLookup, mergeHazards } from './map-hazards.mjs';
import { createItemComparisons } from './item-comparisons.mjs';
import { createDefinitionResolver, readDefinitionTree } from './definition-xml.mjs';
import { createLoadoutPresets } from './loadout-presets.mjs';
import { createLoadoutSources } from './loadout-sources.mjs';
import { groupCatalogItems } from './item-catalog-groups.mjs';
import { itemDefinitionBucket, itemDefinitionBucketCount } from '../src/item-definition-bucket.js';
import { spacecashDenomination, spacecashId } from '../src/item-search.js';
import { enemySpriteDefinitions } from '../src/enemy-guide-data.js';
import { reactions } from '../src/chemistry-medicines.js';
import { boozeDispenserReagents, dispenserReagents, sodaDispenserReagents, atmReagents, stockedMedicines, grinderSamples } from '../src/chemistry-practice.js';

const defaultGameRoot = path.join(os.homedir(), 'Games/Ahwoo/Gruntz');
const localSettingsPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../packet-log/settings.local.json');
let configuredGameRoot = '';
try {
  configuredGameRoot = JSON.parse(readFileSync(localSettingsPath, 'utf8')).gameDirectory || '';
} catch { /* The local setup file is optional; use the default path or environment override. */ }
export const gameRoot = process.env.AHWOO_GAME_DIR || configuredGameRoot || defaultGameRoot;
const mapRoot = path.join(gameRoot, 'Content/Core/Maps');
const defsRoot = path.join(gameRoot, 'Content/Core/Defs');
const convertedDefsRoot = path.join(gameRoot, 'Content/Core/Converted/Defs');
const atlasRoot = path.join(gameRoot, 'Content/Core/Atlas');
const playableMapIds = ['BR135', 'LV376', 'LV759', 'LV976'];
const disabledMapIds = ['ALMAYER', 'CAPE'];
const mapIds = [...playableMapIds, ...disabledMapIds];
const mapCache = new Map();
let atlasStatesPromise;
let turfDiggingPromise;
let turfDurabilityPromise;
let gameDefinitionsPromise;
let modePointReferencesPromise;
let aircraftProfilesPromise;
let itemCatalogPromise;
let foodGuidePromise;
let itemDefinitionBucketsPromise;
let itemComparisonsPromise;
let loadoutPresetsPromise;
let loadoutIndexPromise;
let turfDefinitionIndexPromise;
let explosionDefinitionIndexPromise;
let roundEndDefinitionIndexesPromise;
let loadoutSourcesPromise;
let enemySpritesPromise;
let enemySpriteLayersPromise;
const atlasPngCache = new Map();
const enemyPortraitCache = new Map();
const atlasScale = 2;
const gameTilePixels = 32;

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

function tailRotorTiles(box, frame) {
  const left = Number(box.X) - Number(frame?.OriginX);
  const top = Number(box.Y) - Number(frame?.OriginY);
  const width = Number(box.Width), height = Number(box.Height);
  if (![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return [];
  // Collision boxes use sprite pixels. Include each tile the box overlaps,
  // using the frame origin to align it with the top-left tile of the hull.
  const tiles = [];
  for (let y = Math.floor(top / gameTilePixels); y < Math.ceil((top + height) / gameTilePixels); y++) {
    for (let x = Math.floor(left / gameTilePixels); x < Math.ceil((left + width) / gameTilePixels); x++) {
      tiles.push([x, y]);
    }
  }
  return tiles;
}

export function getAircraftProfiles() {
  aircraftProfilesPromise ??= readFile(path.join(defsRoot, 'Vehicles.xml'), 'utf8').then((xml) => {
    const vehicles = new Map([...xml.matchAll(/<Vehicle\s+([^>]+)>([\s\S]*?)<\/Vehicle>/g)]
      .map(([, tag, body]) => [attribute(tag, 'Id'), body]));
    const hulls = new Map([...xml.matchAll(/<VehicleHull\s+([^>]+)>/g)]
      .map(([, tag]) => [attribute(tag, 'Def'), parseAttributes(tag)]));
    const families = [
      { id: 'little-bird', label: 'Little Bird', def: 'Vehicle.MH6J' },
      { id: 'huey', label: 'Huey', def: 'Vehicle.UH1H' },
      { id: 'cobra', label: 'Cobra', def: 'Vehicle.AH1G' },
    ];
    return families.flatMap(({ id, label, def }) => {
      const hull = hulls.get(def);
      const width = Number(hull?.Width), height = Number(hull?.Height);
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return [];
      const body = vehicles.get(def) || '';
      const frames = new Map([...body.matchAll(/<Frame\s+([^>]+)>/g)].map(([, tag]) => {
        const frame = parseAttributes(tag);
        return [frame.Heading, frame];
      }));
      const tailBoxes = xmlElements(body, 'Collision', 'Box').filter(({ Part }) => Part === 'TailRotor');
      const clearance = {};
      for (const { Heading, X, Y, Rows } of xmlElements(body, 'Clearance', 'Tiles')) {
        const x = Number(X), y = Number(Y);
        if (!Number.isInteger(x) || !Number.isInteger(y) || !/^[.#]+(?:\|[.#]+)*$/.test(Rows || '')) continue;
        const tail = tailBoxes.filter((box) => box.Heading === Heading)
          .flatMap((box) => tailRotorTiles(box, frames.get(Heading)));
        if (!tail.length) continue;
        const landing = Rows.split('|').flatMap((row, dy) =>
          Array.from(row).flatMap((tile, dx) => tile === '#' ? [[x + dx, y + dy]] : []));
        clearance[Heading] = [...new Map([...landing, ...tail].map((tile) => [tile.join(','), tile])).values()];
      }
      if (!['North', 'South', 'East', 'West'].every((heading) => clearance[heading]?.length)) return [];
      return [{ id, label, def, width, height, clearance }];
    });
  }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return aircraftProfilesPromise;
}

export async function getVehicleFootprints() {
  const files = ['Vehicles.xml', 'M113.xml'];
  const xmlFiles = await Promise.all(files.map((file) => readFile(path.join(defsRoot, file), 'utf8').catch(() => '')));
  const vehicleDefinitions = new Map([...xmlFiles[0].matchAll(/<Vehicle\s+([^>]+)>([\s\S]*?)<\/Vehicle>/g)]
    .map(([, tag, body]) => {
      const definition = parseAttributes(tag);
      return [definition.Id, { body, parent: definition.Parent }];
    }));
  const hulls = xmlFiles.flatMap((xml) => [...xml.matchAll(/<VehicleHull\s+([^>]+)>/g)].flatMap(([, tag]) => {
    const attributes = parseAttributes(tag);
    const width = Number(attributes.Width), height = Number(attributes.Height);
    const def = attributes.Def;
    return def && Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0
      ? [{ def: def.replace(/^Obj\./, '').replace(/\.Hull$/, ''), width, height }]
      : [];
  }));
  const layoutByDefinition = new Map([
    ['Vehicle.UH1H', 'UH1H'], ['Vehicle.UH1H.M60', 'UH1H'],
    ['Vehicle.MH6J', 'MH6J'], ['Vehicle.AH6J', 'MH6J'],
    ['Vehicle.AH1G', 'AH1G'], ['Vehicle.M113', 'M113'], ['Vehicle.M113.M60', 'M113'],
  ]);
  const layoutIds = [...new Set(hulls.map(({ def }) => layoutByDefinition.get(def)).filter(Boolean))];
  const layouts = new Map();
  for (const id of layoutIds) {
    const xml = await readFile(path.join(mapRoot, `${id}.xml`), 'utf8');
    const metadata = { ...parseMapHeader(xml), areaPalette: xmlElements(xml, 'AreaPalette', 'A') };
    const terrainPalette = xmlElements(xml, 'TurfPalette', 'T').map((entry) => ({ def: entry.Def || 'Unknown' }));
    const spawnPalette = xmlElements(xml, 'SpawnPalette', 'S');
    const grid = await readFile(path.join(mapRoot, metadata.grid));
    const terrain = decodeGrid(grid, metadata, spawnPalette, terrainPalette).terrain;
    const interiorTiles = [];
    const standableTerrain = /^(?:Turf\.Vehicle\.(?:Floor|Door(?:\.NoMount)?|Canopy\.[^.]+))$/i;
    for (let y = 0; y < metadata.height; y++) for (let x = 0; x < metadata.width; x++) {
      const terrainId = terrain.readUInt16LE((y * metadata.width + x) * 2);
      if (standableTerrain.test(terrainPalette[terrainId]?.def || '')) interiorTiles.push({ x, y });
    }
    layouts.set(id, interiorTiles);
  }
  return hulls.map((hull) => {
    let vehicle = vehicleDefinitions.get(hull.def);
    let northFrame = null, northTailBox = null;
    const visited = new Set();
    while (vehicle && !visited.has(vehicle)) {
      visited.add(vehicle);
      northFrame = [...vehicle.body.matchAll(/<Frame\s+([^>]+?)\s*\/>/g)]
        .map(([, tag]) => parseAttributes(tag)).find(({ Heading }) => Heading === 'North') || northFrame;
      northTailBox = xmlElements(vehicle.body, 'Collision', 'Box')
        .find(({ Heading, Part }) => Heading === 'North' && Part === 'TailRotor') || northTailBox;
      if (northFrame && northTailBox) break;
      vehicle = vehicleDefinitions.get(vehicle.parent);
    }
    let tailStrikeBounds = null;
    if (northFrame && northTailBox) {
      const left = Number(northTailBox.X) - Number(northFrame.OriginX);
      const top = Number(northTailBox.Y) - Number(northFrame.OriginY);
      const width = Number(northTailBox.Width);
      const height = Number(northTailBox.Height);
      if ([left, top, width, height].every(Number.isFinite) && width > 0 && height > 0) {
        // Keep the sprite-pixel rectangle intact. Rasterizing relative to the
        // origin here loses the vehicle pose's fractional tile offset and can
        // shift the displayed tail rotor box sideways by a tile.
        tailStrikeBounds = { x: left / gameTilePixels, y: top / gameTilePixels,
          width: width / gameTilePixels, height: height / gameTilePixels };
      }
    }
    return { ...hull, interiorTiles: layouts.get(layoutByDefinition.get(hull.def)) || [], tailStrikeBounds };
  });
}

export async function getReplayVehicleSprites() {
  const [xml, atlasStates] = await Promise.all([
    readFile(path.join(defsRoot, 'Vehicles.xml'), 'utf8'), getAtlasStates(),
  ]);
  const vehicles = new Map([...xml.matchAll(/<Vehicle\s+([^>]+)>([\s\S]*?)<\/Vehicle>/g)]
    .map(([, tag, body]) => [attribute(`<Vehicle ${tag}>`, 'Id'), { tag: `<Vehicle ${tag}>`, body }]));
  const hulls = new Map([...xml.matchAll(/<VehicleHull\s+([^>]+)>/g)]
    .map(([, tag]) => [attribute(tag, 'Def'), parseAttributes(tag)]));
  const directionIndices = { North: 1, East: 2, South: 0, West: 3 };
  const profileIds = ['Vehicle.UH1H', 'Vehicle.MH6J', 'Vehicle.AH1G'];
  return profileIds.flatMap((id) => {
    const vehicle = vehicles.get(id);
    const hull = hulls.get(id);
    if (!vehicle || !hull) return [];
    const tag = vehicle.tag;
    const body = vehicle.body;
    const icon = attribute(tag, 'Icon');
    const frameOrigins = Object.fromEntries([...body.matchAll(/<Frame\s+([^>]+?)\s*\/>/g)].map(([, frameTag]) => {
      const frame = parseAttributes(frameTag);
      return [frame.Heading, { x: Number(frame.OriginX), y: Number(frame.OriginY) }];
    }));
    const pivotRow = Number(body.match(/<Pivot\s+([^>]+?)\s*\/>/)?.[1]?.match(/\bRow="(\d+)"/)?.[1]);
    const stateNames = {
      body: attribute(body.match(/<Body\s+([^>]+?)\s*\/>/)?.[1] || '', 'State'),
      bodyOverlay: attribute(body.match(/<BodyOverlay\s+([^>]+?)\s*\/>/)?.[1] || '', 'State'),
      interior: attribute(body.match(/<Interior\s+([^>]+?)\s*\/>/)?.[1] || '', 'State'),
      interiorOverlay: attribute(body.match(/<InteriorOverlay\s+([^>]+?)\s*\/>/)?.[1] || '', 'State'),
      top: attribute(body.match(/<Top\s+([^>]+?)\s*\/>/)?.[1] || '', 'State'),
      rotorStopped: attribute(body.match(/<Rotor\s+([^>]+?)>/)?.[1] || '', 'Stopped'),
      rotorSlow: attribute(body.match(/<Rotor\s+([^>]+?)>/)?.[1] || '', 'Slow'),
      rotorFast: attribute(body.match(/<Rotor\s+([^>]+?)>/)?.[1] || '', 'Fast'),
      tailStopped: attribute(body.match(/<Tail\s+([^>]+?)>/)?.[1] || '', 'Stopped'),
      tailNorth: attribute(body.match(/<Tail\s+([^>]+?)>/)?.[1] || '', 'North'),
      tailEast: attribute(body.match(/<Tail\s+([^>]+?)>/)?.[1] || '', 'East'),
      tailSouth: attribute(body.match(/<Tail\s+([^>]+?)>/)?.[1] || '', 'South'),
      tailWest: attribute(body.match(/<Tail\s+([^>]+?)>/)?.[1] || '', 'West'),
    };
    const states = Object.fromEntries(Object.entries(stateNames).map(([name, stateName]) => {
      if (!stateName) return [name, []];
      const atlasState = atlasStates.get(`${icon}:${stateName}`);
      if (!atlasState) return [name, []];
      return [name, [directionIndices.North, directionIndices.East, directionIndices.South, directionIndices.West].map((direction) => {
        const frameDirection = atlasState.directions === 1 ? 0 : direction;
        const frame = atlasState.frames[frameDirection * atlasState.frameCount];
        return frame ? { page: frame.page, x: frame.x, y: frame.y, width: frame.w, height: frame.h,
          offsetX: frame.ox || 0, offsetY: frame.oy || 0, frameWidth: atlasState.frameWidth,
          frameHeight: atlasState.frameHeight } : null;
      })];
    }));
    return [{ id, def: id, icon, width: Number(hull.Width), height: Number(hull.Height),
      pivotRow: Number.isInteger(pivotRow) ? pivotRow : null, frameOrigins, states }];
  });
}

function readInventoryComponents(components) {
  return Object.fromEntries([...components.matchAll(/<(Storage|Container|SlotRoster)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)]
    .map(([, kind, tag, contents = '']) => {
      const attributes = parseAttributes(tag);
      const children = kind === 'SlotRoster'
        ? [...contents.matchAll(/<Slot\b([^>]+)>/g)].map(([, slot]) => attribute(slot, 'Prefill'))
        : [...contents.matchAll(/<Prefill\b([^>]+)>/g)].map(([, prefill]) => attribute(prefill, 'Id'));
      return [kind, { attributes, children: children.filter(Boolean), randomized: /<FillGroup\b/.test(contents) }];
    }));
}

function getGameDefinitions() {
  if (!gameDefinitionsPromise) {
    gameDefinitionsPromise = (async () => {
      const definitions = new Map();
      const ammunition = new Map();
      const explosions = new Map();
      const sourcesByFile = new Map();
      for (const directory of [defsRoot, convertedDefsRoot]) {
        for (const filename of (await readdir(directory)).filter((name) => name.endsWith('.xml'))) {
          const file = path.join(directory, filename);
          const source = path.relative(path.join(gameRoot, 'Content/Core'), file).split(path.sep).join('/');
          const xml = await readFile(file, 'utf8');
          if (/<(?:Recipe|Construction|SupplyCatalog|AtmCatalog|MapModifiers)\b[^>]*\bId="/.test(xml)) {
            const sourcing = (readDefinitionTree(xml, parseAttributes)?.children || [])
              .filter(({ name }) => ['Recipe', 'Construction', 'SupplyCatalog', 'AtmCatalog', 'MapModifiers'].includes(name));
            if (sourcing.length) sourcesByFile.set(source, sourcing);
          }
          if (filename === 'Explosions.xml') {
            for (const node of readDefinitionTree(xml, parseAttributes)?.children || []) {
              if (node.name === 'Explosion' && node.attributes.Id) explosions.set(node.attributes.Id, node);
            }
          }
          for (const [, tag] of xml.matchAll(/<Ammo\b([^<>]*\bDamage="[^"]*"[^<>]*)>/g)) {
            const ammo = parseAttributes(tag);
            if (ammo.Id) ammunition.set(ammo.Id, ammo);
          }
          for (const [declaration, tag, body] of xml.matchAll(/<Entity\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Entity>)/g)) {
            const entity = parseAttributes(tag);
            if (!entity.Id) continue;
            const components = (body || '').replace(/<!--[\s\S]*?-->/g, '');
            const door = components.match(/<Door\s+([^>]+)>/)?.[1];
            const weldable = components.match(/<Weldable\s+([^>]+)>/)?.[1];
            const control = /<(?:DoorControl|ElevatorButton)\b/.test(components);
            const shuttlePart = /^Obj\.Structure\.Shuttle\.Part\./i.test(entity.Id);
            const fence = /^Obj\.Structure\.(?:Prop\.)?Fence(?:\.|$)/i.test(entity.Id);
            const hoverObstacle = /<HoverObstacle\b/.test(components);
            const denomination = spacecashDenomination(entity.Id);
            const spacecashValue = denomination === null ? null
              : (Number(attribute(components.match(/<Stack\b[^>]*>/)?.[0] || '', 'Count')) || denomination);
            const cashRegisterTag = components.match(/<CashRegister\b[^>]*>[\s\S]*?<\/CashRegister>/)?.[0];
            const cashRegisterNode = cashRegisterTag ? readDefinitionTree(cashRegisterTag, parseAttributes) : null;
            const cashTill = cashRegisterNode?.children.find(({ name }) => name === 'Till');
            const randomCashCount = cashTill?.children.find(({ name }) => name === 'RandomCount');
            const cashRegister = cashTill && randomCashCount ? {
              minimumCount: Number(randomCashCount.attributes.Minimum),
              maximumCount: Number(randomCashCount.attributes.Maximum),
              referencePlayers: Number(cashTill.attributes.ReferencePlayers) || null,
              minimumPlayers: Number(cashTill.attributes.MinimumPlayers) || null,
            } : null;
            const blockingProp = /^Obj\.Structure\./i.test(entity.Id) && entity.Dense === 'true'
              && entity.Border !== 'true' && entity.Hidden !== 'true' && !shuttlePart && !fence
              && !/<(?:Door|DoorControl|EdgeJoin)\b/.test(components);
            const junction = fence ? parseAttributes(components.match(/<Junction\s+([^>]+)>/)?.[1] || '') : {};
            definitions.set(entity.Id, {
              name: entity.Name?.replace(/^~/, '').trim(),
              displayName: attribute(components.match(/<DisplayName\b[^>]*>/)?.[0] || '', 'Text').replace(/^~/, '').trim(),
              abstract: entity.Abstract === 'true',
              parent: entity.Parent,
              source,
              declaration,
              spacecashValue,
              cashRegister,
              inventory: readInventoryComponents(components),
              hazardComponents: Object.fromEntries(
                [...components.matchAll(/<(Explode|Fuse|CookOff|Activate|AmmoBox|Magazine|Fuel)\b([^>]*)>/g)]
                  .map(([, kind, attributes]) => [kind, parseAttributes(attributes)]),
              ),
              door: door ? parseAttributes(door) : null,
              tileWidth: Number(entity.TileWidth) || 1,
              welded: weldable ? parseAttributes(weldable).Unweld === 'true' : false,
              control,
              solidShuttlePart: shuttlePart && entity.Dense === 'true',
              fenceFamily: junction.Family || junction.Base,
              hoverObstacle,
              blockingPropFootprint: blockingProp ? {
                width: Number(entity.FootprintWidth) || 1,
                height: Number(entity.FootprintHeight) || 1,
                climbable: /<Climb\b/.test(components),
              } : null,
            });
          }
        }
      }
      return { definitions, ammunition, explosions, sourcesByFile };
    })();
  }
  return gameDefinitionsPromise;
}

async function getEntityDefinitions() {
  return (await getGameDefinitions()).definitions;
}

function createStartingContentsLookup(definitions) {
  const resolvedInventories = new Map();
  const startingContents = new Map();

  function resolveInventory(id, ancestors = new Set()) {
    if (resolvedInventories.has(id)) return resolvedInventories.get(id);
    const definition = definitions.get(id);
    if (!definition || ancestors.has(id)) return {};
    const inventory = { ...resolveInventory(definition.parent, new Set(ancestors).add(id)) };
    for (const [kind, component] of Object.entries(definition.inventory)) {
      const inherited = inventory[kind];
      inventory[kind] = component.attributes.Merge === 'true' && inherited ? {
        attributes: { ...inherited.attributes, ...component.attributes },
        children: [...inherited.children, ...component.children],
        randomized: inherited.randomized || component.randomized,
      } : component;
    }
    resolvedInventories.set(id, inventory);
    return inventory;
  }

  return (id) => {
    if (startingContents.has(id)) return startingContents.get(id);
    const found = new Map();
    const ancestors = new Set();
    function visit(container, nested) {
      if (ancestors.has(container)) return;
      ancestors.add(container);
      for (const [kind, component] of Object.entries(resolveInventory(container))) {
        // Loose Storage spawns filled only when opted in. Explicitly prefilled
        // children can also be kits whose own prefills are part of the loadout.
        if (component.randomized || (kind === 'Storage' && !nested && component.attributes.SpawnFill !== 'true')) continue;
        for (const def of component.children) {
          if (ancestors.has(def)) continue;
          const count = found.get(def) || 0;
          found.set(def, count + 1);
          visit(def, true);
        }
      }
      ancestors.delete(container);
    }
    visit(id, false);
    const contents = [...found].map(([def, count]) => ({
      def, count, name: definitions.get(def)?.name,
      spacecashValue: definitions.get(def)?.spacecashValue ?? undefined,
      category: classify(def) === 'cash' ? 'cash' : 'items',
    }));
    startingContents.set(id, contents);
    return contents;
  };
}

function doorAccess(entry, definition, controlLinks) {
  const door = definition?.door;
  if (entry.Locked === 'true' || entry.Welded === 'true' || definition?.welded
    || /(?:^|[._])(?:Locked|Welded)$/i.test(entry.Def || '')) return 'locked';
  if (door?.Remote === 'true' || controlLinks.has(entry.LinkId)) return 'controlled';
  if (entry.Locked === 'false' || (!entry.LinkId && door?.Open && door.Closed && door.BumpOpens !== 'false')) return 'unlocked';
  return 'unknown';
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

async function getTurfDigging() {
  if (!turfDiggingPromise) {
    turfDiggingPromise = (async () => {
      const definitions = new Map();
      for (const directory of [defsRoot, convertedDefsRoot]) {
        for (const filename of (await readdir(directory)).filter((name) => name.endsWith('.xml'))) {
          const xml = await readFile(path.join(directory, filename), 'utf8');
          for (const [, tag, body] of xml.matchAll(/<Turf\b([^>]*)>([\s\S]*?)<\/Turf>/g)) {
            const attributes = parseAttributes(tag);
            if (!attributes.Id) continue;
            const digTo = body.match(/<DigTo\b([^>]*)\/?\s*>/)?.[1];
            definitions.set(attributes.Id, {
              parent: attributes.Parent || '',
              tool: digTo ? parseAttributes(digTo).Tool || '' : null,
            });
          }
        }
      }
      const resolved = new Map();
      const resolve = (id, seen = new Set()) => {
        if (resolved.has(id)) return resolved.get(id);
        const definition = definitions.get(id);
        if (!definition || seen.has(id)) return 'none';
        if (definition.tool !== null) {
          const kind = definition.tool.toLowerCase() === 'picking' ? 'pickaxe' : 'trenchable';
          resolved.set(id, kind);
          return kind;
        }
        const nextSeen = new Set(seen).add(id);
        const kind = definition.parent ? resolve(definition.parent, nextSeen) : 'none';
        resolved.set(id, kind);
        return kind;
      };
      for (const id of definitions.keys()) resolve(id);
      return resolved;
    })();
  }
  return turfDiggingPromise;
}

async function getTurfDurability() {
  if (!turfDurabilityPromise) {
    turfDurabilityPromise = (async () => {
      const definitions = new Map();
      for (const directory of [defsRoot, convertedDefsRoot]) {
        for (const filename of (await readdir(directory)).filter((name) => name.endsWith('.xml'))) {
          const xml = await readFile(path.join(directory, filename), 'utf8');
          for (const [, tag, body] of xml.matchAll(/<Turf\b([^>]*)>([\s\S]*?)<\/Turf>/g)) {
            const attributes = parseAttributes(tag);
            if (!attributes.Id) continue;
            const damageTag = body.match(/<Damage\b([^>]*)\/?\s*>/)?.[1];
            const healthCenti = damageTag && parseAttributes(damageTag).HealthCenti;
            definitions.set(attributes.Id, {
              parent: attributes.Parent || '',
              damageDefined: Boolean(damageTag),
              healthCenti: healthCenti && Number.isFinite(Number(healthCenti)) ? Number(healthCenti) : null,
            });
          }
        }
      }
      const resolved = new Map();
      const resolve = (id, seen = new Set()) => {
        if (resolved.has(id)) return resolved.get(id);
        if (seen.has(id)) return null;
        seen.add(id);
        const definition = definitions.get(id);
        if (!definition) return null;
        const parent = definition.parent ? resolve(definition.parent, seen) : null;
        const value = {
          damageDefined: definition.damageDefined || Boolean(parent?.damageDefined),
          healthCenti: definition.healthCenti ?? parent?.healthCenti ?? null,
        };
        resolved.set(id, value);
        return value;
      };
      for (const id of definitions.keys()) resolve(id);
      return resolved;
    })();
  }
  return turfDurabilityPromise;
}

async function attachSprite(entry) {
  const atlasStates = await getAtlasStates();
  if (!entry.icon || !entry.state) return { ...entry, sprite: null };
  const state = atlasStates.get(`${entry.icon}:${entry.state}`);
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

export async function getFlightVehicleSprites() {
  const states = await getAtlasStates();
  const icon = 'gruntz/vehicles_mh6j';
  const readState = (name) => {
    const state = states.get(`${icon}:${name}`);
    if (!state) return null;
    return {
      frameWidth: state.frameWidth,
      frameHeight: state.frameHeight,
      frames: state.frames.map((frame) => ({
        page: frame.page, x: frame.x, y: frame.y, width: frame.w, height: frame.h,
        offsetX: frame.ox || 0, offsetY: frame.oy || 0,
      })),
    };
  };
  return {
    directions: 4,
    atlasScale,
    layers: {
      rotor: readState('rotor'), rotorOnAlt: readState('rotor_on_alt'), rotorOn: readState('rotor_on'), hull: readState('hull'),
      interior: readState('interior'), interiorWall: readState('interior_wall'),
      top: readState('top'), stator: readState('stator_static'),
    },
  };
}

export async function getEnemySprites() {
  enemySpriteLayersPromise ??= buildEnemySprites();
  enemySpritesPromise ??= enemySpriteLayersPromise.then((layers) => Object.fromEntries(Object.keys(layers).map((id) => {
    if (!layers[id]) return [id, null];
    const version = createHash('sha1').update(JSON.stringify(layers[id])).digest('hex').slice(0, 10);
    return [id, `/api/enemy-portraits/${id}.png?v=${version}`];
  })));
  return enemySpritesPromise;
}

async function buildEnemySprites() {
  const atlasStates = await getAtlasStates();
  const stateSprite = (icon, state, direction = 0, offsetX = 0, offsetY = 0) => {
    const entry = atlasStates.get(`${icon}:${state}`);
    if (!entry) return null;
    const dir = state === 'Normal' ? 0 : direction;
    const directionIndex = entry.directions === 1 ? 0 : Math.round(dir * entry.directions / 8) % entry.directions;
    const frame = entry.frames[directionIndex * entry.frameCount];
    return frame ? {
      page: frame.page, x: frame.x, y: frame.y, width: frame.w, height: frame.h,
      offsetX: (frame.ox || 0) + offsetX, offsetY: (frame.oy || 0) + offsetY,
      frameWidth: entry.frameWidth, frameHeight: entry.frameHeight,
    } : null;
  };
  const definitions = await getEntityDefinitions();
  const loadoutFiles = (await readdir(defsRoot)).filter((file) => /^Loadouts(?:\..+)?\.xml$/i.test(file));
  const loadoutsXml = await Promise.all(loadoutFiles.map((file) => readFile(path.join(defsRoot, file), 'utf8')));
  const loadouts = new Map(loadoutsXml.flatMap((xml) => [...xml.matchAll(/<Loadout\s+([^>]+)>([\s\S]*?)<\/Loadout>/g)]
    .map(([, tag, body]) => [attribute(`<Loadout ${tag}>`, 'Id'), body])));
  const wearableSlots = ['Uniform', 'Id', 'Shoes', 'Gloves', 'Suit', 'Eyes', 'Belt', 'Back', 'SuitStorage', 'EarLeft', 'EarRight', 'Mask', 'Head', 'RightHand', 'LeftHand'];
  const bodyParts = ['torso_avg_lean_m', 'groin', 'head', 'left_arm', 'right_arm', 'left_leg', 'right_leg', 'left_hand', 'right_hand', 'left_foot', 'right_foot'];
  const humanBodyForDirection = (direction = 0) => bodyParts.map((part) => stateSprite('icons/mob/humans/species/r_human.dmi', `tan2_${part}`, direction)).filter(Boolean);
  const humanBody = humanBodyForDirection();
  const loadoutForUnit = {
    'east-rifleman': 'Loadout.East.Rifleman', 'east-leader': 'Loadout.East.Rifleman.Leader',
    'east-corpsman': 'Loadout.East.Corpsman', 'east-engineer': 'Loadout.East.Engineer',
    'east-flamer': 'Loadout.East.Flamer', 'east-commando': 'Loadout.East.Commando',
    'checkerboard-heavy-pulse': 'Loadout.Marine.MachineGunner',
    'checkerboard-pulse-mk2': 'Loadout.Marine.Rifleman',
  };
  const equipmentLayers = (loadoutId, direction = 0) => {
    const body = loadouts.get(loadoutId) || '';
    const equipment = [...body.matchAll(/<Equip\s+([^>]*?)(?:\s*\/>|>([\s\S]*?)<\/Equip>)/g)]
      .map(([, tag]) => ({ slot: attribute(`<Equip ${tag}>`, 'Slot'), id: attribute(`<Equip ${tag}>`, 'Id'), wielded: attribute(`<Equip ${tag}>`, 'Wield') === 'true' }))
      .filter(({ slot }) => wearableSlots.includes(slot))
      .sort((a, b) => wearableSlots.indexOf(a.slot) - wearableSlots.indexOf(b.slot));
    return equipment.flatMap(({ id, wielded }) => {
      const worn = definitions.get(id)?.declaration?.match(/<Worn\b([^>]*)\/?\s*>/)?.[1];
      if (!worn) return [];
      const icon = attribute(`<Worn ${worn}>`, 'Icon');
      const state = attribute(`<Worn ${worn}>`, wielded ? 'WieldedState' : 'State') || attribute(`<Worn ${worn}>`, 'State');
      const sprite = stateSprite(icon, state, direction);
      return sprite ? [sprite] : [];
    });
  };
  return Object.fromEntries(await Promise.all(enemySpriteDefinitions.map(async ({ id, icon, state }) => {
    const loadoutId = loadoutForUnit[id];
    if (id === 'checkerboard-m2' || id === 'checkerboard-m60') {
      const gunIcon = id === 'checkerboard-m2' ? 'gruntz/m2_browning' : 'gruntz/m60d';
      const tripod = stateSprite('gruntz/m2_browning', 'tripod', 2);
      const gun = stateSprite(gunIcon, 'machinegun', 2);
      return [id, { layers: [tripod, gun].filter(Boolean), composed: true }];
    }
    if (loadoutId) return [id, { layers: [...humanBodyForDirection(2), ...equipmentLayers(loadoutId, 2)], composed: true }];
    if (id === 'zombie') {
      const workwear = definitions.get('Obj.Item.Clothing.Under.Colonist.Workwear')?.declaration?.match(/<Worn\b([^>]*)\/?\s*>/)?.[1];
      const zombieClothes = workwear ? [stateSprite(attribute(`<Worn ${workwear}>`, 'Icon'), attribute(`<Worn ${workwear}>`, 'State'))].filter(Boolean) : [];
      return ['zombie', { layers: [...humanBody, ...zombieClothes], composed: true }];
    }
    const sprite = stateSprite(icon, state);
    return [id, sprite ? { layers: [sprite], composed: false } : null];
  })));
}

async function buildEnemySpriteLayers(id) {
  enemySpriteLayersPromise ??= buildEnemySprites();
  return (await enemySpriteLayersPromise)[id];
}

function decodeAtlasPng(png) {
  let offset = 8;
  const chunks = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') chunks.push(png.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
  }
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const scanlines = inflateSync(Buffer.concat(chunks));
  const pixels = Buffer.alloc(width * height * 4);
  const stride = width * 4;
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    if (scanlines[row] !== 0) throw new Error('Unexpected enemy atlas PNG filter.');
    scanlines.copy(pixels, y * stride, row + 1, row + stride + 1);
  }
  return { width, height, pixels };
}

async function getAtlasPixels(page) {
  if (!atlasPngCache.has(`pixels:${page}`)) {
    atlasPngCache.set(`pixels:${page}`, getAtlasPagePng(page).then(decodeAtlasPng));
  }
  return atlasPngCache.get(`pixels:${page}`);
}

export async function getEnemyPortraitPng(id) {
  if (enemyPortraitCache.has(id)) return enemyPortraitCache.get(id);
  const sprites = await getEnemySprites();
  const portraitUrl = sprites[id];
  if (!portraitUrl) return null;
  const portrait = await buildEnemySpriteLayers(id);
  if (!portrait?.layers?.length) return null;
  const size = Math.max(32, ...portrait.layers.flatMap(({ frameWidth, frameHeight }) => [frameWidth, frameHeight]));
  const output = Buffer.alloc(size * size * 4);
  for (const sprite of portrait.layers) {
    const atlas = await getAtlasPixels(sprite.page);
    const srcX = Math.round(sprite.x / atlasScale), srcY = Math.round(sprite.y / atlasScale);
    const srcWidth = Math.max(1, Math.round(sprite.width / atlasScale));
    const srcHeight = Math.max(1, Math.round(sprite.height / atlasScale));
    const left = Math.round((size - sprite.frameWidth) / 2 + sprite.offsetX);
    const top = Math.round((size - sprite.frameHeight) / 2 + sprite.offsetY);
    for (let y = 0; y < sprite.height; y++) for (let x = 0; x < sprite.width; x++) {
      const dx = left + x, dy = top + y;
      const sx = srcX + Math.min(srcWidth - 1, Math.floor(x * srcWidth / sprite.width));
      const sy = srcY + Math.min(srcHeight - 1, Math.floor(y * srcHeight / sprite.height));
      if (dx < 0 || dy < 0 || dx >= size || dy >= size || sx < 0 || sy < 0 || sx >= atlas.width || sy >= atlas.height) continue;
      const from = (sy * atlas.width + sx) * 4, to = (dy * size + dx) * 4;
      const alpha = atlas.pixels[from + 3] / 255;
      if (!alpha) continue;
      const destAlpha = output[to + 3] / 255;
      const outAlpha = alpha + destAlpha * (1 - alpha);
      for (let channel = 0; channel < 3; channel++) {
        output[to + channel] = Math.round((atlas.pixels[from + channel] * alpha + output[to + channel] * destAlpha * (1 - alpha)) / outAlpha);
      }
      output[to + 3] = Math.round(outAlpha * 255);
    }
  }
  const png = encodePng(output, size, size);
  enemyPortraitCache.set(id, png);
  return png;
}

export async function getEnemyPortraitPngs() {
  const sprites = await getEnemySprites();
  return Object.fromEntries(await Promise.all(Object.keys(sprites).map(async (id) => [id, await getEnemyPortraitPng(id)])));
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

export async function getFortificationData() {
  const [trenchXml, wallXml, convertedXml, pillboxXml, bunkerXml, fortificationXml, gameVersion] = await Promise.all([
    readFile(path.join(defsRoot, 'Trench.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'Palisade.xml'), 'utf8'),
    readFile(path.join(convertedDefsRoot, 'Converted.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'Pillbox.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'Bunker.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'Fortifications.xml'), 'utf8'),
    getGameVersion(),
  ]);
  const trenchDefs = readDefinitionTree(trenchXml, parseAttributes).children;
  const wallDefs = [wallXml, convertedXml, pillboxXml, bunkerXml, fortificationXml].flatMap((xml) => readDefinitionTree(xml, parseAttributes).children);
  const component = (node, name) => node.children.find((child) => child.name === name);
  const pair = (attributes, suffix) => [Number(attributes['Standing' + suffix]), Number(attributes['Lying' + suffix])];
  const shelterValues = (shelter, cover = shelter.attributes) => ({
    bullet: pair(cover, 'Percent'),
    reach: Number(cover.ReachTiles || 0),
    blast: pair(component(shelter, 'BlastShelter').attributes, 'TakenPercent'),
    fragment: pair(component(shelter, 'FragmentShelter').attributes, 'TakenPercent'),
  });
  const presets = [
    ['dug', 'Dug trench', 'Turf.Open.Trench'],
    ['sandbagged', 'Sandbagged trench', 'Turf.Open.Trench.Sandbagged'],
    ['concrete', 'Concrete trench', 'Turf.Open.Trench.Concrete'],
    ['sandbag-wall', 'Sandbag barricade', 'Obj.Structure.Barricade.Sandbags'],
    ['palisade', 'Concrete palisade', 'Obj.Structure.Barricade.Palisade'],
  ];
  const fortifications = await Promise.all(presets.map(async ([id, label, defId]) => {
    const trench = defId.startsWith('Turf.');
    const definition = (trench ? trenchDefs : wallDefs).find(({ attributes }) => attributes.Id === defId);
    const shelter = component(definition, trench ? 'Trench' : 'WallCover');
    const cover = trench ? component(shelter, 'Cover').attributes : shelter.attributes;
    const { Icon: icon, State: state } = component(definition, 'Sprite').attributes;
    const { sprite } = await attachSprite({ icon, state });
    const prefixes = [...new Set([shelter.attributes.Pieces, shelter.attributes.Lining].filter(Boolean))];
    // The atlas directions for trench corners are northwest, southeast, northeast, southwest.
    const corners = trench ? await Promise.all([2, 0, 4, 6].map(async (dir) =>
      Promise.all(Array.from({ length: 8 }, async (_, mask) => {
        const states = ['_ground', ''].flatMap((layer) => prefixes.map((prefix) => `${prefix}${layer}${mask}`));
        const frames = await Promise.all(states.map((state) => attachSprite({ icon, state, dir })));
        return frames.map((entry) => entry.sprite).filter((frame) => frame && (frame.width > 4 || frame.height > 4));
      })))) : null;
    const join = component(definition, 'EdgeJoin')?.attributes;
    // Each vertical segment joins a south-facing half at its top vertex to a north-facing half at its bottom.
    const joins = join ? Object.fromEntries(await Promise.all(['h0030s', 'h3030s', 'h3030n', 'h3000n'].map(async (state) => {
      const { sprite: half } = await attachSprite({ icon: join.Sheet || join.Icon, state });
      return [state, half && { ...half, frameHeight: 32, offsetY: half.offsetY - (half.frameHeight - 32) }];
    }))) : null;
    return {
      id, label, trench, sprite, corners, joins, ...shelterValues(shelter, cover),
      fadeFrom: Number(cover.FadeFromTiles || 0), fullAt: Number(cover.FullAtTiles || 0),
    };
  }));
  const additionalCoverPresets = [
    ['sandbag-partial', 'Half-built sandbag barricade', 'Obj.Structure.Barricade.Sandbags.Partial'],
    ['sandbag-low', 'Low sandbag barricade', 'Obj.Structure.Barricade.Sandbags.Low'],
    ['pillbox-low-wall', 'Pillbox low barrier', 'Obj.Structure.PillboxLowWall'],
    ['bunker-low-wall', 'Bunker low barrier', 'Obj.Structure.BunkerLowWall'],
    ['bunker-wall', 'Bunker solid wall', 'Obj.Structure.BunkerWall'],
  ];
  const additionalCovers = additionalCoverPresets.map(([id, label, defId]) => {
    const definition = wallDefs.find(({ attributes }) => attributes.Id === defId);
    const shelter = component(definition, 'WallCover');
    return { id, label, ...shelterValues(shelter), bulletLabel: Number(shelter.attributes.StandingPercent) === 0 ? 'Solid edge' : undefined };
  });
  const coverObjectPresets = [
    ['wooden', 'Wooden barricade', 'Obj.Structure.Barricade.Wooden'],
    ['metal', 'Metal barricade', 'Obj.Structure.Barricade.Metal'],
    ['metal-burn', 'Metal barricade · burn upgrade', 'Obj.Structure.Barricade.Metal.BurnUpgrade'],
    ['metal-brute', 'Metal barricade · brute upgrade', 'Obj.Structure.Barricade.Metal.BruteUpgrade'],
    ['metal-explosive', 'Metal barricade · composite upgrade', 'Obj.Structure.Barricade.Metal.ExplosiveUpgrade'],
    ['hedgehog', 'Hedgehog', 'Obj.Structure.Hedgehog'],
  ];
  const coverObjectProfiles = coverObjectPresets.map(([id, label, defId]) => {
    const definition = wallDefs.find(({ attributes }) => attributes.Id === defId);
    const cover = component(definition, 'Cover')?.attributes;
    const structure = component(definition, 'Break')?.attributes;
    return {
      id, label, cover: Number(cover?.Coverage), health: Number(structure?.HealthCenti) / 100,
      material: structure?.Material || 'unspecified',
      damageTaken: Object.fromEntries(['BulletPercent', 'BlastPercent', 'MeleePercent', 'FirePercent']
        .filter((field) => structure?.[field] != null)
        .map((field) => [field.replace('Percent', '').toLowerCase(), Number(structure[field])])),
      fireFuel: structure?.FireFuel == null ? null : Number(structure.FireFuel),
    };
  });
  const wireProfiles = ['Obj.Structure.Wire.Barbed', 'Obj.Structure.Wire.Razor'].map((id) => {
    const definition = wallDefs.find(({ attributes }) => attributes.Id === id);
    const hazard = component(definition, 'TileHazard');
    const attrs = hazard.attributes;
    const walkPercent = Number(attrs.WalkPercent ?? 100);
    const runPercent = 100;
    const pronePercent = Number(attrs.CrawlPercent ?? 100);
    const scaledDamage = (percent) => Math.floor(Number(attrs.DamageCenti) * percent / 100) / 100;
    const addedStepTime = (percent) => Math.floor(Number(attrs.SlowdownPercent) * percent / 100);
    const breaker = component(definition, 'Break').attributes;
    return {
      id,
      label: id.endsWith('.Barbed') ? 'Barbed wire' : 'Razor wire',
      damage: { walk: scaledDamage(walkPercent), run: scaledDamage(runPercent), prone: scaledDamage(pronePercent) },
      extraStepTime: { walk: addedStepTime(walkPercent), run: addedStepTime(runPercent), prone: addedStepTime(pronePercent) },
      woundChance: Number(component(hazard, 'Wound')?.attributes.Percent || 0),
      embedChance: Number(component(hazard, 'Embed')?.attributes.Percent || 0),
      health: Number(breaker.HealthCenti) / 100,
      structureDamage: Object.fromEntries(['BulletPercent', 'FirePercent']
        .filter((key) => breaker[key] != null)
        .map((key) => [key.replace('Percent', '').toLowerCase(), Number(breaker[key])])),
    };
  });
  const mineDefinition = wallDefs.find(({ attributes }) => attributes.Id === 'Obj.Structure.Landmine');
  const mineBreak = component(mineDefinition, 'Break').attributes;
  const unarmedMine = wallDefs.find(({ attributes }) => attributes.Id === 'Obj.Structure.Landmine.Deployed');
  const mineProfile = {
    trigger: component(mineDefinition, 'Trip') ? 'Living mob enters its tile' : 'No tile-entry trigger',
    damageTaken: Object.fromEntries(['BulletPercent', 'BlastPercent', 'FirePercent']
      .filter((key) => mineBreak[key] != null)
      .map((key) => [key.replace('Percent', '').toLowerCase(), Number(mineBreak[key])])),
    prepVariantHasTrip: Boolean(component(unarmedMine, 'Trip')),
    prepVariantHasBreak: Boolean(component(unarmedMine, 'Break')),
    prepVariantHasExplode: Boolean(component(unarmedMine, 'Explode')),
  };
  const [grenade, rifle, target, crate] = await Promise.all([
    { icon: 'icons/obj/items/weapons/grenade.dmi', state: 'grenade' },
    { icon: 'icons/obj/items/weapons/guns/guns_by_faction/USCM/assault_rifles.dmi', state: 'm41a' },
    { icon: 'icons/mob/humans/human.dmi', state: 'marine spriting template' },
    { icon: 'icons/obj/structures/crates.dmi', state: 'closed_basic' },
  ].map(attachSprite));
  const grass = await Promise.all([0, 2, 4, 6].map(async (dir) =>
    (await attachSprite({ icon: 'icons/turf/floors/auto_strata_grass.dmi', state: 'grass_0', dir })).sprite));
  const pillboxDefs = readDefinitionTree(pillboxXml, parseAttributes).children;
  const pillboxDef = (suffix) => pillboxDefs.find(({ attributes }) => attributes.Id === 'Obj.Structure.Pillbox' + suffix);
  const west = pillboxDef('.West');
  const { Icon, State } = component(west, 'Sprite').attributes;
  const { sprite: interior } = await attachSprite({ icon: Icon, state: State });
  const width = Number(west.attributes.FootprintWidth);
  const height = Number(west.attributes.FootprintHeight);
  const parts = component(west, 'Parts').children.map(({ attributes }) => ({
    kind: attributes.Def.replace('Obj.Structure.Pillbox', ''),
    x: Number(attributes.X),
    y: height - 1 - Number(attributes.Y),
    side: attributes.Facing.toLowerCase(),
  }));
  // The frame has overhang above the floor and padding beside its two-tile footprint.
  const pillbox = {
    id: 'pillbox', label: 'Pillbox', width, height, parts,
    interior: interior && { ...interior, frameWidth: width * gameTilePixels, frameHeight: height * gameTilePixels,
      offsetX: interior.offsetX - (interior.frameWidth - width * gameTilePixels) / 2,
      offsetY: interior.offsetY - (interior.frameHeight - height * gameTilePixels - 4) },
    slit: shelterValues(component(pillboxDef('Slit'), 'WallCover')),
    solid: shelterValues(component(pillboxDef('Wall'), 'WallCover')),
  };
  return { fortifications, additionalCovers, coverObjectProfiles, wireProfiles, mineProfile, pillbox, sprites: { grenade: grenade.sprite, rifle: rifle.sprite, target: target.sprite, crate: crate.sprite, grass }, atlasScale, gameVersion };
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
    enabled: attribute(tag, 'Enabled').toLowerCase() !== 'false',
    grid: attribute(tag, 'Grid'),
  };
}

function classify(def) {
  if (/Obj\.Item\.Spacecash|Obj\.Item\.Moneybag/i.test(def)) return 'cash';
  // The pickup barrier is stored under a machinery definition in the map.
  if (/^Obj\.Item\./i.test(def) || /^Obj\.Structure\.Machinery\.Deployable\.Barrier$/i.test(def)) return 'items';
  if (/Obj\.Effect\.Decal|Obj\.Effect\./i.test(def)) return 'details';
  if (/Obj\.Structure\.Water\./i.test(def)) return 'water';
  if (/Flora|Grass|Plant|Tree|Vines|Mushroom|Reeds|Bush/i.test(def)) return 'vegetation';
  return 'structures';
}

function getModePointReferences() {
  if (!modePointReferencesPromise) {
    modePointReferencesPromise = (async () => {
      const spawnIds = new Set();
      const extractionSiteIds = new Set();
      const modeSpawnIds = { incursion: new Set(), anom: new Set(), zeds: new Set(), xenos: new Set() };
      for (const filename of (await readdir(defsRoot)).filter((name) => /^GameModes(?:\..+)?\.xml$/i.test(name))) {
        const xml = await readFile(path.join(defsRoot, filename), 'utf8');
        const mode = /GameModes\.Incursion\.xml$/i.test(filename) ? 'incursion'
          : /GameModes\.Anomaly\.xml$/i.test(filename) ? 'anom'
            : /GameModes\.ZombieSurvival\.xml$/i.test(filename) ? 'zeds'
              : /GameModes\.XenoSurvival\.xml$/i.test(filename) ? 'xenos' : null;
        for (const [, spawnId] of xml.matchAll(/<(?:Spawn|Haunt)\b[^>]*\bDef="([^"]+)"/g)) {
          spawnIds.add(spawnId);
          if (mode) modeSpawnIds[mode].add(spawnId);
        }
        for (const [, phaseTag, phaseBody] of xml.matchAll(/<Phase\b([^>]*)>([\s\S]*?)<\/Phase>/g)) {
          if (attribute(phaseTag, 'Kind') !== 'Extraction') continue;
          for (const [siteTag] of phaseBody.matchAll(/<Site\b[^>]*>/g)) {
            const id = attribute(siteTag, 'Def');
            if (id) extractionSiteIds.add(id);
          }
        }
      }
      return { spawnIds, extractionSiteIds, modeSpawnIds };
    })();
  }
  return modePointReferencesPromise;
}

async function parseLandmarks(id) {
  const landmarks = [];
  const seen = new Set();
  const { spawnIds, extractionSiteIds, modeSpawnIds } = await getModePointReferences();
  const modeSources = id === 'LV759' || id === 'LV376' || id === 'BR135'
    ? ['Spawns', 'ModePoints', 'ModePoints.Anomaly']
    : ['Spawns', 'ModePoints'];
  for (const source of modeSources) {
    let xml;
    try {
      xml = await readFile(path.join(defsRoot, `${source}.${id}.xml`), 'utf8');
    } catch {
      continue;
    }
    for (const [, spawnTag, body] of xml.matchAll(/<Spawn\b([^>]*)>([\s\S]*?)<\/Spawn>/g)) {
      const spawnId = attribute(spawnTag, 'Id');
      const name = attribute(spawnTag, 'Name') || spawnId;
      const kind = extractionSiteIds.has(spawnId) ? 'extraction'
        : source === 'Spawns' || /\.(?:Spawn|Wave|Xeno)\./i.test(spawnId) || spawnIds.has(spawnId)
          ? 'spawn' : null;
      if (!kind || seen.has(spawnId)) continue;
      const tiles = [...body.matchAll(/<Tile\b([^>]*)\/>/g)].map(([, tile]) => ({
        x: Number(attribute(tile, 'X')),
        y: Number(attribute(tile, 'Y')),
        // Spawn definition layers are zero-based; the viewer uses game floor numbers.
        layer: Number(attribute(tile, 'Layer')) + 1,
      }));
      if (!tiles.length) continue;
      seen.add(spawnId);
      const modes = Object.entries(modeSpawnIds)
        .filter(([, ids]) => ids.has(spawnId))
        .map(([modeName]) => modeName);
      const anchor = kind === 'extraction' ? tiles[0] : null;
      const x = anchor?.x ?? tiles.reduce((sum, tile) => sum + tile.x, 0) / tiles.length;
      const y = anchor?.y ?? tiles.reduce((sum, tile) => sum + tile.y, 0) / tiles.length;
      const zoneRadiusTiles = modes.length && tiles.length > 1
        ? Math.max(...tiles.map((tile) => Math.hypot(tile.x - x, tile.y - y))) + 0.5
        : 0;
      const locationTypes = Object.fromEntries(modes.map((mode) => [mode,
        mode === 'anom' ? (/\.Anomaly\.Haunt\./i.test(spawnId) ? 'Haunt' : 'Spawn')
          : mode === 'xenos' && /\.Xeno\.Hive(?:\.|$)/i.test(spawnId) ? 'Hive'
            : mode === 'xenos' && /\.Xeno\.Eggs?(?:\.|$)/i.test(spawnId) ? 'Eggs'
              : mode === 'xenos' && /\.Xeno\.Huggers?(?:\.|$)/i.test(spawnId) ? 'Facehuggers'
                : 'Spawn',
      ]));
      landmarks.push({
        id: spawnId,
        name,
        kind,
        modes,
        locationTypes,
        zoneRadiusTiles,
        tiles,
        layers: anchor ? [anchor.layer] : [...new Set(tiles.map((tile) => tile.layer))].sort((a, b) => a - b),
        x,
        y,
      });
    }
  }
  return landmarks;
}

function decodeGrid(bytes, map, palette, terrainPalette) {
  if (bytes.toString('ascii', 0, 4) !== 'GMAP' || bytes.readUInt32LE(4) !== 3) {
    throw new Error(`${map.id} uses an unsupported grid format`);
  }

  const cellCount = map.width * map.height;
  let offset = 8;
  const terrain = new Uint16Array(cellCount * map.layers);
  const environments = new Uint8Array(cellCount * map.layers);
  const areas = new Uint16Array(cellCount * map.layers);

  // Each floor is stored as turf runs, environment runs, then area runs.
  // Each stream starts with a uint32 run count; turf and area values are
  // uint16, while environment values are a single byte.
  const decodeRuns = (floor, values, validValue, valueBytes) => {
    if (offset + 4 > bytes.length) throw new Error(`Truncated GMAP v3 grid for ${map.id}`);
    const runCount = bytes.readUInt32LE(offset);
    offset += 4;
    let cursor = 0;
    for (let run = 0; run < runCount; run++) {
      if (offset + 2 + valueBytes > bytes.length) throw new Error(`Truncated GMAP v3 grid for ${map.id}`);
      const length = bytes.readUInt16LE(offset);
      offset += 2;
      const value = valueBytes === 1 ? bytes[offset] : bytes.readUInt16LE(offset);
      offset += valueBytes;
      cursor += length;
      if (!length || cursor > cellCount || !validValue(value)) {
        throw new Error(`Invalid GMAP v3 ${floor} grid run for ${map.id}`);
      }
      values.fill(value, floor * cellCount + cursor - length, floor * cellCount + cursor);
    }
    if (cursor !== cellCount) throw new Error(`GMAP v3 ${floor} grid for ${map.id} has ${cursor} of ${cellCount} cells`);
    return cursor;
  };

  for (let floor = 0; floor < map.layers; floor++) {
    decodeRuns(floor, terrain, (value) => value < terrainPalette.length, 2);

    if (offset + 4 > bytes.length) throw new Error(`Truncated GMAP v3 grid for ${map.id}`);
    const environmentRunCount = bytes.readUInt32LE(offset);
    offset += 4;
    let environmentCursor = 0;
    for (let run = 0; run < environmentRunCount; run++) {
      if (offset + 3 > bytes.length) throw new Error(`Truncated GMAP v3 grid for ${map.id}`);
      const length = bytes.readUInt16LE(offset);
      const value = bytes[offset + 2];
      offset += 3;
      environmentCursor += length;
      if (!length || value > 22 && value !== 0xff || environmentCursor > cellCount) {
        throw new Error(`Invalid GMAP v3 environment run for ${map.id}`);
      }
      environments.fill(value, floor * cellCount + environmentCursor - length, floor * cellCount + environmentCursor);
    }
    if (environmentCursor !== cellCount) throw new Error(`GMAP v3 environment grid for ${map.id} has ${environmentCursor} of ${cellCount} cells`);

    decodeRuns(floor, areas, (value) => value === 0xffff || value < map.areaPalette.length, 2);
  }

  if (offset + 4 > bytes.length) throw new Error(`Truncated GMAP v3 spawn block for ${map.id}`);
  const spawnCount = bytes.readUInt32LE(offset);
  offset += 4;
  const placements = new Uint16Array(spawnCount * 4);
  for (let i = 0; i < spawnCount; i++) {
    if (offset + 8 > bytes.length) throw new Error(`Truncated GMAP v3 spawn block for ${map.id}`);
    const paletteIndex = bytes.readUInt16LE(offset);
    const x = bytes.readUInt16LE(offset + 2);
    const y = bytes.readUInt16LE(offset + 4);
    const layer = bytes[offset + 6];
    offset += 8;
    if (paletteIndex >= palette.length || x >= map.width || y >= map.height || layer >= map.layers) {
      throw new Error(`Invalid GMAP v3 spawn record ${i} for ${map.id}`);
    }
    placements.set([x, y, layer, paletteIndex], i * 4);
  }
  return { placements: Buffer.from(placements.buffer), terrain: Buffer.from(terrain.buffer), environments, areas };
}

async function loadMap(id) {
  if (mapCache.has(id)) return mapCache.get(id);
  if (!mapIds.includes(id)) throw new Error(`Unknown map: ${id}`);
  const promise = (async () => {
    const xml = await readFile(path.join(mapRoot, `${id}.xml`), 'utf8');
    const metadata = parseMapHeader(xml);
    const turfDigging = await getTurfDigging();
    const turfDurability = await getTurfDurability();
    const terrainPalette = xmlElements(xml, 'TurfPalette', 'T').map((entry) => ({
      def: entry.Def || 'Unknown', icon: entry.Icon || '', state: entry.State || '', dir: Number(entry.Dir || 0),
      digging: turfDigging.get(entry.Def) || 'none',
      durability: turfDurability.get(entry.Def) || null,
    }));
    const spawnEntries = xmlElements(xml, 'SpawnPalette', 'S');
    const palette = spawnEntries.map((entry) => ({
      def: entry.Def || 'Unknown',
      category: classify(entry.Def || ''),
      icon: entry.Icon || '',
      state: entry.State || '',
      dir: Number(entry.Dir || 0),
      pixelX: Number(entry.PixelX || 0),
      pixelY: Number(entry.PixelY || 0),
      color: entry.Color || '',
    }));
    const areaPalette = xmlElements(xml, 'AreaPalette', 'A');
    const grid = await readFile(path.join(mapRoot, metadata.grid));
    const decoded = decodeGrid(grid, { ...metadata, areaPalette }, palette, terrainPalette);
    const { placements, terrain } = decoded;
    const entityDefinitions = await getEntityDefinitions();
    const getStartingContents = createStartingContentsLookup(entityDefinitions);
    const hazardFor = createHazardLookup(entityDefinitions);
    const controlLinks = new Set();
    const elevatorLinks = new Set();
    for (let offset = 0; offset < placements.length; offset += 8) {
      const entry = spawnEntries[placements.readUInt16LE(offset + 6)];
      if (entry.LinkId && /^Structure\.Elevator\.(?:Button|Marker)(?:\.|$)/i.test(entry.Def)) {
        elevatorLinks.add(entry.LinkId);
      }
      if (entry.LinkId && (entityDefinitions.get(entry.Def)?.control
        || /^Structure\.Elevator\.Button(?:\.|$)/i.test(entry.Def))) controlLinks.add(entry.LinkId);
    }
    for (const [index, entry] of spawnEntries.entries()) {
      const definition = entityDefinitions.get(entry.Def);
      if (definition?.name) palette[index].name = definition.name;
      if (definition?.cashRegister) palette[index].cashRegister = definition.cashRegister;
      if (definition?.spacecashValue != null) palette[index].spacecashValue = definition.spacecashValue;
      const startingContents = getStartingContents(entry.Def);
      if (startingContents.length) palette[index].startingContents = startingContents;
      if (definition?.solidShuttlePart) palette[index].solidShuttlePart = true;
      if (definition?.hoverObstacle) palette[index].hoverObstacle = true;
      if (definition?.blockingPropFootprint && palette[index].category !== 'items') {
        palette[index].blockingPropFootprint = definition.blockingPropFootprint;
      }
      if (/^Obj\.Structure\.(?:Prop\.)?Fence(?:\.|$)/i.test(entry.Def || '')) {
        // A placed gate or fence prop may use the regular fence's family without its own junction.
        const fenceDef = entry.Def.replace(/^Obj\.Structure\.Prop\./i, 'Obj.Structure.').replace(/\.(?:Door|Broken)(?:\..*)?$/i, '');
        palette[index].fenceFamily = definition?.fenceFamily || entityDefinitions.get(fenceDef)?.fenceFamily
          || entityDefinitions.get(`${fenceDef}.Broken`)?.fenceFamily || fenceDef;
      }
      if (entry.LinkId) palette[index].linkId = entry.LinkId;
      palette[index].control = Boolean(entry.LinkId && (definition?.control
        || /^Structure\.Elevator\.Button(?:\.|$)/i.test(entry.Def || '')));
      if (!/\.(?:Door|ElevatorDoor)(?:\.|$)/i.test(entry.Def || '')) continue;
      palette[index].doorAccess = doorAccess(entry, definition, controlLinks);
      if (definition?.tileWidth > 1) palette[index].doorWidth = definition.tileWidth;
      if (elevatorLinks.has(entry.LinkId)) palette[index].elevatorDoor = true;
    }
    const countsByLayer = Array.from({ length: metadata.layers }, () => ({
      structures: 0, vegetation: 0, details: 0, items: 0, cash: 0, water: 0,
    }));
    const cashTypes = new Map();
    const paletteHazards = palette.map(({ def, startingContents = [] }) => startingContents
      .reduce((hazard, item) => mergeHazards(hazard, hazardFor(item.def)), hazardFor(def)));
    const floorHazards = countsByLayer.map(() => new Map());
    for (let offset = 0; offset < placements.length; offset += 8) {
      const layer = placements.readUInt16LE(offset + 4);
      const paletteIndex = placements.readUInt16LE(offset + 6);
      const entry = palette[paletteIndex];
      if (!entry || !countsByLayer[layer]) continue;
      countsByLayer[layer][entry.category]++;
      if (entry.category === 'cash') cashTypes.set(entry.def, (cashTypes.get(entry.def) || 0) + 1);
      const hazard = paletteHazards[paletteIndex];
      if (hazard) {
        const key = placements.readUInt16LE(offset + 2) * metadata.width + placements.readUInt16LE(offset);
        floorHazards[layer].set(key, mergeHazards(floorHazards[layer].get(key), hazard));
      }
    }
    const landmarks = await parseLandmarks(id);
    return {
      metadata,
      terrainPalette,
      areaPalette,
      terrain,
      palette,
      placements,
      landmarks,
      countsByLayer,
      hazardsByFloor: floorHazards.map((hazards) => Array.from(hazards, ([key, hazard]) => ({ key, ...hazard }))),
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

export async function getMapIndex() {
  return Promise.all(mapIds.map(async (id) => {
    const filename = path.join(mapRoot, `${id}.xml`);
    const file = await open(filename);
    try {
      const header = Buffer.alloc(4096);
      const { bytesRead } = await file.read(header, 0, header.length, 0);
      const prefix = header.toString('utf8', 0, bytesRead);
      const { name, width, height, layers, enabled } = parseMapHeader(/<Map\b[^>]*>/.test(prefix) ? prefix : await file.readFile('utf8'));
      return { id, name, width, height, layers, enabled };
    } finally {
      await file.close();
    }
  }));
}

const itemFamilies = {
  AmmoBox: ['Ammunition', 'Ammo boxes'],
  AmmoCasing: ['Ammunition', 'Casings'],
  AmmoHandful: ['Ammunition', 'Loose rounds'],
  AmmoMagazine: ['Ammunition', 'Magazines'],
  CasingPile: ['Ammunition', 'Casing piles'],
  Attachable: ['Weapons', 'Attachments'],
  Card: ['Cards and identification'],
  Coin: ['Currency', 'Coins'],
  Device: ['Devices'],
  Explosive: ['Explosives'],
  FuelCell: ['Power and fuel', 'Fuel cells'],
  Moneybag: ['Currency', 'Money bags'],
  ReagentContainer: ['Chemistry', 'Reagent containers'],
  Spacecash: ['Currency', 'Spacecash'],
  Stack: ['Supplies and materials'],
  Tool: ['Tools'],
  Weapon: ['Weapons'],
};

function itemCategoryLabel(segment) {
  return segment
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z])([A-Z])/g, '$1 $2');
}

function itemCategories(id) {
  if (id === 'Obj.Structure.Machinery.Deployable.Barrier') return ['Deployables', 'Barriers'];
  const [family, ...segments] = id.replace(/^Obj\.Item\./i, '').split('.');
  const root = itemFamilies[family] || (segments.length ? [itemCategoryLabel(family)] : ['Miscellaneous']);
  return [...root, ...segments.slice(0, -1).map(itemCategoryLabel)];
}

function itemDisplayName(name) {
  const entities = { amp: '&', apos: "'", gt: '>', lt: '<', quot: '"' };
  return name.replace(/&(?:amp|apos|gt|lt|quot);/g, (entity) => entities[entity.slice(1, -1)]);
}

async function buildItemCatalog() {
  const [definitions, maps] = await Promise.all([getEntityDefinitions(), Promise.all(playableMapIds.map(loadMap))]);
  const catalog = new Map();
  const itemInheritance = new Map([['BaseItem', true]]);
  function inheritsItem(id) {
    const trail = new Set();
    let parent = id;
    while (parent && !itemInheritance.has(parent) && !trail.has(parent)) {
      trail.add(parent);
      parent = definitions.get(parent)?.parent;
    }
    const result = itemInheritance.get(parent) === true;
    for (const part of trail) itemInheritance.set(part, result);
    return result;
  }
  function collect(id) {
    if (spacecashDenomination(id) !== null) id = spacecashId;
    if (catalog.has(id)) return catalog.get(id);
    const definition = definitions.get(id);
    if (definition?.abstract || /^(?:test|testing)/i.test(id)) return null;
    if (!['items', 'cash'].includes(classify(id)) && !inheritsItem(id)) return null;
    const parent = definitions.get(definition?.parent);
    const name = id === spacecashId ? 'Spacecash' : definition?.displayName || definition?.name || parent?.displayName || parent?.name
      || itemCategoryLabel(id.split('.').at(-1));
    const item = { id, name: itemDisplayName(name), categories: itemCategories(id), maps: [], mapCounts: {} };
    if (id === spacecashId) {
      item.denominations = [];
      item.aliases = ['Space cash', 'Dollars'];
    } else if (/^Obj\.Item\.Explosive\.Plastic(?:\.Armed|\.Hybrisa\.Mining)?$/.test(id)) {
      item.aliases = ['C4'];
    }
    catalog.set(id, item);
    return item;
  }
  for (const [id, definition] of definitions) {
    const item = collect(id);
    if (item?.denominations && definition.spacecashValue != null) {
      item.denominations.push({ id, value: definition.spacecashValue });
    }
  }
  catalog.get(spacecashId)?.denominations.sort((a, b) => a.value - b.value);
  for (const { metadata, placements, palette } of maps) {
    const placed = new Map();
    for (let offset = 0; offset < placements.length; offset += 8) {
      const index = placements.readUInt16LE(offset + 6);
      placed.set(index, (placed.get(index) || 0) + 1);
    }
    function addPlacement(id, count) {
      const item = collect(id);
      if (!item) return;
      const amount = item.id === spacecashId ? definitions.get(id)?.spacecashValue ?? spacecashDenomination(id) ?? 0 : 1;
      if (amount <= 0 || count <= 0) return;
      if (!Object.hasOwn(item.mapCounts, metadata.id)) item.maps.push(metadata.id);
      item.mapCounts[metadata.id] = (item.mapCounts[metadata.id] || 0) + count * amount;
    }
    for (const [index, count] of placed) {
      const entry = palette[index];
      addPlacement(entry.def, count);
      for (const item of entry.startingContents || []) addPlacement(item.def, count * item.count);
    }
  }
  const assigned = new Set();
  const itemSlugs = new Map([...catalog.keys()].sort().map((id) => [id,
    id.replace(/^Obj\.Item\./i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item',
  ]));
  const reserved = new Set(itemSlugs.values());
  for (const [id, base] of itemSlugs) {
    let slug = base;
    if (assigned.has(base)) {
      let suffix = 2;
      do { slug = `${base}-${suffix++}`; } while (reserved.has(slug) || assigned.has(slug));
    }
    assigned.add(slug);
    catalog.get(id).slug = slug;
  }
  const items = [...catalog.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const groups = groupCatalogItems(items, definitions, parseAttributes);
  return {
    maps: maps.map(({ metadata: { id, name } }) => ({ id, name })),
    items, groups,
  };
}

export function getItemCatalog() {
  itemCatalogPromise ??= buildItemCatalog();
  return itemCatalogPromise;
}

export function getFoodGuide() {
  foodGuidePromise ??= Promise.all([getEntityDefinitions(), getItemCatalog(), getLoadoutSources()]).then(async ([definitions, catalog, sourcing]) => {
    const coreRoot = path.dirname(defsRoot);
    const manifest = await readFile(path.join(coreRoot, 'mod.toml'), 'utf8');
    const definitionFiles = [...manifest.matchAll(/"((?:Converted\/)?Defs\/[^\"]+\.xml)"/g)].map(([, file]) => file);
    const reagentDefs = new Map();
    for (const file of definitionFiles) {
      const xml = await readFile(path.join(coreRoot, file), 'utf8');
      for (const node of readDefinitionTree(xml, parseAttributes)?.children || []) {
        if (node.name === 'Reagent' && node.attributes.Id) reagentDefs.set(node.attributes.Id, node);
      }
    }
    const itemNames = new Map(catalog.items.map(({ id, name }) => [id, name]));
    const reagentName = (id) => reagentDefs.get(id)?.children.find(({ name }) => name === 'Name')?.attributes.Text
      || id.replace(/^Reagent\./, '').split('.').at(-1).replace(/([a-z])([A-Z])/g, '$1 $2');
    const itemName = (id) => itemNames.get(id)
      || itemNames.get([...itemNames.keys()].find((candidate) => candidate.startsWith(`${id}.`)))
      || id.replace(/^Obj\.Item\.ReagentContainer\.Food\./, '').split('.').at(-1).replace(/([a-z])([A-Z])/g, '$1 $2');
    const mealDescriptions = (id) => {
      const meal = reagentDefs.get(id);
      if (!meal) return [];
      const effects = meal.children.filter(({ name }) => name === 'Effect').map(({ attributes }) => {
        if (attributes.Kind === 'BodyWarmth') {
          return { text: `body warmth: +${Number(attributes.Flat)} °C`, kind: 'benefit' };
        }
        const percent = Number(attributes.Percent);
        const delta = percent - 100;
        const direction = delta < 0 ? 'reduced' : delta > 0 ? 'increased' : 'unchanged';
        const effectName = attributes.Kind.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
        return {
          text: `${effectName}: ${Math.abs(delta)}% ${direction} (${percent}% of normal)`,
          kind: attributes.Kind === 'AlcoholTolerance' && delta < 0 ? 'downside' : 'benefit',
        };
      });
      for (const { attributes } of meal.children.filter(({ name }) => name === 'Property')) {
        const units = Number(attributes.CentiLevel) / 100;
        const property = attributes.Property;
        if (property === 'Neogenetic') effects.push({ text: `natural healing: ${units} units`, kind: 'benefit' });
        else if (property === 'Stimulant') effects.push({ text: `movement speed: +${units}%`, kind: 'benefit' });
        else if (property === 'Warming') effects.push({ text: `every body area feels ${units} °C warmer while it is in the bloodstream`, kind: 'benefit' });
        else effects.push({ text: `${property.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}: ${units} units`, kind: 'benefit' });
      }
      const raw = meal.children.find(({ name }) => name === 'Meal')?.children.find(({ name }) => name === 'Raw');
      if (raw) effects.push({ text: raw.attributes.Vomits === 'true' ? 'raw food can cause vomiting' : 'raw food is unpleasant', kind: 'downside' });
      return effects;
    };
    const recipesXml = await readFile(path.join(defsRoot, 'Recipes.xml'), 'utf8');
    const recipes = readDefinitionTree(recipesXml, parseAttributes)?.children.filter(({ name }) => name === 'Recipe') || [];
    const recipesByResult = new Map();
    for (const recipe of recipes) {
      const resultId = recipe.attributes.Result;
      if (!resultId?.startsWith('Obj.Item.ReagentContainer.Food.')) continue;
      const ingredients = recipe.children.flatMap((node) => {
        if (node.name === 'Item') return [`${Number(node.attributes.Count || 1)} × ${itemName(node.attributes.Id)}`];
        if (node.name === 'Reagent') return [`${Number(node.attributes.Amount) / 100} U ${reagentName(node.attributes.Id)}`];
        return [];
      });
      const station = recipe.children.find(({ name }) => name === 'Station')?.attributes || {};
      const unlock = recipe.children.filter(({ name, attributes }) => name === 'LearnedBy' && attributes.Set !== 'Chef').map(({ attributes }) =>
        attributes.Rank ? `${attributes.Set} · ${attributes.Rank.replace(/([a-z])([A-Z])/g, '$1 $2')}` : attributes.Set);
      const chefRanks = recipe.children.filter(({ name, attributes }) => name === 'LearnedBy' && attributes.Set === 'Chef')
        .map(({ attributes }) => attributes.Rank?.replace(/([a-z])([A-Z])/g, '$1 $2')).filter(Boolean);
      const mealNode = recipe.children.find(({ name }) => name === 'Meal');
      const mealId = mealNode?.attributes.Id;
      const recipeEntry = {
        id: recipe.attributes.Id,
        ingredients,
        method: station.Surface
          ? `${station.Surface} · ${station.Heat} heat · ${station.Seconds}s${station.BurnSeconds ? ` (burns after ${station.BurnSeconds}s)` : ''}`
          : `${station.Container || 'Preparation'}`,
        unlock: unlock.length ? unlock.join(', ') : chefRanks.length ? '' : 'Available without a recipe unlock',
        rank: chefRanks[0] || 'Any rank',
        meal: mealId ? reagentName(mealId) : '',
        duration: Number(mealNode?.attributes.Minutes || 0),
        bonus: mealId ? mealDescriptions(mealId) : [],
      };
      recipesByResult.set(resultId, [...(recipesByResult.get(resultId) || []), recipeEntry]);
    }
    const resolve = createDefinitionResolver(definitions, parseAttributes);
    const foods = [];
    for (const [id] of definitions) {
      if (!id.startsWith('Obj.Item.ReagentContainer.Food.')) continue;
      const reagents = resolve(id).find(({ name }) => name === 'Reagents');
      if (!reagents || !/\b(?:Food|Drinkable)\b/.test(reagents.attributes.Behavior || '')
        && !(reagents.children || []).some(({ name }) => name === 'Payload')) continue;
      const payloads = reagents.children.filter(({ name }) => name === 'Payload');
      if (!payloads.length) continue;
      const recipeList = recipesByResult.get(id) || [];
      const recipe = recipeList[0];
      const effects = new Map(recipeList.flatMap(({ bonus }) => bonus).map((effect) => [effect.text, effect]));
      for (const { attributes } of payloads) {
        if (/^Reagent\.Meal\./.test(attributes.Id || '')) mealDescriptions(attributes.Id).forEach((effect) => effects.set(effect.text, effect));
        else {
          const reagent = reagentDefs.get(attributes.Id);
          for (const { attributes: property } of reagent?.children.filter(({ name }) => name === 'Property') || []) {
            if (property.Property === 'Stimulant') {
              const text = `movement speed: +${Number(property.CentiLevel) / 100}%`;
              effects.set(text, { text, kind: 'benefit' });
            } else if (property.Property === 'Warming') {
              const text = `every body area feels ${Number(property.CentiLevel) / 100} °C warmer while it is in the bloodstream`;
              effects.set(text, { text, kind: 'benefit' });
            }
          }
        }
      }
      const listedEffects = [...effects.values()];
      const catalogItem = catalog.items.find(({ id: itemId }) => itemId === id);
      const sourceInfo = sourcing.items[catalogItem?.slug] || {};
      const sources = [
        ...(catalogItem?.maps?.length ? ['Found on map'] : []),
        ...(recipeList.length ? ['Craftable'] : []),
        ...new Set((sourceInfo.offers || []).map(({ kind }) => kind === 'atm' ? 'ATM' : 'QM')),
        ...(sourceInfo.craft && !recipeList.length ? ['Craftable'] : []),
      ];
      foods.push({
        id,
        name: itemNames.get(id) || definitions.get(id)?.displayName || definitions.get(id)?.name || itemName(id),
        kind: id.includes('.Drinks.') ? 'Drink' : 'Food',
        ingredients: recipe?.ingredients || [],
        craftable: Boolean(recipe),
        sourceable: sources.length > 0,
        sources,
        recipes: recipeList,
        method: recipe?.method || '',
        unlock: recipe?.unlock || '',
        rank: recipe?.rank || '',
        meal: recipe?.meal || '',
        duration: recipe?.duration || 0,
        benefits: listedEffects.filter(({ kind }) => kind === 'benefit').map(({ text }) => text),
        downsides: listedEffects.filter(({ kind }) => kind === 'downside').map(({ text }) => text),
        contents: payloads.map(({ attributes }) => `${reagentName(attributes.Id)} · ${Number(attributes.Amount) / 100} U`),
        payloads: payloads.map(({ attributes }) => ({ id: attributes.Id, amount: Number(attributes.Amount) })),
        searchText: [id, itemNames.get(id), ...recipeList.flatMap(({ ingredients, method, unlock, rank, meal }) =>
          [...ingredients, method, unlock, rank, meal]), ...listedEffects.map(({ text }) => text),
        ...payloads.map(({ attributes }) => `${reagentName(attributes.Id)} ${Number(attributes.Amount) / 100} U`)].filter(Boolean).join(' '),
      });
    }
    const withSprites = await Promise.all(foods.map(async (food) => {
      const sprite = resolve(food.id).find(({ name }) => name === 'Sprite')?.attributes;
      const rendered = sprite?.Icon && sprite?.State
        ? await attachSprite({ icon: sprite.Icon, state: sprite.State, dir: sprite.Dir })
        : { sprite: null };
      return { ...food, sprite: rendered.sprite };
    }));
    return { atlasScale, foods: withSprites.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) };
  });
  return foodGuidePromise;
}

export function getItemComparisons() {
  itemComparisonsPromise ??= Promise.all([getItemCatalog(), getGameDefinitions()])
    .then(([catalog, { definitions, ammunition, explosions }]) =>
      createItemComparisons(catalog, definitions, parseAttributes, ammunition, explosions));
  return itemComparisonsPromise;
}

export function getLoadoutPresets() {
  loadoutPresetsPromise ??= (async () => {
    const [manifest, loadoutXml, traitsXml, catalog] = await Promise.all([
      readFile(path.join(gameRoot, 'Content/Core/mod.toml'), 'utf8'),
      readFile(path.join(defsRoot, 'Loadouts.xml'), 'utf8'),
      readFile(path.join(defsRoot, 'Traits.xml'), 'utf8'),
      getItemCatalog(),
    ]);
    const modeFiles = [...manifest.matchAll(/"Defs\/(GameModes(?:\.[\w-]+)?\.xml)"/g)].map(([, file]) => file);
    const modeXml = await Promise.all(modeFiles.map((file) => readFile(path.join(defsRoot, file), 'utf8')));
    return createLoadoutPresets(loadoutXml, modeXml, catalog, parseAttributes, traitsXml);
  })();
  return loadoutPresetsPromise;
}

export function getLoadoutIndex() {
  loadoutIndexPromise ??= readFile(path.join(defsRoot, 'Loadouts.xml'), 'utf8').then((xml) => {
    const loadouts = readDefinitionTree(xml, parseAttributes)?.children || [];
    return loadouts.filter(({ name, attributes }) => name === 'Loadout' && attributes.Id)
      .map(({ attributes, children }, index) => ({ index, id: attributes.Id,
        name: children.find(({ name }) => name === 'Name')?.attributes.Text?.replace(/^~/, '') || attributes.Id,
        abstract: attributes.Abstract === 'true' }));
  });
  return loadoutIndexPromise;
}

export function getTurfDefinitionIndex() {
  turfDefinitionIndexPromise ??= (async () => {
    const coreRoot = path.dirname(defsRoot);
    const manifest = await readFile(path.join(coreRoot, 'mod.toml'), 'utf8');
    const files = [...manifest.matchAll(/"((?:Converted\/)?Defs\/[^"]+\.xml)"/g)].map(([, file]) => file);
    const names = [];
    for (const file of files) {
      const xml = await readFile(path.join(coreRoot, file), 'utf8');
      for (const node of readDefinitionTree(xml, parseAttributes)?.children || []) {
        if (node.name === 'Turf' && node.attributes.Id && node.attributes.Abstract !== 'true') names.push(node.attributes.Id);
      }
    }
    return new Map(names.map((id, index) => [index, id]));
  })();
  return turfDefinitionIndexPromise;
}

export function getExplosionDefinitionIndex() {
  explosionDefinitionIndexPromise ??= (async () => {
    const coreRoot = path.dirname(defsRoot);
    const manifest = await readFile(path.join(coreRoot, 'mod.toml'), 'utf8');
    const files = [...manifest.matchAll(/"((?:Converted\/)?Defs\/[^\"]+\.xml)"/g)].map(([, file]) => file);
    const definitions = [];
    for (const file of files) {
      const xml = await readFile(path.join(coreRoot, file), 'utf8');
      for (const node of readDefinitionTree(xml, parseAttributes)?.children || []) {
        if (node.name === 'Explosion' && node.attributes.Id) definitions.push(node.attributes.Id);
      }
    }
    return new Map(definitions.map((id, index) => [index + 1, id]));
  })();
  return explosionDefinitionIndexPromise;
}

export function getRoundEndDefinitionIndexes() {
  roundEndDefinitionIndexesPromise ??= (async () => {
    const coreRoot = path.dirname(defsRoot);
    const manifest = await readFile(path.join(coreRoot, 'mod.toml'), 'utf8');
    const files = [...manifest.matchAll(/"((?:Converted\/)?Defs\/[^"]+\.xml)"/g)].map(([, file]) => file);
    const result = { Honor: [], Award: [] };
    for (const file of files) {
      const xml = await readFile(path.join(coreRoot, file), 'utf8');
      for (const node of readDefinitionTree(xml, parseAttributes)?.children || []) {
        if (!result[node.name] || !node.attributes.Id || node.attributes.Abstract === 'true') continue;
        const name = node.children.find(({ name }) => name === 'Name')?.attributes.Text?.replace(/^~/, '') || node.attributes.Id;
        result[node.name].push({ id: node.attributes.Id, name });
      }
    }
    return { honors: new Map(result.Honor.map((entry, index) => [index, entry])), awards: new Map(result.Award.map((entry, index) => [index, entry])) };
  })();
  return roundEndDefinitionIndexesPromise;
}

function getSourcingData() {
  loadoutSourcesPromise ??= (async () => {
    const [manifest, catalog, { definitions, sourcesByFile }, maps] = await Promise.all([
      readFile(path.join(gameRoot, 'Content/Core/mod.toml'), 'utf8'),
      getItemCatalog(), getGameDefinitions(), Promise.all(playableMapIds.map(loadMap)),
    ]);
    const sourcing = [...manifest.matchAll(/"([^"]+\.xml)"/g)].flatMap(([, file]) => sourcesByFile.get(file) || []);
    const atmMaps = maps.filter(({ palette }) => palette.some(({ def }) => /^Obj\.Structure\.Machinery\.Atm(?:\.|$)/i.test(def)))
      .map(({ metadata }) => metadata.id);
    return createLoadoutSources(sourcing, definitions, catalog, atmMaps, parseAttributes);
  })();
  return loadoutSourcesPromise;
}

export async function getLoadoutSources() {
  const { items, atmMaps, qmMaps } = await getSourcingData();
  return { items, atmMaps, qmMaps };
}

export async function getPurchaseCatalog() {
  const [{ atmMaps, purchaseEntries, atmRules, qmRules }, { presets, maps }, loadoutXml, traitsXml, gameVersion] = await Promise.all([
    getSourcingData(), getLoadoutPresets(),
    readFile(path.join(defsRoot, 'Loadouts.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'Traits.xml'), 'utf8'),
    getGameVersion(),
  ]);
  const traits = new Map(readDefinitionTree(traitsXml, parseAttributes).children.filter(({ name }) => name === 'Trait')
    .map(({ attributes, children }) => [attributes.Id,
      Number(children.find(({ attributes }) => attributes.Kind === 'TradePrices')?.attributes.Percent ?? 100)]));
  const loadouts = new Map(readDefinitionTree(loadoutXml, parseAttributes).children
    .filter(({ name }) => name === 'Loadout').map(({ attributes, children }) => [attributes.Id, children]));
  const roles = new Map();
  for (const { id, name } of presets) {
    const pricePercent = (loadouts.get(id) || []).filter(({ name }) => name === 'Trait')
      .reduce((percent, { attributes }) => Math.max(1, Math.trunc(percent * (traits.get(attributes.Id) ?? 100) / 100)), 100);
    const key = JSON.stringify([name, pricePercent]);
    if (!roles.has(key)) roles.set(key, { id, name, pricePercent });
  }
  if (!Number.isInteger(atmRules?.slots) || atmRules.slots < 1 || !Number.isFinite(atmRules.fee)) {
    throw new Error('The ATM delivery fee or case capacity is missing from the game data.');
  }
  return {
    gameVersion, maps, atmMaps, atmRules, qmRules, entries: purchaseEntries,
    roles: [...roles.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

async function getSurgeryOperations(definitions, resolve) {
  const xml = await readFile(path.join(defsRoot, 'SurgeryOps.xml'), 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const operations = readDefinitionTree(xml, parseAttributes)?.children || [];
  const toolsByClass = new Map();
  for (const [id, definition] of definitions) {
    if (!id.startsWith('Obj.Item.') || definition.abstract) continue;
    const itemName = definition.displayName || definition.name;
    if (!itemName) continue;
    const name = id.endsWith('.Lit') ? `lit ${itemName}` : itemName;
    for (const { name: component, attributes } of resolve(id)) {
      if (component !== 'SurgeryTool' || !attributes.Class) continue;
      const multiplier = Number(attributes.MultPct ?? 100);
      if (!Number.isFinite(multiplier) || multiplier <= 0) continue;
      const byName = toolsByClass.get(attributes.Class) || new Map();
      const key = name.toLowerCase();
      if (!byName.has(key) || byName.get(key).multiplier > multiplier) byName.set(key, { name, multiplier });
      toolsByClass.set(attributes.Class, byName);
    }
  }
  return Object.fromEntries(operations.filter(({ name }) => name === 'SurgeryOp').map(({ attributes, children }) => {
    const label = children.find(({ name }) => name === 'Display')?.attributes.Text || attributes.Id;
    const child = (kind) => children.find(({ name }) => name === kind);
    const toolClass = child('Tool')?.attributes.Class;
    const tools = [...(toolsByClass.get(toolClass)?.values() || [])]
      .sort((a, b) => a.multiplier - b.multiplier || a.name.localeCompare(b.name))
      .map(({ name }) => name);
    const gates = child('Gates')?.children || [];
    const gateIds = (kind) => gates.filter(({ name }) => name === kind).map(({ attributes }) => attributes.Id);
    const success = child('Success');
    const outcome = success?.attributes || {};
    const failure = child('Fail')?.attributes || {};
    const outcomeGates = (kind) => (success?.children || []).filter(({ name }) => name === kind).map(({ attributes }) => attributes.Id);
    return [attributes.Id, { label, tools, toolClass, priority: Number(attributes.Priority),
      ticks: Number(child('Channel')?.attributes.Ticks), zones: children.filter(({ name }) => name === 'Zone').map(({ attributes }) => attributes.Id),
      require: gateIds('Require'), requireAny: gateIds('RequireAny'), block: gateIds('Block'),
      broken: gates.some(({ name, attributes }) => name === 'Limb' && attributes.Broken === 'true'),
      painRequired: Number(child('Channel')?.attributes.PainReductionCenti || 0),
      failBrute: Number(failure.BruteCenti || 0), failBurn: Number(failure.BurnCenti || 0), failFracture: failure.FailFracture === 'true',
      failBleed: Number(failure.FailBleedRateCenti || 0), failBleedTicks: Number(failure.FailBleedCycles || 0),
      fractureChance: Number(outcome.SuccessFracturePercent || 0),
      selfOnly: Boolean(child('SelfOnly')), set: outcomeGates('SetGate'), clear: outcomeGates('ClearGate'),
      clearsBroken: outcomeGates('ClearStatus').includes('Broken'), clearsSplinted: outcomeGates('ClearStatus').includes('Splinted'),
      incise: outcome.AppliesIncisionBleed === 'true', clearZone: outcome.ClearsZone === 'true',
      stopBleed: outcome.ClearsExternalBleed === 'true', clamp: outcome.BleedScaleBySurface === 'true',
      fixBleed: outcome.ClearsInternalBleed === 'true', consumesStack: outcome.ConsumesStack === 'true',
      cavityOrgans: children.filter(({ name }) => name === 'Organ').map(({ attributes }) => attributes.Id),
      healsCavityOrgan: outcome.HealsCavityOrgan === 'true',
      healOrgan: outcome.HealOrgan, healOrganAmount: Number(outcome.HealOrganAmount || 0),
    }];
  }));
}

async function getReagentEffects() {
  const coreRoot = path.dirname(defsRoot);
  const manifest = await readFile(path.join(coreRoot, 'mod.toml'), 'utf8');
  const files = [...manifest.matchAll(/"((?:Converted\/)?Defs\/[^"]+\.xml)"/g)].map(([, file]) => file);
  const definitions = await Promise.all(files.map(async (file) => {
    const xml = await readFile(path.join(coreRoot, file), 'utf8');
    return /<Reagent\s/.test(xml) ? readDefinitionTree(xml, parseAttributes).children : [];
  }));
  const reagentsByEffect = new Map();
  const reagentCatalog = new Map();
  for (const { name, attributes, children } of definitions.flat()) {
    if (name !== 'Reagent' || !attributes.Id) continue;
    const reagent = children.find((node) => node.name === 'Name')?.attributes.Text || attributes.Id.split('.').at(-1);
    const properties = Object.fromEntries(children.filter((node) => node.name === 'Property')
      .map(({ attributes: property }) => [property.Property, Number(property.CentiLevel)]));
    const flags = (attributes.Flags || '').split(/\s+/).filter(Boolean);
    const overdose = Number(attributes.Overdose || 0);
    const medical = flags.includes('Medical');
    reagentCatalog.set(attributes.Id, {
      id: attributes.Id,
      name: reagent,
      metabolism: Number(attributes.MetabolismRate || 0),
      metabolismEveryCycles: Number(attributes.MetabolismEveryCycles || 1),
      overdose,
      critical: Number(attributes.OverdoseCritical || 0),
      cannotOverdose: flags.includes('CannotOverdose'),
      medical,
      ingestible: !flags.includes('NotIngestible'),
      meal: children.some((node) => node.name === 'Meal'),
      advice: children.find((node) => node.name === 'Advice')?.attributes.Text || '',
      properties,
    });
    for (const property of children) {
      const { Property: effect, CentiLevel } = property.attributes;
      if (property.name !== 'Property' || !effect || !Number(CentiLevel)) continue;
      if (!reagentsByEffect.has(effect)) reagentsByEffect.set(effect, new Set());
      reagentsByEffect.get(effect).add(reagent);
    }
  }
  return {
    effects: Object.fromEntries([...reagentsByEffect].map(([effect, reagents]) =>
      [effect, [...reagents].sort((a, b) => a.localeCompare(b))])),
    catalog: [...reagentCatalog.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

let medicalInventoryPromise;
async function getMedicalSimulationRules(resolve) {
  const [converted, carriers, ketamine, health, surgery] = await Promise.all([
    readFile(path.join(convertedDefsRoot, 'Reagents.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'CarrierReagents.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'Ketamine.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'HealthTuning.xml'), 'utf8'),
    readFile(path.join(defsRoot, 'SurgeryTuning.xml'), 'utf8'),
  ]);
  const reagents = {};
  const supported = new Set(['Bicaridine', 'Kelotane', 'Meralyne', 'Dermaline', 'Tricordrazine', 'Dexalin',
    'Dexalinp', 'AntiToxin', 'Coagulex', 'Adrenaline', 'Inaprovaline', 'Tramadol', 'Paracetamol', 'Oxycodone',
    'Osteracil', 'Ketamine', 'Imidazoline', 'Alkysine', 'Peridaxon', 'Arithrazine']);
  for (const xml of [converted, carriers, ketamine]) {
    for (const { name, attributes, children } of readDefinitionTree(xml, parseAttributes).children) {
      const id = attributes.Id;
      if (name !== 'Reagent' || !id || !supported.has(id.split('.').at(-1))) continue;
      const color = Number(attributes.Color).toString(16).padStart(8, '0').slice(-6);
      reagents[id] = {
        name: children.find((node) => node.name === 'Name').attributes.Text,
        color: '#' + color.match(/../g).reverse().join(''),
        metabolism: Number(attributes.MetabolismRate),
        overdose: Number(attributes.Overdose),
        critical: Number(attributes.OverdoseCritical),
        properties: Object.fromEntries(children.filter((node) => node.name === 'Property')
          .map(({ attributes }) => [attributes.Property, Number(attributes.CentiLevel)])),
      };
    }
  }
  const tuning = readDefinitionTree(health, parseAttributes).children.find(({ name }) => name === 'HealthTuning').attributes;
  const fields = ['NaturalHealCenti', 'TreatedHealCenti', 'AutohealCutoffCenti', 'OxygenRecoveryCenti', 'StomachAbsorbTicks',
    'ReviveGraceSeconds', 'CprExtendSeconds', 'CprCooldownSeconds', 'CprDoAfterTicks', 'CprOxyHealCenti', 'EpiBonusCenti'];
  const defib = resolve('Obj.Item.Device.Defibrillator.Ready').find(({ name }) => name === 'Defib').attributes;
  const { ThresholdMultiplierCenti, FailPercentPerSecond } = readDefinitionTree(surgery, parseAttributes).children
    .find(({ name }) => name === 'SurgeryTuning').attributes;
  return { reagents, tuning: Object.fromEntries(fields.map((field) => [field, Number(tuning[field])])),
    surgeryTuning: { threshold: Number(ThresholdMultiplierCenti), failPerSecond: Number(FailPercentPerSecond) },
    epiReagent: tuning.EpiReagent, defib: { heal: Number(defib.HealCenti), ticks: Number(defib.DoAfterTicks) } };
}

export function getMedicalInventory() {
  medicalInventoryPromise ??= Promise.all([getLoadoutPresets(), getItemCatalog(), getEntityDefinitions(), getLoadoutSources()]).then(
    async ([{ presets }, catalog, definitions, sourcing]) => {
      const nurse = presets.find(({ id }) => id === 'Loadout.Nurse')?.equipment;
      const items = new Map(catalog.items.map(({ slug, id }) => [slug, id]));
      const resolve = createDefinitionResolver(definitions, parseAttributes);
      const [simulationRules, reagentData, gameVersion, surgeryOperations] = await Promise.all([
        getMedicalSimulationRules(resolve).catch(() => null),
        getReagentEffects().catch(() => null),
        getGameVersion(),
        getSurgeryOperations(definitions, resolve),
      ]);
      const itemId = (gear) => gear.id || items.get(gear.slug);
      const spawnedIds = new Set();
      const traversedSpawnIds = new Set();
      function collectSpawned(gear) {
        if (!gear) return;
        const id = itemId(gear);
        if (id) {
          spawnedIds.add(id);
          if (!traversedSpawnIds.has(id)) {
            traversedSpawnIds.add(id);
            for (const child of definitions.get(id)?.inventory?.Storage?.children || []) collectSpawned({ id: child });
          }
        }
        for (const child of gear.children || []) collectSpawned(child);
      }
      for (const preset of presets) for (const gear of Object.values(preset.equipment || {})) collectSpawned(gear);
      const reagentIdsFromItems = new Set();
      const sourceTextById = new Map();
      for (const item of catalog.items) {
        const itemSources = sourcing.items[item.slug] || {};
        const labels = [
          ...(Object.keys(item.mapCounts || {}).length ? ['Found on map'] : []),
          ...(spawnedIds.has(item.id) ? ['Starting gear'] : []),
          ...new Set((itemSources.offers || []).map(({ kind }) => kind === 'atm' ? 'ATM' : 'QM')),
          ...(itemSources.craft ? ['Craftable'] : []),
        ];
        if (!labels.length) continue;
        const reagentComponent = resolve(item.id).find(({ name }) => name === 'Reagents');
        for (const { attributes } of reagentComponent?.children.filter(({ name }) => name === 'Payload') || []) {
          if (!attributes.Id || !(Number(attributes.Amount) > 0)) continue;
          reagentIdsFromItems.add(attributes.Id);
          sourceTextById.set(attributes.Id, [...new Set([...(sourceTextById.get(attributes.Id) || []), ...labels])]);
        }
      }
      const directReagents = new Set([...dispenserReagents, ...sodaDispenserReagents, ...boozeDispenserReagents,
        ...atmReagents, ...stockedMedicines]);
      const reagentByName = new Map((reagentData?.catalog || []).map(({ id, name }) => [name.toLocaleLowerCase(), id]));
      for (const name of directReagents) {
        const id = reagentByName.get(name.toLocaleLowerCase());
        if (id) reagentIdsFromItems.add(id);
      }
      const grindSampleNames = { 'Phoron sheet': 'solid phoron', 'Gold sheet': 'gold' };
      for (const [sample, { yields }] of Object.entries(grinderSamples)) {
        const sourceName = grindSampleNames[sample] || sample;
        const sampleItem = catalog.items.find(({ name }) => name.toLocaleLowerCase() === sourceName.toLocaleLowerCase());
        if (!sampleItem) continue;
        const sampleSource = sourcing.items[sampleItem.slug] || {};
        const canGetSample = Object.keys(sampleItem.mapCounts || {}).length || sampleSource.craft
          || (sampleSource.offers || []).length;
        if (!canGetSample) continue;
        for (const name of Object.keys(yields)) {
          const id = reagentByName.get(name.toLocaleLowerCase());
          if (!id) continue;
          reagentIdsFromItems.add(id);
          sourceTextById.set(id, [...new Set([...(sourceTextById.get(id) || []), `Grind ${sampleItem.name}`])]);
        }
      }
      const sourceableNames = new Set([...reagentIdsFromItems].map((id) => reagentData?.catalog.find((entry) => entry.id === id)?.name)
        .filter(Boolean).map((name) => name.toLocaleLowerCase()));
      let grew = true;
      while (grew) {
        grew = false;
        for (const [product, reaction] of Object.entries(reactions)) {
          if (sourceableNames.has(product.toLocaleLowerCase())) continue;
          const requirements = [...Object.keys(reaction.ingredients), ...Object.keys(reaction.catalysts || {})];
          if (requirements.every((name) => sourceableNames.has(name.toLocaleLowerCase()))) {
            sourceableNames.add(product.toLocaleLowerCase());
            grew = true;
          }
        }
      }
      const sourceableIds = new Set([...sourceableNames].map((name) => reagentByName.get(name)).filter(Boolean));
      const reagentCatalog = (reagentData?.catalog || []).map((entry) => ({
        ...entry,
        sourceable: sourceableIds.has(entry.id),
        sources: sourceTextById.get(entry.id) || ([...directReagents].some((name) => name.toLocaleLowerCase() === entry.name.toLocaleLowerCase()) ? ['Dispenser / ATM'] : []),
        synthesizable: !sourceTextById.has(entry.id) && ![...directReagents].some((name) => name.toLocaleLowerCase() === entry.name.toLocaleLowerCase()) && sourceableIds.has(entry.id),
      }));
      const consumptionItems = [];
      for (const item of catalog.items) {
        if (item.id.startsWith('Obj.Item.ReagentContainer.Food.')) continue;
        const components = resolve(item.id);
        const reagents = components.find(({ name }) => name === 'Reagents');
        if (!reagents) continue;
        const behavior = reagents.attributes.Behavior?.split(/\s+/) || [];
        if (!behavior.some((name) => ['Swallowable', 'InstantInject'].includes(name))) continue;
        const sourceMaps = Object.entries(item.mapCounts || {}).filter(([, count]) => count > 0).map(([id]) => id);
        const spawned = spawnedIds.has(item.id);
        const sourcingInfo = sourcing.items[item.slug] || {};
        const purchaseSources = [...new Set((sourcingInfo.offers || []).map(({ kind }) => kind === 'atm' ? 'ATM' : 'QM'))];
        const craftable = Boolean(sourcingInfo.craft);
        if (!spawned && !sourceMaps.length && !purchaseSources.length && !craftable) continue;
        const injection = behavior.includes('InstantInject') && !behavior.includes('Swallowable');
        const defaultTransfer = Number(reagents.attributes.DefaultTransfer || 0);
        const payloads = reagents.children.filter(({ name }) => name === 'Payload').map(({ attributes }) => ({
          id: attributes.Id,
          amount: injection && defaultTransfer > 0 ? Math.min(Number(attributes.Amount), defaultTransfer) : Number(attributes.Amount),
        })).filter(({ id, amount }) => id && amount > 0);
        if (!payloads.length) continue;
        consumptionItems.push({
          id: item.id,
          name: item.name,
          route: injection ? 'injection' : 'oral',
          payloads,
          contents: payloads.map(({ id, amount }) => `${reagentData?.catalog.find((reagent) => reagent.id === id)?.name || id.split('.').at(-1)} · ${amount / 100} U`),
          source: [spawned ? 'Starting gear' : '', sourceMaps.length ? 'Found on map' : '', ...purchaseSources,
            craftable ? 'Craftable' : ''].filter(Boolean).join(' · '),
          mapCount: Object.values(item.mapCounts || {}).reduce((sum, count) => sum + count, 0),
          quantity: components.find(({ name }) => name === 'Stack') ? Number(components.find(({ name }) => name === 'Stack').attributes.Count || 1) : 20,
        });
      }
      const humanNeeds = resolve('Character.Human').find(({ name }) => name === 'Needs')?.attributes || {};
      const humanReagents = resolve('Character.Human').find(({ name }) => name === 'Reagents')?.attributes || {};
      const tuning = readDefinitionTree(await readFile(path.join(defsRoot, 'HealthTuning.xml'), 'utf8'), parseAttributes)
        .children.find(({ name }) => name === 'HealthTuning')?.attributes || {};
      const needs = {
        startHunger: Number(humanNeeds.SpawnHungerCenti) / 100,
        startHydration: Number(humanNeeds.SpawnHydrationCenti) / 100,
        hungerMax: 550,
        hydrationMax: 600,
        hungerDecay: Number(humanNeeds.HungerDecayCenti) / 100,
        hydrationDecay: Number(humanNeeds.HydrationDecayCenti) / 100,
        nutritionPerPotency: Number(tuning.NutritionPerPotency),
        hydrationPerPotency: Number(tuning.HydrationPerPotency || 6),
        bloodCapacity: Number(humanReagents.Capacity || 60000) / 100,
        stomachCapacity: Number(humanReagents.Capacity || 60000) / 100,
        stomachAbsorbSeconds: Number(tuning.StomachAbsorbTicks || 200) / 20,
      };
      function storageRules(gear) {
        const storage = resolve(itemId(gear)).find(({ name }) => name === 'Storage');
        if (!storage) return null;
        const { Slots, Space, MaxItemSize } = storage.attributes;
        const ids = (kind) => storage.children.filter(({ name, attributes }) => name === kind && attributes.Id)
          .map(({ attributes }) => attributes.Id);
        return { slots: Number(Slots), space: Number(Space), maxSize: MaxItemSize,
          accepts: ids('Holds'), rejects: ids('HoldsNever'), oversize: ids('HoldsOversize') };
      }
      async function entry({ name, slug, id = items.get(slug), children, practiceMedicine }) {
        const components = resolve(id);
        const item = components.find(({ name }) => name === 'Item')?.attributes || {};
        const parents = new Set();
        for (let current = id; current && !parents.has(current); current = definitions.get(current)?.parent) parents.add(current);
        const details = { name, slug, parents: [...parents], size: item.Size,
          storageCost: Number(item.StorageCost) || 1, count: children?.length, practiceMedicine };
        const reagents = components.find(({ name }) => name === 'Reagents');
        const payloads = reagents?.children.filter(({ name }) => name === 'Payload') || [];
        const payload = payloads.length === 1 ? payloads[0].attributes : null;
        if (simulationRules?.reagents[payload?.Id]) {
          const behavior = reagents.attributes.Behavior?.split(/\s+/) || [];
          if (behavior.includes('Swallowable') || behavior.includes('InstantInject')) {
            const amount = Number(payload.Amount);
            const oral = behavior.includes('Swallowable');
            details.trainingDose = { reagent: payload.Id, amount, oral,
              transfer: oral ? amount : Number(reagents.attributes.DefaultTransfer) };
          }
        }
        const medical = components.find(({ name }) => name === 'Medical')?.attributes;
        const suture = components.find(({ name }) => name === 'Suture')?.attributes;
        const surgeryTools = components.filter(({ name }) => name === 'SurgeryTool');
        if (surgeryTools.length) {
          details.surgeryTools = Object.fromEntries(surgeryTools.map(({ attributes }) =>
            [attributes.Class, Number(attributes.MultPct ?? 100)]));
          const stack = components.find(({ name }) => name === 'Stack');
          if (stack) details.surgeryStack = Number(stack.attributes.Count);
        }
        if (medical) details.medical = { kind: medical.Kind, heal: Number(medical.HealCenti),
          ticks: Number(medical.DoAfterTicks || 0), count: Number(components.find(({ name }) => name === 'Stack')?.attributes.Count) };
        if (suture) details.suture = { track: suture.Track.toLowerCase(), heal: Number(suture.PassHealCenti), ticks: Number(suture.PassTicks) };
        if (parents.has('Obj.Item.Device.Defibrillator')) {
          details.charges = Number(components.find(({ name }) => name === 'Cell')?.attributes.MaxCharge);
          const readySprite = resolve('Obj.Item.Device.Defibrillator.Ready').find(({ name }) => name === 'Sprite')?.attributes;
          if (readySprite) details.readySprite = (await attachSprite({ icon: readySprite.Icon, state: readySprite.State })).sprite;
        }
        if ([...parents].some((parent) => parent.startsWith('Obj.Item.Storage.PillBottle'))) {
          const rules = storageRules({ id });
          if (rules) {
            const prefill = [...parents].map((parent) => definitions.get(parent)?.inventory?.Storage)
              .find((storage) => storage?.children.length)?.children || [];
            const contents = children || prefill.map((childId) => {
              const definition = definitions.get(childId);
              return { id: childId, name: definition?.displayName || definition?.name || childId };
            });
            const pillName = name.replace(/ pill bottle$/i, ' pill');
            details.bottle = { rules, items: await Promise.all(contents.map((child) =>
              entry(child.name === 'pill' ? { ...child, name: pillName } : child))) };
          }
        }
        for (const current of parents) {
          const match = definitions.get(current)?.declaration.match(/<Sprite\b([^>]*)>/);
          if (!match) continue;
          const { Icon: icon, State: state } = parseAttributes(match[1]);
          const { sprite } = await attachSprite({ icon, state });
          if (!sprite) continue;
          const transfusion = components.find(({ name }) => name === 'Transfusion')?.attributes;
          if (transfusion?.Source === 'Bag' && transfusion.FillIcon) {
            const payload = reagents?.children.find(({ name, attributes }) =>
              name === 'Payload' && attributes.Id?.startsWith('Reagent.Blood.'))?.attributes;
            const type = payload?.Id.match(/^Reagent\.Blood\.(AB|A|B|O)(Neg|Pos)$/);
            if (type && Number(payload.Amount) > 0 && payload.Amount === reagents.attributes.Capacity) {
              const bloodType = type[1] + (type[2] === 'Neg' ? '-' : '+');
              const label = bloodType.replace('-', '−');
              const volume = Number(payload.Amount) / 100;
              const spriteLayers = await Promise.all([
                { icon: transfusion.FillIcon, state: `${state}100`, kind: 'blood-fill' },
                { icon, state: bloodType, kind: 'blood-label' },
              ].map(async ({ kind, ...layer }) => ({ kind, sprite: (await attachSprite(layer)).sprite })));
              return { ...details, name: `Full ${label} blood pack (${volume} U)`, sprite,
                spriteLayers: spriteLayers.filter(({ sprite }) => sprite) };
            }
          }
          return { ...details, sprite };
        }
        return details;
      }
      const surgeryKit = nurse?.Uniform?.children?.find(({ kind }) => kind === 'Attach');
      const groups = nurse ? [
        ['PocketRight', 'Autoinjector pouch', nurse.PocketRight],
        ['PocketLeft', 'Medical pouch', nurse.PocketLeft],
        ['Id', nurse.Id?.name, nurse.Id],
        ['Back', nurse.Back?.name, nurse.Back],
        ['Belt', 'Medical rig', nurse.Belt],
        ['Head', nurse.Head?.name, nurse.Head],
        ['Suit', nurse.Suit?.name, nurse.Suit],
        ['Uniform', surgeryKit?.name, surgeryKit],
      ] : [];
      const lessonSupplies = await Promise.all([
        { name: 'Coagulex autoinjector', slug: 'reagentcontainer-hypospray-autoinjector-coagulex' },
        { name: 'Portable dialysis machine', slug: 'tool-portadialysis', id: 'Obj.Item.Tool.Portadialysis' },
        { name: 'Imidazoline pill bottle', slug: 'storage-pillbottle-imidazoline', children: [
          { name: 'Imidazoline pill', id: 'Obj.Item.ReagentContainer.Pill.Custom1', practiceMedicine: 'imidazoline' },
        ] },
        { name: 'Alkysine pill', slug: 'alkysine', id: 'Obj.Item.ReagentContainer.Pill.Alkysine' },
      ].map(entry));
      const simulationSupplies = simulationRules ? await Promise.all([
        ['Coagulex autoinjector', 'Coagulex'],
        ['Meralyne autoinjector', 'Meralyne'],
        ['Dermaline autoinjector', 'Dermaline'],
        ['Dexalin Plus autoinjector', 'Dexalinp'],
        ['Tricordrazine autoinjector', 'Tricord'],
      ].map(([name, suffix]) => entry({ name, id: `Obj.Item.ReagentContainer.Hypospray.Autoinjector.${suffix}` }))) : [];
      for (const [label, reagent, amount] of [
        ['Osteracil pill (15 U)', 'Reagent.Medical.Osteracil', 1500],
        ['Ketamine pill (5 U)', 'Reagent.Ketamine', 500],
        ['Ketamine pill (10 U)', 'Reagent.Ketamine', 1000],
        ['Imidazoline pill (1 U)', 'Reagent.Medical.Imidazoline', 100],
        ['Alkysine pill (1 U)', 'Reagent.Medical.Alkysine', 100],
      ]) {
        if (!simulationRules?.reagents[reagent]) continue;
        const pill = await entry({ name: label, id: 'Obj.Item.ReagentContainer.Pill.Custom1' });
        simulationSupplies.push({ ...pill, trainingDose: { reagent, amount, oral: true, transfer: amount } });
      }
      return {
        groups: await Promise.all(groups.flatMap(([slot, name, gear]) => {
          const rules = gear && storageRules(gear);
          if (!rules) return [];
          return [Promise.all((gear.children || []).map(entry)).then((items) => ({ slot, name, rules, items }))];
        })),
        worn: Object.fromEntries(await Promise.all(Object.entries(nurse || {})
          .map(async ([slot, gear]) => [slot, await entry(gear)]))),
        lessonSupplies,
        simulationRules,
        reagentEffects: reagentData?.effects,
        reagentCatalog,
        consumptionItems: consumptionItems.sort((a, b) => a.name.localeCompare(b.name)),
        needs,
        gameVersion,
        simulationSupplies: simulationSupplies.filter(({ trainingDose }) => trainingDose),
        surgeryOperations,
        atlasScale,
      };
    },
  );
  return medicalInventoryPromise;
}

export function getItemDefinitionBuckets() {
  itemDefinitionBucketsPromise ??= Promise.all([getItemCatalog(), getEntityDefinitions()]).then(([catalog, definitions]) => {
    const familyKey = ({ categories, name }) => JSON.stringify([categories[0], name.toLowerCase()]);
    const families = new Map();
    for (const { categories, name, slug, id } of catalog.items) {
      const key = familyKey({ categories, name });
      if (!families.has(key)) families.set(key, []);
      families.get(key).push({ slug, id });
    }
    const buckets = Array.from({ length: itemDefinitionBucketCount }, () => ({
      items: Object.create(null),
      definitions: Object.create(null),
      maps: catalog.maps,
    }));
    const itemsBySlug = new Map(catalog.items.map((item) => [item.slug, item]));
    const groupByVariant = new Map(catalog.groups.flatMap((group) => group.variants.map(({ slug }) => [slug, group])));
    function addDefinition(bucket, definitionId) {
      for (let id = definitionId; id && !Object.hasOwn(bucket.definitions, id);) {
        const definition = definitions.get(id);
        if (!definition) break;
        const { parent, source, declaration } = definition;
        bucket.definitions[id] = { parent, source, xml: declaration.replace(/\r\n/g, '\n') };
        id = parent;
      }
    }
    for (const item of catalog.items) {
      const bucket = buckets[itemDefinitionBucket(item.slug)];
      const group = groupByVariant.get(item.slug);
      if (group && group.slug !== item.slug) {
        bucket.items[item.slug] = { ...item, groupSlug: group.slug };
        addDefinition(bucket, item.id);
        continue;
      }
      const family = group ? group.variants.map(({ slug, id }) => ({ slug, id })) : [{ slug: item.slug, id: item.id }];
      const relatedGroups = new Map();
      for (const { slug } of family) {
        const source = itemsBySlug.get(slug);
        for (const related of families.get(familyKey(source))) {
          const target = groupByVariant.get(related.slug);
          const canonical = target?.variants[0] || related;
          if (canonical.slug !== item.slug) relatedGroups.set(canonical.slug, canonical);
        }
      }
      bucket.items[item.slug] = {
        ...item, ...(group ? {
          name: group.name, mapCounts: group.mapCounts, variants: group.variants,
          aliases: [...new Set(family.flatMap(({ slug }) => itemsBySlug.get(slug).aliases || []))],
        } : {}),
        ...(relatedGroups.size ? { relatedEntries: [...relatedGroups.values()] } : {}),
      };
      const definitionIds = item.denominations?.map(({ id }) => id) || family.map(({ id }) => id);
      for (const definitionId of definitionIds) addDefinition(bucket, definitionId);
    }
    return buckets;
  });
  return itemDefinitionBucketsPromise;
}

export async function getMapDetails(id) {
  const map = await loadMap(id);
  const [palette, terrainPalette, aircraft] = await Promise.all([
    Promise.all(map.palette.map(attachSprite)),
    Promise.all(map.terrainPalette.map(attachSprite)),
    getAircraftProfiles(),
  ]);
  return {
    ...summary(map),
    palette,
    terrainPalette,
    aircraft,
    hazardsByFloor: map.hazardsByFloor,
    cashTypes: map.cashTypes,
  };
}

export async function getPlacements(id) {
  return (await loadMap(id)).placements;
}

export async function getTerrain(id) {
  return (await loadMap(id)).terrain;
}

export async function getTerrainInfo(id) {
  const map = await loadMap(id);
  return { width: map.metadata.width, height: map.metadata.height, layers: map.metadata.layers,
    terrainPalette: map.terrainPalette, terrain: map.terrain, palette: map.palette, placements: map.placements };
}

export function getHealth() {
  return { ok: true, gameRoot };
}

export async function getGameVersion() {
  const version = process.env.AHWOO_GAME_VERSION?.trim();
  if (version) return version;
  if (path.resolve(gameRoot) !== defaultGameRoot) return null;
  const configRoot = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  const directory = path.join(configRoot, 'Ahwoo/Manifests');
  const filenames = await readdir(directory).catch(() => []);
  for (const filename of filenames) {
    if (!filename.endsWith('.adf')) continue;
    try {
      const manifest = JSON.parse(await readFile(path.join(directory, filename), 'utf8'));
      if (manifest.Name !== 'Gruntz' || !Array.isArray(manifest.Builds)) continue;
      const build = manifest.Builds.find(({ InstallDirectory, UserDefinedVersion }) =>
        InstallDirectory === path.basename(gameRoot) && typeof UserDefinedVersion === 'string' && UserDefinedVersion.trim());
      if (build) return build.UserDefinedVersion.trim();
    } catch { /* Ignore unreadable launcher manifests. */ }
  }
  return null;
}
