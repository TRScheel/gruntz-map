<template>
  <section class="loadout-stats" aria-labelledby="loadout-stats-title">
    <h2 id="loadout-stats-title">Loadout stats</h2>
    <div class="loadout-purchases" aria-label="Purchase costs">
      <dl>
        <div><dt>Purchase total</dt><dd class="loadout-purchase-total">{{ formatPurchaseCost(costs.atm + costs.qm) }}</dd></div>
        <div><dt>ATM</dt><dd>{{ formatPurchaseCost(costs.atm) }}</dd></div>
        <div><dt>Quartermaster</dt><dd>{{ formatPurchaseCost(costs.qm) }}</dd></div>
      </dl>
      <p v-if="costs.pending || costs.unavailable" class="loadout-source-status">
        <span v-if="costs.pending">{{ costs.pending }} {{ costs.pending === 1 ? 'item needs' : 'items need' }} a source</span>
        <span v-if="costs.unavailable" data-source="unavailable">{{ costs.unavailable }} unsourceable</span>
      </p>
      <ul class="loadout-source-legend" aria-label="Item source colors">
        <li v-for="kind in legend" :key="kind" :data-source="kind">{{ sourceLabels[kind] }}</li>
      </ul>
    </div>
    <div class="loadout-stats-grid">
      <section>
        <h3>Armor by location</h3>
        <p>Highest listed protection from a worn piece for each damage type.</p>
        <table class="loadout-armor">
          <thead>
            <tr>
              <th scope="col">Location</th>
              <th v-for="[key, label] in armorTypes" :key="key" scope="col" :title="key === 'radiation' ? 'Radiation' : undefined">{{ label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="location in armorLocations" :key="location">
              <th scope="row">{{ location }}</th>
              <td v-for="[key] in armorTypes" :key="key" :title="armor[location][key]?.item">
                {{ armor[location][key] ? `${armor[location][key].value}%` : '—' }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <section>
        <h3>Weapon stats</h3>
        <p v-if="!weapons.length">Add a weapon to your loadout to see its stats.</p>
        <ul v-else class="loadout-weapon-list">
          <li v-for="(weapon, index) in weapons" :key="`${index}-${weapon.slug}`">
            <div class="loadout-weapon-heading">
              <a :href="`/item/${weapon.slug}`" :data-source="weapon.source">{{ weapon.name }}</a>
              <span v-if="weapon.count > 1">×{{ weapon.count }}</span>
              <small>{{ weapon.location }}</small>
            </div>
            <dl>
              <div v-if="weapon.melee != null"><dt>Melee force</dt><dd>{{ weapon.melee }}</dd></div>
              <div v-if="weapon.ranged">
                <dt>{{ weapon.ranged.basis === 'Flame range' ? 'Flame range' : 'Ranged damage' }}</dt>
                <dd>{{ weapon.ranged.value }} <small v-if="weapon.ranged.basis !== 'Flame range'">{{ weapon.ranged.basis }}</small></dd>
              </div>
              <div v-if="weapon.thrown != null"><dt>Throw impact</dt><dd>{{ weapon.thrown }}</dd></div>
              <div v-if="weapon.blast != null"><dt>Base blast damage</dt><dd>{{ weapon.blast }} <small>At blast origin</small></dd></div>
              <div v-if="weapon.effects?.length"><dt>Effect</dt><dd>{{ weapon.effects.join(', ') }}</dd></div>
              <div v-if="weapon.melee == null && weapon.thrown == null && !weapon.ranged && weapon.blast == null && !weapon.effects?.length">
                <dt>Damage unavailable</dt>
              </div>
            </dl>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { armorLocations, armorTypes, loadoutArmor, loadoutWeapons } from './loadout-stats.js';
import { formatPurchaseCost, sourceLabels } from './loadout-sources.js';

const props = defineProps({
  draft: { type: Object, required: true },
  slots: { type: Array, required: true },
  catalog: { type: Map, required: true },
  sourcePlan: { type: Object, required: true },
});
const legend = ['spawn', 'craft', 'atm', 'qm', 'map', 'unavailable'];
const costs = computed(() => props.sourcePlan.costs);
const armor = computed(() => loadoutArmor(props.draft, props.catalog, props.sourcePlan.byItem));
const weapons = computed(() => loadoutWeapons(props.draft, props.slots, props.catalog, props.sourcePlan.byItem));
</script>

<style scoped>
.loadout-stats { margin-bottom:var(--space-4); padding:var(--space-4); border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
h2,h3,p { margin:0 0 var(--space-2); }
h2 { font-size:1.125rem; line-height:1.3; }
h3 { font-size:.9375rem; line-height:1.3; }
p,small { color:var(--color-text-soft); font-size:.8125rem; }
.loadout-stats-grid { display:grid; align-items:start; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:var(--space-4); }
.loadout-purchases { padding-block:var(--space-2) var(--space-3); margin-bottom:var(--space-3); border-bottom:1px solid var(--color-border-subtle); }
.loadout-purchases dl { column-gap:var(--space-4); }
.loadout-purchases dd { font-size:1rem; font-weight:650; }
.loadout-purchase-total { color:var(--color-text-primary); }
.loadout-source-status,.loadout-source-legend { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-3); margin:var(--space-2) 0 0; }
.loadout-source-legend { padding:0; list-style:none; font-size:.8125rem; }
.loadout-source-legend li::before { display:inline-block; width:.5em; height:.5em; margin-inline-end:var(--space-1); border-radius:var(--radius-circle); background:currentColor; content:''; vertical-align:middle; }
.loadout-armor { width:100%; border-collapse:collapse; font-size:.8125rem; font-variant-numeric:tabular-nums; }
.loadout-armor td,.loadout-armor th { padding:var(--space-1); text-align:right; border-bottom:1px solid var(--color-border-subtle); }
.loadout-armor th:first-child { text-align:left; }
.loadout-weapon-list { list-style:none; padding:0; margin:0; }
.loadout-weapon-list li { padding:var(--space-2) 0; border-bottom:1px solid var(--color-border-subtle); }
.loadout-weapon-heading { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-2); align-items:baseline; overflow-wrap:anywhere; }
.loadout-weapon-heading a { color:var(--loadout-source-color, var(--color-positive-outline)); text-underline-offset:.16em; }
dl { display:flex; flex-wrap:wrap; gap:var(--space-2) var(--space-3); margin:var(--space-1) 0 0; font-size:.8125rem; }
dt { color:var(--color-text-soft); }
dd { margin:0; font-variant-numeric:tabular-nums; }
@media (max-width:760px) { .loadout-stats-grid { grid-template-columns:minmax(0,1fr); } }
</style>
