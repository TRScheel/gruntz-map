# Known Issues

This document tracks rendering bugs and open questions for later work. Items stay here until they are verified as fixed or intentional.

## Open

- **Sorokyne wall texture color variation:** On LV976 floor 1, adjacent cells `(144,158)` and `(145,158)` both use `Turf.Closed.Wall.StrataIce.Rock`, but render with visibly different color or brightness. The viewer currently chooses atlas texture variants by coordinates. Compare this area with an in-game render and adjust variant selection if the difference is not present in the game.
- **Terrain sprite rendering differs from the game:** Sorokyne Strata (LV976 floor 1, `(144,98)`) still does not match the expected render for `Turf.Closed.Wall.StrataIce.Rock`. Hybrisa Prospera (LV759 floor 1, `(14,26)`) is another example: its `Turf.Open.Floor.Corsat` definition has an atlas sprite, but the viewer currently draws atlas sprites only for closed wall cells, so this floor uses a flat-color fallback. Compare both areas with in-game captures and check other turf families for the same rendering gap.
- **Named locations appear on the wrong floor:** Reported locations are appearing on floor 1 when expected on another floor. The parser reads the `Layer` value from each `<Tile>` in `Defs/Spawns.*.xml`, and current LV759 export assigns “Offices” to floor 2 while the other named locations are on floor 1. Reproduce with the affected map and location, then verify whether the source definition or the viewer's floor/anchor handling is wrong.
