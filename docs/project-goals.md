# Project Goals

## Purpose

Gruntz Mapper is a local tool for exploring map data from an existing Ahwoo Gruntz installation. It should make the maps and their contents easier to inspect while leaving the original game files in place.

## Goals

- Show the game's map terrain and placed objects using the native map and placement data.
- Let users switch maps and floors, and control which placement categories are visible.
- Help users find cash, items, object definitions, and named map locations through search and focus controls.
- Make map coordinates and floor information easy to inspect.
- Support saving the current map view as a PNG.
- Keep the viewer local and read game data from the user's installation rather than copying it into this repository.

## Product Principles

- Prefer the game's data as the source of truth for map dimensions, terrain, placements, and named locations.
- Keep the map readable and responsive when exploring large maps or multiple floors.
- Make it clear when a view is an interpretation of native data. For example, terrain currently uses readable colors and does not reproduce the original atlas tile artwork.
- Keep local setup straightforward, with `AHWOO_GAME_DIR` available for installations outside the default path.

## Current Scope

The viewer currently supports four maps, floor selection including an all-floors view, terrain and placement layers, search, named locations, coordinate inspection, and PNG export. These describe the current product baseline; future work should preserve these capabilities unless the project direction changes.

## Outside the Current Scope

- Replacing or modifying the game installation or its assets.
- Reproducing the original atlas artwork; the current renderer uses terrain colors.
- Treating the local development API as a public hosted service.
