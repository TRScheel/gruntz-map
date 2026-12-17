import { armorLocations, armorTypes, loadoutArmor, loadoutMovement, loadoutWeapons, signedTicks } from './loadout-stats.js';
import { recipeMixtureLabel } from './loadout-recipe-output.js';
import { formatPurchaseCost, sourceLabels } from './loadout-sources.js';
import { attackTimeNote, damageLimitNote, damageRateNote, formatDamage } from './weapon-damage.js';

const sourceColors = {
  spawn: '#a8e59a', craft: '#8ac9fb', atm: '#ffdf78', qm: '#ffab72',
  map: '#f7a9d7', unavailable: '#ff8585', pending: '#aabfb0',
};
const centerX = 660;
const width = 2 * centerX;
const margin = 48;
const wearableRows = [
  [['head', 'Head', -12, 32]],
  [['leftEar', 'Left ear', -33, 57], ['rightEar', 'Right ear', 33, 57]],
  [['eyes', 'Eyes', -16, 64], ['mask', 'Mask', 15, 72]],
  [['uniform', 'Uniform', -30, 155], ['suit', 'Suit', 37, 170]],
  [['suitStorage', 'Suit strapped', -48, 222], ['gloves', 'Gloves', 134, 255]],
  [['shoes', 'Boots', -47, 416]],
];
const carrySlots = [
  ['back', 'Back'], ['id', 'ID'], ['belt', 'Belt'], ['leftHand', 'Left hand'],
  ['rightHand', 'Right hand'], ['leftPocket', 'Left pouch'], ['rightPocket', 'Right pouch'],
];
const weaponColumns = [['Weapon', 151], ['Melee', 79], ['Δt', 57], ['Ranged', 107], ['Δt', 58], ['Throw', 72], ['Blast', 65], ['Wield', 71]];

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
    const name = child.recipe?.fill ? `${child.recipe.name} ${child.recipe.form}` : child.name;
    const key = JSON.stringify([name, kind, child.kind, child.rounds, child.recipe, child.children]);
    if (groups.has(key)) groups.get(key).count++;
    else groups.set(key, { child, name, kind, count: 1 });
  }
  return [...groups.values()].flatMap(({ child, name, kind, count }) => {
    const prefix = { Attach: 'Attached', Load: 'Loaded', Cell: 'Cell' }[child.kind];
    const label = [prefix, name, child.rounds === undefined ? '' : `(${child.rounds} rounds)`, count > 1 ? `×${count}` : '', recipeMixtureLabel(child)].filter(Boolean).join(' ');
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
  ctx.restore();
}

export function drawLoadoutImage(canvas, model) {
  const { draft, slots, catalog, sourcePlan, name, context } = model;
  const sources = sourcePlan.byItem;
  const { atm, qm, pending, unavailable } = sourcePlan.costs;
  const protection = loadoutArmor(draft, catalog, sources);
  const weapons = loadoutWeapons(draft, slots, catalog, sources).filter(({ hidden }) => !hidden);
  const movement = loadoutMovement(draft, slots, catalog, sources);
  const gear = slots.flatMap(({ id, label }) => draft[id] ? [{ id, label, item: draft[id], source: sources.get(draft[id])?.kind }] : []);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not open a canvas for the image.');
  font(ctx, 17);
  const cards = gear.map(({ label, item, source }) => {
    const mixture = recipeMixtureLabel(item);
    const entries = mixture ? [{ label: mixture, depth: 0, kind: 'craft' }, ...packLines(item, sources)] : packLines(item, sources);
    const lines = entries.flatMap(({ label, depth, kind }) => {
      const indent = 16 * Math.min(depth, 5);
      return wrap(ctx, label, 556 - indent).map((text) => ({ text, indent, color: sourceColors[kind] }));
    });
    return { label, item, source, lines, height: 70 + 23 * lines.length };
  });
  font(ctx, 15);
  const weaponRows = weapons.map((weapon) => {
    const cells = [
      [weapon.name + (weapon.count > 1 ? ` ×${weapon.count}` : ''), ...(weapon.effects || [])],
      [formatDamage(weapon.melee, weapon.meleeDps)],
      [weapon.swingTime ?? '—'],
      [weapon.ranged?.flameRange ?? formatDamage(weapon.ranged?.value, weapon.ranged?.dps),
        weapon.ranged?.basis.split(' · ')[0], weapon.ranged?.penetration && `${weapon.ranged.penetration} pen`],
      [weapon.ranged?.shotTime ?? '—'],
      [String(weapon.thrown ?? '—')],
      [String(weapon.blast ?? '—')],
      [weapon.wieldPenalty == null ? '—' : signedTicks(weapon.wieldPenalty), weapon.wieldModifier && 'Modifier'],
    ].map((entries, index) => entries.filter(Boolean).flatMap((value) => wrap(ctx, value, weaponColumns[index][1] - 8)));
    return { cells, source: weapon.source, height: 18 * Math.max(...cells.map((lines) => lines.length)) + 12 };
  });
  const title = 'Loadout';
  const sourceStatus = [
    pending ? `${pending} ${pending === 1 ? 'item needs' : 'items need'} a source` : '',
    unavailable ? `${unavailable} unsourceable` : '',
  ].filter(Boolean).join(' · ');
  const costX = 310;
  const movementX = 1000;
  const summaryY = 140;
  const summaryBottom = sourceStatus ? 194 : 170;
  const statsY = summaryBottom + 14;
  const weaponHeight = weaponRows.reduce((height, row) => height + row.height, 60);
  const noteLineHeight = 20;
  font(ctx, 15);
  const notes = wrap(ctx, [damageRateNote, attackTimeNote, damageLimitNote,
    'Armor uses the strongest listed piece. Blast damage is measured at the origin.'].join(' '), width - 2 * margin);
  const notesY = statsY + Math.max(242, weaponHeight) + 24;
  const figureY = notesY + notes.length * noteLineHeight + 20;
  const figureHeight = 470;
  const carryGap = 10;
  const carryWidth = (width - 2 * margin - (carrySlots.length - 1) * carryGap) / carrySlots.length;
  const carryY = figureY + figureHeight + 8;
  font(ctx, 16, true);
  const carryCards = carrySlots.map(([id, label]) => {
    const item = draft[id];
    return { label, source: sources.get(item)?.kind, lines: wrap(ctx, item?.name || 'Empty', carryWidth - 24) };
  });
  const carryHeight = 38 + 20 * Math.max(...carryCards.map(({ lines }) => lines.length));
  const inventoryY = carryY + carryHeight + 64;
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
  text(`Total ${formatPurchaseCost(atm + qm)}     ATM ${formatPurchaseCost(atm)}     QM ${formatPurchaseCost(qm)}`,
    costX, summaryY, 18, undefined, false, movementX - costX - 24);
  text(`Movement Penalty ${signedTicks(movement.penalty)}`, movementX, summaryY, 18, undefined, false, width - margin - movementX);
  if (sourceStatus) text(sourceStatus, costX, summaryY + 24, 15, '#9ac3a1', false, width - margin - costX);
  rule(summaryBottom);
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
  const weaponLeft = 612;
  let weaponY = statsY + 35;
  if (!weapons.length) text('No weapon stats', weaponLeft, weaponY, 17, '#9eb6a2');
  if (weapons.length) {
    let headerX = weaponLeft;
    for (const [label, cellWidth] of weaponColumns) {
      text(label, headerX + 4, weaponY, 15, '#9eb6a2', true);
      headerX += cellWidth;
    }
    weaponY += 22;
    for (const { cells, source, height: rowHeight } of weaponRows) {
      ctx.fillStyle = '#416149';
      ctx.fillRect(weaponLeft, weaponY, width - margin - weaponLeft, 1);
      let cellX = weaponLeft;
      cells.forEach((lines, index) => {
        const cellWidth = weaponColumns[index][1];
        lines.forEach((line, row) => text(line, cellX + 4, weaponY + 7 + row * 18, 15,
          index === 0 ? sourceColors[source] : undefined, index === 0, cellWidth - 8));
        cellX += cellWidth;
      });
      weaponY += rowHeight;
    }
  }
  notes.forEach((note, index) => text(note, margin, notesY + index * noteLineHeight, 15, '#9eb6a2'));
  rule(figureY - 10);
  const bodyY = figureY + (figureHeight - 435) / 2;
  paperDoll(ctx, bodyY);
  wearableRows.forEach((row, rowIndex) => {
    const cardY = figureY + 24 + rowIndex * 75;
    row.forEach(([id, label, x, y], sideIndex) => {
      const item = draft[id];
      const color = sourceColors[sources.get(item)?.kind] || '#9eb6a2';
      const side = sideIndex ? 1 : -1;
      const left = sideIndex ? width - margin - 320 : margin;
      const endX = sideIndex ? left : left + 320;
      ctx.strokeStyle = '#699372';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(centerX + x, bodyY + y);
      ctx.lineTo(centerX + side * 162, bodyY + y); ctx.lineTo(endX, cardY + 22); ctx.stroke();
      ctx.fillStyle = '#22372a'; ctx.fillRect(left, cardY, 320, 46);
      ctx.fillStyle = color; ctx.fillRect(left, cardY, 4, 46);
      text(label, left + 12, cardY + 4, 13, '#9eb6a2', true);
      text(item?.name || 'Empty', left + 12, cardY + 21, 16, color, true, 295);
    });
  });
  carryCards.forEach(({ label, source, lines }, index) => {
    const left = margin + index * (carryWidth + carryGap);
    ctx.fillStyle = '#22372a';
    ctx.fillRect(left, carryY, carryWidth, carryHeight);
    ctx.fillStyle = sourceColors[source] || '#9eb6a2';
    ctx.fillRect(left, carryY, carryWidth, 3);
    text(label, left + 12, carryY + 10, 13, '#9eb6a2', true);
    lines.forEach((line, row) => text(line, left + 12, carryY + 30 + row * 20, 16,
      sourceColors[source] || '#9eb6a2', true, carryWidth - 24));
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
