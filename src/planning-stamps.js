import iconNames from '@quasar/extras/material-icons/icons.json';

export const stampIcons = iconNames.map((value) => {
  const label = value.slice(3).replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return { value, label };
});
const iconsByName = new Map(stampIcons.map((icon) => [icon.value, icon]));
export const defaultStampIcons = [
  'matStar', 'matFlag', 'matWarning', 'matCheck', 'matClose', 'matMyLocation',
  'matShield', 'matMedicalServices', 'matConstruction', 'matInventory2', 'matLocalFireDepartment',
  'matNorth', 'matSouth', 'matEast', 'matWest', 'matPriorityHigh',
].map((value) => iconsByName.get(value));

export const stampBackgroundOptions = [
  { label: 'Filled', value: 'filled' },
  { label: 'Outlined', value: 'outlined' },
  { label: 'None', value: 'none' },
];
export const stampShapeOptions = [
  { label: 'Circle', value: 'circle' },
  { label: 'Rectangle', value: 'rectangle' },
];

export function isStampCharacter(value) {
  return typeof value === 'string' && /^[\p{L}\p{N}]$/u.test(value);
}

export function isStampMark(mark) {
  return mark?.kind === 'icon' ? iconsByName.has(mark.value) : mark?.kind === 'character' && isStampCharacter(mark.value);
}

export function validStampStyle(stamp, maxSize) {
  return isStampMark(stamp.mark)
    && stampBackgroundOptions.some(({ value }) => stamp.background === value)
    && stampShapeOptions.some(({ value }) => stamp.shape === value)
    && Number.isInteger(stamp.size) && stamp.size >= 1 && stamp.size <= maxSize;
}

const cachedPaths = new Map();
function drawStampIcon(ctx, name, paths, x, y, size) {
  if (!paths?.[name]) return;
  if (!cachedPaths.has(name)) {
    cachedPaths.set(name, paths[name].split('&&').flatMap((part) => {
      const [path, style = ''] = part.split('@@');
      return style.includes('fill:none') ? [] : [{ path: new Path2D(path), rule: style.includes('fill-rule:evenodd') ? 'evenodd' : 'nonzero' }];
    }));
  }
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  for (const { path, rule } of cachedPaths.get(name)) ctx.fill(path, rule);
}

export function drawPlanningStamp(ctx, stamp, left, top, tile, paths) {
  const span = stamp.size * tile;
  const x = left + stamp.x * tile, y = top + stamp.y * tile;
  const centerX = x + span / 2, centerY = y + span / 2;
  const outlined = stamp.background === 'outlined';
  const filled = stamp.background === 'filled';
  const color = stamp.color || '#ff6b6b';
  ctx.globalAlpha = stamp.preview ? 0.65 : 1;
  ctx.fillStyle = color;
  if (filled || outlined) {
    const lineWidth = span * 0.07;
    const inset = outlined ? lineWidth / 2 : 0;
    ctx.beginPath();
    if (stamp.shape === 'circle') ctx.arc(centerX, centerY, span / 2 - inset, 0, Math.PI * 2);
    else ctx.rect(x + inset, y + inset, span - 2 * inset, span - 2 * inset);
    if (outlined) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    } else {
      ctx.fill();
      const [r, g, b] = color.slice(1).match(/../g).map((part) => Number.parseInt(part, 16));
      ctx.fillStyle = r * 0.299 + g * 0.587 + b * 0.114 > 145 ? '#101811' : '#ffffff';
    }
  }
  const markSize = span * (filled || outlined ? 0.68 : 0.92);
  if (stamp.mark.kind === 'icon') {
    drawStampIcon(ctx, stamp.mark.value, paths, centerX, centerY, markSize);
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${markSize}px system-ui, sans-serif`;
    ctx.fillText(stamp.mark.value, centerX, centerY, markSize);
  }
}
