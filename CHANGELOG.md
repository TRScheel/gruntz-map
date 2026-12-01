# Changelog

## Unreleased

- Use each available in-game map reference as its own floor background; fall back to native terrain rendering where no reference is available.
- Keep native placement searches and highlights active over reference backgrounds, without drawing another floor's terrain underneath.
- Show game floors as 1–4 while mapping them to zero-based GMAP data, remove the unused all-floors control, and use working search examples.
- Added project goals and scope documentation in `docs/project-goals.md`.
- Replaced the generic map mockup with a local Quasar viewer for Ahwoo Gruntz's four current maps.
- Read native map placement coordinates and named locations from the installed game data, with floor toggles, cash search, and PNG export.
- Load only the selected map's compact placement data and cache floor/category rasters for faster redraws.
- Removed the map-preview and coordinate-validation prompts from the viewer.
- Highlight the tile under the pointer and ignore map inspection clicks after a drag.
- Decode the native GMAP turf grid and show it as the map base, with placement overlays off by default for a clearer view.

