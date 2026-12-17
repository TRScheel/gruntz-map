# Keeping game guides current

This site explains game rules that can change between updates. A changelog is a useful alert, but it is not a complete source of truth. For every factual mechanic, check the installed game data or runtime first, then compare it with current official notes and player reports.

## Source priority

1. **Installed game files and runtime code** — primary evidence for definitions and behavior. Use the current installation selected by `AHWOO_GAME_DIR` (or the default `~/Games/Ahwoo/Gruntz`). Definitions are usually in the game data; runtime behavior is in the C# assemblies. If the executable looks like a stripped native host, check for a bundled .NET single-file payload and extract its managed assemblies before concluding that current runtime code is unavailable. Record the game build/version with each investigation. Do not copy proprietary game files into this repository.
2. **Official Ahwoo forums and changelogs** — useful for changes, intended behavior, and mechanics that are difficult to infer from a definition alone. Link the specific post beside the guide text it supports.
3. **Player reports and Discord** — valuable for edge cases, controls, and practical advice. Treat reports as leads until reproduced or confirmed. Keep source channel/date and confidence in the work log. Discord access is not configured for this project by default; do not imply a channel was reviewed unless it was actually available.
4. **Site guidance** — clearly separate recommendations from game rules. Mark estimates and unresolved details in the page or its research note rather than presenting them as confirmed mechanics.

## Page source register

| Page or content | Primary local sources | External/current sources to check | Review triggers |
| --- | --- | --- | --- |
| Map Viewer, map coordinates, placement search | `scripts/game-data.mjs`; map files and their `Enabled` flag in the installed game; `src/App.vue` | Current game map updates; user reports of coordinate or missing-placement errors | Map release/update, parser changes, repeated search discrepancies |
| Items, gear, weapons, loadouts, classes, ATM/QM | Item/class/catalog definitions in the installed game; `scripts/game-data.mjs`; `src/ItemsCatalog.vue`, `src/LoadoutBuilder.vue`, `src/ClassesGuide.vue`, `src/PurchasePlanner.vue` | Official catalog/pricing notes and player reports about costs, class kits, or slot compatibility | Catalog or balance update, pricing/class changes, user-reported mismatch |
| Fortifications and Defense Guide | Structure/terrain/weapon definitions and relevant C# behavior in the installed game; `src/Fortifications.vue`, `src/DefenseGuide.vue`; deeper notes in `.worklog/` | Official changelogs for cover, pathing, construction, and enemy behavior; current community reports | Any map/mode AI, cover, blast, construction, or fortification update |
| Traits | Trait and class definitions in the installed game; `src/TraitsGuide.vue` | Official notes and verified player observations for communication or trait edge cases | Trait/class update or repeatable report that contradicts the page |
| Enemies | Game-mode population, wave, adversity, spawn, and unit definitions; the installed `GameModes.md`; `src/enemy-guide-data.js` and `src/EnemyGuide.vue`; current C# definitions in `.worklog/game-csharp-review/` | Official mode/changelog updates and reproducible player reports | Any spawn/director, population budget, unit, pathing, or mode-phase update; player reports of missing waves or misleading counts |
| Medical Reference, Triage Training, Chemistry | Medical/chemistry definitions and C# runtime in the installed game; `src/MedicalReference.vue`, `src/MedicalEffects.vue`, `src/MedicalTraining.vue`, `src/medical-simulation.js`, `src/chemistry-medicines.js`, `src/ChemistryPractice.vue`, `src/ChemistryRecipeBuilder.vue`; detailed notes in `docs/medical/` and `.worklog/` | Official medical/chemistry changes; player reports and reproduction cases | Drug, dose, reaction, surgery, healing, CPR, or revival change; any reproducible discrepancy |
| Food guide | Reagent and meal definitions in the installed game; `scripts/game-data.mjs`, `src/FoodGuide.vue` | Food, cooking, nutrition, or temperature updates | New meal effects or reagent properties; verify flat effects and reagent properties separately |
| New Player Guide and equipment insulation | `Conditions.xml`, `Characters.xml`, `SnowLooks.xml`, `LV759.xml`, `Fireplace.xml`, `FireBarrel.xml`, `Clothing.xml`, `Awards.xml`, and `GameModes.*.xml`; `src/NewPlayerGuide.vue`, `scripts/item-comparisons.mjs`, `src/ItemComparison.vue` | Current map/weather and award updates; player reports | Cold injury, clothing, wetness, climate, commend, citation, or award rules change |
| Ground School, cockpit dashboard, Flight Simulator | Aircraft/control/vehicle definitions and C# runtime; `src/FlightSchool.vue`, `src/FlightCockpitDashboard.vue`, `src/FlightSimulator.vue`; investigation notes in `.worklog/` | Official aircraft updates and pilot reports with aircraft, controls, and conditions | Aircraft, control, engine, weight, heat, collision, weapon, examine, or hardpoint update |

### Map Viewer stair indicators

Cross-floor stair arrows must come from `Structure.Stair.Marker` placements in the map data. `Obj.Structure.Stairs` and its perspective variants are visible stair art and can be decorative or part of a same-floor structure; do not treat those sprites alone as proof of a floor connection. The viewer associates a join marker with markers on adjacent floors within one tile to account for the map’s stair footprint. This distinction was checked across all four configured maps on 2026-12-08: Hybrisa Prospera floor 2 contains 294 visible stair objects but only 23 join markers, while floor 3 contains six of each. Charon’s Crucible and Sorokyne Strata show the same mismatch between stair art and actual joins. See `src/App.vue` (`stairJoinTiles`, `hasNearbyStairJoin`) and the current map files in the installed game.

Paths under `.worklog/` are local research scratchpads and may be ignored by Git. Put durable conclusions and source locations in `docs/`; keep any proprietary excerpts local and only as detailed as needed to explain the finding.

## Review procedure

1. Check the game build/version and inspect relevant definitions and runtime behavior. A definition may expose a value without explaining when the runtime applies it.
   - Confirm the decompiled C# snapshot matches the installed build before using it as runtime evidence. For single-file bundles, inspect and extract the managed payload; the host executable may contain the current assemblies even when no DLL sits beside it. If no current assembly can be recovered, record the missing artifacts and label any interpretation of a new definition field as an inference. Do not carry forward an older runtime rule just because the XML field name looks familiar.
2. Search official changelogs and forums for related terms, including old and new names. Check dates and whether a post describes a shipped change, a proposal, or a player report.
3. Reproduce uncertain behavior in game when possible. For community reports, note the map/mode, equipment, and steps needed to reproduce.
4. Update the guide and the page-source row if the authoritative location or review trigger changes. Add precise links beside the affected mechanics.
5. Append a short entry to `docs/content-review-log.md`: date, pages checked, game build, sources checked, changes made, unresolved points, and reviewer.
6. Run `npm run build` to verify route metadata and static page output. Do not publish as part of a content review unless release is explicitly requested.

## Evidence labels

- **Verified in game data/runtime**: checked against the installed version; state the version/build in the research note.
- **Officially documented**: directly supported by an official post or changelog.
- **Community report**: useful lead or practical observation that has not been independently verified.
- **Site recommendation**: advice inferred from verified behavior or general play; distinguish it from a hard game rule.
- **Needs review**: source access, version, or a reproducible test is missing.
