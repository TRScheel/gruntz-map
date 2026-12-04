const fullTurn = Math.PI * 2;
const angleEpsilon = 1e-9;

function coverArc(circle, other, distance) {
  if (distance + circle.radius <= other.radius) {
    circle.covered.push([0, fullTurn]);
    return;
  }
  if (distance + other.radius <= circle.radius) return;

  const direction = (Math.atan2(other.y - circle.y, other.x - circle.x) + fullTurn) % fullTurn;
  const cosine = (distance ** 2 + circle.radius ** 2 - other.radius ** 2) / (2 * distance * circle.radius);
  const halfAngle = Math.acos(Math.max(-1, Math.min(1, cosine)));
  const start = direction - halfAngle;
  const end = direction + halfAngle;
  circle.covered.push([Math.max(0, start), Math.min(fullTurn, end)]);
  if (start < 0) circle.covered.push([start + fullTurn, fullTurn]);
  if (end > fullTurn) circle.covered.push([0, end - fullTurn]);
}

function exposedArcs(covered) {
  const exposed = [];
  let cursor = 0;
  for (const [start, end] of covered.sort((a, b) => a[0] - b[0])) {
    if (start - cursor > angleEpsilon) exposed.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (fullTurn - cursor > angleEpsilon) exposed.push([cursor, fullTurn]);
  // Keep an arc that crosses zero in one piece so the dash pattern stays continuous.
  if (exposed.length > 1 && exposed[0][0] === 0 && exposed.at(-1)[1] === fullTurn) {
    const last = exposed.pop();
    exposed[0] = [last[0], exposed[0][1] + fullTurn];
  }
  return exposed;
}

export function mergeHazardBoundaries(hazards, width) {
  const circles = hazards.map(({ key, level, radius }) => ({
    x: key % width + 0.5, y: Math.floor(key / width) + 0.5, level, radius, covered: [],
  })).sort((a, b) => (a.x - a.radius) - (b.x - b.radius));
  const parents = circles.map((_, index) => index);

  function component(index) {
    while (parents[index] !== index) {
      parents[index] = parents[parents[index]];
      index = parents[index];
    }
    return index;
  }

  for (const [i, first] of circles.entries()) {
    for (let j = i + 1; j < circles.length; j++) {
      const second = circles[j];
      if (second.x - second.radius >= first.x + first.radius) break;
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      if (distance >= first.radius + second.radius) continue;
      parents[component(j)] = component(i);
      coverArc(first, second, distance);
      coverArc(second, first, distance);
    }
  }

  const levels = new Map();
  for (const [index, { level }] of circles.entries()) {
    const group = component(index);
    levels.set(group, Math.max(levels.get(group) || 0, level));
  }
  return circles.map(({ x, y, radius, covered }, index) => ({
    x, y, radius, level: levels.get(component(index)), boundary: exposedArcs(covered),
  }));
}
