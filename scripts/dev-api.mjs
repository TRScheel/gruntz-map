import { getAtlasPagePng, getEnemyPortraitPng, getEnemySprites, getFlightVehicleSprites, getFoodGuide, getGameVersion, getHealth, getItemCatalog, getItemComparisons, getItemDefinitionBuckets, getLoadoutPresets, getLoadoutSources, getPurchaseCatalog, getMedicalInventory, getMapDetails, getMapIndex, getMaps, getPlacements, getTerrain } from './game-data.mjs';
import { listReplayCaptures, readReplayCapture, readReplayCharacter, readReplayEventDetail, readReplayEventWindow, readReplayFrames, readReplayItemTrace, readReplayPlayerTimeline, readReplayTileContents, readReplayVideoFrames } from './replay-data.mjs';

export async function handleDevApi(request, response, next) {
  const pathname = request.url.split('?', 1)[0];
  if (!pathname.startsWith('/api/')) return next();
  try {
    if (pathname.startsWith('/api/replay/')) {
      const remote = request.socket?.remoteAddress || '';
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote)) {
        response.statusCode = 403;
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.end(JSON.stringify({ error: 'Replay captures are available on this computer only.' }));
        return;
      }
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      if (pathname === '/api/replay/captures.json') {
        response.end(JSON.stringify(await listReplayCaptures()));
        return;
      }
      const captureMatch = pathname.match(/^\/api\/replay\/([\w-]+)\.json$/);
      if (captureMatch) {
        const capture = await readReplayCapture(captureMatch[1]);
        response.statusCode = capture ? 200 : 404;
        response.end(JSON.stringify(capture ? { ...capture, logEvents: undefined } : { error: 'Replay capture not found.' }));
        return;
      }
      const eventsMatch = pathname.match(/^\/api\/replay\/([\w-]+)\/events\.json$/);
      if (eventsMatch) {
        const query = new URL(request.url, 'http://localhost').searchParams;
        const from = Number(query.get('from') || 0);
        const to = Number(query.get('to') || from + 10_000);
        if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 30_000) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: 'Choose an event-log window of 30 seconds or less.' }));
          return;
        }
        const result = await readReplayEventWindow(eventsMatch[1], from, to);
        response.statusCode = result ? 200 : 404;
        response.end(JSON.stringify(result || { error: 'Replay capture not found.' }));
        return;
      }
      const framesMatch = pathname.match(/^\/api\/replay\/([\w-]+)\/frames\.json$/);
      if (framesMatch) {
        const query = new URL(request.url, 'http://localhost').searchParams;
        const from = Number(query.get('from') || 0);
        const to = Number(query.get('to') || from + 10_000);
        const floor = Number(query.get('floor') || 0);
        if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 10_000 || !Number.isInteger(floor)) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: 'Choose one floor and a replay-frame window of 10 seconds or less.' }));
          return;
        }
        const result = await readReplayFrames(framesMatch[1], from, to, floor);
        response.statusCode = result ? 200 : 404;
        response.end(JSON.stringify(result || { error: 'Replay capture not found.' }));
        return;
      }
      const videoFramesMatch = pathname.match(/^\/api\/replay\/([\w-]+)\/video-frames\.json$/);
      if (videoFramesMatch) {
        const query = new URL(request.url, 'http://localhost').searchParams;
        const from = Number(query.get('from') || 0);
        const to = Number(query.get('to') || from + 10_000);
        if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 10_000) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: 'Choose a replay-video window of 10 seconds or less.' }));
          return;
        }
        const result = await readReplayVideoFrames(videoFramesMatch[1], from, to);
        response.statusCode = result ? 200 : 404;
        response.end(JSON.stringify(result || { error: 'Replay capture not found.' }));
        return;
      }
      const characterMatch = pathname.match(/^\/api\/replay\/([\w-]+)\/characters\/([\d]+)\.json$/);
      if (characterMatch) {
        const query = new URL(request.url, 'http://localhost').searchParams;
        const at = Number(query.get('at') || 0);
        if (!Number.isFinite(at) || at < 0) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: 'Choose a valid replay time.' }));
          return;
        }
        const result = await readReplayCharacter(characterMatch[1], characterMatch[2], at);
        response.statusCode = result ? 200 : 404;
        response.end(JSON.stringify(result || { error: 'No captured details are available for this player at that time.' }));
        return;
      }
      const playerTimelineMatch = pathname.match(/^\/api\/replay\/([\w-]+)\/players\/([\d]+)\/timeline\.json$/);
      if (playerTimelineMatch) {
        const result = await readReplayPlayerTimeline(playerTimelineMatch[1], playerTimelineMatch[2]);
        response.statusCode = result ? 200 : 404;
        response.end(JSON.stringify(result || { error: 'No player position history was captured for this replay.' }));
        return;
      }
      const itemMatch = pathname.match(/^\/api\/replay\/([\w-]+)\/items\/([\d]+)\.json$/);
      if (itemMatch) {
        const query = new URL(request.url, 'http://localhost').searchParams;
        const at = Number(query.get('at') || 0);
        if (!Number.isFinite(at) || at < 0) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: 'Choose a valid replay time.' }));
          return;
        }
        const result = await readReplayItemTrace(itemMatch[1], itemMatch[2], at);
        response.statusCode = result ? 200 : 404;
        response.end(JSON.stringify(result || { error: 'No captured item ancestry is available for this item.' }));
        return;
      }
      if (pathname.match(/^\/api\/replay\/[\w-]+\/tile-contents\.json$/)) {
        const captureId = pathname.split('/')[3];
        const query = new URL(request.url, 'http://localhost').searchParams;
        const layer = Number(query.get('floor')) - 1;
        const x = Number(query.get('x'));
        const y = Number(query.get('y'));
        const at = Number(query.get('at') || 0);
        if (![layer, x, y].every(Number.isInteger) || !Number.isFinite(at) || at < 0) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: 'Choose a valid tile and replay time.' }));
          return;
        }
        const result = await readReplayTileContents(captureId, layer, x, y, at);
        response.statusCode = result ? 200 : 404;
        response.end(JSON.stringify(result || { error: 'No captured tile contents are available at this location.' }));
        return;
      }
      const detailMatch = pathname.match(/^\/api\/replay\/([\w-]+)\/event-detail\.json$/);
      if (detailMatch) {
        const query = new URL(request.url, 'http://localhost').searchParams;
        const detail = await readReplayEventDetail(detailMatch[1], Number(query.get('offset')),
          Number(query.get('chunk')), Number(query.get('event')));
        response.statusCode = detail ? 200 : 404;
        response.end(JSON.stringify(detail || { error: 'Decoded event not found.' }));
        return;
      }
    }
    if (pathname === '/api/health' || pathname === '/api/health.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify({ ...getHealth(), gameVersion: await getGameVersion() }));
      return;
    }
    if (pathname === '/api/flight-vehicle-sprites.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'public, max-age=3600');
      response.end(JSON.stringify(await getFlightVehicleSprites()));
      return;
    }
    if (pathname === '/api/enemy-sprites.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      response.end(JSON.stringify(await getEnemySprites()));
      return;
    }
    const portraitMatch = pathname.match(/^\/api\/enemy-portraits\/([\w-]+)\.png$/);
    if (portraitMatch) {
      const png = await getEnemyPortraitPng(portraitMatch[1]);
      response.statusCode = png ? 200 : 404;
      response.setHeader('Content-Type', 'image/png');
      response.setHeader('Cache-Control', 'public, max-age=86400');
      response.end(png || 'Not found');
      return;
    }
    const atlasMatch = pathname.match(/^\/api\/atlas\/(\d+)\.png$/);
    if (atlasMatch) {
      const image = await getAtlasPagePng(Number(atlasMatch[1]));
      response.setHeader('Content-Type', 'image/png');
      response.setHeader('Cache-Control', 'public, max-age=3600');
      response.setHeader('Content-Length', image.length);
      response.end(image);
      return;
    }
    if (pathname === '/api/map-index.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMapIndex()));
      return;
    }
    if (pathname === '/api/maps' || pathname === '/api/maps.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMaps()));
      return;
    }
    if (pathname === '/api/items.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getItemCatalog()));
      return;
    }
    if (pathname === '/api/food-guide.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getFoodGuide()));
      return;
    }
    if (pathname === '/api/loadout-presets.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getLoadoutPresets()));
      return;
    }
    if (pathname === '/api/medical-inventory.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMedicalInventory()));
      return;
    }
    if (pathname === '/api/purchases.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getPurchaseCatalog()));
      return;
    }
    if (pathname === '/api/loadout-sources.json') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getLoadoutSources()));
      return;
    }
    const comparisonMatch = pathname.match(/^\/api\/(equipment|weapons|loadout)\.json$/);
    if (comparisonMatch) {
      const comparisons = await getItemComparisons();
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(comparisons[comparisonMatch[1]]));
      return;
    }
    const itemMatch = pathname.match(/^\/api\/item-definitions\/(\d+)\.json$/);
    if (itemMatch) {
      const bucket = (await getItemDefinitionBuckets())[Number(itemMatch[1])];
      response.statusCode = bucket ? 200 : 404;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(bucket || { error: 'Item definitions not found' }));
      return;
    }
    const detailMatch = pathname.match(/^\/api\/maps\/([A-Z0-9]+)(?:\.json)?$/);
    if (detailMatch) {
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(await getMapDetails(detailMatch[1])));
      return;
    }
    const placementsMatch = pathname.match(/^\/api\/maps\/([A-Z0-9]+)(?:\/placements\.bin|\.placements\.bin)$/);
    if (placementsMatch) {
      const placements = await getPlacements(placementsMatch[1]);
      response.setHeader('Content-Type', 'application/octet-stream');
      response.setHeader('Content-Length', placements.length);
      response.end(placements);
      return;
    }
    const terrainMatch = pathname.match(/^\/api\/maps\/([A-Z0-9]+)(?:\/terrain\.bin|\.terrain\.bin)$/);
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
}
