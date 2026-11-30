# Gruntz Mapper

Local Quasar interface for exploring Ahwoo Gruntz map data. It reads map XML, GMAP v3 placement records, and named location definitions from an existing Ahwoo Gruntz install. Game assets are read in place and are not copied into this repository.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The default install path is `~/Games/Ahwoo/Gruntz`. For another location, set `AHWOO_GAME_DIR` before starting the dev server.

## Current renderer

- Map picker for Khe Suong, Charon's Crucible, Hybrisa Prospera, and Sorokyne Strata
- Four floor controls plus an all-floors view
- Native GMAP terrain grid with cached floor/category placement layers and toggles
- Search for cash, items, or an object definition and export the current canvas as PNG
- Named map locations from `Defs/Spawns.*.xml`, with coordinate readout and focus controls

The base map comes from the native GMAP turf grid and uses readable terrain colors. Object placements can be layered on top or searched for pins. The renderer does not yet reproduce the original atlas tile artwork.
