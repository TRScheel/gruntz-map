import { recommendedMapIcons } from './map-icon-options.js';

export function isGlassDoor(entry) {
  return /^Obj\.Structure\.Machinery\.Door\.Window(?:\.|$)/i.test(entry.def);
}

export function fixtureIconId(kind, entry, width) {
  if (kind === 'inflatableWall') return 'inflatable';
  if (kind === 'manhole') return 'manhole';
  if (kind === 'stairs' || kind === 'ladder' || kind === 'elevator') return kind;
  if (kind !== 'door' && kind !== 'openDoor') return null;
  if (isGlassDoor(entry)) return width > 1 ? 'double' : 'airlock';
  if (entry.doorAccess === 'locked') return 'locked';
  if (entry.elevatorDoor || /\.ElevatorDoor(?:\.|$)/i.test(entry.def)) return 'elevatorDoor';
  if (/\.Poddoor(?:\.|$)/i.test(entry.def)) return 'shutter';
  if (/\.Fence\./i.test(entry.def)) return 'fence';
  if (/\.Inflatable\./i.test(entry.def)) return 'inflatable';
  if (/\.Dropshipside\./i.test(entry.def)) return 'hatch';
  if (/\.Dropshiprear\./i.test(entry.def) || width > 2) return 'cargo';
  if (width > 1) return 'double';
  return !entry.doorAccess || entry.doorAccess === 'unknown' ? 'unknown' : 'airlock';
}

const barrierDirections = [
  ['west', -1, 0], ['east', 1, 0], ['north', 0, -1], ['south', 0, 1],
];

function barrierNeighbors(x, y, map, connects, isWall) {
  return barrierDirections.flatMap(([side, dx, dy]) => {
    const column = x + dx, row = y + dy;
    if (column < 0 || column >= map.width || row < 0 || row >= map.height) return [];
    return [{ side, horizontal: dy === 0, connected: connects(row * map.width + column), wall: isWall(column, row) }];
  });
}

function barrierCorner(neighbors) {
  const connected = neighbors.filter(({ connected }) => connected);
  if (connected.length === 2 && connected[0].horizontal !== connected[1].horizontal) {
    return connected.map(({ side }) => side);
  }
  if (connected.length !== 1) return null;
  const [approach] = connected;
  const walls = neighbors.filter(({ connected, wall }) => !connected && wall);
  if (walls.length !== 1 || walls[0].horizontal === approach.horizontal) return null;
  return [approach.side, walls[0].side];
}

export function collectFenceBars(tiles, map, isWall) {
  const bars = [];
  for (const { x, y, dir, family, gate, broken } of tiles.values()) {
    if (gate) continue;
    const neighbors = barrierNeighbors(x, y, map, (key) => tiles.has(key) && tiles.get(key).family === family, isWall);
    const corner = barrierCorner(neighbors);
    if (corner) {
      bars.push({ x, y, color: '#c7b963', fraction: 1 / 5, broken, ...Object.fromEntries(corner.map((side) => [side, true])) });
      continue;
    }
    const connected = new Set(neighbors.filter(({ connected }) => connected).map(({ side }) => side));
    let west = connected.has('west'), east = connected.has('east');
    let north = connected.has('north'), south = connected.has('south');
    // Fence junctions follow neighboring pieces. Isolated segments align with
    // adjacent walls, using the placement direction when neither axis wins.
    if ((west || east) && !(north || south)) west = east = true;
    if ((north || south) && !(west || east)) north = south = true;
    if (!(west || east || north || south)) {
      const walls = neighbors.filter(({ wall }) => wall);
      const horizontalWalls = walls.filter(({ horizontal }) => horizontal).length;
      const verticalWalls = walls.length - horizontalWalls;
      const vertical = verticalWalls === horizontalWalls ? dir === 2 || dir === 3 : verticalWalls > horizontalWalls;
      if (vertical) north = south = true;
      else west = east = true;
    }
    bars.push({ x, y, west, east, north, south, color: '#c7b963', fraction: 1 / 5, broken });
  }
  return bars;
}

function wallBeyondOpening(x, y, dx, dy, openings, fences, map, isWall) {
  const east = dy === 0;
  for (let column = x + dx, row = y + dy;
    column >= 0 && row >= 0 && column < map.width && row < map.height;
    column += dx, row += dy) {
    if (isWall(column, row)) return true;
    const key = row * map.width + column;
    const next = openings.get(key);
    if (next ? next.east != null && next.east !== east : !fences.has(key)) return false;
  }
  return false;
}

function doorBarSides(opening, openings, fences, map, isWall) {
  const { x, y, entry } = opening;
  if (opening.east != null) return opening.east ? ['west', 'east'] : ['north', 'south'];

  const supports = barrierDirections.map(([side, dx, dy]) => ({
    side, wall: wallBeyondOpening(x, y, dx, dy, openings, fences, map, isWall),
  }));
  const horizontalAnchored = supports[0].wall && supports[1].wall;
  const verticalAnchored = supports[2].wall && supports[3].wall;
  // Different doors can share an opening when they sit in the same wall line.
  if (horizontalAnchored !== verticalAnchored) return horizontalAnchored ? ['west', 'east'] : ['north', 'south'];

  const fence = fences.get(y * map.width + x);
  const neighbors = barrierNeighbors(x, y, map, (key) => {
    const neighborFence = fences.get(key);
    if (fence && neighborFence) return fence.family === neighborFence.family;
    const next = openings.get(key);
    if (!next || (next.kind !== 'door' && next.kind !== 'openDoor')) return false;
    return (entry.linkId && entry.linkId === next.entry.linkId)
      || (/\.Poddoor\./i.test(entry.def) && entry.def === next.entry.def)
      || (/\.Inflatable\./i.test(entry.def) && /\.Inflatable\./i.test(next.entry.def));
  }, isWall);
  if (!horizontalAnchored && !verticalAnchored) {
    const corner = barrierCorner(neighbors);
    if (corner) return corner;
  }

  let horizontal = 0, vertical = 0;
  for (const { side, wall } of supports) {
    const neighbor = neighbors.find((entry) => entry.side === side);
    const score = (neighbor?.wall ? 3 : Number(wall)) + (neighbor?.connected ? 2 : 0);
    if (side === 'west' || side === 'east') horizontal += score;
    else vertical += score;
  }
  const east = horizontal === vertical ? entry.dir < 2 : horizontal > vertical;
  return east ? ['west', 'east'] : ['north', 'south'];
}

export function collectOpeningBars(openings, fences, map, isWall) {
  const bars = [];
  for (const opening of openings.values()) {
    const { x, y, kind, entry, color, floorBelow, broken } = opening;
    if (opening.edgeMounted || (!floorBelow && !broken)) continue;
    const fraction = kind === 'window' || broken ? 1 / 5 : 1 / 3;
    if (kind === 'door' || kind === 'openDoor') {
      const sides = doorBarSides(opening, openings, fences, map, isWall);
      bars.push({ x, y, color, fraction, broken, ...Object.fromEntries(sides.map((side) => [side, true])) });
      continue;
    }
    const connects = (key) => openings.has(key) || fences.has(key);
    const corner = opening.east == null && barrierCorner(
      barrierNeighbors(x, y, map, connects, isWall),
    );
    if (corner) {
      bars.push({ x, y, color, fraction, broken, ...Object.fromEntries(corner.map((side) => [side, true])) });
      continue;
    }
    const score = (column, row) => {
      if (column < 0 || column >= map.width || row < 0 || row >= map.height) return 0;
      const key = row * map.width + column;
      return connects(key) || isWall(column, row) ? 1 : 0;
    };
    const horizontal = score(x - 1, y) + score(x + 1, y);
    const vertical = score(x, y - 1) + score(x, y + 1);
    const frame = kind === 'window' ? entry.sprite : null;
    const frameAxis = frame && Math.min(frame.width, frame.height) <= Math.max(frame.width, frame.height) * 0.65
      ? frame.width > frame.height : null;
    const east = opening.east ?? (horizontal === vertical ? frameAxis ?? entry.dir < 2 : horizontal > vertical);
    bars.push({
      x, y, color, fraction, broken,
      west: east, east, north: !east, south: !east,
    });
  }
  return bars;
}

export function drawFixtureBars(ctx, bars, { left, top, tile }, box) {
  if (!bars?.length) return;
  for (const { x, y, west, east, north, south, color, fraction, broken, edge, dashed } of bars) {
    const px = left + x * tile, py = top + y * tile;
    if (px > box.width || py > box.height || px + tile < 0 || py + tile < 0) continue;
    ctx.fillStyle = broken ? `${color}80` : color;
    const thickness = tile * fraction, inset = (tile - thickness) / 2;
    if (edge) {
      const horizontal = edge === 'north' || edge === 'south';
      const leftEdge = px + (edge === 'east' ? tile - thickness : 0);
      const topEdge = py + (edge === 'south' ? tile - thickness : 0);
      const length = dashed ? tile / 3 : tile;
      for (const offset of dashed ? [tile / 12, tile * 7 / 12] : [0]) {
        if (horizontal) ctx.fillRect(leftEdge + offset, topEdge, length, thickness);
        else ctx.fillRect(leftEdge, topEdge + offset, thickness, length);
      }
      continue;
    }
    if (broken) {
      const end = tile / 4;
      if (west) ctx.fillRect(px, py + inset, end, thickness);
      if (east) ctx.fillRect(px + tile - end, py + inset, end, thickness);
      if (north) ctx.fillRect(px + inset, py, thickness, end);
      if (south) ctx.fillRect(px + inset, py + tile - end, thickness, end);
      continue;
    }
    if (west || east) ctx.fillRect(px + (west ? 0 : inset), py + inset,
      tile - (west && east ? 0 : inset), thickness);
    if (north || south) ctx.fillRect(px + inset, py + (north ? 0 : inset),
      thickness, tile - (north && south ? 0 : inset));
  }
}

// Resolve the icons from the cells the terrain renderer actually painted.
export function collectFixtureSymbols(tiles, mapWidth) {
  const symbols = [];
  const occupied = new Set();
  const individual = new Map();
  const groupKey = ({ id, entry }) => {
    if (id === 'elevator' || id === 'elevatorDoor') return entry.linkId || id;
    if (id === 'shutter') return entry.linkId
      || entry.def.replace(/\.(?:Open|Closed)$/i, '').replace(/OpenShutters/i, 'Shutters');
    return null;
  };
  const neighbor = (cell, dx, dy) => {
    const x = cell.x + dx, y = cell.y + dy;
    return x >= 0 && x < mapWidth && y >= 0 ? tiles.get(y * mapWidth + x) : undefined;
  };
  const compatible = (first, other) => other && !occupied.has(other) && first.id === other.id && first.broken === other.broken
    && first.entry.doorAccess === other.entry.doorAccess && groupKey(first) === groupKey(other);
  const add = (cells, id, vertical = false) => {
    const minX = Math.min(...cells.map(({ x }) => x)), minY = Math.min(...cells.map(({ y }) => y));
    const maxX = Math.max(...cells.map(({ x }) => x)), maxY = Math.max(...cells.map(({ y }) => y));
    symbols.push({
      x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1,
      id, vertical, broken: cells[0].broken, elevatorHome: cells.some((cell) => cell.elevatorHome),
    });
  };

  for (const cell of [...tiles.values()].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (occupied.has(cell)) continue;
    if (cell.id === 'elevator') {
      const group = [cell];
      occupied.add(cell);
      for (const member of group) {
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const next = neighbor(member, dx, dy);
          if (!compatible(cell, next)) continue;
          group.push(next);
          occupied.add(next);
        }
      }
      add(group, cell.id);
    } else if (cell.id === 'shutter' || cell.id === 'elevatorDoor') {
      const runs = [[1, 0], [0, 1]].map(([dx, dy]) => {
        const run = [cell];
        let next = neighbor(cell, dx, dy);
        while (compatible(cell, next)) {
          run.push(next);
          next = neighbor(next, dx, dy);
        }
        return run;
      });
      const vertical = runs[1].length > runs[0].length;
      const group = runs[vertical ? 1 : 0];
      for (const member of group) occupied.add(member);
      add(group, cell.id === 'shutter' && group.length > 1 ? 'gate' : cell.id, vertical);
    } else {
      if (!individual.has(cell.fixture)) individual.set(cell.fixture, []);
      individual.get(cell.fixture).push(cell);
    }
  }
  for (const group of individual.values()) {
    const [{ id, fixture }] = group;
    add(group, id, group.length > 1 && !fixture.east);
  }
  return symbols;
}

function drawLadderMark(ctx, tile, x = 0, y = 0) {
  const thickness = tile * 0.06, halfWidth = tile * 0.18, halfHeight = tile * 0.28;
  ctx.fillRect(x - halfWidth, y - halfHeight, thickness, halfHeight * 2);
  ctx.fillRect(x + halfWidth - thickness, y - halfHeight, thickness, halfHeight * 2);
  for (const rung of [-0.17, 0, 0.17]) ctx.fillRect(x - halfWidth, y + tile * rung, halfWidth * 2, thickness);
}

export function drawCoveredLadder(ctx, tile, symbol) {
  drawLadderMark(ctx, tile * 0.83, -tile * 0.2);
  ctx.save();
  ctx.scale(tile, tile);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 0.06;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (symbol === 'crowbar') {
    ctx.moveTo(0.03, 0.19);
    ctx.lineTo(0.1, 0.26);
    ctx.lineTo(0.34, -0.13);
    ctx.quadraticCurveTo(0.42, -0.28, 0.27, -0.29);
    ctx.lineTo(0.21, -0.21);
  } else if (symbol === 'manhole-cover') {
    ctx.ellipse(0.21, 0, 0.18, 0.13, 0, 0, Math.PI * 2);
    ctx.moveTo(0.14, 0);
    ctx.lineTo(0.28, 0);
  } else {
    ctx.moveTo(0.04, 0.15);
    ctx.lineTo(0.04, -0.04);
    ctx.arc(0.21, -0.04, 0.17, Math.PI, 0);
    ctx.lineTo(0.38, 0.15);
    ctx.closePath();
    ctx.moveTo(0.16, -0.04);
    ctx.lineTo(0.16, 0.15);
    ctx.moveTo(0.26, -0.04);
    ctx.lineTo(0.26, 0.15);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawFixtureSymbols(ctx, symbols, { left, top, tile }, box, renderScale) {
  // At overview scale the solid tile colors are easier to read.
  if (tile * renderScale < 14 || !symbols?.length) return;
  ctx.save();
  ctx.font = `${tile * 0.78}px "Material Icons"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { x, y, width, height, id, vertical, broken, elevatorHome, stairArrow, edge } of symbols) {
    const w = width * tile, h = height * tile;
    const ox = left + x * tile, oy = top + y * tile;
    if (ox > box.width || oy > box.height || ox + w < 0 || oy + h < 0) continue;
    const symbol = recommendedMapIcons[id];
    ctx.save();
    ctx.translate(ox + w / 2, oy + h / 2);
    if (edge) {
      const [, dx, dy] = barrierDirections.find(([side]) => side === edge);
      ctx.translate(dx * tile * 0.36, dy * tile * 0.36);
      ctx.font = `${tile * 0.42}px "Material Icons"`;
    }
    ctx.fillStyle = stairArrow ? 'rgba(243, 247, 238, 0.5)' : '#101811';
    if (symbol === 'gate-bar') {
      if (vertical) ctx.rotate(Math.PI / 2);
      const length = Math.max(w, h) * 0.92, thickness = tile * 0.1;
      ctx.fillRect(-length / 2, -thickness / 2, length, thickness);
      ctx.fillRect(-length / 2, -tile * 0.29, thickness, tile * 0.58);
      ctx.fillRect(length / 2 - thickness, -tile * 0.29, thickness, tile * 0.58);
    } else if (id === 'manhole') {
      drawCoveredLadder(ctx, tile, symbol);
    } else if (symbol === 'ladder-mark') {
      drawLadderMark(ctx, tile);
    } else if (stairArrow) {
      ctx.fillText(symbol, 0, 0);
      ctx.font = `${tile * 0.58}px "Material Icons"`;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = tile * 0.07;
      ctx.lineJoin = 'round';
      ctx.strokeText(stairArrow, 0, 0);
      ctx.fillText(stairArrow, 0, 0);
    } else if (elevatorHome) {
      ctx.font = `${tile * 0.68}px "Material Icons"`;
      ctx.fillText(symbol, -tile * 0.15, 0);
      ctx.font = `${tile * 0.38}px "Material Icons"`;
      ctx.fillText('home', tile * 0.31, 0);
    } else {
      if (vertical && ['double', 'cargo', 'elevatorDoor'].includes(id)) ctx.rotate(Math.PI / 2);
      ctx.fillText(symbol, 0, 0);
    }
    if (broken) {
      const end = tile * (edge ? 0.15 : 0.27);
      ctx.strokeStyle = '#c4d4bc';
      ctx.lineWidth = tile * 0.07;
      ctx.beginPath();
      ctx.moveTo(-end, end);
      ctx.lineTo(end, -end);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
