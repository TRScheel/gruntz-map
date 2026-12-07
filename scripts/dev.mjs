import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { getAtlasPagePng, getGameVersion, getHealth, getItemCatalog, getItemComparisons, getItemDefinitionBuckets, getLoadoutPresets, getLoadoutSources, getPurchaseCatalog, getMedicalInventory, getMapDetails, getMapIndex, getMaps, getPlacements, getTerrain } from './game-data.mjs';

const apiPort = 4179;
const vitePort = Number(process.env.PORT || 5173);
const viteHost = process.env.VITE_HOST || '127.0.0.1';
const api = createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5173');
  try {
    if (request.url === '/api/health' || request.url === '/api/health.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify({ ...getHealth(), gameVersion: await getGameVersion() }));
      return;
    }
    const atlasMatch = request.url.match(/^\/api\/atlas\/(\d+)\.png$/);
    if (atlasMatch) {
      const image = await getAtlasPagePng(Number(atlasMatch[1]));
      response.setHeader('Content-Type', 'image/png');
      response.setHeader('Cache-Control', 'public, max-age=3600');
      response.setHeader('Content-Length', image.length);
      response.end(image);
      return;
    }
    if (request.url === '/api/map-index.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMapIndex()));
      return;
    }
    if (request.url === '/api/maps' || request.url === '/api/maps.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMaps()));
      return;
    }
    if (request.url === '/api/items.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getItemCatalog()));
      return;
    }
    if (request.url === '/api/loadout-presets.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getLoadoutPresets()));
      return;
    }
    if (request.url === '/api/medical-inventory.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMedicalInventory()));
      return;
    }
    if (request.url === '/api/purchases.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getPurchaseCatalog()));
      return;
    }
    if (request.url === '/api/loadout-sources.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getLoadoutSources()));
      return;
    }
    const comparisonMatch = request.url.match(/^\/api\/(equipment|weapons|loadout)\.json$/);
    if (comparisonMatch) {
      const comparisons = await getItemComparisons();
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(comparisons[comparisonMatch[1]]));
      return;
    }
    const itemMatch = request.url.match(/^\/api\/item-definitions\/(\d+)\.json$/);
    if (itemMatch) {
      const bucket = (await getItemDefinitionBuckets())[Number(itemMatch[1])];
      response.statusCode = bucket ? 200 : 404;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(bucket || { error: 'Item definitions not found' }));
      return;
    }
    const detailMatch = request.url.match(/^\/api\/maps\/([A-Z0-9]+)(?:\.json)?$/);
    if (detailMatch) {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMapDetails(detailMatch[1])));
      return;
    }
    const placementsMatch = request.url.match(/^\/api\/maps\/([A-Z0-9]+)(?:\/placements\.bin|\.placements\.bin)$/);
    if (placementsMatch) {
      const placements = await getPlacements(placementsMatch[1]);
      response.setHeader('Content-Type', 'application/octet-stream');
      response.setHeader('Content-Length', placements.length);
      response.end(placements);
      return;
    }
    const terrainMatch = request.url.match(/^\/api\/maps\/([A-Z0-9]+)(?:\/terrain\.bin|\.terrain\.bin)$/);
    if (terrainMatch) {
      const terrain = await getTerrain(terrainMatch[1]);
      response.setHeader('Content-Type', 'application/octet-stream');
      response.setHeader('Content-Length', terrain.length);
      response.end(terrain);
      return;
    }
    response.statusCode = 404;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ error: 'Not found' }));
  } catch (error) {
    response.statusCode = 500;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ error: error.message }));
  }
});

api.listen(apiPort, '127.0.0.1');
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', viteHost, '--port', String(vitePort)], { stdio: 'inherit' });
const stop = () => {
  api.close();
  vite.kill('SIGTERM');
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
