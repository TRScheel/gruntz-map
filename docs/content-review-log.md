# Content review log

Use one dated entry per review. Record the installed game version/build when a guide depends on runtime or game data.

## 2026-12-08 — Cross-floor stair overlay audit

- **Maps checked:** Khe Suong, Charon’s Crucible, Hybrisa Prospera, and Sorokyne Strata.
- **Finding:** The previous overlay inferred cross-floor stairs from every `Obj.Structure.Stairs` placement. Hybrisa floor 2 has 294 visible stair objects but only 23 `Structure.Stair.Marker` joins; floor 3 has six markers. The visual objects are not a safe proxy for floor connections.
- **Change:** Use neighboring-floor stair join markers to draw cross-floor direction arrows. Keep the decorative stair objects visible as ordinary map fixtures.
- **Reviewer:** Codex; visual review pending.
