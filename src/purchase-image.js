function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawPurchaseImage(canvas, { title, context, orders, total, format }) {
  const width = 960;
  const margin = 36;
  const rowHeight = 26;
  const ctx = canvas.getContext('2d');
  const font = (size, bold = false) => { ctx.font = `${bold ? 700 : 500} ${size}px Inter, sans-serif`; };
  font(32, true);
  const titleLines = wrap(ctx, title, width - margin * 2);
  font(18);
  const cards = orders.map((order) => {
    const lines = order.lines.map(({ quantity, entry, id, total }) => {
      const pack = entry?.pack > 1 ? ` (pack of ${entry.pack})` : '';
      return { name: wrap(ctx, `${quantity} × ${entry?.name || id}${pack}`, 660), total };
    });
    const detail = wrap(ctx, order.note, width - margin * 4);
    const height = 92 + (detail.length + lines.reduce((sum, line) => sum + line.name.length, 0)) * rowHeight;
    return { ...order, lines, detail, height };
  });

  const contextY = margin + titleLines.length * 40 + 5;
  const headHeight = contextY + 64;
  canvas.width = width;
  canvas.height = headHeight + cards.reduce((sum, order) => sum + order.height + 14, 0) + 30;
  ctx.fillStyle = '#101811';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'top';

  const text = (value, x, y, color = '#e6eee8') => {
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  function right(value, x, y, color) {
    text(value, x - ctx.measureText(value).width, y, color);
  }
  font(32, true);
  titleLines.forEach((line, index) => text(line, margin, margin + index * 40, '#c2f3b7'));
  font(17);
  text(context, margin, contextY, '#c5d0c7');
  font(20, true);
  text(`Total ${format(total)}`, margin, contextY + 28, '#c2f3b7');
  let y = headHeight;

  cards.forEach((order) => {
    ctx.fillStyle = '#1a231d';
    ctx.fillRect(margin, y, width - 2 * margin, order.height);
    const left = margin + 18;
    const end = width - left;
    let cursor = y + 16;
    font(22, true);
    text(order.label, left, cursor);
    right(format(order.total), end, cursor, '#c2f3b7');
    cursor += 38;
    font(18);
    for (const line of order.lines) {
      if (line.total != null) right(format(line.total), end, cursor);
      for (const name of line.name) {
        text(name, left, cursor);
        cursor += rowHeight;
      }
    }
    cursor += 6;
    font(15);
    for (const line of order.detail) {
      text(line, left, cursor, order.issue ? '#ffb49d' : '#c5d0c7');
      cursor += rowHeight;
    }
    y += order.height + 14;
  });
}
