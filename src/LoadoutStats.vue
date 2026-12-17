<template>
  <section class="loadout-stats" aria-labelledby="loadout-stats-title">
    <h2 id="loadout-stats-title">Loadout stats</h2>
    <div class="loadout-summary-row">
    <div class="loadout-purchases" aria-label="Purchase costs">
      <dl>
        <div><dt>Total</dt><dd class="loadout-purchase-total">{{ formatPurchaseCost(costs.atm + costs.qm) }}</dd></div>
        <div><dt>ATM</dt><dd>{{ formatPurchaseCost(costs.atm) }}</dd></div>
        <div><dt>QM</dt><dd>{{ formatPurchaseCost(costs.qm) }}</dd></div>
      </dl>
      <p v-if="costs.pending || costs.unavailable" class="loadout-source-status">
        <span v-if="costs.pending">{{ costs.pending }} {{ costs.pending === 1 ? 'item needs' : 'items need' }} a source</span>
        <span v-if="costs.unavailable" data-source="unavailable">{{ costs.unavailable }} unsourceable</span>
      </p>
      <ul class="loadout-source-legend" aria-label="Item source colors">
        <li v-for="kind in legend" :key="kind" :data-source="kind">{{ sourceLabels[kind] }}</li>
      </ul>
    </div>
    <section class="loadout-movement" :title="movement.entries.map(({ name, penalty, wieldOffset }) =>
      [name, penalty ? signedTicks(penalty) : '', wieldOffset ? `${signedTicks(wieldOffset)} wield offset` : ''].filter(Boolean).join(' ')).join(' · ')">
      <h3>Movement Penalty</h3>
      <strong>{{ movement.penalty > 0 ? '+' : '' }}{{ movement.penalty }}</strong>
    </section>
    </div>
    <div class="loadout-stats-grid">
      <section>
        <h3>Armor</h3>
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
        <h3>Weapons</h3>
        <div class="loadout-weapon-content">
          <p v-if="!visibleWeapons.length">Add a weapon to your loadout to see its stats.</p>
          <table v-else class="loadout-weapon-list">
            <thead><tr>
              <th scope="col">Weapon</th>
              <th scope="col" title="Melee force">Melee</th>
              <th scope="col" title="Time per melee attack" aria-label="Time per melee attack">Δt</th>
              <th scope="col">Ranged</th>
              <th scope="col" title="Time per ranged attack" aria-label="Time per ranged attack">Δt</th>
              <th scope="col" title="Throw impact">Throw</th>
              <th scope="col">Blast</th>
              <th scope="col" title="Move penalty while wielding">Wield</th>
            </tr></thead>
            <tbody>
              <tr v-for="(weapon, index) in visibleWeapons" :key="`${index}-${weapon.slug}`">
                <th scope="row" class="loadout-weapon-heading">
                  <a :href="`/item/${weapon.slug}`" :data-source="weapon.source">{{ weapon.name }}</a>
                  <span v-if="weapon.count > 1"> ×{{ weapon.count }}</span>
                  <small v-if="weapon.effects?.length">{{ weapon.effects.join(', ') }}</small>
                  <q-btn flat dense no-caps size="sm" class="loadout-weapon-hide" label="Hide" :aria-label="`Hide ${weapon.name} from weapon summary`" @click="$emit('toggle-weapon', weapon)" />
                </th>
                <td data-label="Melee" :class="{ 'weapon-empty': weapon.melee == null }">
                  {{ formatDamage(weapon.melee, weapon.meleeDps) }}
                </td>
                <td data-label="Swing time" :class="{ 'weapon-empty': !weapon.swingTime }">{{ weapon.swingTime ?? '—' }}</td>
                <td data-label="Ranged" :class="{ 'weapon-empty': !weapon.ranged }">
                  {{ weapon.ranged?.flameRange ?? formatDamage(weapon.ranged?.value, weapon.ranged?.dps) }}
                  <small v-if="weapon.ranged" :title="weapon.ranged.basis">{{ weapon.ranged.basis.split(' · ')[0] }}</small>
                  <small v-if="weapon.ranged?.penetration">{{ weapon.ranged.penetration }} pen</small>
                </td>
                <td data-label="Shot time" :class="{ 'weapon-empty': !weapon.ranged?.shotTime }">{{ weapon.ranged?.shotTime ?? '—' }}</td>
                <td data-label="Throw" :class="{ 'weapon-empty': weapon.thrown == null }">{{ weapon.thrown ?? '—' }}</td>
                <td data-label="Blast" :class="{ 'weapon-empty': weapon.blast == null }">{{ weapon.blast ?? '—' }}</td>
                <td data-label="Wield" :class="{ 'weapon-empty': weapon.wieldPenalty == null }">
                  {{ weapon.wieldPenalty == null ? '—' : signedTicks(weapon.wieldPenalty) }}
                  <small v-if="weapon.wieldModifier">Modifier</small>
                </td>
              </tr>
            </tbody>
          </table>
          <div v-if="hiddenWeapons.length" class="loadout-hidden-weapons">
            <strong>Hidden from summary</strong>
            <q-btn v-for="(weapon, index) in hiddenWeapons" :key="`${index}-${weapon.slug}`" flat dense no-caps size="sm"
              :label="`${weapon.name}${weapon.count > 1 ? ` ×${weapon.count}` : ''} · Show`"
              :aria-label="`Show ${weapon.name} in weapon summary`" @click="$emit('toggle-weapon', weapon)" />
          </div>
        </div>
      </section>
    </div>
    <p class="loadout-stats-notes">
      <span>Armor uses the highest listed protection per location.</span>
      <span>{{ damageRateNote }} {{ attackTimeNote }}</span>
      <span>{{ damageLimitNote }}</span>
      <span>Blast damage is measured at the origin.</span>
      <span>Movement Penalty is the gear penalty in ticks.</span>
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { armorLocations, armorTypes, loadoutArmor, loadoutMovement, loadoutWeapons, signedTicks } from './loadout-stats.js';
import { formatPurchaseCost, sourceLabels } from './loadout-sources.js';
import { attackTimeNote, damageLimitNote, damageRateNote, formatDamage } from './weapon-damage.js';

const props = defineProps({
  draft: { type: Object, required: true },
  slots: { type: Array, required: true },
  catalog: { type: Map, required: true },
  sourcePlan: { type: Object, required: true },
});
defineEmits(['toggle-weapon']);
const legend = ['spawn', 'craft', 'atm', 'qm', 'map', 'unavailable'];
const costs = computed(() => props.sourcePlan.costs);
const armor = computed(() => loadoutArmor(props.draft, props.catalog, props.sourcePlan.byItem));
const weapons = computed(() => loadoutWeapons(props.draft, props.slots, props.catalog, props.sourcePlan.byItem));
const visibleWeapons = computed(() => weapons.value.filter(({ hidden }) => !hidden));
const hiddenWeapons = computed(() => weapons.value.filter(({ hidden }) => hidden));
const movement = computed(() => loadoutMovement(props.draft, props.slots, props.catalog, props.sourcePlan.byItem));
</script>

<style scoped>
.loadout-stats { margin-bottom:var(--space-4); padding:var(--space-4); border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
h2,h3,p { margin:0 0 var(--space-2); }
h2 { font-size:1.125rem; line-height:1.3; }
h3 { font-size:.9375rem; line-height:1.3; }
p,small { color:var(--color-text-soft); font-size:.8125rem; }
.loadout-stats-grid { display:grid; align-items:start; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:var(--space-4); }
.loadout-summary-row { display:grid; grid-template-columns:minmax(0,4fr) minmax(8rem,1fr); gap:var(--space-4); padding-block:var(--space-2) var(--space-3); margin-bottom:var(--space-3); border-bottom:1px solid var(--color-border-subtle); }
.loadout-purchases dl { column-gap:var(--space-4); }
.loadout-purchases dd { font-size:1rem; font-weight:650; }
.loadout-purchase-total { color:var(--color-text-primary); }
.loadout-source-status,.loadout-source-legend { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-3); margin:var(--space-2) 0 0; }
.loadout-source-legend { padding:0; list-style:none; font-size:.8125rem; }
.loadout-source-legend li::before { display:inline-block; width:.5em; height:.5em; margin-inline-end:var(--space-1); border-radius:var(--radius-circle); background:currentColor; content:''; vertical-align:middle; }
.loadout-armor { width:100%; border-collapse:collapse; font-size:.8125rem; font-variant-numeric:tabular-nums; }
.loadout-armor td,.loadout-armor th { padding:var(--space-1); text-align:right; border-bottom:1px solid var(--color-border-subtle); }
.loadout-armor th:first-child { text-align:left; }
.loadout-weapon-list { width:100%; border-collapse:collapse; font-size:.8125rem; font-variant-numeric:tabular-nums; }
.loadout-weapon-list th,.loadout-weapon-list td { padding:var(--space-2) var(--space-1); text-align:right; vertical-align:top; border-bottom:1px solid var(--color-border-subtle); }
.loadout-weapon-list th:first-child { text-align:left; }
.loadout-stats-grid thead th { padding:var(--space-2) var(--space-1); }
.loadout-weapon-list small { display:block; font-weight:400; }
.loadout-weapon-heading { overflow-wrap:anywhere; }
.loadout-weapon-heading a { color:var(--loadout-source-color, var(--color-positive-outline)); text-underline-offset:.16em; }
.loadout-weapon-hide { margin-left:var(--space-2); color:var(--color-text-soft); border:1px solid var(--color-border-subtle); }
.loadout-hidden-weapons { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-1) var(--space-2); margin-top:var(--space-3); padding-top:var(--space-2); border-top:1px solid var(--color-border-subtle); color:var(--color-text-soft); font-size:.8125rem; }
.loadout-hidden-weapons .q-btn { color:var(--color-positive-outline); border:1px solid var(--color-border-subtle); }
.loadout-stats-notes { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-3); margin:var(--space-3) 0 0; font-size:.75rem; }
dl { display:flex; flex-wrap:wrap; gap:var(--space-2) var(--space-3); margin:var(--space-1) 0 0; font-size:.8125rem; }
dt { color:var(--color-text-soft); }
dd { margin:0; font-variant-numeric:tabular-nums; }
@media (min-width:761px) {
  .loadout-stats-grid { row-gap:0; }
  .loadout-stats-grid > section { display:grid; grid-template-rows:subgrid; grid-row:span 2; align-self:stretch; align-items:start; }
}
@media (max-width:760px) { .loadout-stats-grid,.loadout-summary-row { grid-template-columns:minmax(0,1fr); } }
@media (max-width:520px) {
  .loadout-weapon-list,.loadout-weapon-list tbody { display:block; }
  .loadout-weapon-list thead { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  .loadout-weapon-list tr { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-3); padding:var(--space-2); border-bottom:1px solid var(--color-border-subtle); }
  .loadout-weapon-list tbody th { flex-basis:100%; }
  .loadout-weapon-list tbody th,.loadout-weapon-list td { padding:0; border:0; text-align:left; }
  .loadout-weapon-list td::before { display:block; color:var(--color-text-soft); content:attr(data-label); }
  .loadout-weapon-list .weapon-empty { display:none; }
}
</style>
