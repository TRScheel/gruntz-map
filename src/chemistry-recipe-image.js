import { grinderSamples, units } from './chemistry-practice.js';
import { chemistryVessels, describeMixture, describeRecipeVessel, formulationContainers, recipeActions, recipeVesselName, summarizeRecipe } from './chemistry-recipes.js';
import { quoteChemistryRecipe } from './chemistry-sourcing.js';

const width = 960;
const maxHeight = 4096;
const margin = 32;
const cardGap = 16;
const inset = 22;
const cardWidth = width - 2 * margin;
const textWidth = cardWidth - 2 * inset;
const mono = '"Courier New", monospace';
const money = (cents) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

function wrapText(ctx, text, availableWidth) {
  return text.split(/\r\n?|\n/).flatMap((paragraph) => {
    const lines = [];
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= availableWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const char of word) {
        if (line && ctx.measureText(line + char).width > availableWidth) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    lines.push(line);
    return lines;
  });
}

function stepSections(step, result, number, recipe) {
  const source = recipeVesselName(step.vessel, recipe.containers);
  const sections = [{ text: `${String(number).padStart(2, '0')}  ${recipeActions[step.action]}`, tone: 'heading' }];
  if (step.reagents) {
    const vessel = recipe.containers?.[step.vessel];
    const name = vessel?.label || source;
    const type = vessel?.type ? ` · ${chemistryVessels[vessel.type]?.label || vessel.type}` : '';
    sections.push({ text: `${step.action === 'mix' ? 'Add to' : 'Remove from'} ${name}${type}` });
    sections.push(...step.reagents.map(({ name: reagent, amount, source: origin, sourceContainer }) => ({
      text: `• ${units(Math.round(amount * 100))} ${reagent} · ${origin === 'sourced' ? 'Sourced in game' : origin.toUpperCase()} · ${sourceContainer || 'reagent bottle'}`,
    })));
  }
  if (step.action === 'transfer') {
    const from = recipe.containers?.[step.vessel]?.label || source;
    const to = recipe.containers?.[step.targetVessel]?.label || 'Choose another container';
    sections.push({ text: `${from} → ${to}` });
  }
  if (step.action === 'thermal') sections.push({ text: `Set ${source} to ${step.temperature} °C` });
  if (step.action === 'grind') sections.push({ text: `${grinderSamples[step.sample].action === 'juice' ? 'Juice' : 'Grind'} ${step.sample} ×${step.count} into ${source}` });
  if (step.action === 'pills' || step.action === 'bottles') {
    const dose = step.amount ? `${units(Math.round(step.amount * 100))} each` : 'split evenly';
    sections.push({ text: step.action === 'pills' && step.bottlePills
      ? `From ${source} · ${step.count} pill bottles × ${step.pillsPerBottle} pills · ${dose} per pill`
      : `From ${source} · ${step.count} ${step.count === 1 ? step.action.slice(0, -1) : step.action} · ${dose}` });
    if (step.action === 'pills' && step.bottlePills) {
      sections.push({ text: `Keep ${step.keep} for yourself · leave ${step.count - step.keep}` });
      sections.push({ text: `Pill bottles · ${step.source === 'sourced' ? 'Sourced in game' : step.source.toUpperCase()}` });
    }
  }
  if (step.action === 'fill') {
    sections.push({ text: `From ${source}  ·  ${step.count} ${formulationContainers[step.container]?.label || step.container}  ·  ${units(Math.round(step.amount * 100))} each` });
  }
  if (step.action === 'pillBottles') {
    sections.push({ text: `${step.count} pill bottles · ${step.pillsPerBottle} pills per bottle` });
    sections.push({ text: `Keep ${step.keep} for yourself · leave ${step.count - step.keep}` });
    sections.push({ text: `Pill bottles · ${step.source === 'sourced' ? 'Sourced in game' : step.source.toUpperCase()}` });
  }
  if (step.action === 'keep') sections.push({ text: `Take this container with you · ${describeRecipeVessel(result, step.vessel)}`, tone: 'result' });
  if (step.note) sections.push({ text: step.note });
  sections.push(...Object.keys(recipe.containers || {}).map((vessel) => ({
    text: `${recipeVesselName(vessel, recipe.containers)} after step · ${describeRecipeVessel(result, vessel)}`, tone: 'result',
  })));
  if (result.packed) {
    const packedCount = step.action === 'pills' && step.bottlePills ? step.count * step.pillsPerBottle : step.count;
    sections.push({ text: `Packaged · ${packedCount} ${step.action === 'pills' ? 'pills' : 'containers'} × ${units(result.dose)} · ${describeMixture(result.packed)} total`, tone: 'result' });
  }
  if (result.bottled) sections.push({ text: `Finished · keep ${result.bottled.keep} bottle${result.bottled.keep === 1 ? '' : 's'} · leave ${result.bottled.left}`, tone: 'result' });
  if (result.issue) sections.push({ text: result.issue, tone: 'warning' });
  return sections;
}

export function layoutRecipeImage(canvas, recipe, catalog) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not create the recipe image.');
  const styles = getComputedStyle(document.documentElement);
  const color = (name) => styles.getPropertyValue(`--color-${name}`).trim();
  const layoutText = ({ text, tone = 'body' }, availableWidth) => {
    const style = {
      title: [48, 700, color('text-primary')],
      heading: [28, 700, color('positive-outline')],
      body: [24, 400, color('text-primary')],
      result: [22, 400, color('text-soft')],
      warning: [22, 700, '#ffbc87'],
    }[tone];
    const [size, weight, fill] = style;
    const font = `${weight} ${size}px ${mono}`;
    ctx.font = font;
    const lines = wrapText(ctx, text, availableWidth);
    const lineHeight = Math.ceil(size * 1.28);
    return { font, lines, fill, lineHeight, height: lines.length * lineHeight };
  };
  const layoutReceiptLine = ({ label, amount, tone = 'result' }) => {
    const style = tone === 'total'
      ? [26, 700, color('positive-outline')]
      : [22, 500, color('text-primary')];
    const [size, weight, fill] = style;
    const font = `${weight} ${size}px ${mono}`;
    ctx.font = font;
    const amountWidth = 156;
    const lines = wrapText(ctx, label, textWidth - amountWidth);
    const lineHeight = Math.ceil(size * 1.28);
    return { receipt: true, font, lines, fill, lineHeight, height: Math.max(1, lines.length) * lineHeight,
      amount: money(amount), amountFill: fill, amountFont: font, separator: tone !== 'total' };
  };
  const title = layoutText({ text: recipe.name, tone: 'title' }, cardWidth);
  const brand = layoutText({ text: 'GRUNTZ MAPPER / CHEMISTRY RECIPE', tone: 'result' }, cardWidth);
  const vessels = Object.entries(recipe.containers || {}).map(([id, vessel]) => `${vessel.label || recipeVesselName(id)} · ${chemistryVessels[vessel.type]?.label || vessel.type || 'container'} · ${vessel.source === 'sourced' ? 'Sourced in game' : vessel.source?.toUpperCase()}`).join('   |   ');
  const vesselSummary = vessels ? layoutText({ text: `Containers · ${vessels}`, tone: 'result' }, cardWidth) : null;
  const firstCardY = margin + brand.height + title.height + (vesselSummary?.height || 0) + 56;
  const footer = 54;
  const pages = [{ cards: [], endY: firstCardY }];
  const results = summarizeRecipe(recipe.steps, recipe.containers);
  for (const [index, step] of recipe.steps.entries()) {
    const rows = stepSections(step, results[index], index + 1, recipe).map((section) => layoutText(section, textWidth));
    const height = 2 * inset + rows.reduce((sum, row) => sum + row.height, 0) + (rows.length - 1) * 8;
    let page = pages.at(-1);
    if (page.cards.length && page.endY + height + cardGap + footer > maxHeight) {
      page = { cards: [], endY: firstCardY };
      pages.push(page);
    }
    page.cards.push({ rows, height, y: page.endY });
    page.endY += height + cardGap;
  }

  const quote = catalog ? quoteChemistryRecipe(recipe, catalog) : null;
  const costLines = quote
    ? [{ text: 'Purchase receipt', tone: 'heading' },
      ...(quote.packages.length
        ? quote.packages.map(({ vendor, name, count, total }) => ({ receipt: true, label: `${vendor.toUpperCase()} · ${name} × ${count}`, amount: total }))
        : [{ text: 'All ingredients and containers are sourced in game.', tone: 'result' }]),
      { receipt: true, label: 'ATM purchases', amount: quote.atm },
      { receipt: true, label: 'ATM delivery fee', amount: quote.fee },
      { receipt: true, label: 'QM purchases', amount: quote.qm },
      { receipt: true, label: 'TOTAL', amount: quote.total, tone: 'total' }]
    : [{ text: 'Purchase cost unavailable · open the recipe online to load the supply catalog.', tone: 'result' }];
  const costRows = costLines.map((section) => section.receipt ? layoutReceiptLine(section) : layoutText(section, textWidth));
  const costHeight = 2 * inset + costRows.reduce((sum, row) => sum + row.height, 0) + (costRows.length - 1) * 8;
  let lastPage = pages.at(-1);
  if (lastPage.cards.length && lastPage.endY + costHeight + cardGap + footer > maxHeight) {
    lastPage = { cards: [], endY: firstCardY };
    pages.push(lastPage);
  }
  lastPage.cards.push({ rows: costRows, height: costHeight, y: lastPage.endY, cost: true });
  lastPage.endY += costHeight + cardGap;

  function drawRow(row, x, y) {
    ctx.font = row.font;
    ctx.fillStyle = row.fill;
    row.lines.forEach((line, index) => ctx.fillText(line, x, y + row.lineHeight * index));
  }
  function drawReceiptRow(row, x, y) {
    drawRow(row, x, y);
    ctx.font = row.amountFont;
    ctx.fillStyle = row.amountFill;
    ctx.textAlign = 'right';
    ctx.fillText(row.amount, x + textWidth, y);
    ctx.textAlign = 'left';
    if (row.separator) {
      ctx.strokeStyle = color('border-divider');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + row.height + 3);
      ctx.lineTo(x + textWidth, y + row.height + 3);
      ctx.stroke();
    }
  }

  return {
    pageCount: pages.length,
    draw(index) {
      const page = pages[index];
      canvas.width = width;
      canvas.height = page.endY + footer;
      ctx.textBaseline = 'top';
      ctx.fillStyle = color('app-background');
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color('positive-selected');
      ctx.fillRect(0, 0, width, 8);
      drawRow(brand, margin, margin);
      drawRow(title, margin, margin + brand.height + 8);
      if (vesselSummary) drawRow(vesselSummary, margin, margin + brand.height + title.height + 16);
      for (const { y, height, rows } of page.cards) {
        const isReceipt = rows.some((row) => row.receipt);
        ctx.fillStyle = color(isReceipt ? 'surface-card' : 'surface-control');
        ctx.fillRect(margin, y, cardWidth, height);
        if (isReceipt) {
          ctx.strokeStyle = color('border-section');
          ctx.lineWidth = 1;
          ctx.strokeRect(margin + 0.5, y + 0.5, cardWidth - 1, height - 1);
        } else {
          ctx.fillStyle = color('positive-selected');
          ctx.fillRect(margin, y, 4, height);
        }
        let rowY = y + inset;
        for (const row of rows) {
          if (row.receipt) drawReceiptRow(row, margin + inset, rowY);
          else drawRow(row, margin + inset, rowY);
          rowY += row.height + 8;
        }
      }
      const caption = `In-game quantities · Page ${index + 1} of ${pages.length}`;
      drawRow(layoutText({ text: caption, tone: 'result' }, cardWidth), margin, page.endY + 5);
    },
  };
}
