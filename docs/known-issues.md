# Known Issues

This document tracks rendering bugs and open questions for later work. Items stay here until they are verified as fixed or intentional.

## Open

- **Sorokyne wall texture color variation:** On LV976 floor 1, adjacent cells `(144,158)` and `(145,158)` both use `Turf.Closed.Wall.StrataIce.Rock`, but render with visibly different color or brightness. The viewer currently chooses atlas texture variants by coordinates. Compare this area with an in-game render and adjust variant selection if the difference is not present in the game.
