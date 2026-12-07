<template>
  <main id="top" class="alt-home">
    <header class="review-header">
      <a href="/" class="back-link"><q-icon name="arrow_back" aria-hidden="true" /> Current homepage</a>
      <h1>Homepage alternatives</h1>
      <nav class="review-nav" aria-label="Jump to a layout">
        <a v-for="layout in layouts" :key="layout.id" :href="`#${layout.id}`">{{ layout.name }}</a>
      </nav>
    </header>

    <section v-for="layout in layouts" :id="layout.id" :key="layout.id" class="review-section" :aria-labelledby="`${layout.id}-title`">
      <h2 :id="`${layout.id}-title`">{{ layout.name }}</h2>
      <div class="home-preview" :class="`preview-${layout.id}`">
        <div class="preview-brand" aria-label="Gruntz Mapper">
          <img src="/favicon.svg" alt="" width="44" height="44" />
          <span class="brand-word">gruntz<span>mapper</span></span>
        </div>
        <nav :aria-label="`${layout.name} navigation`" class="preview-nav">
          <section v-for="group in layout.groups" :key="group.label" class="preview-group">
            <h3 v-if="group.label">{{ group.label }}</h3>
            <div class="tool-list">
              <a v-for="link in group.links" :key="link.href" :href="link.href" class="tool-link"
                :class="{ 'featured-tool': layout.id === 'map-first' && link.href === '/map' }">
                <q-icon class="tool-icon" :name="link.icon" aria-hidden="true" />
                <span class="tool-label">{{ link.label }}</span>
                <q-icon v-if="layout.id !== 'icon-tiles'" class="tool-arrow" name="arrow_forward" aria-hidden="true" />
              </a>
            </div>
          </section>
        </nav>
      </div>
    </section>
    <a href="#top" class="back-link">Back to layouts <q-icon name="arrow_upward" aria-hidden="true" /></a>
  </main>
</template>

<script setup>
import { homeLinks } from './home-links.js';

document.title = 'Homepage Alternatives | Gruntz Mapper';

const toolGroups = [
  { label: 'Maps and reference', links: homeLinks.filter(({ href }) =>
    ['/map', '/items', '/equipment', '/weapons', '/fortifications'].includes(href)) },
  { label: 'Loadouts and supply', links: homeLinks.filter(({ href }) => ['/loadout', '/atm-qm'].includes(href)) },
  { label: 'Chemistry and medicine', links: homeLinks.filter(({ href }) =>
    ['/chemistry', '/chemistry/recipes', '/medical', '/triage'].includes(href)) },
];

const allTools = [{ label: '', links: homeLinks }];
const layouts = [
  { id: 'tool-grid', name: 'Tool grid', groups: allTools },
  { id: 'map-first', name: 'Map first', groups: allTools },
  { id: 'grouped-panels', name: 'Grouped panels', groups: toolGroups },
  { id: 'compact-directory', name: 'Compact directory', groups: allTools },
  { id: 'icon-tiles', name: 'Icon tiles', groups: allTools },
];
</script>

<style scoped>
:global(body:has(.alt-home)) { min-width: 0; }
.alt-home {
  width: min(100%, 1100px);
  margin-inline: auto;
  padding: clamp(18px, 4vw, 48px);
  color: var(--color-text-primary);
}
.review-header { margin-bottom: 34px; }
.review-header h1 {
  margin: 12px 0 18px;
  font-size: clamp(32px, 6vw, 52px);
  font-weight: 780;
  line-height: 1.05;
  letter-spacing: -.04em;
}
.back-link, .review-nav a {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-weight: 600;
}
.review-nav { display: flex; flex-wrap: wrap; gap: 7px; }
.review-nav a {
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-control);
  padding: 8px 11px;
  text-decoration: none;
}
.review-nav a:hover { background: var(--color-surface-control); }
.review-section { margin-block: 32px; scroll-margin-top: 14px; }
.review-section h2 { margin: 0 0 10px; font-size: 1.2rem; line-height: 1.3; font-weight: 700; }
.home-preview {
  padding: clamp(14px, 4vw, 42px);
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-panel);
  background: var(--color-surface-panel);
}
.preview-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 22px; }
.preview-brand .brand-word { margin: 0; font-size: clamp(24px, 5vw, 35px); line-height: 1; letter-spacing: -.045em; }
.preview-brand img { width: clamp(34px, 7vw, 44px); height: auto; }
.preview-group { min-width: 0; }
.tool-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.tool-link {
  display: grid;
  min-width: 0;
  min-height: 51px;
  grid-template-columns: 26px minmax(0, 1fr) 16px;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-control);
  background: var(--color-surface-card);
  text-decoration: none;
  line-height: 1.25;
  font-weight: 600;
}
.alt-home .tool-link:any-link { color: var(--color-text-primary); }
.alt-home .tool-link:hover {
  color: var(--color-link-hover);
  border-color: var(--color-positive-selected);
  background: var(--color-surface-control);
}
.alt-home a:focus-visible { outline: 2px solid var(--color-positive-outline); outline-offset: 2px; }
.tool-icon { justify-self: center; font-size: 20px; color: var(--color-positive-outline); }
.tool-arrow { justify-self: end; font-size: 15px; color: var(--color-text-muted); }
.tool-label { overflow-wrap: anywhere; }

.preview-tool-grid .preview-brand, .preview-icon-tiles .preview-brand { justify-content: center; }
.preview-tool-grid .tool-list { max-width: 790px; margin-inline: auto; }

.preview-map-first { background: linear-gradient(150deg, #223529, var(--color-surface-panel) 58%); }
.preview-map-first .featured-tool {
  grid-column: 1 / -1;
  grid-template-columns: 46px minmax(0, 1fr) 24px;
  min-height: 78px;
  gap: 12px;
  border-color: var(--color-positive-selected);
  background: #263e2c;
  font-size: 1.25rem;
}
.featured-tool .tool-icon { font-size: 30px; }
.featured-tool .tool-arrow { font-size: 21px; color: var(--color-positive-outline); }

.preview-grouped-panels .preview-nav {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  align-items: start;
}
.preview-grouped-panels .preview-group {
  padding: 13px;
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-card);
  background: var(--color-surface-card);
}
.preview-grouped-panels h3 {
  margin: 0 0 6px;
  padding: 0 8px 9px;
  border-bottom: 1px solid var(--color-border-control);
  color: var(--color-positive-outline);
  font-size: .91rem;
  line-height: 1.3;
  font-weight: 700;
}
.preview-grouped-panels .tool-list { grid-template-columns: minmax(0, 1fr); gap: 2px; }
.preview-grouped-panels .tool-link { min-height: 42px; padding: 7px; border-color: transparent; }

.preview-compact-directory {
  display: grid;
  align-items: start;
  grid-template-columns: minmax(185px, 1fr) minmax(0, 2.6fr);
  gap: clamp(15px, 3vw, 28px);
}
.preview-compact-directory .tool-list { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 22px; row-gap: 0; }
.preview-compact-directory .tool-link {
  min-height: 44px;
  padding-inline: 5px;
  border: 0;
  border-radius: 0;
  border-bottom: 1px solid var(--color-border-control);
  background: transparent;
}
.preview-compact-directory .preview-brand .brand-word { font-size: clamp(24px, 3vw, 28px); }
.preview-compact-directory .preview-brand img { width: 32px; }

.preview-icon-tiles .tool-list { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; }
.preview-icon-tiles .tool-link {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 34px minmax(2.5em, auto);
  align-content: center;
  justify-items: center;
  gap: 7px;
  min-height: 102px;
  text-align: center;
  font-size: .86rem;
}
.preview-icon-tiles .tool-icon {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-control);
  background: #2c4332;
}
.preview-icon-tiles .tool-label { align-self: start; }

@media (max-width: 820px) {
  .preview-grouped-panels .preview-nav { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .preview-compact-directory { display: block; }
  .preview-icon-tiles .tool-list { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (max-width: 680px) {
  .tool-list, .preview-compact-directory .tool-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tool-link { grid-template-columns: 22px minmax(0, 1fr); gap: 6px; padding-inline: 7px; }
  .tool-arrow { display: none; }
  .preview-map-first .featured-tool { grid-template-columns: 34px minmax(0, 1fr); }
  .preview-grouped-panels .preview-nav { grid-template-columns: minmax(0, 1fr); }
  .preview-icon-tiles .tool-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 360px) {
  .alt-home { padding-inline: 12px; }
  .home-preview { padding: 10px; }
  .tool-list { gap: 5px; }
  .preview-compact-directory .tool-list { column-gap: 8px; }
}
</style>
