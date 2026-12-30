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
      <q-page class="site-page" :class="{ 'site-home-page': !showTopbar }">
        <div v-if="showTopbar" class="catalog-page">
          <MapSearchGuide v-if="mapSearchPage" />
          <ItemsCatalog v-else-if="itemsPage" />
          <ItemDetails v-else-if="itemSlug" :slug="itemSlug" />
          <LoadoutBuilder v-else-if="loadoutPage" />
          <LoadoutComparison v-else-if="loadoutComparisonPage" />
          <ClassesGuide v-else-if="classesPage" />
          <PurchasePlanner v-else-if="purchasePage" />
          <ChemistryPractice v-else-if="chemistryPage" />
          <ChemistryRecipeBuilder v-else-if="recipePage" />
          <ConsumptionPlanner v-else-if="consumptionPage" />
          <FoodGuide v-else-if="foodPage" />
          <MedicalTraining v-else-if="medicalPage" />
          <Fortifications v-else-if="fortificationsPage" />
          <TraitsGuide v-else-if="traitsPage" />
          <DefenseGuide v-else-if="defenseGuidePage" />
          <NewPlayerGuide v-else-if="newPlayerGuidePage" />
          <ReplayLoggerGuide v-else-if="replayLoggerPage" />
          <FlightSchool v-else-if="flightSchoolPage" />
          <EnemyGuide v-else-if="enemyGuideGroup" :group="enemyGuideGroup" />
          <ArmorGuide v-else-if="armorGuidePage" />
          <ItemComparison v-else :kind="comparisonPage" />
        </div>
        <HomeNavigation v-else />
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
import HomeNavigation from './HomeNavigation.vue';

const ChemistryPractice = defineAsyncComponent(() => import('./ChemistryPractice.vue'));
const ChemistryRecipeBuilder = defineAsyncComponent(() => import('./ChemistryRecipeBuilder.vue'));
const ConsumptionPlanner = defineAsyncComponent(() => import('./ConsumptionPlanner.vue'));
const FoodGuide = defineAsyncComponent(() => import('./FoodGuide.vue'));
const MedicalTraining = defineAsyncComponent(() => import('./MedicalTraining.vue'));
const MapSearchGuide = defineAsyncComponent(() => import('./MapSearchGuide.vue'));
const Fortifications = defineAsyncComponent(() => import('./Fortifications.vue'));
const FlightSchool = defineAsyncComponent(() => import('./FlightSchool.vue'));
const PurchasePlanner = defineAsyncComponent(() => import('./PurchasePlanner.vue'));
const ClassesGuide = defineAsyncComponent(() => import('./ClassesGuide.vue'));
const TraitsGuide = defineAsyncComponent(() => import('./TraitsGuide.vue'));
const DefenseGuide = defineAsyncComponent(() => import('./DefenseGuide.vue'));
const NewPlayerGuide = defineAsyncComponent(() => import('./NewPlayerGuide.vue'));
const ReplayLoggerGuide = defineAsyncComponent(() => import('./ReplayLoggerGuide.vue'));
const LoadoutComparison = defineAsyncComponent(() => import('./LoadoutComparison.vue'));
const EnemyGuide = defineAsyncComponent(() => import('./EnemyGuide.vue'));
const ArmorGuide = defineAsyncComponent(() => import('./ArmorGuide.vue'));
const props = defineProps({ mapSearchPage: Boolean, itemsPage: Boolean, itemSlug: String, comparisonPage: String, loadoutPage: Boolean, loadoutComparisonPage: Boolean, classesPage: Boolean, purchasePage: Boolean, chemistryPage: Boolean, recipePage: Boolean, consumptionPage: Boolean, foodPage: Boolean, medicalPage: Boolean, fortificationsPage: Boolean, traitsPage: Boolean, defenseGuidePage: Boolean, newPlayerGuidePage: Boolean, replayLoggerPage: Boolean, flightSchoolPage: Boolean, armorGuidePage: Boolean, enemyGuideGroup: String });
const showTopbar = computed(() => props.mapSearchPage || props.itemsPage || props.itemSlug || props.comparisonPage || props.loadoutPage || props.loadoutComparisonPage || props.classesPage || props.purchasePage || props.chemistryPage || props.recipePage || props.consumptionPage || props.foodPage || props.medicalPage || props.fortificationsPage || props.traitsPage || props.defenseGuidePage || props.newPlayerGuidePage || props.replayLoggerPage || props.flightSchoolPage || props.armorGuidePage || props.enemyGuideGroup);
</script>

<style scoped>
.site-layout { color:var(--color-text-primary); }
.site-topbar { border-bottom:1px solid var(--color-border-divider); background:var(--color-surface-panel); }
.site-home-link { display:inline-flex; align-items:center; padding:var(--space-1); border-radius:var(--radius-control); text-decoration:none; }
.site-home-link:focus-visible { outline:2px solid var(--color-positive-outline); }
.site-page { display:flex; flex-direction:column; }
.site-home-page { background:linear-gradient(145deg, #18251c, var(--color-app-background) 72%); }
.catalog-page { padding:clamp(16px,4vw,40px); }
</style>
