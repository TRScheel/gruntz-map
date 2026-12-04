# Project Goals

## Purpose

Gruntz Mapper is a tool for viewing Ahwoo Gruntz maps outside the game. It should make maps useful for looking up in-game tools and items and for planning routes or strategies by drawing directly on the map. It reads an existing game installation and leaves the original files in place.

## Goals

- Show the game's map terrain and placed objects using the native map and placement data.
- Make maps viewable and explorable without launching the game.
- Let users switch maps and floors, and control which placement categories are visible.
- Let users search the map itself for tools, items, and other placed objects, then quickly locate results.
- Let users browse and search game item definitions and filter them by map.
- Let users compare equipment by slot and weapons by type using the game's declared stats.
- Let users draw on maps to plan routes, strategies, and other in-game activities.
- Make map coordinates and floor information easy to inspect.
- Support saving the current map view as a PNG.
- Keep the viewer local and read game data from the user's installation rather than copying it into this repository.

## Product Principles

- Prefer the game's data as the source of truth for map dimensions, terrain, placements, and named locations.
- Keep the map readable and responsive when exploring large maps or multiple floors.
- Render each selected floor from its terrain and placement data. Use flat grid colors for terrain and built-in fixtures.
- Use the in-game images in `docs/maps/` only to compare rendering accuracy.
- Keep local setup straightforward, with `AHWOO_GAME_DIR` available for installations outside the default path.

## Current Scope

The homepage links to the full map viewer at `/map`, the item catalog at `/items`, and the comparison tables at `/equipment` and `/weapons`. The viewer supports four maps, floor selection, terrain and placement layers, search, named locations, coordinate inspection, PNG export, and drawing and saving plans. The item catalog lists game definitions and filters by fixed item placements and fixed container contents.

## Outside the Current Scope

- Replacing or modifying the game installation or its assets.
- Treating the local development API as a public hosted service.
