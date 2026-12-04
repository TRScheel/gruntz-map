export const aircraftAxes = [
  { id: 'ns', label: 'N–S', headings: ['North', 'South'] },
  { id: 'ew', label: 'E–W', headings: ['East', 'West'] },
];

export function buildAircraftSurfaces(map, surfaceAt, isObstructed) {
  const { width, height, layers } = map;
  const size = width * height;
  const skyAbove = new Uint8Array(size).fill(1);
  const floors = [];
  for (let floor = layers - 1; floor >= 0; floor--) {
    const clear = new Uint8Array(size);
    const ground = new Uint8Array(size);
    for (let key = 0; key < size; key++) {
      if (!skyAbove[key]) continue;
      const surface = surfaceAt(floor, key);
      const blocked = isObstructed(floor, key, key % width, Math.floor(key / width));
      clear[key] = !blocked;
      ground[key] = !blocked && surface === 'floor';
      skyAbove[key] = !blocked && surface === 'sky';
    }
    floors[floor] = { clear, ground };
  }
  return floors;
}

export function aircraftLandingTiles(map, { clear, ground }, profile, axis) {
  const { width, height } = map;
  const hullWidth = axis.id === 'ns' ? profile.width : profile.height;
  const hullHeight = axis.id === 'ns' ? profile.height : profile.width;
  const clearance = axis.headings.flatMap((heading) => profile.clearance[heading]);
  // The game defines offsets from the hull's top-left tile. Draw the center
  // tile, favoring north and west when the hull has an even dimension.
  const centerX = Math.floor((hullWidth - 1) / 2);
  const centerY = Math.floor((hullHeight - 1) / 2);
  const footprint = Array.from({ length: hullHeight }, (_, dy) =>
    Array.from({ length: hullWidth }, (_, dx) => dy * width + dx)).flat();
  const minX = Math.min(0, ...clearance.map(([x]) => x));
  const minY = Math.min(0, ...clearance.map(([, y]) => y));
  const maxX = Math.max(hullWidth - 1, ...clearance.map(([x]) => x));
  const maxY = Math.max(hullHeight - 1, ...clearance.map(([, y]) => y));
  const clearanceOffsets = [...new Set(clearance.map(([x, y]) => y * width + x))];
  const tiles = [];
  for (let y = -minY; y < height - maxY; y++) {
    for (let x = -minX; x < width - maxX; x++) {
      const key = y * width + x;
      if (footprint.every((offset) => ground[key + offset]) && clearanceOffsets.every((offset) => clear[key + offset])) {
        tiles.push(key + centerY * width + centerX);
      }
    }
  }
  return tiles;
}
