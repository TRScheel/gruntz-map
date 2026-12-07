import { createApp } from 'vue';
import { Quasar, Notify } from 'quasar';
import '@quasar/extras/material-icons/material-icons.css';
import 'quasar/src/css/index.sass';
import './css/app.scss';

let pathname = window.location.pathname.replace(/\/+$/, '') || '/';
const { search, hash } = window.location;
if (pathname === '/' && hash.startsWith('#plan=')) {
  pathname = '/map';
  window.history.replaceState(window.history.state, '', `/map${search}${hash}`);
} else if (pathname === '/icons' || pathname === '/map-icons') {
  pathname = '/';
  window.history.replaceState(window.history.state, '', '/');
}

const isMapper = pathname === '/map';
const isTriage = import.meta.env.DEV && pathname === '/triage';
const isAltHome = import.meta.env.DEV && pathname === '/alt-home';
const { default: Page } = await (isMapper ? import('./App.vue') : isTriage ? import('./MedicalTraining.vue')
  : isAltHome ? import('./AltHome.vue') : import('./SitePage.vue'));
const props = isMapper || isAltHome ? {} : isTriage ? { fullScreen: true } : {
  mapSearchPage: pathname === '/advanced-search',
  itemsPage: pathname === '/items',
  itemSlug: pathname.match(/^\/item\/([^/]+)$/)?.[1],
  comparisonPage: pathname.match(/^\/(equipment|weapons)$/)?.[1],
  loadoutPage: pathname === '/loadout',
  purchasePage: pathname === '/atm-qm',
  chemistryPage: pathname === '/chemistry',
  recipePage: pathname === '/chemistry/recipes',
  medicalPage: pathname === '/medical',
  fortificationsPage: pathname === '/fortifications',
};
createApp(Page, props).use(Quasar, { plugins: { Notify } }).mount('#q-app');
