import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { getHealth, getMapDetails, getMaps, getPlacements, getTerrain } from './game-data.mjs';

const apiPort = 4179;
const vitePort = Number(process.env.PORT || 5173);
const api = createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5173');
  try {
    if (request.url === '/api/health') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(getHealth()));
      return;
    }
    if (request.url === '/api/maps') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMaps()));
      return;
    }
    const detailMatch = request.url.match(/^\/api\/maps\/([A-Z0-9]+)$/);
    if (detailMatch) {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMapDetails(detailMatch[1])));
      return;
    }
    const placementsMatch = request.url.match(/^\/api\/maps\/([A-Z0-9]+)\/placements\.bin$/);
    if (placementsMatch) {
      const placements = await getPlacements(placementsMatch[1]);
      response.setHeader('Content-Type', 'application/octet-stream');
      response.setHeader('Content-Length', placements.length);
      response.end(placements);
      return;
    }
    const terrainMatch = request.url.match(/^\/api\/maps\/([A-Z0-9]+)\/terrain\.bin$/);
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
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(vitePort)], { stdio: 'inherit' });
const stop = () => {
  api.close();
  vite.kill('SIGTERM');
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
