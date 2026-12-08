export const flightTileSize = 64;
export const spriteFrameSize = 288;
export const rotorHub = { x: 144, y: 109 };

// Simplified outline in the south-facing sprite's pixel coordinates.
// The visible tail reaches the top of the frame at y = 0.
export const flightHitbox = [
  { x: 100, y: 60, width: 88, height: 134 },
  { x: 128, y: 0, width: 32, height: 60 },
  { x: 128, y: -flightTileSize, width: 32, height: flightTileSize, tailClearance: true },
];
