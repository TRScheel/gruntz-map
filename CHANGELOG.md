# Changelog

## Unreleased

- The New Player Guide now explains that self-treatment targets your character on screen, adds the PAVN night-vision exception, and no longer specifies a squad count for banzai charges.
- Settings guidance now gives examples for quick attachment and emote bindings, including paired function-key callouts, and explains when to remove an unused FPS toggle binding.
- The New Player Guide’s Settings tab explains useful control, gameplay, graphics, audio, and interface options, including tinnitus mode, voiced emotes, frame statistics, tile coordinates, and scope crosshair visibility.
- PAVN grenade guidance now explains that the active hand must be empty to pick up a grenade and reminds players to plan how to free it before a firefight.
- Added `npg.gruntzmapper.com` as a short redirect to the New Player Guide.
- The home page Guides list now puts New Player Guide first, followed by Defense Guide, Fortifications, and Trait Reference.
- The New Player Guide adds a Game modes tab with starter tips for Incursion, Zombie Survival, Xeno Survival, and Anomaly. Its “What now?” tab gives mode-neutral advice for checking your kit, locating emergency gear, retaining your helmet tracker, keeping ammo pouches ready, using MREs, preparing the FOB, storing explosive supplies safely, finding work, communicating team needs, and recognizing important health and exposure moodles. First steps covers quick equipment keys, emergency diving, floor viewing (including the current Page Up smoke and wall visibility bug), F12 UI states and trench fighting, map markers for the FOB and extraction points, clickable aim zones, moving game windows to another monitor, the Codex, separate left- and right-click actions, interaction modes, dropping and throwing items, drag-and-drop, and fire modes.
- Replay building now reads the round number from join packets, combines reconnect captures from the same map and round, and marks the missing time between those segments on the timeline.
- Replay maps keep the replay player and followed player green, draw player markers above enemies, group dead markers into crowded-tile triangles, and place enemy death markers beneath other map details.
- Replay tools now show saved replay limits and current usage in the main menu; the rebuilder prunes expired files before rebuilding, and Q/Escape requests clean shutdown or closes finished tool windows.
- Live replay processing now reports an estimated percentage and clear writing, finalizing, and ready states; the Windows logger screen uses the native clear command, and failed builds include their reported error when available.
- Added a Tools section with plain-language Windows and Linux Replay Logger setup guidance and direct release/download links.
- Live capture now builds replay artifacts without rendering an MP4; replay videos remain available on request.
- PAVN portraits now load their faction-specific loadouts, so the unit sprites include their actual uniforms, armor, and held gear.
- Map planning now shows placed invisible walls as unbreakable wall tiles with a pink diagonal mark, and identifies them in the wall-strength legend.
- Cash searches find register tills and show their random $500–$1,000 amount at the 50-player reference; the amount scales with round-start population.
- Replay data now reads the current jungle-time stat and keeps manifest totals aligned with the updated end-of-round packet.
- The Incursion guide now includes the latest conditional concealment rule for unaware PAVN and unlit prone targets.
- The Incursion guide now reflects the updated PAVN stealth rules for suppressed sound range, exact firing tiles for soldiers who hear it, fuzzy hit-location guesses, crawling noise, and wall-blocked sound.
- Replay final results now decode RoundEndLooks snapshots, including appearance, worn definition IDs, wounds, and surgery/decay state.
- The New Player Guide explains the +100% drying-speed heat bonus, its rain/water conditions, and the permanent fire barrels at extraction flares.
- WASD keys now pan the map when the map view is active.
- The live logger now clearly reports when a match is complete, a new match starts, and replay processing begins, succeeds, or fails. It also finalizes a played match when the client disconnects before the server's round-end summary arrives; lobby-only disconnects do not create replay files.
- Replay Tools now expose a main-menu command to rebuild retained old replay artifacts and storage options for raw-round count, artifact count, and a hard saved-data cap. Defaults are 3 raw rounds, 10 artifacts, and 15 GB; the cap cannot be set below 1 GB and prunes the oldest saved replay data when needed.
- Replay video creation now asks for a zoom level (maximum, fit map, or chosen tile height) and camera behavior (follow the player or hold a fixed map center).
- Replay video camera choices use the short answers F (follow) and C (fixed center).
- Replay video creation starts its local renderer server when needed, keeps error output visible, and groups each render request under `videos/` instead of `.worklog/`.
- Replay storage estimates use observed local sizes: complete artifacts including MP4s around 119–595 MB and raw round logs around 311 MB–2.03 GB. The default choices estimate to about 2.1–12.0 GB, with the 15 GB cap providing about 25% headroom.
- Read map and game mode from the server's early `JoinResponse`, retain that packet in split round files, and ignore post-round world updates as new replay starts.
- Replay map detection now distinguishes Khe Suong from Sorokyne using captured chunk bounds when both share StrataGrass terrain.
- Replay vehicles, including the M113, now use outlined cabin tiles over an outlined collision footprint, with a type letter centered in the passenger area; aircraft also show their data-defined tail strike hitbox.
- Replay vehicle occupants now project from local cabin tiles, vehicle footprints and tail boxes follow the recorded 32-step heading, removed Xeno embryos render as dead enemies, and unrostered actors use a neutral marker instead of a friendly-player dot.
- The live replay logger defaults to `uswest.playgruntz.net`, accepts an IP or URL host, resolves the capture address, and requests administrator privileges before starting packet capture.
- Final replay results show every captured award, honor, promotion, and last-word record with a recipient name or player ID, and the tabs show how many records were received.
- Replay honor decoding now recognizes the newer round-report layout even when its inserted counter is zero, preserving the complete honors list.
- Add a Python recovery command to rebuild saved replay artifacts from retained round captures, with a dry-run preview and optional MP4 regeneration.
- Add an interactive Python replay video tool with floor and time selection and optional 45-second Discord clips.
- Add a single Python menu for live capture, replay reprocessing, video creation, and the replay-only local site.
- Add a replay-only localhost site on port 5174 to the Python tools menu; its root opens `/replay` and other page routes are blocked.
- Launch each master-menu tool in a separate terminal window so capture, replay processing, video rendering, and the replay site can run concurrently.
- Add cross-platform replay setup and launchers for Windows and Linux, including a local game-path setup, Python virtual environment, and Node package install instructions. Replay MP4 rendering now uses FFmpeg and finds Chrome/Chromium on both platforms.
- Add Windows live capture through Wireshark's `dumpcap` and Npcap; replay capture decoding also has a Python LZ4 fallback for Windows installs without a system `liblz4`.
- Include a plain-text README with the replay-tool download so testers can read the install steps without Markdown support.
- Keep the downloadable local site focused on `/replay`; item references open on GruntzMapper, and loadout links carry the captured inventory to its hosted Loadout Builder.
- Replay ERT detection now recognizes call-sign prefixes such as ENG…, Med…, USCM, and USMC consistently in markers, tile details, and round totals.
- Replay aircraft now use their in-game atlas artwork and pivot, with riders projected from cabin tiles onto the matching vehicle floor.
- Replay viewer now inlines aircraft atlas images into its canvas overlay, so browser SVG image loading does not hide the vehicle artwork.
- Replay video renderer can produce a single floor at a fixed map region for focused clips.
- Replay keyframes now expose compact health state, limb damage stages, appearance and reagent snapshots; this lets the unit timeline distinguish deaths even when no separate health-delta event was captured.
- Replay unit states keep their team color: downed units get a yellow slash, and dead units get a yellow X.
- Replay floor holes keep their black fill and now have a muted edge, so single-tile gaps read as square holes instead of stray black flecks.
- Four-floor replay videos now crop every map overlay to the same camera as the terrain, keeping holes, structures, trenches, explosives, trails, vehicles, and event icons aligned while zooming and panning.
- Four-floor replay video camera views stay centered on the player at maximum zoom, so nearby friendly markers can fall outside the view; persistent dead-player markers remain visible above the map.
- Prerendered replay clips wait for map paints to settle, anchor medical callouts to the player when action packets omit coordinates, and show the current phase countdown opposite the map and mode.
- Smoke grenade clouds now follow the captured per-tile smoke state instead of fading after ten seconds. Smoke stays visible while the server reports it and fades with its recorded density; the M40 emits for 60 seconds and its defined decay adds up to 10 seconds. Player roster entities also refresh their stale-dot timer from their updates, and replay captures are listed in round-start order.
- An open replay now reloads its frame cache when that capture is rebuilt, so refreshed player dots and other artifact changes appear without a manual page reload.
- Four-floor replay videos now wait for each map floor to load and apply the player-follow camera before a frame is captured. Built walls and trenches use connected planning-legend fills, while barricades and other structures no longer appear as unexplained white or pink squares.
- Replay capture splitting now keeps the final result packets, so player stats, manifest, honors, awards, promotions, and last words can be opened without playing lobby traffic. The map replay includes captured floor holes and player-built defenses, and capture processing can add a four-floor MP4 alongside the existing replay artifacts.
- Replay round splitting now excludes lobby traffic and discovers/builds completed rounds while a capture is still running. Pickup callouts require a transfer from the world into the player's inventory, and replay unit markers distinguish downed units, group crowded tiles, and leave persistent player-death markers.
- Replay pickup callouts now read the item's prior holder before applying its containment update, so ground-to-player transfers are recognized across captures while inventory moves remain unlabelled as pickups.
- Replay event summaries humanize definition names and link referenced items to the item catalog.
- Replay captures refresh in the background, so newly built rounds appear without reopening the page.
- Replay defense overlays now load barricades, bunkers and pillbox pieces from map keyframes, so structures already in view are drawn alongside newly spawned ones. Removed wall tiles retain a translucent ground mark, and blown-out holes stay black.
- Replay defense overlays now include M60 emplacements and bunker low walls/passages, draw the M60 barrel in its captured direction, and make sandbag/concrete barrier marks easier to see.
- Replay tile inspection now lists the map terrain, every captured barricade/structure, and loose items on that tile. Rebuilding a replay keeps dead NPCs from reappearing as alive after later snapshots and labels critical or unconscious units as downed; red wall fills are limited to captured player-built metal walls.
- Final round results use separate tabs for the overview, manifest, awards, honors, promotions, and last words. The overview adds non-ERT player count, identified ERT count, green and grey sprout counts, green-sprout share, and extraction share when the capture includes the roster fields needed to calculate them.
- Vehicle replay markers now span the vehicle's full tile footprint, and the followed player marker stays with a helicopter when the game hides the passenger's character sprite.
- Replay toolbar controls share a consistent vertical alignment.
- The replay action overlay can show a red explosion-source callout, and downed, revived, and dead callouts include compact health updates.
- Replay playback batches clock and map updates to the captured frame cadence, while pan redraws and terrain sync are capped at 30 Hz. At 4×, the 200 ms replay snapshots provide 20 distinct frames per second, so the renderer skips duplicate 40 Hz draws.
- Replay bunker overlays now use the captured back row and entrance row to place the full footprint correctly. M60 emplacements that begin as an M2 tripod are tracked through their conversion, preserving their facing. Captured StrataGrass terrain identifies Sorokyne when a round has no map-assignment packet, even if it also contains Hybrisa assets. Explosion callouts no longer present the effect-profile label as the source item.
- Replay unit markers now fade after 60 seconds without a captured update, then disappear after ten more seconds. The timer applies only to units; structures and items remain visible under their existing rules.
- Opening a captured character in Loadout Builder now imports the inventory snapshot. Known class-issued items stay labeled as starting gear; other captured items default to Found unless the capture proves another source. ERT loadouts are included in the class picker.
- Four-floor replay videos now draw unit markers on the captured floor and keep visible player-action callouts from being hidden by off-screen events. Explosion callouts name a grenade only when its disappearance matches the blast tile, floor, and timing; otherwise they simply say “Explosion.” Numeric server effect IDs are not treated as source names.

## Unreleased

- Replay map backgrounds now show only map terrain. A player-callout toggle highlights pickups, medical states and treatment, station use, weapon use and reloads; the same mode shows stable-width aggregate health values.
- Replay callouts now detect action crossings directly during playback and seeking, show item display names, and point to the action tile with a planning-style leader. Item pickups are also recognized when a nearby interaction coincides with an inventory update that a map keyframe had already classified as carried.
- Added a replay map tool to list units and loose items on a tile at the selected replay time, with item-origin tracing available for ground items.
- Replay event marks now use standalone event icons without square backplates. The timeline sits above the playback buttons. Replay playback preloads the next frame window and renders overlays through object URLs to avoid synchronous data-URI encoding stalls.
- Scrolling inside replay inspectors and the event log stays within those panels instead of zooming the map.
- Replay item events can open a provenance trace showing recorded holders, container labels, player owners, and parachute events.
- Item tracing now labels player ownership as the first recorded holder only. It also shows when fire was recorded on a loose item's release tile, without claiming who put it there. Replay can search and follow a selected player, with unobserved stretches marked on the timeline.
- Replay events use standalone icons, player trails remain legible longer, and the tile inspector scrolls with player names at the top. Player links open captured character details including status, current holding, and inventory. Timeline chips are clickable, aligned to their event icons, and split above and below the track; toolbar controls stay vertically centered. Replay storage size and retained raw size are reported separately.
- Replay captures now build compact, floor-specific map overlays at five frames per second plus a separate event index. Helicopters stay at their captured world position and floor; players draw above enemies, and enemies above event markers. The timeline visibly labels preparation end, extraction start, and player down/revive/death events. Repeated medical events within three minutes share one counted marker. Player movement history uses green lines and timeline labels scroll without widening the page. Playback avoids resetting the map canvas between unchanged samples. The logger processes stopped rounds automatically but keeps raw logs while these artifacts are being reviewed. Raw cleanup is available only for fully decoded completed rounds and preserves the newest three.
- Replay map markers no longer show routine facing-only movement updates. Split round logs use each round's start timestamp, and the splitter can add missing rounds to an existing session without overwriting earlier files.

- Remove replay unit blips as soon as captured health updates mark an actor dead, even when no network despawn arrives.
- Remove unit-name labels from replay blips to keep crowded scenes readable.
- Replay now reads map assignments from the local capture and switches maps with the replay timeline, so you no longer choose a map manually.
- Decode chunk subscriptions, vehicle poses, crew trackers, keyframes, and client movement/aim/fire inputs from the local packet log. Preserve raw bytes for every message so later decoder passes can recover fields that remain uninterpreted.
- Improve the local traffic logger to reconstruct out-of-order game fragments and preserve raw UDP payloads plus complete application messages alongside decoded events, so fields and packet types the decoder does not yet name remain available for review.
- Add the Armor Explainer at the end of Gear Reference with body-area coverage, non-additive armor stacking, practical examples, PAVN body damage limits, and the current code behavior for ammunition penetration.
- Map PAVN location cues and firing: clarify upright and prone sight ranges, footsteps and other noise, live tracking and firing during the 3-second sight grace, exact gunshot and hit locations, squad sharing, hiding-place searches, cross-floor investigation, and the current suppressor mismatch.
- Update the New Player Guide and Medical Reference for LV759’s 2-in-5 winter starts, exposed-eye storm effects, frostbite progression into necrosis, and the revised citation-vote threshold. Add Incursion mortar defense, rotor-wash safety, summed movement penalties, and the wider buckshot spread.
- Add Incursion mortar fielding and barrage timing to the PAVN guide, and update Ground School for helicopter rotor wash, crosswind drift, rated passenger loads, and the Huey’s increased durability. Mark wind and rotor wash as not modeled in the flight simulator.
- Add POUR and DRAW transfer direction to Chemistry Practice so a held bottle can take a measured amount from the beaker.
- Match Checkerboard wire slowdown to the game's movement modes: Banzai uses run slowdown, and razor wire slows walking at half its running rate.
- Add terrain placement to the Checkerboard: dug, sandbagged, and concrete trenches; barbed and razor wire; and sandbag, metal, wooden, and concrete barricades. Place a trench and an obstacle on the same tile, and choose west, east, or both edges for barricades. Terrain changes route times; trenches and cover-providing barricades change hit odds.
- Choose Crawling, Standing, or Banzai for PAVN movement estimates, and see how many enemies the modeled magazine can kill from the shot-count range and median.
- Fix path estimates crossing empty tiles and ignore emplacements as movement obstacles, so a placed gun no longer stops the simulated unit.
- Add one-second position callouts to enemy routes on the Checkerboard. When all simulated firing runs kill the unit, fade the remaining route after the latest simulated kill.
- Correct the Checkerboard firing estimate for moving targets: bullets now travel tile by tile and can hit a target moving into their path. The Facehugger example now shows that one landed M41A Mk2 shot is lethal, while the shot count includes misses. Remove the contradictory message that claimed no target died before reaching its destination.
- On the checkerboard, place an enemy and click its destination to see its tile-by-tile run time. Place an armed Marine in the same row to see a tick-based firing simulation with kill-time ranges, medians, and highlighted likely and observed kill tiles. The M2 uses its 12-tile emplacement range, PAVN riflemen use the game's 200-damage death threshold and armor, and emplacements do not block movement estimates. Align kill markers to the grid and number the top row's columns from the centered zero tile outward in both directions.
- Add an unlisted full-screen `/checkerboard` page with a grass grid where enemies, right-facing M2/M60 emplacements, and armed Marines can be placed by tile.
- Remove consumables and foods with no in-game source from the Consumption Planner and food picker. Filter Chemistry Recipe choices to chemicals with a direct source or a complete synthesis route, and flag unsourceable chemicals in Advanced Medical.
- Keep the selected consumable visible after choosing it, even while the picker list is filtered. Add a final “Take container with you” recipe step so a filled beaker, including a 500 U coffee pot, becomes a saved output for consumption plans and loadouts.
- Move “Add consumption step” below the schedule cards so it reads as adding another consumption entry, separate from the phase duration controls.
- Keep the active-effects timeline visible while scrolling the Consumption Planner, with its chart in a bounded scroll window. Prevent long consumable names from widening mobile cards and space graph time labels according to the plan length.
- Add separate bloodstream concentration graphs for each planned substance, with OD and critical OD thresholds plus callouts for when the level crosses into and clears each state.
- Track starting and planned chemical contents in the Consumption Planner. Inspect bloodstream and stomach totals, each chemical's remaining amount, and free capacity at any second in the plan. Model the shared stomach batch and its absorption timer, show how much of an intake fits, and report what cannot fit in the bloodstream when the batch absorbs.
- Split the Consumption Planner horizon into editable prep, round, and evacuation phases, defaulting to 15, 60, and 15 minutes. Schedule each step against that phase’s countdown clock; the active-effect and needs timelines show the current phase and countdown. Enlarge the hunger and hydration graphs and label each status change on the graph itself.
- Fix live filtering in the Consumption Planner picker. Search now matches partial item names, reagent contents, and labels as you type.
- Remove redundant Chemistry Recipes and Food links from the Consumption Planner and reduce its oversized page title. Add built-in map-available and starting-gear pills, injectors, and other reagent consumables to its picker. Add an optional hunger and hydration estimate with editable starting values defaulted from a fresh character.
- Add a Chemistry Consumption Planner to schedule saved recipe outputs, foods, and drinks and visualize their estimated active effects over time.
- Explain Epinephrine's defibrillator bonus and revival health check, Inaprovaline's effect on pain-driven oxygen loss in critical patients, per-drug narcotic impairments, numeric pain relief, and hunger and hydration restored by ingested chemicals. Clarify the shared stomach batch timer and capacity limits, explain the Stuffed threshold and meal bonuses, and style detailed medical notes as secondary text.
- Search the Advanced Medical Reference's substance picker by any part of a name. Include every overdose-threshold chemical and medical reagent, describe beneficial and harmful effects, and show healing rates, special treatment conditions, per-cycle overdose damage, affected body areas, the human blood and stomach chemical capacities, and the overall injury death threshold. Format longer active durations in minutes and seconds. Add Doctor's Delight and other omitted medical reaction outputs to Chemistry Recipes.
- Overwrite a selected saved loadout with the current build, or delete a loadout or folder from the Loadout Library.
- Group identical recipe-filled pills in loadout exports (for example, “IB pill ×16”) instead of listing every pill separately.
- Hide weapon-capable tools, such as a medic’s surgical instruments, from the loadout weapon summary without removing them from the kit. Restore them from a separate section below the table, and retain the choice in saved or shared loadouts and exports.
- Treat saved recipe-made pill bottles and reagent containers as crafted loadout sources. Show their ATM/QM ingredient and container costs, and count shared purchase packages and ATM delivery only once across the selected recipe outputs.
- Add soda-fountain and booze-dispenser reagents as recipe ingredients and direct-source outputs. Coffee, soft drinks, juices, and alcoholic reagents can now be selected in written recipes or reverse-built into containers, with the machine recorded as their source.
- Show chemistry recipe costs as an itemized receipt with separate ATM, delivery, and QM totals. In the recipe library, overwrite a selected saved recipe without matching its name, or delete a recipe or folder with confirmation. Start a fresh recipe from the editor, with a prompt before discarding a non-empty draft. Remove redundant Chemistry Practice and Food links from the recipe header. Improve contrast for positive toast messages.
- Allow items that fit an equipment slot to be moved directly from an inventory into an empty slot, including Crew Monitors into Suit Storage. Move destinations now include storage nested inside attached gear, such as trauma kits into surgical webbing. Improve contrast and focus visibility for Move dialog destinations, and show moved-from information on equipped items.
- Update the New Player Guide for LV759 winter survival, snow gear, cold injuries, Examine, commends and citation votes. Add current cold-temperature thresholds to Medical Reference, helicopter Examine and rocket loading to Ground School, and clarify the new shotgun sound range.
- Clarify PAVN sight: their normal 16-tile range matches player sight, but darkness and a target’s posture change detection. Gunfire can reveal a prone shooter beyond normal sight; official notes describe muzzle-flash detection up to 24 tiles in darkness.
- Add cold-weather survival and medical guidance for hypothermia, frostnip, and frostbite. Show clothing insulation, display warmth effects correctly on the Food page, and add the cabin heater to the flight simulator and ground school.
- Shorten the Food filters and show the chef-rank selector only when Chef is selected. Show each chef recipe's rank once.
- Explain that the Old One can hunt when attacked or exposed to fire, and show its 25–60-minute haunt interval (42 minutes 30 seconds average). Separate food benefits from downsides, and clarify that iron and swallowed blood do not restore blood volume; transfusion does.
- Keep the local player marker on the map while riding in a helicopter by converting cabin-layer coordinates back to the helicopter's current map tile and floor.
- Add a searchable Food guide under Chemistry with sprites, all chef recipes and rank requirements, ingredients, meal effects, and other edible items such as coffee.
- Add an optional local game hook that writes the player's map, floor, and tile once per second. On localhost only, the map can follow the live position across maps and floors.
- Add the disabled Cape River and USS Almayer map files to the map viewer, marked `[DISABLED]` in map selectors and the map title.
- Separate zombie ambient targets, scheduled Assault waves, and player-focused adversity groups. Document per-player settle conditions across phases, add omitted skitter adversity groups to Anomaly, and correct the PAVN and Venator active-group caps.
- Clarify that commander deployments and adversity are separate systems. Explain adversity’s per-player 12-tile drift and settle timers, that one player can qualify, and that only Incursion Assault waits for commander first contact.
- Add Incursion, Anom, Zeds, and Xenos toggles under Named Locations. Label each point with its name and an italic type/radius suffix (for example, “Hospital (Haunt r34)”). Show the matching dashed zone ring when its marker is hovered or tapped.
- Add a PAVN airdrop tent-clearance overlay to planning mode. Mark a point to show the 16-tile exclusion area as a square; diagonal tiles count toward the distance.
- Clarify enemy arrival points and map-specific spawn areas. Add player-scaled and combined population estimates to the visual enemy guide, including approximate PAVN troop ranges, describe PAVN airdrops and their configured hidden landing zones, explain the banzai charge, and show that zombie population limits apply to 16×16-tile map chunks.
- Rewrite confusing enemy movement and corpsman distance figures in seconds and player-facing terms, and rename “Unique mechanics” to “Role details.”
- Use the portrait-led enemy cards as the regular enemy guides. Remove the temporary layout comparison pages and unit search; keep spawn estimates and all unit details visible.
- Add an Enemies section to the homepage with separate guides for Incursion PAVN, zombies, anomalies, and Xenos. The guides cover unit stats, behaviors, spawn timing, and player-scaled population targets, alongside PAVN role combinations, zombie sound and damage rules, Old One hunt zones, and Xeno acid damage.

- Move packed gear between compatible inventories in a loadout. Moved items retain their source, such as starting gear, and show where they were moved from.

- Filter the Loadout Builder’s expanded slot comparison by items found on the selected map, craftable items, or ATM and QM stock. Select multiple sources to show items available from any of them.

- Open a slot-specific comparison from the Loadout Builder. Compare every compatible item and return a choice directly to that slot.

- Align weapon and equipment table headings and filters with their item columns. Label the item-selection column “Compare” without a select-all control.

- Use Page Up and Page Down to move between floors in the map viewer.

- Copy a rectangular area of planning marks and paste it elsewhere. Rotate the pasted layout in 90-degree steps or mirror it horizontally; rotation and mirroring controls sit under Paste.

- Show floor and wall overhead across every higher floor. Walls take precedence over floors, multiple floors use a solid green fill, and multiple walls use the solid orange unbreakable-wall style.
- Build a syringe, autoinjector, pill, pill bottle, or reagent bottle formulation from multiple requested products. Generate the synthesis and fill steps, see valid stock-versus-synthesis substitutions, and reject combinations that react away from the requested contents. Container capacities follow the installed game definitions.
- Plan Chemistry Recipes backward from a desired product and amount, with the required reaction route, starting reagents, catalysts, batch output, and temperature limits. Recipe steps also explain that Batch and Reserve keep their contents and point out when a mixture needs heating or chilling before it can react.
- Expand the local-review New Player Guide proposal with setup, positioning, supply, medical, defense, and mode-specific topics. The research note now groups 43 suggestions, including grenade-in-trench safety, and separates confirmed mechanics, tactics, and claims still needing checks.
- Compare all listed weapon or equipment stats side by side. Missing stats show as dashes, damage ranks by DPS then raw damage, and missing multipliers compare as neutral 1×.
- Add a Button Controls overlay nested under Map Terrain. Hover a button or linked tile to trace what it controls, and group controls that share a tile.
- Document where each guide’s game rules come from and how to review them as the game changes.
- Correct cross-floor stair arrows by using actual stair-join markers instead of decorative stair sprites.

- Add a Defense Guide under Guides. It checks trench, wall, hedgehog, wire, mine, and PAVN advice against installed game definitions and changelogs, and labels unverified tactical assumptions.
- Explain what Cover 35 means in the defense guides, show how trench turns can interrupt an internal blast path, and document movement-mode effects for wire and the tile-entry landmine trigger.
- Add enemy pathing guidance to the Defense Guide, including Incursion engineers, zombie wall climbing, and fast-climbing Xenos and anomalies.
- Update helicopter controls in Ground School and Flight Simulator: A/D steer through 32 headings, W/S fly along the nose, and Q/E sidestep. Show aircraft-specific turn rates and replace the old quarter-turn controls.
- Explain the 2.5 U Soporific sleep threshold and its narcotic effects in Medical Reference. Clarify that in-game Chemical Dispensers require a medically trained loadout.
- Update Defense Guide for bear traps, wire wrecks, land mine structure damage, and Zombie Survival's spawn protection around a closed base with its flag planted.
- Clarify that trenches protect people rather than equipment, illustrate blast paths through a two-row zigzag trench with three-tile runs, and explain how to funnel attackers into covered routes. Use “barricade” for low barriers throughout the fortifications guide.
- Add large, clickable defense plan examples for covering an approach, funneling attackers, and keeping a fallback line.
- Turn the Defense Guide checklist into six interactive objectives with completion tracking.
- Match the game’s 32-step aircraft turns in the flight simulator, including each aircraft’s speed-scaled turn rate and the 80% top-speed setting.
- Explain that hunger slows trench digging during preparation.

- Add a Trait Reference under Guides with the traits used by each class, their game-defined effects, and a dedicated note for communicating with deaf characters.

- Add a Classes guide under Supply Planning with game-defined class kits, nested equipment, traits, effects, and mode/map filters. Each class is listed once; choose a mode and map to see its matching kit. Explain the three ways to be heard by a deaf character.

- Keep the helicopter from turning on the ground, reserve C and X for collective, and make available altitude and speed depend on rotor RPM and throttle.

- Make flight controls easier to select and operate. The aircraft picker now has a larger, full-width click target, and its keyboard navigation is left to the browser. Match pilot feedback with 84% starting throttle, a BAT-powered cockpit, remembered cabin/nav light switches, directional speed differences, visible hover bob, and a green starter light after engine start.

- Give Flight Simulator its own Discord link preview and remove the green border around its home logo. Check page metadata automatically before deploying.

- Stop Flight Simulator when the helicopter hits a wall, barrier, or pink hover obstacle on its current floor. The crash dialog shows the hitbox and the extra square behind the tail rotor. Reset to try again.

- Start Flight Simulator on page load and make the Little Bird turn smoothly to match the compass.

- Make the flight map scroll more smoothly by drawing only the visible terrain and updating it in sync with the helicopter.

- Smooth flight movement using the aircraft's acceleration and 8% per-tick idle drag, with the Little Bird reaching the game's 5 tiles/second top speed. Match rotor RPM to the runtime's N1 gate and load droop, use pilot-plus-fuel weight, and show the 90% lift red band separately from the 98% normal-flight green band.
- Make flight map travel match the aircraft's 20-tick speed conversion, reveal lower floors through transparent void tiles, and correct the EGT redline boundary. Remove the extra rotor sweep ellipse.
- Fix blank flight simulator hover callouts, keep them in the viewport, and improve their contrast.
- Use the real Hybrisa Prospera floor data in Flight Simulator, with a grid-aligned helipad centered under the aircraft at tile 287,186. Switch the map from floor 2 to floors 3 and 4 as altitude increases, with the preceding floor shown beneath it in parallax. The Little Bird rotor, compass heading, and caution-panel readout now match their in-game placement and direction.
- Remove the extra throttle slider below the cockpit gauge; throttle remains controlled by the up and down keys.
- Make rotor motion visible, prevent ground movement, link airspeed to map movement, show altitude parallax, and add hover callouts for gauges, cockpit controls, and master caution lights with the active warning causes.
- Reserve a dedicated top band for the flight status header so it no longer overlaps the cockpit displays.
- Scale the flight simulator map to 64-pixel tiles, size helicopter art separately from its collision footprint, and match the in-game gauge and caution-panel placement.
- Explain in-game blood pack setup in triage. The live trainer now states that it does not yet simulate transfusion, instead of implying its pack controls are present.
- Clarify that V alternates active hardpoint sets, with an XM27/Hydra example.
- Correct Flight School default aircraft controls: hold I to start, C to climb, Space to fire, B for weapon safety, and V to switch hardpoint weapons. Clarify reported 81% lift and 92% heat rules as approximate pilot guidance.
- Expand Fortifications’ cover table to include partial and low sandbag walls, bunker walls, and pillbox low walls. Identify barricades whose game definitions have no person-cover percentages.
- Show the generic cover ratings and durability of wooden, metal, and upgraded metal barricades, separately from person-cover and blast-shelter values.
- Group Ground School and Flight Simulator under Flight Training on the home page.
- Add a full-viewport helicopter flight simulator with hand-built instruments, real-time controls, and game-data-based aircraft profiles.
- Open Flight School’s full cockpit dashboard and hover over or tap a gauge or caution light to see its explanation.
- Open Flight School’s Cockpit Dashboard tab for larger views of each gauge and explanations of its readings and caution lights.
- Find Flight School under Guides for helicopter startup, cockpit screenshots, landing, fuel planning, and game-verified heat and load rules.
- Triage Training and Triage Trials show a screen-size notice at phone-sized resolutions and pause any active run until you return to a larger viewport.
- Open Triage Trials from the homepage’s Medical group or below the Live case selector in Triage Training.

- Trauma kits treat field wounds in Triage Training and still repair organs at an eligible surgery site. Field treatment uses one kit charge. Surgical line and synth-graft can treat wounds while the patient is standing.
- Open Triage Training directly from the homepage, below Medical Reference. Practice revival and mixed injuries, or read the triage, body zone, and surgery lessons in Medical Reference.

- Read Osteracil fracture durations in minutes and seconds on the Advanced tab. The dose calculator opens directly on its inputs.
- Use the Advanced tab in Medical Reference to calculate game dose duration, healing, and overdose thresholds. Compare splinted and unsplinted fracture doses by location.
- In Triage Training, click the patient with an empty hand for CPR. Ready and secure the defibrillator in hand, use the circular action indicator, and end the run from the top left. A revived patient stays down for treatment.
- Follow fracture healing, eye and brain treatment, and Ketamine knockout timing in the live trainer. Chemistry batches now follow the game’s reaction order and catalyst checks. Medical Reference clarifies dose duration and common misconceptions.

- See the mixture temperature after every recipe step. Adding or transferring reagents now adjusts the temperature before reactions are checked in Chemistry Recipes and Chemistry Practice.
- Start a Triage Training case with any supported treatment. Use the scalpel and follow-up tools on the aimed zone, and see how much medicine clears and how much damage heals on each game cycle.
- Choose a case at the top of Triage Training and see the revival countdown above the patient during the run.
- See a brief fade when navigating between pages in supported browsers. Reduced-motion settings skip the fade.
- Find homepage tools in grouped panels with larger icons. Fortifications is under Guides.

- Plan ATM and QM purchases from the homepage. Choose a class, see prices and delivery fees, and split purchases into ordered deliveries. Save plans, share a link, or export a PNG.
- Keep local catalog requests in sync when the development site reloads.
- Preview PNG exports from the map, ATM / QM, and Loadout Builder. Copy the image directly or download it as a file.
- Show one continuous underline across the arrow and label on item detail back links.

- See clearer tile grids and aligned attack diagrams in Fortifications, with new comparisons for pillbox firing slits, solid walls, and entrances.

- Use the site’s green link colors for both new and previously visited links.

- Find map items by partial name. Exact and whole-word matches appear first when a tile contains several matches.
- Combine map filters with CDDA-style syntax, use category shortcuts such as `c:g` for guns and gear, and explicitly search for props such as doors, windows, and furniture. Open the Advanced Search guide under the map search box.

- Pack pills and bottles from saved Chemistry Recipes into loadouts, or use a compatible recipe to fill a liquid container.
- Add compatible weapon attachments with their purchase prices, see matching magazines first when packing, and load magazines onto weapons in the planner.
- Fill in gear that comes with an ATM or QM purchase and duplicate a packed item without searching for it again.

- Search the map with shorthand like C4, HF2, and Dex+, or look for a specific cash amount. Broader searches such as “medical,” “weapon,” and “tool” find relevant supplies and equipment, including items in containers.

- Choose a map and floor before loading the viewer. See an animation while the map loads.
- Add padding inside the map and floor picker.
- Load the map list separately and build detailed overlays as needed for faster startup.
- Copy the map URL to share the current floor, center position, and zoom. The coordinate readout labels the cursor tile and camera center separately.

- Browse and search the game’s reagent effects in Medical Training, including which reagents have each effect.

- Open Fortifications from the homepage to compare bullet cover, blast damage, and fragments in interactive diagrams with connected trench sprites on grass.
- Compare blast protection for a person and a supply crate inside or outside fortifications.
- See connected wall sprites and compare sandbag or concrete walls placed at a trench lip.
- Keep the Fortifications dropdown and slider within the controls panel.
- Correct how Inaprovaline affects oxygen damage and pain in the medical and chemistry references.
- Clarify what Dexalin Plus, Peridaxon, Epinephrine, and other medicines do in game.
- Run live Triage Training cases at normal, half, or quarter speed. Pause under the Gruntz Mapper logo and use the HF2 training log to follow doses, absorption, and damage healed.
- See page-specific titles and descriptions when sharing Gruntz Mapper links. The homepage preview now describes the map, item, loadout, chemistry, and medical tools.
- Learn to prioritize field stabilization, coordinate treatment, and follow the live HF2 as it updates. Added medical reference notes distilled from community guides.
- Look up medicine uses, stock doses, overdose thresholds, and common community mixes in the Medical Reference tab.
- Search the Medical Reference for community mixes such as IB+, a combination of Coag and Dex+.
- Open Medical Training to a brief guide to the first steps as a medic, common medicines, surgical substitutes, and revive blockers.

- Heat and chill mixtures in Chemistry Practice, including the Ketamine and Firefighting Foam recipes. Grind mineral sheets, extract selected foods, or juice produce into a beaker. Add the same steps to shareable recipes.

- Mix Ethanol from hydrogen, carbon, and oxygen in Chemistry Practice and recipe previews. You can also dispense Ethanol directly.

- Learn the five-minute revive window, how CPR can extend it, and where on the HF2 to confirm that revival is no longer possible.

- Learn how to recover a donor limb from a deceased human, prepare the recipient’s stump, and reattach the matching part and side.

- Use the blood compatibility chart in Medical Reference to match a donor pack to the patient’s HF2 blood type. The Triage Training medical pouch shows two full O− blood packs.
- See why surgical line and synth-graft stop after treating half the matching damage on a limb.

- Check blood level before defibrillation and learn when a patient needs a transfusion to stay stable after revival.

- Learn how surgical line and synth-graft can lower damage faster than shock attempts while preparing a patient for defibrillation.

- Learn to add brute and burn damage on the HF2 and get the total below 200% before attempting defibrillation.

- Practice giving Dexalin early when the HF2 shows damaged lungs, before oxygen damage starts to climb.

- Practice reading HF2 organ findings alongside vitals and Chemical Contents, including a bruised-liver and overdose case.

- Practice spotting rising oxygen damage on the HF2, using Dexalin, and checking for blood loss or lung damage on follow-up.

- Learn when medicine can save time over surgery, and practice choosing Coagulex, Imidazoline, or Alkysine from HF2 scanner findings.

- Learn why pain control matters during surgery on an awake patient, and practice recovering from a pain-related failure in the Eye Repair drill.

- Practice moving medical tools between hands and inventory while scanning, treating, and rescanning a patient.

- Practice selecting the exact body part before treating a patient, with feedback on side, limb, and surgery-zone mistakes.

- Learn Gruntz medical care with an HF2 triage guide, left and right body-zone treatments, worked examples, and surgery lessons.

- Preview and download chemistry recipes as PNGs with ordered steps, quantities, notes, and mixture results.

- Create and share Gruntz chemistry recipes with steps for mixing, removing and transferring reagents, and making pills or filling bottles. Save recipes in browser folders or share them by link or JSON.

- Practice making and packaging in-game medicine with a Chemical Dispenser and ChemMaster on the new Chemistry Practice page.
- Move the beaker and pill bottles between hands, inventory, and machines, and practice filling, labeling, and ejecting pill bottles from the ChemMaster.
- Search the chemistry practice medicine catalog for effects, recipes, and ingredient sources. Get ATM precursors and Wey-Chem Plus supplies, refill empty medicine bottles, and transfer individual reagents through the ChemMaster.
- Limit Chemistry Practice to obtainable treatments with a documented in-game use. Show dose references and overdose thresholds where available, including splint and scanner guidance for Osteracil.
- Include a player-reported 1 U starting dose for Alkysine while keeping the stock pill amount visible.
- Use Freeform mode to practice chemistry without recipe instructions or a completion target.
- Give the homepage two destinations, Map Viewer and Items, and use the G on a green background for the logo and favicon. Retire the two temporary icon galleries.
- Browse game item definitions by category, search them by name, or filter to fixed placements and container contents on a specific map.
- Open any catalog item on its own page to see its game definition, parent definitions, and fixed map placements.
- Align the Items back link and underline its label for a single navigation control.
- Show fixed item counts per map and link directly to those items in the map search. Spacecash uses a single catalog entry with dollar totals per map.
- Show each placement on its own line when selecting a map tile, with scrolling for long lists.
- Show C4 as an alias for plastic explosives and match it in the item catalog search.
- Show the source game build in the attribution footer on each page and at the bottom of the map viewer’s left sidebar.
- Add Equipment and Weapons pages with sortable comparison tables by equipment slot and weapon type.
- Filter each comparison column independently. Select an item's matching count to compare distinct items with the same stats on the current page.
- Find related variants at the top of an item's detail page.
- Return from item details to the page you came from with your search and filters intact.
- Plan gear by equipment slot in the Loadout Builder. Search for items, pack containers, and keep a draft in your browser.
- Start a loadout with a class and game mode. Filter classes by map and prefill their starting equipment, packed items, and attachments.
- Show packed pill bottles on one line with their pill count.
- Show free slots in loadout containers and let players hide or reveal their contents.
- Show how the current loadout changes armor by body location, melee force, and base ranged damage.
- Include packed weapons, blades, and grenades in loadout weapon stats. Show throw impact and base blast damage from the game definitions.
- Color loadout items by their source. Pick between available sources and track ATM and quartermaster costs, including per-item shares of bulk orders.
- Put remove controls alongside gear names, including for items inside nested containers.
- Attach webbing to compatible clothing and pack its own inventory separately from the armor's slots.
- Show movement penalties from worn gear and wielded weapons in loadout stats.
- Align weapon stats in a comparison table, with compact cards on small screens.
- Show melee attack timing, estimated ranged DPS, and ammo penetration where the game defines those values.
- Show melee and ranged damage as Raw (DPS) with whole-number DPS in loadouts, PNG exports, and weapon comparisons. Throws and blasts show damage per event.
- Use matching weapon tables in the builder and image export, with separate Δt columns for melee and ranged attack timing.
- Keep purchase totals and item source messages from overlapping in loadout images, and let the disclaimer wrap as one paragraph.
- Name loadouts, save them in folders, and import or export loadouts and folders as JSON.
- Share loadouts by link or export a PNG with stats, equipment callouts, and a condensed gear list.
- Show matching source colors on loadout image callouts, gear names, and the source legend.
- Use a solid silhouette with wearable callouts in rows from head to boots and put the seven carry slots in order below the figure.
- Undo and redo loadout edits with buttons or Ctrl+Z and Ctrl+Y.
- Disable packing into containers with no room left.
- Group same-name gear in the loadout picker and show sources available across its compatible variants.
- Group equivalent item variants on one catalog page, combine their fixed map counts, and search all placed variants from the map link.
- Use comparison cards with collapsible filters on smaller screens.
- Shade the full hull footprint of valid Little Bird, Huey, and Cobra landings in dark blue. Each north–south or east–west option checks tail clearance and open sky in both headings.
- Check the full tail-rotor hitbox for every helicopter, including tiles beyond the game's landing mask.
- Add Safe and Clearable buttons to the Aircraft overlay. Clearable shows where a helicopter could land after blocking props are removed and labels that assumption on the map.
- Add a Gruntz Mapper home link above the plan name in the fullscreen viewer's left sidebar.
- Add a Callout tool for pointing to one tile and placing text at another, with five font sizes.
- Show the selected design on the full-map drawing shortcut with a small stamp badge. The planning toolbar keeps its stamp icon.
- Use black labels and icons on bright green buttons and selected controls.
- Add a Stamp tool with searchable icons, single-letter and digit marks, and filled, outlined, or bare stamps sized in tiles.
- Give the X17 riot charge its own search result and exclude it from C4 searches.
- Center the planning gallery’s icons in their markers, with smaller letters tucked into the bottom-right corner. Big tents use the house option, USCM grenades use the baseball option, and helipads keep their H markings.
- Add a purple Hazards toggle in both map views, with Low, Medium, and High visibility switches. Hazards share a dashed outline only when one danger radius reaches another hazard's tile, including through a chain. The group uses its highest rating.
- Add a Merged hazard view that shows one large rating icon per danger area. Hover over an icon to highlight its area. Click an area to pin the highlight and click it again to clear it.
- Use a circle with L for Low hazards, a diamond with M for Medium hazards, and a triangle with H for High hazards. Merged icons are sized by rating.
- Show each hazard tile's own rating on its individual icon, including inside higher-rated bubbles.
- Preview distinct Low, Medium, and High hazard icons on the Map Icons page.
- List matching item names as bullets in the search marker’s color, with a count for each item found more than once. Hover to see the list, or tap or click to keep it visible briefly.
- Include fixed starting contents of toolboxes, lockers, crates, and equipment holders in search, including items nested inside them.
- Treat `c4` and `explosive - plastic` as the same search.
- Replace Items with a Search visibility switch and separate red, orange, and yellow markers for the three most recent searches.
- Add ATMs under Named Locations. They appear as pulsing sky-blue markers on their floor.
- Add an Other toggle under Props for furniture, controls, and remaining props. It draws centered pink squares two-thirds of a tile wide.
- Add a Vegetation toggle under Props. It draws plants as pink tiles with the six diagonal lines used for the weakest walls.
- Add a Hover Obstacles toggle under Props. It draws features such as trees and streetlights as solid pink circles two-thirds of a tile wide.
- Mark climbable blocking props with three dark pink diagonal lines that align across shared tile edges.
- Draw blocking props above the floor and beneath walls, doors, and other fixtures.
- Show blocking props such as crates, barrels, vehicles, and floodlights as pink tiles under Map Visibility → Props → Blocking.
- Recolor the Planning switch brown.
- Call the right-hand display controls Map Visibility in both viewers.
- Start in Pan when entering planning mode in the full-screen viewer.
- Add planning overlays for open space, solid floors, and walls one floor above. Orange wall highlights use the same HP patterns as the wall legend.
- Start a fresh plan from the planning tools, with a warning before discarding changes that aren’t saved in the plan library.
- Show or hide drawings with the Planning overlay. Opening a plan or entering planning mode reveals them automatically.
- Use a light inner border for unbreakable walls and solid shuttle parts. Breakable shuttle walls now show their 12,000 HP pattern.
- Show wall strength directly on map terrain. Unbreakable walls share a dark inner outline, and breakable walls use the same diagonal pattern for each HP value across all maps. Toggle the wall and drawing color legends independently.
- Match the full map's wall strength legend to the diagonal patterns shown on the map, and show the legend once in narrow PNG exports.
- Draw fillable creeks in a lighter blue than ordinary water.
- Give Khe Suong and Sorokyne Strata green jungle ground, with darker olive mud.

- Center a small door icon over each glass-door edge bar and keep separate panes on the same tile visible. Glass doors in wall runs or at counters can keep their centered bars and icons.
- Draw handrails, road barriers, and low barricades as dashed ochre bars, accounting for their placement offsets when choosing the edge.
- Hide floating rails on edges with open space on both sides.
- Include pickup deployable barriers in item searches.

- Align door bars with their walls and keep parallel doors separate. Doors and shutters in the same wall opening can still form one continuous line.
- Show light gray elevator platforms and an elevator icon on every floor they serve, with a small home icon on the starting floor.
- Show translucent stair icons on open-space tiles directly above or below stairs, with an outlined arrow pointing toward the stair.

- Keep adjacent fence runs separate when they belong to different connection families, including the three parallel barriers in Hybrisa.

- Show item markers only for active search results, and let the Items toggle show or hide those matches.
- Size the solid circles for item search results to half a tile across.
- Label zoomed-in spacecash search dots with full amounts such as `$1000`, using slightly larger, uniform text and a subtle shadow.
- Label a lone spacecash record without a denomination as `$1`.
- Show how many items match a search on each tile when zoomed in. Cash searches still show dollar amounts.

- Align isolated fence segments with nearby walls, including the vertical fence at Soro (131,93).

- Add a crowbar beside covered manhole ladders and show three design options in the map icon gallery.

- Show tile coordinates in the full-map view on hover or tap. Click or tap to inspect the terrain and placed objects.
- Draw fixtures that start broken with faded, split bars and slash any map icon they use. Popped inflatable walls and rickety ladders keep the floor visible beneath their slashed icons.
- Render solid shuttle parts as walls, including where they sit on top of passable flooring.

- Let fence, door, and window bars turn at corners and connect to adjacent walls.
- Show intact inflatable walls on the map with the inflatable icon when zoomed in.
- Draw doors and gates as center-third bars and windows as thinner bars where the map defines floor underneath. Keep full squares where no floor is defined.
- Show fences as thin yellow bars over the floor color, following fence runs and corners.
- Mark crowbar-access manhole entrances with the ladder icon on a muted sage tile.
- Show the chosen icons for doors, gates, stairs, ladders, and elevators when zoomed in. Long gates get one mark across their opening.
- Focus the map icon gallery on doors, gates, stairs, ladders, and elevators, with previews sized for wide gates and hatches.
- Draw a dashed five-tile radius around each pulsing extraction marker, centered on the site's anchor tile.
- Size location and search circles to the tile. Enlarge location names, add a text shadow, and stack names that overlap.
- Restore the spawn and extraction switches under Named Locations and add a Loiter switch. Show Loiter as a static sky-blue dashed ring with a six-tile radius.
- Center the Loiter label below its ring, with room to flip above near the bottom of the view.
- Show named locations and active search matches as small pulsing circles.
- Keep dropship side hatches aligned with the hull on both sides of the ship.
- Mute door access colors and align double doors and wider blast doors with their actual openings.
- Color doors bright green for unlocked, yellow for uncertain, orange for controlled, and red for locked or welded. Use door behavior and control links to determine the color.
- Add a temporary `/map-icons` gallery for comparing map feature symbols at two tile sizes.
- Draw Map Terrain and built-in fixtures as solid grid squares and simplify the overlay controls to Map Terrain, Items, and Named Locations. Hide furniture, appliances, vegetation, and decals from the map.
- Keep the simplified map tiles and structure marks sharp when zooming and exporting PNGs.
- Classify door-window wall pieces as windows and door controls/buttons separately from doors in the simplified map view.
- Keep airlock signs and popped inflatable doors from being drawn as actual doors in the simplified map view.
- Render door, window-edge, and door-control markers at the map record's size and offset, draw doors/windows above overlapping props, and choose a full-tile airlock as the shared door symbol.
- Keep water and lava from becoming generic terrain representatives, use neutral representative sprites for floors and walls, and prevent cached map data from surviving deployments.
- Use the simplified tile palette by default in the home and full-map views, with shared representative sprites for walls, doors, windows, trenching classes, and placed objects.
- Add a red Delete color action to custom color dialogs; deleting the active custom color falls back to the first standard color.
- Set the default blue edge label to Concrete Palisade and the purple edge label to Metal Barrier, including a one-time update for saved default labels.
- Include the enabled planning color legend and wall strength legend in desktop full-map PNG exports, positioned in the lower-right and lower-left corners respectively.
- Allow adding multiple custom planning colors, each with its own saved category and tool labels.
- Add a temporary `/icons` reference page with numbered icon and letter combinations for every structure, emplacement, and explosive, including recommended choices and alternatives.
- Add PAVN Type 6, USCM M40, and generic explosive planning markers; use a 9-tile outer safety radius except for the PAVN grenade, which keeps the existing 9×9 safety zone.
- Add a little vertical separation between the title, map/floor, and tile reference in phone PNG exports.
- Make plan loading and file actions available without choosing a folder; surface saved plans first on phones, auto-load imported plans, and save unnamed or uncategorized plans into an `Uncategorized` folder.
- Lay out phone PNG exports like the mobile map preview, with visible legends at the top and plan/map details plus tile coordinates at the bottom; keep export labels within the image bounds.
- Match the main page overlay selector row height and label size to the full page map view.
- Limit cash, item, and name search results to the currently selected floor, and show that floor in the result summary.
- Standardize shared UI colors, borders, spacing, sidebar sizing, and control-height tokens so related buttons and panels use common style values.
- Add a dedicated `/map` page that shows only the selected map, fits it edge-to-edge along the limiting viewport dimension at minimum zoom, supports closer zoom on phones, and carries the current map and floor in its URL. On wider screens, allow both sidebars to stay open together, place the color legend to the right of the lower-right drawing controls, and place the wall-strength legend to the left of the lower-left pan control. On narrower screens, keep the sidebars exclusive, show the color legend across the top in two truncated columns, pack the wall key into two or more columns, and center the floor/history controls below both legends. Floor buttons stay fixed at the top center; separate Undo and Redo buttons flank them while planning mode is active. Planning mode adds a 1–9 layer status strip below the floor controls: the selected layer is highlighted, visible layers remain at normal contrast, and hidden layers stay legible with diagonal strikes. It also adds thumb controls for panning and the current drawing tool and a separate Erase button above the drawing tool. Its sidebars provide map selection, search, overlay toggles, vertical planning tools with titled plan layer and color cards, and an always-available Export PNG button below the color card; Export PNG and Planning mode buttons share a 40px height. Layer visibility and legend buttons are inset and centered. A blurred scrim protects the map on narrower screens. Use browser Back to return to the mapper.
- Support two-finger pinch zoom on the map, keeping the map anchored beneath the gesture while zooming.
- Make the search clear control immediately remove matches and dots. Show wall strength above map objects as seamless magenta tiles with black diagonal dashes that align across adjoining walls: solid is strongest, then types get 2, 3, 4, and more dashes as strength falls. Keep planning marks above the overlay and show its key only when Show legend is enabled.
- Update search examples to “cash”, “fuel”, and “tool”; clearing search removes result dots, and the Items overlay controls both item placements and their search markers.
- Show filled, named planning-color chips with black text; let users edit category and freehand/edge/fill labels, persist them in the browser, and display capitalized legend names with sample freehand, edge, and fill marks in the viewport and PNG export.
- Keep scheduled map redraw callbacks bound to the visible canvas while rendering high-resolution export canvases separately.
- Rerender PNG exports at high resolution with at least 32 output pixels per map tile, and scale emplacement labels with their tiles so they stay readable when zoomed out and grow when zoomed in.
- Add more space between planning color swatches.
- Center emplaced-gun labels inside their directional triangle markers.
- Tint the structure and explosive dropdown markers with the selected planning color, and use aiming-direction triangle markers for emplaced guns so they remain distinct from circular explosives.
- Move the planning color swatches below the plan layers and apply the selected color to new structures and explosives, including their toolbar icons. Dragging a structure or explosive now moves its preview with the cursor until release places it.
- Place Flag beside Freehand, Edge, and Fill; color all four drawing-tool icons and flag markers with the selected ink. Make the structure selector place the chosen structure like the split explosive control.
- Scale explosive center markers to fill their tile at high zoom while clipping them to the tile boundary, and extend the split caret to the button's right edge.
- Keep Erase at the far right before Undo, Redo, and Clear; confirm before clearing a planning layer; put emplacement labels inside contrast-backed circles; draw helipads as outlines with a large H; and distinguish pillboxes with rounded rectangles.
- Anchor scroll-wheel zoom to the cursor position over the map.
- Normalize planning toolbar label sizing, including the split explosive control.
- Add right-side spacing after the explosive label before its dropdown divider.
- Add nine planning layers with layer 5 as the default. Selecting a layer does not change other visibility unless solo mode is active; the selected eye stays on. In solo mode, clicking another eye shows that layer alongside the selected one and exits solo mode. The layer button then offers to show the remaining layers; visible eyes use the selected green. Fills stay beneath other marks within each layer.
- Prevent browsers from reusing a stale homepage after a deployment by disabling storage for the root and HTML entry point.
- Source spawn and extraction zones from map definitions and give them separate toggles under Named Locations.
- Style planning dropdown menus with the site's dark palette and readable light text.
- Let explosive placements include or omit their blast-radius planning boxes while keeping the center marker.
- Erase individual tiles from merged planning fills while keeping the remaining connected fill and its shared outline.
- Merge overlapping and touching same-color planning fills into shared regions, and add undo/redo buttons plus Ctrl+Z/Ctrl+Y shortcuts.
- Let the explosive planner place C4, fuel-cell, or landmine markers with distinct center colors and the same planning zones.
- Turn the planning overlay toggle into a multi-select menu with persistent choices for open spaces below and current-floor wall outlines; pre-render terrain overlays for smooth redraws.
- Move Plans to the first position in the planning toolbar and center the custom color picker symbol.
- Allow middle-button dragging to pan the map both in and out of planning mode while preserving left-button drawing and panning.
- Add placeable M2, M60, flamethrower, and sentry emplacements with directional firing arcs using the ranges and angles from the game definitions.
- Add 6×6 helipads and long helipads in both 4×11 and 12×4 orientations to planning structures.
- Show the plan name as the heading and the map name alone as its subheading; use that plan name for saves and share links, and annotate PNG exports with the plan, map, floor, and visible tile coordinates.
- Keep planning controls a consistent size when they wrap across display widths, and preserve the map center when entering or leaving planning mode.
- Add compressed, copyable plan links that load shared plans directly, with an 8,000-character limit and JSON fallback for larger plans.
- Add a planning explosive stamp with a 9×9 danger boundary, crossed 3×5 blast zones, and a 3×3 likely-break area.
- Render mostly opaque fill annotations beneath all other planning annotations, regardless of draw order.
- Raise the shared maximum map zoom so regular viewing and planning mode can zoom in to 32×.
- Attribute GRUNTZ and its game content to RocketWerkz, link the official game page, and clarify the mapper is an independent fan project.
- Add browser-local plan folders with named subplans and JSON import/export for individual plans or complete folders.

- Add a planning overlay that highlights open terrain on the floor below while excluding underground walls.

- Expand planning mode with panning, freehand and fill drawing, direction-based, color-aware tile-edge drawing, a structure palette, named flags, persistent annotations, and drawing controls; remove the redundant default-floor note from map information.
- Anchor named flag markers to their exact tile and improve flag-name input contrast.

- Open each map on floor 2 by default.
- Start with terrain, structures, and named locations visible; remember overlay choices in browser storage.
- Remove the separate water placement overlay toggle and legend.
- Show named locations on the correct one-based game floor by converting their zero-based spawn layers.
- Render varied atlas smoothing textures across wall and terrain families instead of repeating one variant across large areas.
- Render available atlas sprites on closed wall terrain cells, including Sorokyne Strata's rock walls.
- Add a matching SVG favicon and social preview metadata for shared links.
- Build map data into a static deploy bundle and add Cloudflare Workers Static Assets configuration.
- Keep selected floors independent and compare native rendering against the supplied in-game references.
- Decode every floor's native turf, environment, area, and placement streams so Khe Suong floors 1 and 2 show their own cave and river layouts.
- Show game floors as 1–4 while mapping them to zero-based GMAP data, remove the unused all-floors control, and use working search examples.
- Added project goals and scope documentation in `docs/project-goals.md`.
- Replaced the generic map mockup with a local Quasar viewer for Ahwoo Gruntz's four current maps.
- Read native map placement coordinates and named locations from the installed game data, with floor toggles, cash search, and PNG export.
- Load only the selected map's compact placement data and cache floor/category rasters for faster redraws.
- Removed the map-preview and coordinate-validation prompts from the viewer.
- Highlight the tile under the pointer and ignore map inspection clicks after a drag.
- Decode the native GMAP turf grid and show it as the map base, with placement overlays off by default for a clearer view.
- Chemistry recipes now track named lab containers, reagent sources and source containers, ATM/QM package costs, pill bottle counts, and the bottles kept for a loadout.
- Chemistry recipes start with a 120 U lab beaker and let you add or remove named containers; making pills now packages them into pill bottles in the same step.
- Add an unlinked local replay page that uses saved decoded captures to play, pause, step, scrub, and inspect recorded unit positions over map terrain.
- Show decoded capture events in a searchable, type-filtered replay log with ten-second paging, map markers for located events, and expandable event payloads.

