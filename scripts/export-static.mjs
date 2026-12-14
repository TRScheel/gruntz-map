import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAtlasPagePng, getEnemyPortraitPng, getEnemySprites, getFlightVehicleSprites, getFoodGuide, getGameVersion, getItemCatalog, getItemComparisons, getItemDefinitionBuckets, getLoadoutPresets, getLoadoutSources, getPurchaseCatalog, getMedicalInventory, getMapDetails, getMaps, getPlacements, getTerrain } from './game-data.mjs';
import { catalogPageMetadata, pageMetadata, withPageMetadata } from './page-metadata.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = path.join(projectRoot, 'dist');
const apiRoot = path.join(distRoot, 'api');
const mapRoot = path.join(apiRoot, 'maps');
const atlasRoot = path.join(apiRoot, 'atlas');
const itemDefinitionsRoot = path.join(apiRoot, 'item-definitions');

await Promise.all([mapRoot, atlasRoot, itemDefinitionsRoot].map((directory) => mkdir(directory, { recursive: true })));

try {
  const [maps, catalog, itemDefinitions, gameVersion, comparisons, loadoutPresets, loadoutSources, medicalInventory, purchases, enemySprites, foodGuide] = await Promise.all([
    getMaps(), getItemCatalog(), getItemDefinitionBuckets(), getGameVersion(), getItemComparisons(), getLoadoutPresets(), getLoadoutSources(), getMedicalInventory(), getPurchaseCatalog(), getEnemySprites(), getFoodGuide(),
  ]);
  await writeFile(path.join(apiRoot, 'maps.json'), JSON.stringify(maps));
  await writeFile(path.join(apiRoot, 'map-index.json'), JSON.stringify(maps.map(({ id, name, width, height, layers, enabled }) =>
    ({ id, name, width, height, layers, enabled }))));
  await writeFile(path.join(apiRoot, 'items.json'), JSON.stringify(catalog));
  await writeFile(path.join(apiRoot, 'loadout-presets.json'), JSON.stringify(loadoutPresets));
  await writeFile(path.join(apiRoot, 'purchases.json'), JSON.stringify(purchases));
  await writeFile(path.join(apiRoot, 'loadout-sources.json'), JSON.stringify(loadoutSources));
  await writeFile(path.join(apiRoot, 'medical-inventory.json'), JSON.stringify(medicalInventory));
  await writeFile(path.join(apiRoot, 'health.json'), JSON.stringify({ ok: true, sourceLabel: 'STATIC BUNDLE', gameVersion }));
  await writeFile(path.join(apiRoot, 'flight-vehicle-sprites.json'), JSON.stringify(await getFlightVehicleSprites()));
  await writeFile(path.join(apiRoot, 'enemy-sprites.json'), JSON.stringify(enemySprites));
  await writeFile(path.join(apiRoot, 'food-guide.json'), JSON.stringify(foodGuide));
  const portraitRoot = path.join(apiRoot, 'enemy-portraits');
  await mkdir(portraitRoot, { recursive: true });
  await Promise.all(Object.keys(enemySprites).map(async (id) => {
    const png = await getEnemyPortraitPng(id);
    if (png) await writeFile(path.join(portraitRoot, `${id}.png`), png);
  }));
  await Promise.all(Object.entries(comparisons).map(([kind, groups]) =>
    writeFile(path.join(apiRoot, `${kind}.json`), JSON.stringify(groups))));
  await Promise.all(itemDefinitions.map((bucket, index) =>
    writeFile(path.join(itemDefinitionsRoot, `${index}.json`), JSON.stringify(bucket))));

  const html = await readFile(path.join(distRoot, 'index.html'), 'utf8');
  const routes = [...pageMetadata, ...catalogPageMetadata(itemDefinitions, catalog.maps)];
  const routeDirectories = new Set(routes.map(([pathname]) => path.dirname(pathname.slice(1))));
  await Promise.all([...routeDirectories].map((directory) => mkdir(path.join(distRoot, directory), { recursive: true })));
  for (let start = 0; start < routes.length; start += 128) {
    await Promise.all(routes.slice(start, start + 128).map(([pathname, metadata]) => {
      const file = pathname === '/' ? 'index.html' : `${pathname.slice(1)}.html`;
      return writeFile(path.join(distRoot, file), withPageMetadata(html, pathname, metadata));
    }));
  }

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

  console.log(`Exported ${maps.length} maps, 5 atlas pages, and metadata for ${routes.length} pages from the configured Gruntz installation.`);
} catch (error) {
  console.error(`Could not export static map data: ${error.message}`);
  console.error('Set AHWOO_GAME_DIR to a complete Ahwoo Gruntz installation and run npm run build again.');
  process.exitCode = 1;
}
