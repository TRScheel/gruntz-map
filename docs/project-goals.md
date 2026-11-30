# Project Goals

## Purpose

Gruntz Mapper is a tool for viewing Ahwoo Gruntz maps outside the game. It should make maps useful for looking up in-game tools and items and for planning routes or strategies by drawing directly on the map. It reads an existing game installation and leaves the original files in place.

## Goals

- Show the game's map terrain and placed objects using the native map and placement data.
- Make maps viewable and explorable without launching the game.
- Let users switch maps and floors, and control which placement categories are visible.
- Let users search the map itself for tools, items, and other placed objects, then quickly locate results.
- Let users draw on maps to plan routes, strategies, and other in-game activities.
- Make map coordinates and floor information easy to inspect.
- Support saving the current map view as a PNG.
- Keep the viewer local and read game data from the user's installation rather than copying it into this repository.

## Product Principles

- Prefer the game's data as the source of truth for map dimensions, terrain, placements, and named locations.
- Keep the map readable and responsive when exploring large maps or multiple floors.
- Make it clear when a view is an interpretation of native data. For example, terrain currently uses readable colors and does not reproduce the original atlas tile artwork.
- Keep local setup straightforward, with `AHWOO_GAME_DIR` available for installations outside the default path.

## Current Scope

The viewer currently supports four maps, floor selection including an all-floors view, terrain and placement layers, search for cash and items, named locations, coordinate inspection, and PNG export. Drawing and planning directly on the map are project goals that are not yet implemented. These notes distinguish the current product baseline from intended future capabilities.

## Outside the Current Scope

- Replacing or modifying the game installation or its assets.
- Reproducing the original atlas artwork; the current renderer uses terrain colors.
- Treating the local development API as a public hosted service.
