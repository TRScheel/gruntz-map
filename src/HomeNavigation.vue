<template>
  <div class="home-content">
    <h1 class="home-brand" aria-label="Gruntz Mapper">
      <img src="/favicon.svg" alt="" width="44" height="44" />
      <span class="brand-word">gruntz<span>mapper</span></span>
    </h1>
    <nav class="home-tools" aria-label="Explore Gruntz Mapper">
      <a :href="map.href" class="home-tool home-map">
        <span class="home-tool-icon"><q-icon :name="map.icon" aria-hidden="true" /></span>
        {{ map.label }}
      </a>
      <div class="home-groups">
        <section v-for="group in groups" :key="group.label" class="home-group">
          <h2>{{ group.label }}</h2>
          <ul>
            <li v-for="link in group.links" :key="link.href">
              <a :href="link.href" class="home-tool">
                <span class="home-tool-icon"><q-icon :name="link.icon" aria-hidden="true" /></span>
                {{ link.label }}
              </a>
            </li>
          </ul>
        </section>
      </div>
    </nav>
  </div>
</template>

<script setup>
import { homeLinks } from './home-links.js';

const linksFor = (...paths) => homeLinks.filter(({ href }) => paths.includes(href));
const [map] = linksFor('/map');
const groups = [
  { label: 'Gear Reference', links: linksFor('/items', '/equipment', '/weapons', '/equipment/armor') },
  { label: 'Supply Planning', links: linksFor('/loadout', '/classes', '/atm-qm') },
  { label: 'Chemistry', links: linksFor('/chemistry', '/chemistry/recipes', '/chemistry/consumption', '/chemistry/food') },
  { label: 'Medical', links: linksFor('/medical', '/triage', '/triage?mode=trials') },
  { label: 'Enemies', links: linksFor('/enemies/incursion', '/enemies/zombies', '/enemies/anomalies', '/enemies/xenos') },
  { label: 'Flight Training', links: linksFor('/flight-school', '/flight-simulator') },
  { label: 'Guides', links: linksFor('/fortifications', '/traits', '/defense-guide', '/new-player-guide') },
  { label: 'Tools', links: [
    ...linksFor('/tools/replay-logger'),
    { href: 'https://github.com/TRScheel/gruntz-map/releases', icon: 'download', label: 'Replay Logger Releases' },
  ] },
];
</script>

<style scoped>
.home-content {
  --home-outline: #3c5140;
  --home-icon-surface: #2a4332;
  width: min(100% - 2 * clamp(12px, 4vw, 40px), 960px);
  margin: clamp(24px, 5vw, 64px) auto;
}
.home-brand { display: flex; align-items: center; gap: 10px; margin: 0 0 22px; }
.home-brand .brand-word { margin: 0; font-size: clamp(24px, 5vw, 35px); line-height: 1; letter-spacing: -.045em; }
.home-brand img { width: clamp(34px, 7vw, 44px); height: auto; }
.home-tools, .home-groups, .home-group ul { display: grid; gap: 10px; }
.home-groups { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.home-group {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--home-outline);
  border-radius: var(--radius-card);
  background: linear-gradient(145deg, #202f24, #1a251d 68%);
}
.home-group h2 {
  margin: 0 0 8px;
  padding: 0 4px 7px;
  border-bottom: 1px solid var(--home-outline);
  color: var(--color-positive-outline);
  font-size: .91rem;
  font-weight: 700;
  line-height: 1.25;
}
.home-group ul { gap: 2px; margin: 0; padding: 0; list-style: none; }
.home-tool {
  --icon-size: 36px;
  --glyph-size: 22px;
  display: grid;
  grid-template-columns: var(--icon-size) minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  min-height: 45px;
  padding: 4px;
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  color: var(--color-text-primary);
  font-weight: 650;
  line-height: 1.25;
  text-decoration: none;
  overflow-wrap: anywhere;
}
.home-tool:hover { border-color: var(--home-outline); background: #293e2d; color: var(--color-link-hover); }
.home-tool-icon {
  display: grid;
  place-items: center;
  width: var(--icon-size);
  height: var(--icon-size);
  border-radius: var(--radius-control);
  background: var(--home-icon-surface);
  color: var(--color-positive-outline);
  font-size: var(--glyph-size);
}
.home-map {
  --icon-size: 49px;
  --glyph-size: 31px;
  min-height: 74px;
  padding: 10px 12px;
  border-color: var(--home-outline);
  border-radius: var(--radius-card);
  background: linear-gradient(135deg, #324d38, #22372a 68%);
  font-size: 1.08rem;
}
.home-map:hover { background: linear-gradient(135deg, #3a5a41, #294330 68%); }
@media (max-width: 570px) {
  .home-groups { grid-template-columns: minmax(0, 1fr); }
}
</style>
