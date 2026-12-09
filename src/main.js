import { createApp } from 'vue';
import { Quasar, Notify } from 'quasar';
import '@quasar/extras/material-icons/material-icons.css';
import 'quasar/src/css/index.sass';
import './css/app.scss';
import { pageRoutes } from './page-routes.js';

let pathname = window.location.pathname.replace(/\/+$/, '') || '/';
const { search, hash } = window.location;
if (pathname === '/' && hash.startsWith('#plan=')) {
  pathname = '/map';
  window.history.replaceState(window.history.state, '', `/map${search}${hash}`);
} else if (pathname === '/icons' || pathname === '/map-icons') {
  pathname = '/';
  window.history.replaceState(window.history.state, '', '/');
}

const route = pageRoutes.get(pathname);
const { default: Page } = await (route?.load ? route.load() : import('./SitePage.vue'));
const props = route?.props ?? { itemSlug: pathname.match(/^\/item\/([^/]+)$/)?.[1] };
createApp(Page, props).use(Quasar, { plugins: { Notify } }).mount('#q-app');
