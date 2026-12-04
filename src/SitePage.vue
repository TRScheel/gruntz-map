<template>
  <q-layout view="hHh Lpr lFf" class="site-layout">
    <q-header v-if="itemsPage || itemSlug" class="site-topbar">
      <q-toolbar>
        <a href="/" class="site-home-link" aria-label="Gruntz Mapper home">
          <img class="brand-mark" src="/favicon.svg" alt="" width="29" height="29" />
          <span class="brand-word">gruntz<span>mapper</span></span>
        </a>
      </q-toolbar>
    </q-header>
    <q-page-container>
      <q-page v-if="itemsPage" class="catalog-page">
        <ItemsCatalog />
      </q-page>
      <q-page v-else-if="itemSlug" class="catalog-page">
        <ItemDetails :slug="itemSlug" />
      </q-page>
      <q-page v-else class="home-page">
        <main class="home-content">
          <h1 class="home-brand" aria-label="Gruntz Mapper">
            <img src="/favicon.svg" alt="" width="64" height="64" />
            <span class="brand-word">gruntz<span>mapper</span></span>
          </h1>
          <nav class="home-actions" aria-label="Explore Gruntz Mapper">
            <q-btn href="/map" icon="map" label="Map Viewer" outline no-caps />
            <q-btn href="/items" icon="inventory_2" label="Items" outline no-caps />
          </nav>
        </main>
        <footer class="site-attribution">
          <span>GRUNTZ and its associated game content are the property of RocketWerkz. © RocketWerkz.</span>
          <span>Gruntz Mapper is an independent fan-made project. <a href="https://ahwoo.com/app/118197/gruntz" target="_blank" rel="noopener noreferrer">Visit the official GRUNTZ site</a>.</span>
        </footer>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import ItemsCatalog from './ItemsCatalog.vue';
import ItemDetails from './ItemDetails.vue';

defineProps({ itemsPage: Boolean, itemSlug: String });
</script>

<style scoped>
.site-layout { color:var(--color-text-primary); }
.site-topbar { border-bottom:1px solid var(--color-border-divider); background:var(--color-surface-panel); }
.site-home-link { display:inline-flex; align-items:center; padding:var(--space-1); border-radius:var(--radius-control); text-decoration:none; }
.site-home-link:focus-visible { outline:2px solid var(--color-positive-outline); }
.home-page { display:grid; grid-template-rows:1fr auto; }
.home-content { display:grid; align-content:center; justify-items:center; gap:var(--space-4); padding:clamp(20px,5vw,64px); }
.home-brand { display:flex; align-items:center; justify-content:center; gap:var(--space-3); margin:0 0 var(--space-2); line-height:1.1; white-space:nowrap; }
.home-brand img { width:clamp(44px,10vw,64px); height:auto; }
.home-brand .brand-word { margin:0; font-size:clamp(32px,7vw,52px); letter-spacing:-.045em; }
.home-actions { display:grid; width:min(100%, 520px); grid-template-columns:repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap:var(--space-3); }
.home-actions .q-btn { min-height:var(--height-toolbar); font-weight:650; }
.site-attribution { display:grid; gap:var(--space-1); padding:var(--space-4); color:var(--color-text-soft); font-size:11px; text-align:center; }
.site-attribution a { color:var(--color-positive-outline); }
.catalog-page { padding:clamp(16px,4vw,40px); }
</style>
