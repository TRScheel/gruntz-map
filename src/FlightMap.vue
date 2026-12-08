<template>
  <canvas ref="canvas" class="flight-map-canvas" aria-label="Hybrisa Prospera flight map, showing terrain and hover obstacles" />
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { flightHitbox, flightTileSize as tileSize, rotorHub, spriteFrameSize } from './flight-hitbox.js';

const props = defineProps({
  x: { type: Number, required: true },
  y: { type: Number, required: true },
  altitude: { type: Number, required: true },
});

const mapId = 'LV759';
const canvas = ref(null);
let map;
let terrainFloors = [];
let hoverObstacles = [];
let collisionTiles = [];
let terrainCells;
let wallPalette;
let observer;
let abortController;
let viewportWidth = 0;
let viewportHeight = 0;

const terrainColors = {
  void: '#101811', wall: '#758477', water: '#3979bd', creek: '#61a8cf', lava: '#bc4739',
  dirt: '#92704c', rock: '#a38456', floor: '#465649', road: '#565a5a', jungle: '#4b673a',
  jungleMud: '#596341', stairs: '#8c8a70', ladder: '#a98c63', manhole: '#8e997c',
  platform: '#62696b', elevator: '#cbd1ca', door: '#d7a94f', openDoor: '#baa371',
  window: '#5d9aaa', counter: '#978879',
};

function terrainKind(entry) {
  const def = entry?.def || '';
  if (!entry || /^(?:Turf\.OpenSpace|Turf\.Closed\.Cordon)(?:\.|$)/i.test(def)) return 'void';
  if (/^Turf\.Closed\./i.test(def)) return 'wall';
  if (/^Turf\.Open\..*(?:River|Water)/i.test(def)) return 'water';
  if (/^Turf\.Open\..*HotLava/i.test(def)) return 'lava';
  if (/\.(?:RampTop|RampBottom|Stairs)(?:\.|$)/i.test(def)) return 'stairs';
  if (/\.(?:Street|Road|Asphalt)(?:\.|$)/i.test(def)) return 'road';
  if (entry.digging === 'pickaxe') return 'rock';
  if (entry.digging === 'trenchable' || /\.(?:Dirt|Mud|Sand\w*)(?:\.|$)/i.test(def)) return 'dirt';
  return 'floor';
}

function terrainColor(entry) {
  const def = entry?.def || '';
  if (/^Turf\.Open\.(?:AutoTurf\.StrataGrass|VineFloor)(?:\.|$)/i.test(def)) {
    return /\.Layer0Mud/i.test(def) ? terrainColors.jungleMud : terrainColors.jungle;
  }
  return terrainColors[terrainKind(entry)];
}

function makeFloorCanvas(floorIndex, cells, hoverEntries) {
  const layer = document.createElement('canvas');
  layer.width = map.width;
  layer.height = map.height;
  const context = layer.getContext('2d');
  const image = context.createImageData(map.width, map.height);
  const colors = map.terrainPalette.map((entry) => {
    const value = Number.parseInt(terrainColor(entry).slice(1), 16);
    return [value >> 16, (value >> 8) & 255, value & 255, terrainKind(entry) === 'void' ? 0 : 255];
  });
  const floorOffset = floorIndex * map.width * map.height;
  for (let index = 0; index < map.width * map.height; index++) {
    const color = colors[cells[floorOffset + index]] || [16, 24, 17, 255];
    const offset = index * 4;
    image.data[offset] = color[0];
    image.data[offset + 1] = color[1];
    image.data[offset + 2] = color[2];
    image.data[offset + 3] = color[3];
  }
  context.putImageData(image, 0, 0);

  // Use the map viewer's same placement palette and hover-obstacle metadata.
  const obstacles = new Set();
  for (let index = 0; index < hoverEntries.length; index += 4) {
    if (hoverEntries[index + 2] === floorIndex) obstacles.add(hoverEntries[index + 1] * map.width + hoverEntries[index]);
  }
  hoverObstacles[floorIndex] = obstacles;
  return layer;
}

async function loadMap(signal) {
  const base = `/api/maps/${mapId}`;
  const [details, terrainBytes, placementBytes] = await Promise.all([
    fetch(`${base}.json`, { signal }).then((response) => {
      if (!response.ok) throw new Error(`Map data unavailable (${response.status}).`);
      return response.json();
    }),
    fetch(`${base}.terrain.bin`, { signal }).then((response) => {
      if (!response.ok) throw new Error(`Terrain unavailable (${response.status}).`);
      return response.arrayBuffer();
    }),
    fetch(`${base}.placements.bin`, { signal }).then((response) => {
      if (!response.ok) throw new Error(`Map props unavailable (${response.status}).`);
      return response.arrayBuffer();
    }),
  ]);
  map = details;
  const cells = new Uint16Array(terrainBytes);
  terrainCells = cells;
  wallPalette = details.terrainPalette.map((entry) => terrainKind(entry) === 'wall');
  const placementData = new Uint16Array(placementBytes);
  const wallLike = /^(?:Obj\.Structure\.).*?\b(?:Wall|Fence|Palisade|Barricade|Window|Door)(?:\.|$)/i;
  const placementBlockers = details.palette.map((entry) => wallLike.test(entry.def));
  collisionTiles = Array.from({ length: details.layers }, () => new Set());
  const hoverRecords = [];
  for (let index = 0; index < placementData.length; index += 4) {
    const [x, y, floor, paletteIndex] = placementData.subarray(index, index + 4);
    const entry = details.palette[paletteIndex];
    if (entry.hoverObstacle) hoverRecords.push(x, y, floor, paletteIndex);
    if (!placementBlockers[paletteIndex]) continue;
    const footprint = entry.blockingPropFootprint;
    const width = footprint?.width ?? entry.doorWidth ?? 1;
    const height = footprint?.height ?? 1;
    for (let row = y; row < Math.min(details.height, y + height); row++) {
      for (let col = x; col < Math.min(details.width, x + width); col++) {
        collisionTiles[floor].add(row * details.width + col);
      }
    }
  }
  terrainFloors = Array.from({ length: details.layers }, (_, floor) => makeFloorCanvas(floor, cells, hoverRecords));
  draw();
}

function activeFloor(altitude) {
  return Math.min(terrainFloors.length - 1, 3, 1 + Math.floor(Math.max(0, altitude) / 32));
}

function collisionAt(pose) {
  if (!terrainFloors.length) return null;
  const floor = activeFloor(pose.altitude);
  const heading = (pose.heading - 180) * Math.PI / 180;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const tileProjection = (Math.abs(cos) + Math.abs(sin)) / 2;
  const hubX = pose.x + (rotorHub.x - spriteFrameSize / 2) / tileSize;
  const hubY = pose.y + (rotorHub.y - spriteFrameSize / 2) / tileSize;
  const floorOffset = floor * map.width * map.height;
  for (const box of flightHitbox) {
    const halfWidth = box.width / (2 * tileSize);
    const halfLength = box.height / (2 * tileSize);
    const localX = (box.x + box.width / 2 - rotorHub.x) / tileSize;
    const localY = (box.y + box.height / 2 - rotorHub.y) / tileSize;
    const centerX = hubX + localX * cos - localY * sin;
    const centerY = hubY + localX * sin + localY * cos;
    const extentX = Math.abs(cos) * halfWidth + Math.abs(sin) * halfLength;
    const extentY = Math.abs(sin) * halfWidth + Math.abs(cos) * halfLength;
    const firstX = Math.max(0, Math.floor(centerX - extentX));
    const lastX = Math.min(map.width, Math.ceil(centerX + extentX));
    const firstY = Math.max(0, Math.floor(centerY - extentY));
    const lastY = Math.min(map.height, Math.ceil(centerY + extentY));
    for (let y = firstY; y < lastY; y++) {
      for (let x = firstX; x < lastX; x++) {
        const tile = y * map.width + x;
        const pink = hoverObstacles[floor].has(tile);
        if (!pink && !wallPalette[terrainCells[floorOffset + tile]] && !collisionTiles[floor].has(tile)) continue;
        const dx = x + 0.5 - centerX;
        const dy = y + 0.5 - centerY;
        // The tile must overlap on both map axes and both aircraft axes.
        if (Math.abs(dx) >= extentX + 0.5 || Math.abs(dy) >= extentY + 0.5
          || Math.abs(dx * cos + dy * sin) >= halfWidth + tileProjection
          || Math.abs(-dx * sin + dy * cos) >= halfLength + tileProjection) continue;
        return { floor: floor + 1, kind: pink ? 'a hover obstacle' : 'a wall or barrier' };
      }
    }
  }
  return null;
}

defineExpose({ collisionAt });

function drawPad(context, centerX, centerY, tile) {
  // Match the 6×6 square Helipad planning prop used by the map viewer.
  const size = tile * 6;
  const left = centerX - size / 2;
  const top = centerY - size / 2;
  context.strokeStyle = '#e7ca72';
  context.lineWidth = Math.max(2, Math.min(4, tile * 0.2));
  context.strokeRect(left + context.lineWidth / 2, top + context.lineWidth / 2, size - context.lineWidth, size - context.lineWidth);
  context.beginPath();
  context.ellipse(centerX, centerY, size * 0.34, size * 0.34, 0, 0, Math.PI * 2);
  context.stroke();
  const fontSize = Math.max(12, Math.min(48, size * 0.78));
  context.font = `900 ${fontSize}px Inter, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineWidth = Math.max(2, Math.min(5, fontSize * 0.12));
  context.strokeStyle = '#111812';
  context.strokeText('H', centerX, centerY);
  context.fillStyle = '#f8f5df';
  context.fillText('H', centerX, centerY);
}

function draw() {
  const element = canvas.value;
  const width = viewportWidth;
  const height = viewportHeight;
  if (!element || !map || !terrainFloors.length || width < 10 || height < 10) return;
  const ratio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (element.width !== pixelWidth) element.width = pixelWidth;
  if (element.height !== pixelHeight) element.height = pixelHeight;
  const context = element.getContext('2d');
  context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
  context.imageSmoothingEnabled = false;
  context.fillStyle = '#101811';
  context.fillRect(0, 0, width, height);

  function drawTerrain(layer, left, top) {
    const x = Math.max(0, Math.floor(-left / tileSize));
    const y = Math.max(0, Math.floor(-top / tileSize));
    const columns = Math.min(layer.width, Math.ceil((width - left) / tileSize)) - x;
    const rows = Math.min(layer.height, Math.ceil((height - top) / tileSize)) - y;
    if (columns < 1 || rows < 1) return;
    context.drawImage(layer, x, y, columns, rows, left + x * tileSize, top + y * tileSize,
      columns * tileSize, rows * tileSize);
  }

  const floor = activeFloor(props.altitude);
  const mapCenterX = props.x * tileSize;
  const mapCenterY = props.y * tileSize;
  const left = width / 2 - mapCenterX;
  const top = height / 2 - mapCenterY;
  const altitudeShift = Math.min(120, props.altitude * 1.15);
  if (props.altitude > 0) {
    const underlayAlpha = Math.min(0.48, 0.18 + props.altitude * 0.003);
    for (let underlayIndex = 0; underlayIndex < floor; underlayIndex++) {
      const layerDistance = floor - underlayIndex;
      context.save();
      context.globalAlpha = underlayAlpha / Math.sqrt(layerDistance);
      drawTerrain(terrainFloors[underlayIndex], left - altitudeShift * 0.4 * layerDistance,
        top + altitudeShift * layerDistance);
      context.restore();
    }
  }
  drawTerrain(terrainFloors[floor], left, top);

  const firstX = Math.max(0, Math.floor(-left / tileSize));
  const lastX = Math.min(map.width, Math.ceil((width - left) / tileSize));
  const firstY = Math.max(0, Math.floor(-top / tileSize));
  const lastY = Math.min(map.height, Math.ceil((height - top) / tileSize));
  context.fillStyle = '#ed85ac';
  const radius = tileSize / 3;
  context.beginPath();
  const obstacles = hoverObstacles[floor];
  for (let y = firstY; y < lastY; y++) {
    for (let x = firstX; x < lastX; x++) {
      if (!obstacles.has(y * map.width + x)) continue;
      const cx = left + (x + 0.5) * tileSize;
      const cy = top + (y + 0.5) * tileSize;
      context.moveTo(cx + radius, cy);
      context.arc(cx, cy, radius, 0, Math.PI * 2);
    }
  }
  context.fill();

  // The 6×6 Helipad planning prop is centered on the starting game coordinate.
  if (floor === 1) drawPad(context, left + 287 * tileSize, top + 186 * tileSize, tileSize);

  context.strokeStyle = '#e7e0b126';
  context.lineWidth = 1;
  context.beginPath();
  for (let x = firstX; x <= lastX; x++) {
    const px = Math.round(left + x * tileSize) + 0.5;
    context.moveTo(px, 0);
    context.lineTo(px, height);
  }
  for (let y = firstY; y <= lastY; y++) {
    const py = Math.round(top + y * tileSize) + 0.5;
    context.moveTo(0, py);
    context.lineTo(width, py);
  }
  context.stroke();
  context.fillStyle = '#d9e8d1';
  context.font = '700 11px ui-monospace, monospace';
  context.textAlign = 'right';
  context.textBaseline = 'top';
  context.fillText(`HYBRISA PROSPERA // FLOOR ${floor + 1}`, width - 14, 82);
}

onMounted(() => {
  abortController = new AbortController();
  observer = new ResizeObserver(([entry]) => {
    viewportWidth = entry.contentRect.width;
    viewportHeight = entry.contentRect.height;
    draw();
  });
  observer.observe(canvas.value);
  window.addEventListener('resize', draw);
  loadMap(abortController.signal).catch((error) => {
    if (error.name !== 'AbortError') console.error('Could not load flight map:', error);
  });
});

// Use the same paint as the aircraft position and cockpit updates.
watch(() => [props.x, props.y, props.altitude], draw, { flush: 'post' });
onUnmounted(() => {
  abortController?.abort();
  observer?.disconnect();
  window.removeEventListener('resize', draw);
});
</script>

<style scoped>
.flight-map-canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
</style>
