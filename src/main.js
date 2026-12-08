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
const isTriage = pathname === '/triage';
const isCockpit = pathname === '/flight-school/cockpit';
const isFlightSimulator = pathname === '/flight-simulator';
const { default: Page } = await (isMapper ? import('./App.vue')
  : isTriage ? import('./MedicalTraining.vue')
  : isCockpit ? import('./FlightCockpitDashboard.vue')
  : isFlightSimulator ? import('./FlightSimulator.vue')
  : import('./SitePage.vue'));
const props = isMapper ? {} : isTriage || isCockpit || isFlightSimulator ? { fullScreen: true } : {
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
  flightSchoolPage: pathname === '/flight-school',
};
createApp(Page, props).use(Quasar, { plugins: { Notify } }).mount('#q-app');
