import { readFile, readdir } from 'node:fs/promises';
import { pageRoutes } from '../src/page-routes.js';
import { homeLinks } from '../src/home-links.js';
import { catalogPageMetadata, pageMetadata } from './page-metadata.mjs';

const dist = new URL('../dist/', import.meta.url);
const origin = process.argv[2];
const productionOrigin = 'https://gruntzmapper.com';
const home = pageMetadata.get('/');
const siteTitle = home.title;
const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function checkPage(html, pathname, entry) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const title = escapeHtml(pathname === '/' ? entry.title : `${entry.title} | ${siteTitle}`);
  const description = escapeHtml(entry.description);
  const canonical = escapeHtml(new URL(entry.canonicalPath || pathname, productionOrigin).href);
  const expected = {
    title: [/<title>([^<]*)<\/title>/gi, title],
    description: [/<meta name="description" content="([^"]*)"/gi, description],
    'og:title': [/<meta property="og:title" content="([^"]*)"/gi, title],
    'og:description': [/<meta property="og:description" content="([^"]*)"/gi, description],
    'og:url': [/<meta property="og:url" content="([^"]*)"/gi, canonical],
    canonical: [/<link rel="canonical" href="([^"]*)"/gi, canonical],
    'twitter:title': [/<meta name="twitter:title" content="([^"]*)"/gi, title],
    'twitter:description': [/<meta name="twitter:description" content="([^"]*)"/gi, description],
  };
  for (const [tag, [pattern, value]] of Object.entries(expected)) {
    const matches = [...head.matchAll(pattern)];
    if (matches.length !== 1 || matches[0][1] !== value) {
      throw new Error(`${pathname}: expected one ${tag} with "${value}" in the HTML head.`);
    }
  }
}

async function readJson(relativePath) {
  return JSON.parse(await readFile(new URL(relativePath, dist), 'utf8'));
}

async function main() {
  const publicPaths = new Set([...pageRoutes.keys(), ...homeLinks.map(({ href }) => new URL(href, productionOrigin).pathname)]);
  for (const pathname of publicPaths) {
    const metadata = pageMetadata.get(pathname);
    if (!metadata?.title?.trim() || !metadata?.description?.trim()
      || (pathname !== '/' && (metadata.title === home.title || metadata.description === home.description))) {
      throw new Error(`${pathname}: add a page-specific title and description in scripts/page-metadata.mjs.`);
    }
  }

  const routes = new Map(pageMetadata);
  if (!origin) {
    const files = await readdir(new URL('api/item-definitions/', dist));
    const buckets = await Promise.all(files.filter((file) => /^\d+\.json$/.test(file))
      .map((file) => readJson(`api/item-definitions/${file}`)));
    if (!buckets.length) throw new Error('The build contains no item definition buckets.');
    const catalog = await readJson('api/items.json');
    for (const [pathname, metadata] of catalogPageMetadata(buckets, catalog.maps)) routes.set(pathname, metadata);
  }

  for (const [pathname, metadata] of routes) {
    let html;
    if (origin) {
      const response = await fetch(new URL(pathname, origin), { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`${pathname}: HTTP ${response.status}`);
      html = await response.text();
    } else {
      html = await readFile(new URL(pathname === '/' ? 'index.html' : `${pathname.slice(1)}.html`, dist), 'utf8');
    }
    checkPage(html, pathname, metadata);
  }
  console.log(`Checked raw HTML metadata for ${routes.size} pages on ${origin || 'the static build'}.`);
}

try {
  await main();
} catch (error) {
  console.error(`Page metadata check failed: ${error.message}`);
  process.exitCode = 1;
}
