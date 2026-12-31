# Cloudflare Deployment

The mapper runs as a static site on Cloudflare Workers Static Assets. Vite builds the interface, then `scripts/export-static.mjs` turns the local game installation into static JSON, binary, and PNG files under `dist/api/`. Wrangler deploys `dist/` as static assets; no API server runs in production. The exporter runs only during a build and does not add game data to Git.

## Build the site

Install dependencies and build on a machine with a complete Ahwoo Gruntz installation:

```sh
npm install
npm run build
```

To inspect the generated static site locally, run `npm run preview` and open the URL Vite prints.

Every build checks the raw HTML metadata for all public page routes and generated item pages. Both deploy commands stop if a page is missing metadata or would show a generic homepage preview. Add the route to `src/page-routes.js` and its title and description to `scripts/page-metadata.mjs` when adding a page. Run `npm run check:metadata` to recheck an existing build.

If the game is outside `~/Games/Ahwoo/Gruntz`, set the path for the build:

```sh
AHWOO_GAME_DIR=/path/to/Gruntz npm run build
```

The build output is `dist/`. It includes the app and generated data needed by the public site. Keep `dist/` out of Git; it may contain game-derived map and atlas data.

## Deploy to Cloudflare Workers

Authenticate Wrangler once with `npx wrangler login`, then deploy the completed bundle:

```sh
npm run deploy:cloudflare
```

The first deployment creates a Worker named `gruntzmapper`. Wrangler serves the files from `dist/` and applies `public/_headers` copied into that directory. Cloudflare's remote build environment does not have the local game installation needed by the exporter, so build and deploy from a machine that has the game installed.

The short guide address `npg.gruntzmapper.com` is a separate redirect Worker. Deploy it with `npx wrangler deploy --config wrangler.npg-redirect.jsonc`; Wrangler creates the custom domain and its DNS and certificate setup. It redirects every request on that hostname to `/new-player-guide` on the main site.

## Publish a development preview

Run `npm run deploy:cloudflare:dev` to build the current checkout and publish it to the `gruntzmapper-dev` Worker's `workers.dev` URL. Wrangler prints the preview URL. This deployment uses its own config and has no custom domain routes.

Before promoting changes that affect link previews or routing, run `npm run check:metadata -- https://YOUR-PREVIEW-URL` against the deployed preview. This checks the HTML served for each public page route without running JavaScript.

## Connect `gruntzmapper.com`

The Wrangler config binds `gruntzmapper.com` as a custom domain. The first deployment that includes this route requires an active Cloudflare zone for the domain; Wrangler asks Cloudflare to create the DNS record and certificate. Add `www.gruntzmapper.com` separately in the dashboard if that hostname should also work, and configure a redirect if desired.

## Updating the public map data

When the local game data or mapper changes, rebuild and upload again. The exported API data and HTML entry points are marked `no-store` so browsers do not reuse map JSON, terrain grids, or atlas images from a previous deployment. Fingerprinted app assets keep their normal cache behavior.
