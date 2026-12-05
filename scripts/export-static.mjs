import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAtlasPagePng, getGameVersion, getItemCatalog, getItemComparisons, getItemDefinitionBuckets, getLoadoutPresets, getLoadoutSources, getMapDetails, getMaps, getPlacements, getTerrain } from './game-data.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiRoot = path.join(projectRoot, 'dist', 'api');
const mapRoot = path.join(apiRoot, 'maps');
const atlasRoot = path.join(apiRoot, 'atlas');
const itemDefinitionsRoot = path.join(apiRoot, 'item-definitions');

await Promise.all([mapRoot, atlasRoot, itemDefinitionsRoot].map((directory) => mkdir(directory, { recursive: true })));

try {
  const [maps, catalog, itemDefinitions, gameVersion, comparisons, loadoutPresets, loadoutSources] = await Promise.all([
    getMaps(), getItemCatalog(), getItemDefinitionBuckets(), getGameVersion(), getItemComparisons(), getLoadoutPresets(), getLoadoutSources(),
  ]);
  await writeFile(path.join(apiRoot, 'maps.json'), JSON.stringify(maps));
  await writeFile(path.join(apiRoot, 'items.json'), JSON.stringify(catalog));
  await writeFile(path.join(apiRoot, 'loadout-presets.json'), JSON.stringify(loadoutPresets));
  await writeFile(path.join(apiRoot, 'loadout-sources.json'), JSON.stringify(loadoutSources));
  await writeFile(path.join(apiRoot, 'health.json'), JSON.stringify({ ok: true, sourceLabel: 'STATIC BUNDLE', gameVersion }));
  await Promise.all(Object.entries(comparisons).map(([kind, groups]) =>
    writeFile(path.join(apiRoot, `${kind}.json`), JSON.stringify(groups))));
  await Promise.all(itemDefinitions.map((bucket, index) =>
    writeFile(path.join(itemDefinitionsRoot, `${index}.json`), JSON.stringify(bucket))));

  for (const map of maps) {
    const [details, placements, terrain] = await Promise.all([
      getMapDetails(map.id), getPlacements(map.id), getTerrain(map.id),
    ]);
    await Promise.all([
      writeFile(path.join(mapRoot, `${map.id}.json`), JSON.stringify(details)),
      writeFile(path.join(mapRoot, `${map.id}.placements.bin`), placements),
      writeFile(path.join(mapRoot, `${map.id}.terrain.bin`), terrain),
    ]);
  }

  await Promise.all(Array.from({ length: 5 }, async (_, page) => {
    const png = await getAtlasPagePng(page);
    await writeFile(path.join(atlasRoot, `${page}.png`), png);
  }));

  console.log(`Exported ${maps.length} maps and 5 atlas pages to dist/api from the configured Gruntz installation.`);
} catch (error) {
  console.error(`Could not export static map data: ${error.message}`);
  console.error('Set AHWOO_GAME_DIR to a complete Ahwoo Gruntz installation and run npm run build again.');
  process.exitCode = 1;
}
