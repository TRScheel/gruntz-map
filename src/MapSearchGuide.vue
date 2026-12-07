<template>
  <main class="map-search-guide">
    <a class="map-search-back" href="/map">← Map Viewer</a>
    <h1>Advanced map search</h1>
    <p>Type a partial name such as <code>wire</code> to find wire and wirecutters on the selected floor, including known contents of containers. Use at least two letters or digits for a name. Exact and whole-word matches appear first in each tile’s results.</p>

    <h2>Filters and examples</h2>
    <dl class="map-search-examples">
      <div v-for="{ query, meaning } in examples" :key="query">
        <dt><code>{{ query }}</code></dt>
        <dd>{{ meaning }}</dd>
      </div>
    </dl>

    <h2>Categories</h2>
    <p>Use a category name or its first few letters. <code>c:g</code> matches both guns and gear.</p>
    <ul class="map-search-categories">
      <li v-for="category in mapSearchCategories" :key="category"><code>c:{{ category }}</code></li>
    </ul>

    <p>Use a prop category such as <code>c:props</code> or <code>c:doors</code> to include fixed scenery. A named prop on its own stays out of the regular item search.</p>
    <p>The filter syntax is adapted from the item filters in Cataclysm: Dark Days Ahead. <a href="https://github.com/CleverRaven/Cataclysm-DDA/blob/master/src/item_search.cpp">CDDA item filter source</a></p>
  </main>
</template>

<script setup>
import { mapSearchCategories } from './map-search.js';

const examples = [
  { query: 'b:c:guns;m4', meaning: 'Require both a gun and a name containing “m4”.' },
  { query: 'bandage,hemostat', meaning: 'Match either term.' },
  { query: 'c:magazines,-empty', meaning: 'Find magazines and exclude names containing “empty”.' },
  { query: 'm41,m16,--c:guns', meaning: 'Match either model name and require the gun category.' },
  { query: 'n:medical', meaning: 'Search for the literal name text “medical” instead of using the medical supply shortcut.' },
  { query: 'b:c:props;handrail', meaning: 'Find placed handrails.' },
  { query: 'b:c:doors;medical', meaning: 'Find doors with “medical” in the name.' },
];
</script>

<style scoped>
.map-search-guide { max-width:760px; margin-inline:auto; padding-block:var(--space-3) 32px; }
.map-search-guide h1 { margin:var(--space-3) 0 var(--space-2); font-size:clamp(28px,5vw,42px); line-height:1.1; }
.map-search-guide h2 { margin:24px 0 var(--space-2); font-size:1.125rem; }
.map-search-guide p,.map-search-guide dd { color:var(--color-text-soft); }
.map-search-guide code { color:var(--color-text-primary); overflow-wrap:anywhere; }
.map-search-back { display:inline-block; }
.map-search-examples { margin:0; border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.map-search-examples div { display:grid; grid-template-columns:minmax(180px,32%) 1fr; gap:var(--space-3); padding:var(--space-3); }
.map-search-examples div + div { border-top:1px solid var(--color-border-divider); }
.map-search-examples dd { margin:0; }
.map-search-categories { display:flex; flex-wrap:wrap; gap:var(--space-2); margin:0 0 var(--space-4); padding:0; list-style:none; }
.map-search-categories li { padding:var(--space-1) var(--space-2); border:1px solid var(--color-border-section); border-radius:var(--radius-control); }
@media (max-width:520px) {
  .map-search-examples div { grid-template-columns:1fr; gap:var(--space-1); }
}
</style>
