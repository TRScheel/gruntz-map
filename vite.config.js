import { quasar, transformAssetUrls } from '@quasar/vite-plugin';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { getFortificationData, getItemDefinitionBuckets } from './scripts/game-data.mjs';
import { handleDevApi } from './scripts/dev-api.mjs';
import { catalogPageMetadata, pageMetadata, withPageMetadata } from './scripts/page-metadata.mjs';

const quasarVariables = fileURLToPath(new URL('./src/css/quasar.variables.scss', import.meta.url));

function fortificationsPlugin() {
  const id = 'virtual:fortifications';
  return {
    name: 'gruntz-fortifications',
    resolveId: (source) => source === id ? '\0' + id : undefined,
    async load(source) {
      if (source === '\0' + id) return 'export default ' + JSON.stringify(await getFortificationData());
    },
  };
}

function pageMetadataPlugin() {
  let catalogPages;
  return {
    name: 'gruntz-page-metadata',
    async transformIndexHtml(html, { originalUrl, path }) {
      const requestPath = new URL(originalUrl || path, 'http://localhost').pathname.replace(/\/+$/, '') || '/';
      const pathname = requestPath === '/index.html' ? '/' : requestPath;
      if (!pathname.startsWith('/item/')) return withPageMetadata(html, pageMetadata.has(pathname) ? pathname : '/');

      catalogPages ??= getItemDefinitionBuckets().then((buckets) => catalogPageMetadata(buckets, buckets[0].maps));
      const pages = await catalogPages;
      return pages.has(pathname)
        ? withPageMetadata(html, pathname, pages.get(pathname))
        : withPageMetadata(html, '/items');
    },
  };
}

export default defineConfig({
  plugins: [
    {
      name: 'gruntz-dev-api',
      configureServer(server) {
        server.middlewares.use(handleDevApi);
      },
    },
    fortificationsPlugin(),
    pageMetadataPlugin(),
    vue({ template: { transformAssetUrls } }),
    quasar({ sassVariables: quasarVariables }),
  ],
  server: {
    host: process.env.VITE_HOST || '127.0.0.1',
    port: Number(process.env.PORT || 5173),
  },
});
