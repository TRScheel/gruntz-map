# Changelog

## Unreleased

- Render terrain and placed objects with atlas sprites from the local game install, keeping shared base terrain beneath upper floors without replacing their floor-specific objects.
- Show game floors as 1–4 while mapping them to zero-based GMAP data, remove the unused all-floors control, and use working search examples.
- Added project goals and scope documentation in `docs/project-goals.md`.
- Replaced the generic map mockup with a local Quasar viewer for Ahwoo Gruntz's four current maps.
- Read native map placement coordinates and named locations from the installed game data, with floor toggles, cash search, and PNG export.
- Load only the selected map's compact placement data and cache floor/category rasters for faster redraws.
- Removed the map-preview and coordinate-validation prompts from the viewer.
- Highlight the tile under the pointer and ignore map inspection clicks after a drag.
- Decode the native GMAP turf grid and show it as the map base, with placement overlays off by default for a clearer view.
- Decode a separate native terrain raster for each floor instead of reusing floor 0.
- Use the base terrain beneath a selected floor only when it has no separate terrain grid, and draw creek placements as wider blue channels.

