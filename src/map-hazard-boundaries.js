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

function bubbleCenter(circles) {
  let weight = 0;
  let weightedX = 0;
  let weightedY = 0;
  for (const { x, y, radius } of circles) {
    const area = radius ** 2;
    weight += area;
    weightedX += x * area;
    weightedY += y * area;
  }
  const midpoint = { x: weightedX / weight, y: weightedY / weight };
  const distanceToMidpoint = ({ x, y }) => Math.hypot(x - midpoint.x, y - midpoint.y);
  // A crescent or a ring can have its midpoint outside the danger area.
  if (circles.some((circle) => distanceToMidpoint(circle) < circle.radius)) return midpoint;
  const { x, y } = circles.reduce((closest, circle) =>
    distanceToMidpoint(circle) < distanceToMidpoint(closest) ? circle : closest);
  return { x, y };
}

export function mergeHazardBoundaries(hazards, width) {
  const circles = hazards.map(({ key, level, radius }) => ({
    x: key % width + 0.5, y: Math.floor(key / width) + 0.5, level, radius, covered: [],
  })).sort((a, b) => (a.x - a.radius) - (b.x - b.radius));
  const parents = circles.map((_, index) => index);
  const overlaps = [];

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
      overlaps.push([i, j, distance]);
      if (distance <= Math.max(first.radius, second.radius)) parents[component(j)] = component(i);
    }
  }

  // Trim shared arcs only after grouping hazards that can reach one another.
  for (const [i, j, distance] of overlaps) {
    if (component(i) !== component(j)) continue;
    coverArc(circles[i], circles[j], distance);
    coverArc(circles[j], circles[i], distance);
  }

  const bubbles = new Map();
  for (const [index, { x, y, radius, level, covered }] of circles.entries()) {
    const root = component(index);
    if (!bubbles.has(root)) bubbles.set(root, { level, circles: [] });
    const bubble = bubbles.get(root);
    bubble.level = Math.max(bubble.level, level);
    bubble.circles.push({ x, y, radius, level, boundary: exposedArcs(covered) });
  }
  return [...bubbles.values()].map((bubble) => ({ ...bubble, center: bubbleCenter(bubble.circles) }));
}
