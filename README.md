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
- Terrain and object sprites read from the local game's atlas, with the base terrain shown beneath upper-floor placements
- Search for cash, items, or an object definition and export the current canvas as PNG
- Named map locations from `Defs/Spawns.*.xml`, with coordinate readout and focus controls

The map uses native GMAP terrain and the sprite atlas from the local game install. Maps that encode one base terrain grid use it beneath upper-floor placements; each selected floor still draws its own placements and waterways.
