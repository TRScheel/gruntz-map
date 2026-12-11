import { grinderSamples, units } from './chemistry-practice.js';
import { describeMixture, describeRecipeVessel, formulationContainers, recipeActions, recipeVesselName, summarizeRecipe } from './chemistry-recipes.js';

const width = 960;
const maxHeight = 4096;
const margin = 32;
const cardGap = 16;
const inset = 22;
const cardWidth = width - 2 * margin;
const textWidth = cardWidth - 2 * inset;
const mono = '"Courier New", monospace';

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

function stepSections(step, result, number) {
  const source = recipeVesselName(step.vessel);
  const target = recipeVesselName(step.vessel === 'batch' ? 'reserve' : 'batch');
  const sections = [{ text: `${String(number).padStart(2, '0')}  ${recipeActions[step.action]}`, tone: 'heading' }];
  if (step.reagents) {
    const direction = step.action === 'mix' ? `Add to ${source}` : `Remove from ${source}`;
    const items = step.reagents.map(({ name, amount }) => `${units(Math.round(amount * 100))} ${name}`);
    sections.push({ text: `${direction}  ·  ${items.join(' · ')}` });
  }
  if (step.action === 'transfer') sections.push({ text: `${source} → ${target}` });
  if (step.action === 'thermal') sections.push({ text: `Set ${source} to ${step.temperature} °C` });
  if (step.action === 'grind') sections.push({ text: `${grinderSamples[step.sample].action === 'juice' ? 'Juice' : 'Grind'} ${step.sample} ×${step.count} into ${source}` });
  if (step.action === 'pills' || step.action === 'bottles') {
    const dose = step.amount ? `${units(Math.round(step.amount * 100))} each` : 'split evenly';
    sections.push({ text: `From ${source}  ·  ${step.count} ${step.count === 1 ? step.action.slice(0, -1) : step.action}  ·  ${dose}` });
  }
  if (step.action === 'fill') {
    sections.push({ text: `From ${source}  ·  ${step.count} ${formulationContainers[step.container]?.label || step.container}  ·  ${units(Math.round(step.amount * 100))} each` });
  }
  if (step.note) sections.push({ text: step.note });
  sections.push(
    { text: `Batch after step   ·  ${describeRecipeVessel(result, 'batch')}`, tone: 'result' },
    { text: `Reserve after step ·  ${describeRecipeVessel(result, 'reserve')}`, tone: 'result' },
  );
  if (result.packed) {
    sections.push({ text: `Packaged  ·  ${step.count} × ${units(result.dose)}  ·  ${describeMixture(result.packed)} total`, tone: 'result' });
  }
  if (result.issue) sections.push({ text: result.issue, tone: 'warning' });
  return sections;
}

export function layoutRecipeImage(canvas, recipe) {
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
  const title = layoutText({ text: recipe.name, tone: 'title' }, cardWidth);
  const brand = layoutText({ text: 'GRUNTZ MAPPER / CHEMISTRY RECIPE', tone: 'result' }, cardWidth);
  const firstCardY = margin + brand.height + title.height + 44;
  const footer = 54;
  const pages = [{ cards: [], endY: firstCardY }];
  const results = summarizeRecipe(recipe.steps);
  for (const [index, step] of recipe.steps.entries()) {
    const rows = stepSections(step, results[index], index + 1).map((section) => layoutText(section, textWidth));
    const height = 2 * inset + rows.reduce((sum, row) => sum + row.height, 0) + (rows.length - 1) * 8;
    let page = pages.at(-1);
    if (page.cards.length && page.endY + height + cardGap + footer > maxHeight) {
      page = { cards: [], endY: firstCardY };
      pages.push(page);
    }
    page.cards.push({ rows, height, y: page.endY });
    page.endY += height + cardGap;
  }

  function drawRow(row, x, y) {
    ctx.font = row.font;
    ctx.fillStyle = row.fill;
    row.lines.forEach((line, index) => ctx.fillText(line, x, y + row.lineHeight * index));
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
      for (const { y, height, rows } of page.cards) {
        ctx.fillStyle = color('surface-control');
        ctx.fillRect(margin, y, cardWidth, height);
        ctx.fillStyle = color('positive-selected');
        ctx.fillRect(margin, y, 4, height);
        let rowY = y + inset;
        for (const row of rows) {
          drawRow(row, margin + inset, rowY);
          rowY += row.height + 8;
        }
      }
      const caption = `In-game quantities · Page ${index + 1} of ${pages.length}`;
      drawRow(layoutText({ text: caption, tone: 'result' }, cardWidth), margin, page.endY + 5);
    },
  };
}
