<template>
  <q-layout view="hHh Lpr lFf" class="site-layout">
    <q-header v-if="showTopbar" class="site-topbar">
      <q-toolbar>
        <a href="/" class="site-home-link" aria-label="Gruntz Mapper home">
          <img class="brand-mark" src="/favicon.svg" alt="" width="29" height="29" />
          <span class="brand-word">gruntz<span>mapper</span></span>
        </a>
      </q-toolbar>
    </q-header>
    <q-page-container>
      <q-page class="site-page">
        <div v-if="showTopbar" class="catalog-page">
          <MapSearchGuide v-if="mapSearchPage" />
          <ItemsCatalog v-else-if="itemsPage" />
          <ItemDetails v-else-if="itemSlug" :slug="itemSlug" />
          <LoadoutBuilder v-else-if="loadoutPage" />
          <PurchasePlanner v-else-if="purchasePage" />
          <ChemistryPractice v-else-if="chemistryPage" />
          <ChemistryRecipeBuilder v-else-if="recipePage" />
          <MedicalTraining v-else-if="medicalPage" />
          <Fortifications v-else-if="fortificationsPage" />
          <ItemComparison v-else :kind="comparisonPage" />
        </div>
        <main v-else class="home-content">
          <h1 class="home-brand" aria-label="Gruntz Mapper">
            <img src="/favicon.svg" alt="" width="64" height="64" />
            <span class="brand-word">gruntz<span>mapper</span></span>
          </h1>
          <nav class="home-actions" aria-label="Explore Gruntz Mapper">
            <q-btn href="/map" icon="map" label="Map Viewer" outline no-caps />
            <q-btn href="/items" icon="inventory_2" label="Items" outline no-caps />
            <q-btn href="/equipment" icon="checkroom" label="Equipment" outline no-caps />
            <q-btn href="/weapons" icon="gps_fixed" label="Weapons" outline no-caps />
            <q-btn href="/fortifications" icon="shield" label="Fortifications" outline no-caps />
            <q-btn href="/loadout" icon="assignment" label="Loadout Builder" outline no-caps />
            <q-btn href="/atm-qm" icon="shopping_cart" label="ATM / QM" outline no-caps />
            <q-btn href="/chemistry" icon="science" label="Chemistry Practice" outline no-caps />
            <q-btn href="/chemistry/recipes" icon="menu_book" label="Chemistry Recipes" outline no-caps />
            <q-btn href="/medical" icon="medical_services" label="Medical Training" outline no-caps />
            <q-btn v-if="triageEnabled" href="/triage" icon="monitor_heart" label="Triage" outline no-caps />
          </nav>
        </main>
        <SiteAttribution />
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { computed, defineAsyncComponent } from 'vue';
import ItemsCatalog from './ItemsCatalog.vue';
import ItemDetails from './ItemDetails.vue';
import ItemComparison from './ItemComparison.vue';
import LoadoutBuilder from './LoadoutBuilder.vue';
import SiteAttribution from './SiteAttribution.vue';

const ChemistryPractice = defineAsyncComponent(() => import('./ChemistryPractice.vue'));
const ChemistryRecipeBuilder = defineAsyncComponent(() => import('./ChemistryRecipeBuilder.vue'));
const MedicalTraining = defineAsyncComponent(() => import('./MedicalTraining.vue'));
const MapSearchGuide = defineAsyncComponent(() => import('./MapSearchGuide.vue'));
const Fortifications = defineAsyncComponent(() => import('./Fortifications.vue'));
const PurchasePlanner = defineAsyncComponent(() => import('./PurchasePlanner.vue'));
const props = defineProps({ mapSearchPage: Boolean, itemsPage: Boolean, itemSlug: String, comparisonPage: String, loadoutPage: Boolean, purchasePage: Boolean, chemistryPage: Boolean, recipePage: Boolean, medicalPage: Boolean, fortificationsPage: Boolean });
const triageEnabled = import.meta.env.DEV;
const showTopbar = computed(() => props.mapSearchPage || props.itemsPage || props.itemSlug || props.comparisonPage || props.loadoutPage || props.purchasePage || props.chemistryPage || props.recipePage || props.medicalPage || props.fortificationsPage);
</script>

<style scoped>
.site-layout { color:var(--color-text-primary); }
.site-topbar { border-bottom:1px solid var(--color-border-divider); background:var(--color-surface-panel); }
.site-home-link { display:inline-flex; align-items:center; padding:var(--space-1); border-radius:var(--radius-control); text-decoration:none; }
.site-home-link:focus-visible { outline:2px solid var(--color-positive-outline); }
.site-page { display:flex; flex-direction:column; }
.home-content { display:grid; flex:1; align-content:center; justify-items:center; gap:var(--space-4); padding:clamp(20px,5vw,64px); }
.home-brand { display:flex; align-items:center; justify-content:center; gap:var(--space-3); margin:0 0 var(--space-2); line-height:1.1; white-space:nowrap; }
.home-brand img { width:clamp(44px,10vw,64px); height:auto; }
.home-brand .brand-word { margin:0; font-size:clamp(32px,7vw,52px); letter-spacing:-.045em; }
.home-actions { display:grid; width:min(100%, 520px); grid-template-columns:repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap:var(--space-3); }
.home-actions .q-btn { min-height:var(--height-toolbar); font-weight:650; }
.catalog-page { padding:clamp(16px,4vw,40px); }
</style>
