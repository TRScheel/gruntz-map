<template>
  <main class="purchase-planner">
    <header class="planner-header">
      <h1>ATM / QM</h1>
      <p>Plan in-game purchases, split deliveries, and put the orders in sequence.</p>
    </header>
    <p v-if="loadError" role="alert">{{ loadError }} <button type="button" @click="loadCatalog">Retry</button></p>
    <p v-else-if="!catalog" role="status">Loading purchase catalogs…</p>
    <template v-else>
      <section class="planner-settings" aria-label="Purchase plan settings">
        <q-input v-model="name" dark dense outlined label="Plan name" placeholder="Purchase plan" maxlength="120" />
        <label>Buying class
          <select v-model="role" aria-label="Buying class">
            <option value="">Choose your class</option>
            <option value="standard">Standard pricing</option>
            <option v-for="entry in catalog.roles" :key="entry.id" :value="entry.id">
              {{ entry.name }}{{ entry.pricePercent < 100 ? ` (ATM · ${100 - entry.pricePercent}% off)` : '' }}
            </option>
          </select>
        </label>
        <label>Map
          <select v-model="map" aria-label="Map">
            <option value="">Any map</option>
            <option v-for="entry in catalog.maps" :key="entry.id" :value="entry.id">{{ entry.name }}</option>
          </select>
        </label>
        <div class="planner-actions">
          <q-btn outline no-caps icon="folder_open" label="Load / Save" @click="libraryOpen = true" />
          <q-btn outline no-caps icon="link" label="Share link" :disable="!nonEmptyOrders.length" @click="sharePlan(currentPlan)" />
          <q-btn outline no-caps icon="image" label="Export PNG" :disable="!nonEmptyOrders.length" @click="exportImage" />
        </div>
      </section>

      <div class="planner-layout">
        <section class="purchase-catalog" aria-label="Shop catalog">
          <div class="vendor-tabs" aria-label="Purchase source">
            <button v-for="(label, id) in purchaseNames" :key="id" type="button" :aria-pressed="vendor === id" @click="selectVendor(id)">
              {{ id === 'qm' ? 'QM Field Supply' : label }}
            </button>
          </div>
          <p class="planner-note" v-if="vendor === 'atm'">
            {{ money(catalog.atmRules.fee * 100) }} delivery per order · {{ catalog.atmRules.slots }} case slots · up to {{ atmMaxLines }} different items
            <span v-if="map && !catalog.atmMaps.includes(map)">The selected map has no mapped ATM.</span>
          </p>
          <p class="planner-note" v-else>
            {{ qmRules.crates }} crates per order · {{ qmRules.cooldown }}s cooldown per console
            <span v-if="map && catalog.qmRules[map]"> · {{ qmRules.sharedFunds ? 'Shared team funds' : 'Personal funds' }}</span>
          </p>
          <div class="catalog-controls">
            <q-input v-model="query" outlined dense dark clearable label="Search catalog" />
            <label>Category
              <select v-model="category" aria-label="Category">
                <option value="">All categories</option>
                <option v-for="entry in categories" :key="entry" :value="entry">{{ categoryName(entry) }}</option>
              </select>
            </label>
          </div>
          <p v-if="!matches.length" role="status">No catalog entries match.</p>
          <ul v-else class="purchase-products">
            <li v-for="entry in matches" :key="entry.id">
              <div class="product-description">
                <a v-if="entry.slug" :href="`/item/${entry.slug}`">{{ entry.name }}</a>
                <strong v-else>{{ entry.name }}</strong>
                <small v-if="entry.pack > 1">×{{ entry.pack }} per purchase</small>
                <small v-if="entry.drop">Separate airdrop</small>
                <details v-if="entry.contents.length">
                  <summary>See what’s included</summary>
                  <ul><li v-for="(item, index) in entry.contents" :key="index">{{ item.count }} × {{ item.name }}</li></ul>
                </details>
              </div>
              <div class="product-buy">
                <span>{{ money(purchasePrice(entry, vendor, pricePercent)) }}</span>
                <q-btn flat dense no-caps icon="add" label="Add" :aria-label="`Add ${entry.name}`" @click="addItem(entry.id)" />
              </div>
            </li>
          </ul>
        </section>

        <section class="purchase-sequence" aria-label="Order sequence">
          <header class="sequence-header">
            <div>
              <h2>Order sequence</h2>
              <p aria-live="polite">{{ money(grandTotal) }} total across {{ nonEmptyOrders.length }} {{ nonEmptyOrders.length === 1 ? 'order' : 'orders' }}</p>
            </div>
            <q-btn outline dense no-caps icon="add" :label="`New ${purchaseNames[vendor]} order`" :disable="orders.length >= maxOrders" @click="newOrder(vendor)" />
          </header>
          <p v-if="!role" class="planner-note">Choose your class to check for an ATM discount. QM charges the listed prices.</p>
          <p v-if="!orders.length" class="planner-note">Add an item to start the first order.</p>
          <ol v-else class="order-list">
            <li v-for="(order, index) in orders" :key="order.id" class="purchase-order" :class="{ 'active-order': activeOrder === index }">
              <div class="order-header">
                <button type="button" class="order-select" :aria-pressed="activeOrder === index" @click="selectOrder(index)">
                  Order {{ index + 1 }} · {{ purchaseNames[order.vendor] }}
                </button>
                <strong>{{ money(orderQuotes[index].total) }}</strong>
                <div class="order-controls">
                  <q-btn flat dense round icon="arrow_upward" :aria-label="`Move order ${index + 1} earlier`" :disable="index === 0" @click="moveOrder(index, -1)" />
                  <q-btn flat dense round icon="arrow_downward" :aria-label="`Move order ${index + 1} later`" :disable="index === orders.length - 1" @click="moveOrder(index, 1)" />
                  <q-btn flat dense round icon="close" :aria-label="`Remove order ${index + 1}`" @click="removeOrder(index)" />
                </div>
              </div>
              <p v-if="!order.lines.length" class="planner-note">This order is empty.</p>
              <ul v-else class="order-lines">
                <li v-for="line in orderQuotes[index].lines" :key="line.id">
                  <span>{{ line.entry?.name || line.id }} <small v-if="line.entry?.pack > 1">×{{ line.entry.pack }}</small></span>
                  <div class="line-quantity" :aria-label="`Quantity for ${line.entry?.name || line.id}`">
                    <q-btn flat dense round icon="remove" :aria-label="`Remove one ${line.entry?.name || line.id} from order ${index + 1}`" @click="removeOne(index, line.id)" />
                    <span>{{ line.quantity }}</span>
                    <q-btn flat dense round icon="add" :disable="!line.entry" :aria-label="`Add one ${line.entry?.name || line.id} to order ${index + 1}`" @click="addItem(line.id, index)" />
                  </div>
                  <span v-if="line.total != null" class="line-total">{{ money(line.total) }}</span>
                </li>
              </ul>
              <p v-if="order.lines.length" class="order-note">{{ orderNote(order, orderQuotes[index]) }}</p>
              <p v-if="orderQuotes[index].issue" role="alert" class="planner-error">{{ orderQuotes[index].issue }}</p>
            </li>
          </ol>
          <p v-if="hasMissingItems" class="planner-note">The total excludes entries missing from the current catalog.</p>
        </section>
      </div>
      <LoadoutLibrary v-model="libraryOpen" purchase-plans :current="currentPlan" @load="loadSavedPlan" @saved="name = $event" @share="sharePlan" />
      <q-dialog v-model="shareOpen">
        <q-card dark class="purchase-share">
          <q-card-section>
            <h2>Share purchase plan</h2>
            <q-input :model-value="shareUrl" readonly dense dark outlined label="Purchase plan link" @focus="$event.target.select()" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn v-close-popup flat no-caps label="Close" />
            <q-btn unelevated no-caps color="positive" icon="content_copy" label="Copy link" @click="copyLink" />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </template>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useQuasar } from 'quasar';
import LoadoutLibrary from './LoadoutLibrary.vue';
import { formatPurchaseCost } from './loadout-sources.js';
import { documentFileName, downloadDocumentFile } from './shared-document.js';
import { drawPurchaseImage } from './purchase-image.js';
import {
  addPurchaseLine, atmMaxLines, makePurchaseLink, maxOrders, purchaseDraftKey, purchaseNames, purchasePrice,
  quotePurchase, readPurchaseLink, validatePurchasePlan,
} from './purchase-orders.js';

const $q = useQuasar();
const catalog = shallowRef(null);
const loadError = ref('');
const name = ref('');
const role = ref('');
const map = ref('');
const orders = ref([]);
const activeOrder = ref(-1);
const vendor = ref('atm');
const category = ref('');
const query = ref('');
const libraryOpen = ref(false);
const shareOpen = ref(false);
const shareUrl = ref('');
const sharedPreview = ref(false);
let nextOrderId = 0;

const money = (cents) => formatPurchaseCost(cents / 100);
const categoryName = (label) => label[0] + label.slice(1).toLowerCase();
const byId = computed(() => Object.fromEntries(Object.entries(catalog.value.entries)
  .map(([kind, entries]) => [kind, new Map(entries.map((entry) => [entry.id, entry]))])));
const buyingRole = computed(() => catalog.value?.roles.find(({ id }) => id === role.value));
const pricePercent = computed(() => buyingRole.value?.pricePercent ?? 100);
const qmRules = computed(() => catalog.value.qmRules[map.value] || Object.values(catalog.value.qmRules)[0]);
const categories = computed(() => [...new Set(catalog.value.entries[vendor.value].map(({ category }) => category))]);
const matches = computed(() => {
  const terms = (query.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return catalog.value.entries[vendor.value].filter((entry) => {
    if (category.value && entry.category !== category.value) return false;
    if (!terms.length) return true;
    const text = [entry.name, entry.category, ...entry.contents.map(({ name }) => name)].join(' ').toLowerCase();
    return terms.every((term) => text.includes(term));
  });
});

const currentPlan = computed(() => ({
  kind: 'gruntzmapper-purchase-plan', version: 1, name: name.value.trim() || 'Purchase plan',
  role: role.value, map: map.value,
  orders: orders.value.map(({ vendor, lines }) => ({ vendor, lines })),
}));
const orderQuotes = computed(() => orders.value.map(quote));
const nonEmptyOrders = computed(() => orders.value.filter(({ lines }) => lines.length));
const grandTotal = computed(() => orderQuotes.value.reduce((total, order) => total + order.total, 0));
const hasMissingItems = computed(() => orderQuotes.value.some(({ lines }) => lines.some(({ entry }) => !entry)));

function quote(order) {
  return quotePurchase(order, byId.value[order.vendor], catalog.value.atmRules, qmRules.value, pricePercent.value);
}

function orderNote(order, result) {
  if (order.vendor === 'qm') return `${result.capacityUsed} of ${result.capacity} crates`;
  const capacity = result.separate ? 'Separate airdrop' : `${result.capacityUsed} of ${result.capacity} case slots`;
  return [capacity, `Merchandise ${money(result.subtotal)}`, result.discount > 0 ? `Saved ${money(result.discount)}` : '',
    `Delivery ${money(result.fee)}`].filter(Boolean).join(' · ');
}

function notify(message, color = 'negative') {
  $q.notify({ message, color, position: 'bottom' });
}

function selectOrder(index) {
  activeOrder.value = index;
  if (orders.value[index] && vendor.value !== orders.value[index].vendor) {
    vendor.value = orders.value[index].vendor;
    category.value = '';
  }
}

function selectVendor(kind) {
  if (kind === vendor.value) return;
  vendor.value = kind;
  category.value = '';
  activeOrder.value = orders.value.findLastIndex((order) => order.vendor === kind);
}

function newOrder(kind, before = orders.value.length) {
  if (orders.value.length >= maxOrders) {
    notify(`A plan can hold up to ${maxOrders} orders.`);
    return -1;
  }
  orders.value.splice(before, 0, { id: ++nextOrderId, vendor: kind, lines: [] });
  selectOrder(before);
  return before;
}

function addItem(id, index = activeOrder.value) {
  const kind = orders.value[index]?.vendor || vendor.value;
  if (!byId.value[kind].has(id)) return;
  if (index < 0) index = newOrder(kind);
  if (index < 0) return;
  const updated = addPurchaseLine(orders.value[index], id);
  if (updated && !quote(updated).issue) {
    orders.value[index] = updated;
    selectOrder(index);
    return;
  }
  const separate = addPurchaseLine({ vendor: kind, lines: [] }, id);
  const { issue } = quote(separate);
  if (issue) { notify(issue); return; }
  const next = newOrder(kind, index + 1);
  if (next < 0) return;
  orders.value[next].lines = separate.lines;
  notify(`Added to order ${next + 1} to keep the deliveries within their limits.`, 'positive');
}

function removeOne(index, id) {
  const order = orders.value[index];
  order.lines = order.lines.flatMap((line) => {
    if (line.id !== id) return [line];
    return line.quantity > 1 ? [{ ...line, quantity: line.quantity - 1 }] : [];
  });
}

function moveOrder(index, delta) {
  const destination = index + delta;
  if (!orders.value[destination]) return;
  const [order] = orders.value.splice(index, 1);
  orders.value.splice(destination, 0, order);
  selectOrder(destination);
}

function removeOrder(index) {
  const selected = orders.value[activeOrder.value]?.id;
  const [removed] = orders.value.splice(index, 1);
  selectOrder(removed.id === selected ? Math.min(index, orders.value.length - 1)
    : orders.value.findIndex(({ id }) => id === selected));
}

function applyPlan(plan) {
  name.value = plan.name;
  role.value = plan.role;
  map.value = plan.map;
  orders.value = plan.orders.map((order) => ({ ...order, id: ++nextOrderId }));
  selectOrder(orders.value.length ? 0 : -1);
}

function loadSavedPlan(plan) {
  sharedPreview.value = false;
  const url = new URL(location.href);
  url.hash = '';
  history.replaceState(history.state, '', url);
  applyPlan(plan);
}

async function loadSharedPlan() {
  try {
    const plan = await readPurchaseLink(location.href);
    sharedPreview.value = Boolean(plan);
    if (plan) applyPlan(plan);
  } catch (error) {
    notify(error.message);
  }
}

async function sharePlan(plan) {
  try {
    shareUrl.value = await makePurchaseLink(plan);
    shareOpen.value = true;
  } catch (error) { notify(error.message); }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    notify('Purchase plan link copied.', 'positive');
  } catch {
    notify('Select and copy the link in the share field.');
  }
}

async function exportImage() {
  try {
    if (document.fonts) await document.fonts.ready;
    const canvas = document.createElement('canvas');
    drawPurchaseImage(canvas, {
      title: currentPlan.value.name,
      context: [buyingRole.value?.name || 'Standard pricing', catalog.value.maps.find(({ id }) => id === map.value)?.name || 'Any map',
        hasMissingItems.value ? 'Total excludes missing entries' : 'Gruntz Mapper'].join(' · '),
      total: grandTotal.value,
      format: money,
      orders: orders.value.flatMap((order, index) => order.lines.length ? [{
        ...orderQuotes.value[index], label: `Order ${index + 1} · ${purchaseNames[order.vendor]}`,
        note: orderQuotes.value[index].issue || orderNote(order, orderQuotes.value[index]),
      }] : []),
    });
    canvas.toBlob((blob) => {
      if (blob) downloadDocumentFile(blob, `${documentFileName(currentPlan.value.name, 'purchase-plan')}.png`);
      else notify('The PNG could not be downloaded.');
    });
  } catch { notify('The PNG could not be created.'); }
}

watch(currentPlan, (plan) => {
  if (!catalog.value || sharedPreview.value) return;
  try { localStorage.setItem(purchaseDraftKey, JSON.stringify(plan)); } catch { /* The planner still runs without local storage. */ }
}, { deep: true });

async function loadCatalog() {
  loadError.value = '';
  try {
    const response = await fetch('/api/purchases.json');
    if (!response.ok) throw new Error();
    catalog.value = await response.json();
  } catch {
    loadError.value = 'Unable to load the purchase catalogs.';
  }
}

onMounted(async () => {
  document.title = 'ATM / QM | Gruntz Mapper';
  try {
    const saved = JSON.parse(localStorage.getItem(purchaseDraftKey));
    if (saved) applyPlan(validatePurchasePlan(saved));
  } catch { /* Start with a blank plan if old browser data cannot be read. */ }
  await loadSharedPlan();
  window.addEventListener('hashchange', loadSharedPlan);
  await loadCatalog();
});
onBeforeUnmount(() => window.removeEventListener('hashchange', loadSharedPlan));
</script>

<style scoped>
.purchase-planner { max-width: 1200px; margin: 0 auto; }
.planner-header { margin-bottom: 22px; }
.planner-header h1 { margin: 0 0 8px; font-size: clamp(36px, 5vw, 54px); font-weight: 800; line-height: 1.08; letter-spacing: -.04em; }
.planner-header p, .sequence-header p { margin: 0; color: var(--color-text-soft); }
.planner-settings, .purchase-catalog, .purchase-sequence {
  min-width: 0;
  padding: clamp(12px, 2vw, 22px);
  background: var(--color-surface-panel);
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-panel);
}
.planner-settings {
  display: grid;
  grid-template-columns: minmax(140px, 1.1fr) minmax(170px, 1fr) minmax(126px, .75fr) auto;
  gap: 12px;
  align-items: end;
  margin-bottom: 16px;
}
.planner-settings label, .catalog-controls label { display: grid; gap: 4px; min-width: 0; font-size: .83rem; }
.purchase-planner select {
  width: 100%;
  min-width: 0;
  height: 40px;
  padding: 0 8px;
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-control);
  background: var(--color-surface-control);
  color: inherit;
}
.purchase-planner :is(select, button, summary):focus-visible { outline: 2px solid var(--color-positive-outline); outline-offset: 2px; }
.planner-actions, .vendor-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.planner-actions .q-btn { min-height: 40px; }
.planner-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr); gap: 16px; align-items: start; }
.vendor-tabs button, .order-select {
  padding: 6px 11px;
  background: var(--color-surface-control);
  color: inherit;
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-control);
  cursor: pointer;
}
.vendor-tabs button[aria-pressed="true"], .order-select[aria-pressed="true"] {
  color: var(--color-positive-outline);
  background: #253c2c;
  border-color: var(--color-positive-outline);
}
.planner-note, .order-note, .planner-error { margin: 10px 0; font-size: .86rem; color: var(--color-text-soft); }
.planner-note span { display: inline-block; }
.planner-error { color: #ffb3ab; }
.catalog-controls { display: grid; grid-template-columns: minmax(0, 1fr) minmax(105px, .65fr); gap: 10px; align-items: end; margin: 18px 0 8px; }
.purchase-products, .order-list, .order-lines { list-style: none; padding: 0; margin: 0; }
.purchase-products { max-height: min(65vh, 680px); overflow-y: auto; scrollbar-color: var(--color-border-control) var(--color-surface-panel); padding-right: 8px; }
.purchase-products > li, .order-lines li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: start;
  padding: 9px 0;
  border-top: 1px solid var(--color-border-divider);
  overflow-wrap: anywhere;
}
.product-description small { display: block; }
.product-description small, .order-lines small { color: var(--color-text-soft); }
.product-description details { margin-top: 3px; font-size: .82rem; color: var(--color-text-soft); }
.product-description summary { cursor: pointer; }
.product-description ul { padding-left: 20px; }
.product-buy, .order-controls, .line-quantity { display: flex; align-items: center; gap: 5px; }
.product-buy span, .line-total, .order-header strong { font-variant-numeric: tabular-nums; white-space: nowrap; }
.product-buy .q-btn { color: var(--color-positive-outline); }
.sequence-header { display: flex; justify-content: space-between; flex-wrap: wrap; align-items: start; gap: 8px; margin-bottom: 14px; }
.sequence-header h2, .purchase-share h2 { margin: 0 0 5px; font-size: 1.3rem; font-weight: 650; line-height: 1.25; }
.order-list { display: grid; gap: 10px; }
.purchase-order { min-width: 0; border: 1px solid var(--color-border-control); border-radius: var(--radius-card); padding: 10px; background: var(--color-surface-card); }
.purchase-order.active-order { border-color: var(--color-positive-selected); }
.order-header { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin-bottom: 6px; }
.order-header strong { margin-left: auto; }
.order-lines li { grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; padding: 4px 0; }
.order-lines li > span:first-child { grid-column: 1; }
.line-quantity { gap: 2px; }
.order-note { margin-bottom: 0; }
.purchase-share { width: min(590px, 90vw); }
.purchase-share h2 { margin-bottom: 14px; }
@media (max-width: 1100px) {
  .planner-settings { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .planner-actions { grid-column: 1 / -1; }
}
@media (max-width: 760px) {
  .planner-layout { grid-template-columns: minmax(0, 1fr); }
  .purchase-products { max-height: 330px; }
}
@media (max-width: 440px) {
  .planner-settings { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .planner-settings > .q-field { grid-column: 1 / -1; }
  .order-lines li { gap: 4px; }
  .product-buy { gap: 1px; }
}
</style>
