import { armorLocations, armorTypes, loadoutArmor, loadoutMovement, loadoutWeapons, signedTicks } from './loadout-stats.js';
import { formatPurchaseCost, sourceLabels } from './loadout-sources.js';

const sourceColors = {
  spawn: '#a8e59a', craft: '#8ac9fb', atm: '#ffdf78', qm: '#ffab72',
  map: '#f7a9d7', unavailable: '#ff8585', pending: '#aabfb0',
};
const centerX = 660;
const width = 2 * centerX;
const margin = 48;
const anchors = {
  head: [0, 32, -1], eyes: [-18, 48, -1], leftEar: [33, 57, 1], rightEar: [-33, 57, -1], mask: [0, 72, 1],
  id: [-41, 120, -1], accessory: [-50, 150, -1], uniform: [30, 170, 1], suit: [-48, 193, -1], back: [76, 121, 1],
  gloves: [93, 237, 1], leftHand: [136, 258, 1], rightHand: [-136, 258, -1],
  belt: [-39, 238, -1], suitStorage: [43, 222, 1], leftPocket: [52, 272, 1], rightPocket: [-52, 272, -1], shoes: [47, 416, 1],
};

function font(ctx, size, bold = false) {
  ctx.font = `${bold ? 700 : 500} ${size}px "IBM Plex Mono", "Courier New", monospace`;
}

function wrap(ctx, value, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of String(value).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function packLines(item, sources, depth = 0) {
  const groups = new Map();
  for (const child of item.children || []) {
    const kind = sources.get(child)?.kind;
    const key = JSON.stringify([child.name, kind, child.kind, child.rounds, child.children]);
    if (groups.has(key)) groups.get(key).count++;
    else groups.set(key, { child, kind, count: 1 });
  }
  return [...groups.values()].flatMap(({ child, kind, count }) => {
    const prefix = { Attach: 'Attached', Load: 'Loaded', Cell: 'Cell' }[child.kind];
    const label = [prefix, child.name, child.rounds === undefined ? '' : `(${child.rounds} rounds)`, count > 1 ? `×${count}` : ''].filter(Boolean).join(' ');
    return [{ label, depth, kind }, ...packLines(child, sources, depth + 1)];
  });
}

function paperDoll(ctx, y) {
  ctx.save();
  ctx.translate(centerX, y);
  const silhouette = new Path2D('M -28 24 Q 0 -5 28 24 Q 44 45 28 80 L 20 94 63 105 Q 77 110 84 132 L 131 235 Q 150 253 139 271 Q 127 281 115 264 L 77 212 59 169 62 249 55 332 62 398 75 415 Q 75 430 55 433 L 24 433 Q 14 431 15 419 L 22 348 1 272 -22 348 -15 419 Q -14 431 -24 433 L -55 433 Q -75 430 -75 415 L -62 398 -55 332 -62 249 -59 169 -77 212 -115 264 Q -127 281 -139 271 Q -150 253 -131 235 L -84 132 Q -77 110 -63 105 L -20 94 -28 80 Q -44 45 -28 24 Z');
  ctx.fillStyle = '#486b50';
  ctx.strokeStyle = '#9ac3a1';
  ctx.lineWidth = 4;
  ctx.fill(silhouette);
  ctx.stroke(silhouette);
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = '#769d7d';
  ctx.lineWidth = 1.5;
  for (const [x1, y1, x2, y2] of [[-62, 227, 62, 227], [-56, 337, -22, 337], [22, 337, 56, 337], [-88, 182, -108, 191], [88, 182, 108, 191]]) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.restore();
}

export function drawLoadoutImage(canvas, model) {
  const { draft, slots, catalog, sourcePlan, name, context } = model;
  const sources = sourcePlan.byItem;
  const { atm, qm, pending, unavailable } = sourcePlan.costs;
  const protection = loadoutArmor(draft, catalog, sources);
  const weapons = loadoutWeapons(draft, slots, catalog, sources);
  const movement = loadoutMovement(draft, slots, catalog, sources);
  const gear = slots.flatMap(({ id, label }) => draft[id] ? [{ id, label, item: draft[id], source: sources.get(draft[id])?.kind }] : []);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not open a canvas for the image.');
  font(ctx, 17);
  const cards = gear.map(({ label, item, source }) => {
    const lines = packLines(item, sources).flatMap(({ label, depth, kind }) => {
      const indent = 16 * Math.min(depth, 5);
      return wrap(ctx, label, 556 - indent).map((text) => ({ text, indent, color: sourceColors[kind] }));
    });
    return { label, item, source, lines, height: 70 + 23 * lines.length };
  });
  const weaponLines = weapons.map((weapon) => {
    const line = [
      weapon.melee != null ? `Melee ${weapon.melee}${weapon.swing ? ` / ${weapon.swing}s` : ''}` : '',
      weapon.ranged ? `Ranged ${weapon.ranged.value}` : '',
      weapon.ranged?.dps ? `${weapon.ranged.dps} DPS` : '',
      weapon.ranged?.penetration ? `${weapon.ranged.penetration} pen` : '',
      weapon.thrown != null ? `Throw ${weapon.thrown}` : '',
      weapon.blast != null ? `Blast ${weapon.blast}` : '',
      weapon.wieldPenalty != null ? `Wield ${signedTicks(weapon.wieldPenalty)}${weapon.wieldModifier ? ' modifier' : ''}` : '',
      ...(weapon.effects || []),
    ].filter(Boolean).join(' · ');
    return { weapon, lines: wrap(ctx, line, 650) };
  });
  const title = 'Loadout';
  const statsY = 184;
  const weaponHeight = weaponLines.reduce((height, { lines }) => height + 30 + 22 * lines.length, 0);
  const figureY = statsY + Math.max(304, weaponHeight + 50) + 68;
  const sides = [-1, 1].map((side) => gear.filter(({ id }) => anchors[id]?.[2] === side)
    .sort((a, b) => anchors[a.id][1] - anchors[b.id][1]));
  const figureHeight = Math.max(470, ...sides.map((side) => side.length * 55 + 28));
  const inventoryY = figureY + figureHeight + 64;
  const columns = [[], []], columnHeights = [0, 0];
  for (const card of cards) {
    const side = columnHeights[0] <= columnHeights[1] ? 0 : 1;
    columns[side].push(card);
    columnHeights[side] += card.height + 14;
  }
  const height = inventoryY + Math.max(40, ...columnHeights) + margin;
  if (height > 12000) throw new Error('This loadout is too large for a single PNG. Reduce its contents to export it.');
  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = '#111b15';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#9ac3a10b';
  for (let y = 0; y < height; y += 5) ctx.fillRect(0, y, width, 1);
  ctx.textBaseline = 'top';
  function text(value, x, y, size = 17, color = '#d6e6d9', bold = false, maxWidth) {
    font(ctx, size, bold);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, maxWidth);
  }
  function rule(y) {
    ctx.fillStyle = '#416149';
    ctx.fillRect(margin, y, width - 2 * margin, 2);
  }
  text(name || title, margin, 30, 42, '#bcf0b9', true, 1224);
  text(context || 'Gruntz Mapper', margin, 88, 19, '#9eb6a2');
  text('Loadout stats', margin, 132, 26, '#bcf0b9', true);
  text(`Total ${formatPurchaseCost(atm + qm)}     ATM ${formatPurchaseCost(atm)}     QM ${formatPurchaseCost(qm)}`, 310, 140, 18);
  text(`Movement Penalty ${signedTicks(movement.penalty)}`, 1000, 140, 18);
  if (pending || unavailable) text(`${pending} need a source · ${unavailable} unsourceable`, 685, 140, 15, '#9ac3a1');
  rule(170);
  text('Armor', margin, statsY, 23, '#bcf0b9', true);
  armorTypes.forEach(([, label], index) => text(label, 170 + index * 76, statsY + 35, 16, '#9eb6a2', true));
  armorLocations.forEach((location, row) => {
    const y = statsY + 62 + row * 26;
    text(location, margin, y, 17, '#bcf0b9', true);
    armorTypes.forEach(([key], column) => {
      const entry = protection[location][key];
      text(entry ? `${entry.value}%` : '—', 170 + column * 76, y);
    });
  });
  text('Weapons', 612, statsY, 23, '#bcf0b9', true);
  let weaponY = statsY + 35;
  if (!weapons.length) text('No weapon stats', 612, weaponY, 17, '#9eb6a2');
  for (const { weapon, lines } of weaponLines) {
    text(weapon.name + (weapon.count > 1 ? ` ×${weapon.count}` : ''), 612, weaponY, 18, sourceColors[weapon.source], true, 650);
    weaponY += 24;
    for (const line of lines) { text(line, 612, weaponY, 17); weaponY += 22; }
    weaponY += 6;
  }
  text('Armor uses the strongest listed piece. DPS is before reloads. Blast values are at the origin.', margin, figureY - 32, 15, '#9eb6a2', false, 1224);
  rule(figureY - 10);
  const bodyY = figureY + (figureHeight - 435) / 2;
  paperDoll(ctx, bodyY);
  sides.forEach((sideGear, index) => {
    const side = index ? 1 : -1;
    const left = index ? width - margin - 320 : margin;
    const endX = side === -1 ? left + 320 : left;
    const top = figureY + (figureHeight - sideGear.length * 55) / 2;
    sideGear.forEach(({ id, label, item, source }, row) => {
      const [x, y] = anchors[id], cardY = top + row * 55;
      ctx.strokeStyle = '#699372';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(centerX + x, bodyY + y);
      ctx.lineTo(centerX + side * 162, bodyY + y); ctx.lineTo(endX, cardY + 22); ctx.stroke();
      ctx.fillStyle = '#22372a'; ctx.fillRect(left, cardY, 320, 46);
      ctx.fillStyle = sourceColors[source] || '#9eb6a2'; ctx.fillRect(left, cardY, 4, 46);
      text(label, left + 12, cardY + 4, 13, '#9eb6a2', true);
      text(item.name, left + 12, cardY + 21, 16, sourceColors[source], true, 295);
    });
  });
  rule(inventoryY - 44);
  text('Gear list', margin, inventoryY - 34, 24, '#bcf0b9', true);
  let legendX = 234;
  for (const [kind, color] of Object.entries(sourceColors)) {
    if (kind === 'pending' && !pending) continue;
    ctx.fillStyle = color;
    ctx.fillRect(legendX, inventoryY - 26, 10, 10);
    text(sourceLabels[kind], legendX + 17, inventoryY - 28, 14, color, true);
    legendX += 17 + ctx.measureText(sourceLabels[kind]).width + 24;
  }
  columns.forEach((list, index) => {
    const left = margin + index * 622;
    let y = inventoryY;
    for (const card of list) {
      ctx.fillStyle = '#1a2a20'; ctx.fillRect(left, y, 602, card.height);
      text(card.label, left + 16, y + 10, 14, '#9eb6a2', true);
      text(card.item.name, left + 16, y + 29, 19, sourceColors[card.source], true, 564);
      let lineY = y + 58;
      for (const { text: line, indent, color } of card.lines) {
        text(line, left + 24 + indent, lineY, 17, color, false, 556 - indent);
        lineY += 23;
      }
      y += card.height + 14;
    }
  });
  if (!gear.length) text('No gear equipped', margin, inventoryY);
}
