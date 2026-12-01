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
- Floor controls using the game's one-based floor numbers
- Native GMAP terrain grid with cached floor/category placement layers and toggles
- Map-view terrain and object sprites from the local game's atlas, with each selected floor rendered independently
- Search for cash, items, or an object definition and export the current canvas as PNG
- Named map locations from `Defs/Spawns.*.xml`, with coordinate readout and focus controls

The viewer renders the native GMAP terrain and local game atlas. Khe Suong cave boundaries follow the map's tile grid, and a floor never substitutes another floor's terrain. Images in `docs/maps/` are comparison references only.
