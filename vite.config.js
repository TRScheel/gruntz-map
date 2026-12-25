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

function replayOnlyPlugin() {
  return {
    name: 'gruntz-replay-only-local-site',
    configureServer(server) {
      if (process.env.GRUNTZ_REPLAY_ONLY !== '1') return;
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(request.url || '/', 'http://localhost').pathname;
        if (pathname === '/' || pathname === '/index.html') {
          response.statusCode = 302;
          response.setHeader('Location', '/replay');
          response.end();
          return;
        }
        const allowed = pathname === '/replay'
          || pathname === '/map'
          || pathname === '/favicon.svg'
          || ['/api/', '/@', '/src/', '/scripts/', '/node_modules/', '/assets/'].some((prefix) => pathname.startsWith(prefix));
        if (allowed) return next();
        response.statusCode = 404;
        response.setHeader('Content-Type', 'text/plain; charset=utf-8');
        response.end('This local site only serves the replay viewer.');
      });
    },
  };
}

export default defineConfig({
  plugins: [
    replayOnlyPlugin(),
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
