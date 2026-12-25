# Gruntz Mapper

Local Quasar interface for exploring Ahwoo Gruntz map data. It reads map XML, GMAP v3 placement records, and named location definitions from an existing Ahwoo Gruntz install. Game assets are read in place and are not copied into this repository.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The default install path is `~/Games/Ahwoo/Gruntz`. For another location, set `AHWOO_GAME_DIR` before starting the dev server.

Vite serves the local game-data API on the same port as the website. Set `PORT` to use a different port.

The Map Viewer asks for a map and floor before loading. Copy the address after panning or zooming to share the map, floor, center, and zoom.

## Build and deploy to Cloudflare

The production site is a static bundle. `npm run build` reads the selected local Gruntz installation and exports map metadata, placements, terrain, and atlas images into the ignored `dist/` directory. The original game installation is not copied into the repository. Cloudflare's build environment does not have these local game files, so create the complete bundle locally and deploy it with `npm run deploy:cloudflare` after authenticating Wrangler. See [Cloudflare deployment setup](docs/deployment-cloudflare.md) for the custom domain steps.

The footer shows the game build recorded in the Ahwoo launcher manifest for the default installation. If you build from a different installation, set `AHWOO_GAME_VERSION` to that installation's build number.

## Current renderer

- Map picker for Khe Suong, Charon's Crucible, Hybrisa Prospera, and Sorokyne Strata
- Floor controls using the game's one-based floor numbers
- Native GMAP terrain grid with cached floor/category placement layers and toggles
- Map-view terrain and object sprites from the local game's atlas, with each selected floor rendered independently
- Search for cash, items, or an object definition and export the current canvas as PNG
- Named map locations from `Defs/Spawns.*.xml`, with coordinate readout and focus controls

The viewer renders the native GMAP terrain and local game atlas. Khe Suong cave boundaries follow the map's tile grid, and a floor never substitutes another floor's terrain. Images in `docs/maps/` are comparison references only.

## Project documents

- [Install and run the replay tools on Windows or Linux](packet-log/REPLAY_README.md)
- [Project goals](docs/project-goals.md)
- [Known bugs and issues](docs/known-issues.md)
- [Cloudflare deployment](docs/deployment-cloudflare.md)
