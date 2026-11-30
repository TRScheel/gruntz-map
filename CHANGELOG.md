# Changelog

## Unreleased

- Keep a single terrain stream on the map's default floor, default the viewer to that floor, and show search examples the map search can match.
- Added project goals and scope documentation in `docs/project-goals.md`.
- Replaced the generic map mockup with a local Quasar viewer for Ahwoo Gruntz's four current maps.
- Read native map placement coordinates and named locations from the installed game data, with floor toggles, cash search, and PNG export.
- Load only the selected map's compact placement data and cache floor/category rasters for faster redraws.
- Removed the map-preview and coordinate-validation prompts from the viewer.
- Highlight the tile under the pointer and ignore map inspection clicks after a drag.
- Decode the native GMAP turf grid and show it as the map base, with placement overlays off by default for a clearer view.
- Decode a separate native terrain raster for each floor instead of reusing floor 0.
- Use the base terrain beneath a selected floor only when it has no separate terrain grid, and draw creek placements as wider blue channels.

