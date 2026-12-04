export const calloutFontSizes = [12, 16, 20, 26, 34];
export const maxCalloutLength = 400;

function wrapCalloutText(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.match(/\S+/g) || []) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const character of word) {
        if (line && ctx.measureText(line + character).width > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

function centerOfTile(x, y, { left, top, tile }) {
  return { x: left + (x + 0.5) * tile, y: top + (y + 0.5) * tile };
}

function layoutCallout(ctx, callout, view) {
  const anchor = centerOfTile(callout.x, callout.y, view);
  const label = centerOfTile(callout.labelX, callout.labelY, view);
  const size = callout.fontSize;
  const padding = Math.max(5, size * 0.4);
  const lineHeight = Math.ceil(size * 1.25);
  const font = `600 ${size}px Inter, sans-serif`;
  ctx.save();
  ctx.font = font;
  const lines = wrapCalloutText(ctx, callout.text, size * 18);
  const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + padding * 2;
  ctx.restore();
  const height = lineHeight * lines.length + padding * 2;
  return { anchor, label, lines, font, padding, lineHeight, x: label.x - width / 2, y: label.y - height / 2, width, height };
}

function drawLeader(ctx, anchor, label, color, tile) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  if (label) {
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(label.x, label.y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(anchor.x, anchor.y, Math.max(2.5, Math.min(7, tile * 0.18)), 0, Math.PI * 2);
  ctx.fill();
}

export function drawCalloutGuide(ctx, anchorTile, labelTile, color, view) {
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.setLineDash([4, 4]);
  const anchor = centerOfTile(anchorTile.x, anchorTile.y, view);
  const label = labelTile && centerOfTile(labelTile.x, labelTile.y, view);
  drawLeader(ctx, anchor, label, color, view.tile);
  ctx.restore();
}

export function drawPlanningCallout(ctx, callout, view) {
  const { anchor, label, lines, font, padding, lineHeight, x, y, width, height } = layoutCallout(ctx, callout, view);
  drawLeader(ctx, anchor, label, callout.color, view.tile);
  ctx.fillStyle = '#111812f5';
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = font;
  ctx.fillStyle = '#f3f7ee';
  lines.forEach((line, index) => ctx.fillText(line, x + padding, y + padding + lineHeight * (index + 0.5)));
}

export function planningCalloutHit(ctx, callout, view, point) {
  const { anchor, label, x, y, width, height } = layoutCallout(ctx, callout, view);
  if (point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height) return true;
  const dx = label.x - anchor.x, dy = label.y - anchor.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point.x - anchor.x) * dx + (point.y - anchor.y) * dy) / length)) : 0;
  return Math.hypot(point.x - anchor.x - dx * t, point.y - anchor.y - dy * t) <= 8;
}
