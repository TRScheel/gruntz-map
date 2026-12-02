# Known Issues

This document tracks rendering bugs and open questions for later work. Items stay here until they are verified as fixed or intentional.

## Open

- **Sorokyne wall texture color variation:** On LV976 floor 1, adjacent cells `(144,158)` and `(145,158)` both use `Turf.Closed.Wall.StrataIce.Rock`, but render with visibly different color or brightness. The viewer currently chooses atlas texture variants by coordinates. Compare this area with an in-game render and adjust variant selection if the difference is not present in the game.
- **Terrain sprite rendering differs from the game:** Sorokyne Strata (LV976 floor 1, `(144,98)`) still does not match the expected render for `Turf.Closed.Wall.StrataIce.Rock`. Hybrisa Prospera (LV759 floor 1, `(14,26)`) is another example: its `Turf.Open.Floor.Corsat` definition has an atlas sprite, but the viewer currently draws atlas sprites only for closed wall cells, so this floor uses a flat-color fallback. Compare both areas with in-game captures and check other turf families for the same rendering gap.
- **Sorokyne decals and small details appear oversized:** Around `(53,123)`, `(63,113)`, and `(77,126)`, some sprites appear roughly 2×3 tiles in size and look wrong. These coordinates may be near the sprite rather than its anchor tile.
- **Planning toolbar buttons resize awkwardly on smaller displays:** At lower resolutions, including 1080p, planning mode buttons have inconsistent or awkward sizing.
- **Entering planning mode shifts the map view:** Switching into planning mode changes the camera position, though the map should remain centered where it was.
