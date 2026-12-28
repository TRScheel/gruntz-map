# Review of community survival tips

Research date: 2026-12-09  
Game data reviewed: installed Gruntz definitions under `Content/Core/Defs` and the local Core runtime reference in `/tmp/gruntz-core-ref.il`. The runtime dump is private scratch material and is not included in this repository.

This is a fact-check and an editorial proposal, not a transcription of Discord. Community tactics are labeled as tactics. I checked claims against the installed build where possible; a definition can establish what is configured, while claims about how it feels or what wins a round may still need a live reproduction.

## Status key

- **Confirmed:** supported by current game definitions or the traced runtime behavior.
- **Qualified:** broadly right, but only for a particular item, character, trait, damage source, or game mode.
- **Tactical advice:** a reasonable player recommendation, not a guaranteed game rule.
- **Unverified:** the supplied claim needs a targeted in-game reproduction or a deeper code trace before it should be presented as fact.
- **Incorrect as written:** the current definitions contradict the wording.

## Expanded suggestions for the New Player Guide

This is a broad menu for review, not a promise that every point belongs on the first screen. The short beginner checklist should prioritize survival and communication; specialist tactics can be folded into expandable sections or linked guides. “Confirmed” describes mechanics checked in this pass. “Tactical” means useful advice without a guaranteed game rule. “Needs check” should remain out of factual guide copy until reproduced or traced.

### Before leaving spawn

1. **Learn the map controls.** Open the map, switch floors, and identify your team, medical area, supply area, and current hold. This is a basic orientation step; keep the exact controls close to the site’s map guide.
2. **Ask where the group is going.** Find out the hold, fallback route, and who is coordinating the move. A good location depends on the round and team plan.
3. **Check your starting kit.** Learn where your weapon, ammunition, medical items, and role tools are before contact. Class kits change with mode and map.
4. **Top off food and water while safe.** Hydration affects recovery, and severe dehydration can stun you. Food and hydration systems are easy to overlook during a fight.
5. **Know the nearest medical and resupply points.** Ask before moving out so you are not guessing while injured or low on supplies.
6. **Say that you are new.** The sprout marker and a short message help teammates know when to explain local procedures or give you a simpler task.

### Weapons and staying out of the firing lane

7. **Use cover and get prone when firing from a line.** Prone helps with suppression and can reduce some blast damage, but it does not make you immune to bullets or every explosion.
8. **Check the fire modes on your actual weapon.** Not every weapon supports semi-auto, and fire-mode effects vary. Use the mode that fits the weapon and the team’s call.
9. **Keep your weapon pointed down the assigned lane.** Avoid crossing teammates’ lines of fire; ask where they are aiming before moving in front of a firing position.
10. **Do not crowd an emplacement or turret’s firing lane.** The automated or mounted weapon’s targeting behavior varies, so treat the path in front of it as dangerous.
11. **Carry the ammunition you need, not the whole reserve.** Keep spare boxes and loose ammunition at the team’s supply point, away from the main firing position.
12. **Use melee selectively.** It can be useful against an isolated slow enemy or when reloading would be riskier. Weapon damage and class bonuses vary, so do not assume one melee weapon is best for every target.
13. **Treat scopes and specialist weapon advice as equipment-specific.** Scope effects and friendly-fire modifiers depend on weapon, class, and firing conditions; they are not universal guarantees.

### Fire, explosives, and dangerous supplies

14. **Keep fuel and ammunition away from fire and the active firing position.** Multiple containers and ammunition types have cook-off behavior; their blast strength differs.
15. **Keep an extinguisher accessible and learn its safety control.** Standard and mini extinguishers start with safety on. Switch it off when you need to use the extinguisher; do not leave it off as a blanket rule.
16. **Treat fuel cells as a major hazard.** A full fuel cell has C4-strength authored blast values and a much larger fire aftermath. Do not shoot or move one casually.
17. **Check what is around a grenade target.** Explosions can hurt nearby teammates, damage structures, and ignite other hazards. Do not throw into a crowded or unknown area.
18. **If a live grenade lands outside your trench, stay down inside it.** The trench can reduce blast and fragment damage when its lip interrupts the path from the explosion to you; prone shelter is stronger than standing shelter in the current dug, sandbagged, and concrete trench definitions. Climbing out to retrieve the grenade gives up that protection and brings you closer to the blast. The trench does not make the explosion harmless. Treat this as a practical rule for live explosive grenades, not smoke grenades.
19. **Call out fires and dangerous supply piles.** Warn nearby players, move clear, and ask an experienced engineer or teammate to handle disposal. Do not tell beginners to detonate hazards as cleanup.
20. **Do not run through flammable supplies while on fire.** The safer advice is to avoid spreading fire into supplies; the exact ignition chain depends on the fire and object, so avoid promising that every object ignites on contact.
21. **Store spare ammunition away from heat and the fighting line.** Use a designated storage area when the team has one. Exact safe distances and cook-off thresholds remain item-specific.

### Injury, medicine, and helping teammates

22. **Use a health analyzer to check injuries you cannot see.** It can identify bleeding and other findings that need medical attention; it is not a substitute for treatment.
23. **Tell the team when you are hurt, where you are, and what you need.** Early, specific calls make it easier for someone to find and help you.
24. **Stop moving on a serious leg injury when possible.** Ask someone to drag you or bring help; movement can make some injuries worse.
25. **Do not ignore blackouts, weakness, or a falling oxygen reading.** Check your status and get medical help. Internal bleeding and organ injuries can be hard to judge by appearance.
26. **Drink before dehydration becomes severe.** Water is plentiful on many maps, but the location varies. Hydration affects more than movement.
27. **Learn where your medical supplies are before you need them.** Health analyzers and first-aid items can be useful to non-medics when the class has room.
28. **Do not improvise a dose from a chat tip.** Medicines can have different effects and overdose limits; use the Medical Reference or ask a medic.
29. **Make room for medics to move through the defense.** A clear route and a callout about casualties are useful team practices; the exact trench and cover layout belongs in the Defense Guide.

### Hold, barriers, and team defense

30. **Follow the team’s hold plan instead of building a new one alone.** A position is only as useful as its coverage, supply routes, fallback, and coordination.
31. **Call out a breach, fire, or approaching group early.** Do not assume somebody else has seen it.
32. **Stay behind barriers and keep the firing line clear.** Barriers can be damaged, bypassed, or attacked; they are not a guarantee of safety.
33. **Close a barrier after passing through if the team relies on it.** The exact open/closed behavior varies by barrier type, so the site should show the applicable examples.
34. **Do not treat wire as a solid wall.** Wire is an obstacle or delay whose effect varies by type and enemy. Use the Fortifications guide for placement and values.
35. **Keep a fallback route and know when to use it.** Disengage when the line is failing rather than waiting until the escape route is blocked.
36. **Keep ammunition and fuel behind the line, not beside it.** Protect supplies from fire and avoid making the defended position more hazardous.
37. **Let engineers know when repairs or reinforcement are needed.** Give them space to work; do not assume that shooting a barrier repairs it.

### Mode-specific callouts to review separately

38. **Zombies:** break sight lines and regroup when overwhelmed; learn which doors, walls, and barriers can delay or redirect them. Wall climbing and barrier interactions vary by target and map.
39. **Xenos:** check vents and vertical routes when securing an area. Vent access and climbing depend on the caste and map. Acid from dying Xenos needs a focused code check before presenting it as a general rule.
40. **Anomaly:** keep extinguishers accessible and coordinate emitter placement. Emitter activation effects, Geiger-counter sound behavior, and the suggested four-emitter layout need direct checks before being taught as mechanics.
41. **Incursion/PAVN:** learn the current enemy’s armor, weapons, and route behavior before using advice about incendiary ammunition, hand shots, or trenches. These are mode-specific tactics, not general combat rules.
42. **Extraction:** listen for the team’s move order and leave together. Spawn pressure and structure damage vary by mode and phase, so avoid claims that every extraction behaves the same way.
43. **Sappers and engineers:** explosive distance, barrier type, and reinforcement choices matter. Keep detailed demolition and construction instructions in a specialist guide.

### Items to keep out of the general guide until verified

- “Every magazine with one round explodes,” “shooting any fuel container always detonates it,” and other blanket cook-off claims.
- Fixed safe distances based on screen width, or advice to run off-screen and assume an explosive is safe.
- “Always use semi,” “scopes guarantee accuracy,” “suppressors make you inaudible,” or “pistols fire as fast as you click.”
- Exact enemy durability, extraction spawn patterns, acid exposure, emitter speed changes, Geiger-counter noise, and guaranteed pathing tricks.
- Advice to throw explosives to dispose of hazards, store grenades in unusual pouches, or replace role equipment without explaining the tradeoff.

The original four user suggestions remain the opening checklist. One direct adjustment: extinguishers start with safety **on**, so say “keep one accessible and learn to switch the safety off when you need it,” not “always leave safety off.”

## Claim review

### Fire, fuel, and ammunition

| Community claim | Status | Finding and editorial treatment |
|---|---|---|
| Running while burning can ignite nearby ammunition, explosives, or fuel and start a chain reaction. | Qualified | The definitions include multiple cook-off families and fire spread. The precise claim that a burning character ignites every named item just by running past it was not established from the definition files reviewed. Keep the safety advice, but say to keep flammables away from fire and active combat rather than promising a particular chain reaction. |
| Full fuel cells explode harder than C4. | Incorrect as written | In `Explosions.xml`, full `Explosion.FuelCell` and `Explosion.C4` have the same authored blast dose, falloff, brute scale, delimb settings, and concussion values. The full fuel cell has a much larger and longer-lived fire stage. Good replacement: “A full fuel cell has a C4-strength blast and a much larger fire aftermath.” |
| Fuel cells can kill or dismember nearby people and set off secondary hazards. | Confirmed / qualified | The full-cell blast is high enough to kill, delimb, or gib within its authored damage bands. Its large fire stage can create further hazards around nearby cook-off objects. Avoid promising an instant kill at every distance. |
| Ammo boxes, grenade boxes, fuel cells, and some loose magazines have cook-off behavior. | Confirmed | `Structures.xml`, `Storage.xml`, `Explosions.xml`, and weapon definitions contain cook-off variants for these families. Box and magazine effects differ substantially in strength. Phrase this as a hazard, not as all ammunition exploding identically. |
| A magazine with even one round will always blow up. | Unverified | The cook-off ladder has light, medium, and heavy states, but the specific claim that one remaining round always arms the cook-off was not established by the definitions alone. Do not publish the “one round” certainty until the arm threshold and empty-magazine path are traced or reproduced. |
| Nearby heat can cook off ammo without a direct hit. | Qualified | Cook-off is not limited to direct bullet damage; fire/heat systems can arm cook-off items. Exact proximity, heat thresholds, and which storage contents are reached depend on the item family and runtime rules. Avoid a blanket distance rule until tested. |
| Shooting fuel cells or flammable storage is dangerous. | Tactical advice | Sensible warning, but “shooting any flammable storage always causes an explosion” is too broad. Some containers and contents have distinct damage, fire, and cook-off behavior. Advise against firing into stored hazards unless the player knows what is inside and intends to destroy it. |
| Grenades can launch, injure, kill, or damage defenses. | Confirmed / qualified | Explosion definitions support damage, delimbing, knockback, and structure damage. Results vary by grenade, range, cover, and target. This is a strong general safety tip. |
| An extinguisher should always be carried and its safety should always be off. | Mixed | Carrying one is useful advice. `Items.xml` defines both the standard and mini extinguisher with `Safety StartOn="true"`. Always leaving it off is not a game requirement and could cause accidental discharge. Recommend keeping one accessible and switching it off when needed. |

### Weapons and firing

| Community claim | Status | Finding and editorial treatment |
|---|---|---|
| Machine-gunners should never use AUTO; SEMI is always better. | Incorrect as a universal rule | Weapons define their own available modes, delay, scatter, and accuracy. The M2 Browning is Auto-only in its definition; the M60 has weapon-specific scatter tuning. “Use semi” cannot apply to a weapon without semi mode, and the better mode depends on weapon and task. Teach players to check their gun’s modes and fire deliberately. |
| Semi-auto reduces spread without reducing fire rate. | Qualified / unverified as a universal rule | Weapon definitions provide different fire modes and scatter settings. A universal comparison across all guns has not been established. Keep this as weapon-specific advice only after checking the relevant gun. |
| A scope always increases accuracy and guarantees aimed body zones. | Incorrect as a universal rule | Scopes and traits have separate effects. `Traits.xml` gives Marksman scoped friendly-fire and cover modifiers; other classes have different values. A scope on a gun does not itself prove all of the listed benefits. Any aim-zone behavior should be tied to the weapon, trait, and shot mode that supplies it. |
| Scoped Marksmen cannot hit allies; all soldiers have lower friendly fire while scoped. | Qualified | The Marksman trait has `ScopedFriendlyFire Percent="0"`; Veteran and Soldier have nonzero values (`67` and `90`). That is a specific trait-based modifier, not immunity for all classes. Phrase the benefit as class-dependent and do not promise a universal guarantee. |
| A suppressor makes enemies unable to hear the gun. | False as a universal claim | In build `0.1.8419.0+73b39c4cd`, a suppressed shot still emits quieter noise. Sound-blocking walls and its reduced noise field limit which PAVN can hear it; a rifleman that hears the shot still receives the exact firing tile. A suppressed hit gives a guessed tile that gets less accurate with distance. Do not call suppressors inaudible or say they always hide the shot location. |
| Pistols can fire as fast as the player can click. | Unverified / weapon-specific | Fire delay and input handling are weapon-specific. The supplied statement should not be generalized without testing each pistol or checking its firing path. |
| Melee is better than shooting a few slow zombies and useful when out of ammunition. | Tactical advice | This is a practical play suggestion, not a universal DPS fact. Melee damage and attack timing vary by weapon, trait, and target. Link to the weapons comparison or melee guide instead of promising a universal best weapon. |
| Most combat classes have a combat knife in a boot, and some deal bonus melee damage. | Qualified | Starting equipment varies by class and game mode. Traits can modify melee damage. The Classes page is the right place to show actual kits; avoid “most” unless the current mode’s loadouts have been counted. |

### Posture, injury, and survival

| Community claim | Status | Finding and editorial treatment |
|---|---|---|
| Go prone on the frontline to improve accuracy and reduce friendly fire. | Qualified | Posture affects combat and exposure, but the supplied global wording is stronger than the checks completed here. Cover and traits also affect the result. Recommend prone when firing from a line, while explicitly avoiding the claim that it prevents every friendly-fire hit. |
| Prone halves blast damage. | Qualified | Runtime `BlastRules` uses a 50% prone multiplier only when the target is not on the blast-origin tile and has the resting state. Other blast mitigation can also apply. This is conditional protection, not a general promise. |
| Prone prevents a character falling through one-tile holes. | Unverified | This unusual movement interaction needs a direct runtime/pathing reproduction. Don’t put it in a beginner guide before testing. |
| Thirst slows movement, blocks natural blood recovery, and can eventually make a character pass out. | Partially confirmed | Character needs definitions include hydration decay and increased hydration use while digging. Runtime needs rules can stun at the Dehydrated state, and medical runtime rules gate natural blood recovery by hydration. A movement penalty and a direct “passes out” threshold were not confirmed in this pass. Safer wording: “Severe dehydration can stun you and affects recovery; drink before it becomes urgent.” |
| Internal bleeding can be hard to notice, cause oxygen damage, and become fatal. | Confirmed / qualified | Medical and health rules support this chain. Chems can mask symptoms, so checking the analyzer/status is useful. Avoid saying every instance follows the same pace or is undetectable. |
| Moving with an unsplinted fracture worsens injury. | Qualified | Injury and movement rules can aggravate injuries; exact effects depend on injury/body part. Advice to stop moving and ask for help is safe. Avoid a detailed causal chain unless tied to the precise injury rule. |
| Health analyzers help identify bleeding and serious injuries. | Confirmed | The health analyzer reports status and injuries. This is a strong beginner tip and belongs in the guide. It does not replace treatment or establish every diagnosis. |
| Blood cannot be self-administered. | Unverified / interaction-specific | Blood containers, IVs, and interaction rules need a direct check before stating this as a blanket restriction. The Triage Training describes how to administer blood to another patient; it does not validate every self-use case. Omit pending reproduction. |
| Webbing goes on clothing rather than armor and gives up to five flexible slots. | Qualified | Clothing attachment and webbing capacities are item-specific. The repository’s Classes page and installed clothing definitions should be used for exact capacity. “Up to five” should name the particular webbing variant and how to open it in the UI. |

### Enemy behavior and mission phases

| Community claim | Status | Finding and editorial treatment |
|---|---|---|
| Extraction is more dangerous: spawns continue, structures take extra damage, and the colony breaks down. | Mode-specific / partly unverified | Spawn pressure and structure damage are mode/phase settings, not universal rules. Check each game mode’s phase definitions before publishing numbers or a general warning. A short “follow the extraction call; don’t linger” is reasonable tactical advice. |
| The horde punishes players for holding too long with pincers and surges. | Mode-specific / tactical | Director behavior is mode-specific and may choose attacks based on the round. Avoid promising a fixed sequence. Describe team awareness and a fallback plan instead. |
| Drones have been heavily reworked and are tougher than they look. | Unverified / version-sensitive | This is a balance observation with no stable numeric claim supplied. Omit from evergreen guide copy unless the current mode has a specific, documented health/damage comparison. |
| Dying Xenos spray acid and leave pools; standing close is dangerous. | Needs focused source check | The supplied definitions include caste-specific behavior, but this pass did not trace acid emission and pool exposure end to end. Treat as unverified until the relevant death reaction, projectile/pool definitions, and damage rules are connected. |
| Medical scanners do not work on Xenos. | Needs focused source check | Scanner target restrictions were not confirmed in this pass. Don’t state that scanners are human-only without checking their target filter and Xeno health components. |
| Zombies can attack adjacent tiles; barricades should be layered with players behind them. | Qualified / tactical | Zombie melee and structure behavior are defined separately from player pathing. The general idea of standing behind a barrier is sound, but range and barricade damage vary. The Defense Guide should own detailed hold layouts. |
| Zombies cannot cross gaps but can climb walls, and will break route blockers. | Confirmed with conditions | `ZombieCharacters.xml` defines wall climbing, doors, chase routes through destructible blockers, and structure attacks. These are not interchangeable: walls can delay or redirect but are not always permanent barriers. See `.worklog/game-fortifications/enemy-pathfinding.md`. |
| PAVN can be funneled with trenches, but engineers can fill pits, cut wire, breach, or bridge routes. | Confirmed for PAVN/Incursion | The behavior and limits are described in the existing pathfinding research note and Incursion definitions. This is advanced defense-guide material rather than a basic survival tip. |
| Xenos prefer attacking walls over barricades. | Unverified / caste-specific | There are different Xeno path capabilities and target rules. No single preference should be applied to all castes without tracing target selection. Don’t publish this as a universal rule. |
| Vents let Xenos appear inside otherwise sealed positions; destroy them. | Qualified / caste- and map-specific | Some Xeno definitions have vent or duct transit behavior. Whether a particular vent is usable depends on its state, map, and caste. The useful advice is to check nearby vents when defending a sealed room, not to assume every vent is active. |
| Caves provide predictable kill hallways and zombies do not use black tunnels. | Tactical / map-specific | This is a location and mode strategy, not a general pathing rule. Mention only on a cave/map guide after checking the map and current mode. |

### Anomaly, barricades, and hold-building tactics

| Community claim | Status | Finding and editorial treatment |
|---|---|---|
| Always carry an extinguisher while hunting the ghost; keep the group together and place emitters so they are not a trip hazard. | Tactical advice | Useful, readable advice for Anomaly mode. Make the mode explicit. |
| Running through emitter beams catches fire, and turning emitters on speeds the ghost. | Needs in-game reproduction | The supplied tips assert these exact interactions, but they need to be checked against emitter definitions and Anomaly AI. Do not publish as verified until that is done. |
| A Geiger counter only makes noise while in hand. | Needs in-game reproduction | The exact held-versus-stored sound behavior was not checked. This is too specific for the general beginner page. |
| Open barricades are smaller and fail to stop a horde; unfold them to protect a position. | Qualified | Barricade states have different dimensions/coverage. The exact claim should name the barricade and the state. Practical advice to close a barrier after passing through is safe, but it should not imply all barricades block every enemy. |
| Report a broken frontline and ask for fire/engineer support. | Tactical advice | Strong team-play guidance. Keep it concise and avoid shaming language from the source post. |
| Engineers shooting barricades are repairing them. | Incorrect as a general interpretation | A player shooting a barricade is not necessarily repairing it. The likely intended action is using a repair tool/material; rewrite as “give engineers room to repair barriers” rather than describing shooting. |
| Use multiple rows of barriers, stay behind them, and go prone. | Tactical advice | This fits the existing Defense Guide. The guide should explain spacing and firing lanes rather than copy an unverified “multi-row is always best” rule. |
| Fire on a zombie spreads fire to its tile and can spread further. | Qualified | Fire definitions have spread behavior, but the exact “zombie tile ignites” chain depends on the fire source and target state. Keep the practical warning: fire can spread; avoid using it near stored ammunition or fuel. |
| Break line of sight and take a known escape route when overwhelmed. | Tactical advice | Good beginner advice; no exact mechanics need to be promised. |
| Choose a hold with limited entries, hardpoints, supplies, retreat routes, and positions to fire from. | Tactical advice | Useful as a checklist, but map-dependent. Do not tell new players to establish a hold alone or override the team’s existing plan. |
| Clear explosive hazards by throwing them into a corner and detonating them before building. | Unsafe / reject | This is dangerous as beginner advice. It can injure players, damage structures, and trigger nearby hazards. Recommend identifying and reporting hazards, then letting an experienced player handle disposal. |
| Zombies spawn in unused rooms or around corners, even outside caves. | Mode-specific / partly verified | A December 2026 update confirms Zombie Survival prevents spawns within 24 tiles of a closed base with its flag planted. That does not confirm the broad claim about all unused rooms or corner spawns. Keep the general claim unverified; explain the closed-base rule in the Defense Guide. [Official update](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-dcf02ac48.2080/). |
| Weld shut vents, build around roof edges, or leave a two-floor hole because it is safe to Xenos. | Map-/mode-specific, unverified | These are tactical engineering actions with major risk. They depend on construction, layers, Xeno traversal, and the exact structure. Keep out of the beginner guide pending a per-map/ability check. |
| Build a circle of at least four emitters to fight the Anomaly boss. | Tactical / unverified | The number and placement need a mechanic check and may vary by target. Keep this in an Anomaly strategy page, not the general guide. |
| Wire slows enemies and inflicts damage; use it in corridors outside barriers. | Qualified | Wire behavior and damage are defined, but effectiveness varies by wire type and enemy. The Fortifications page is the right home for exact effects. |
| Fireproof barricades stop fire spread. | Qualified | There are fire-resistant barricade variants, but the claim depends on the exact barrier and fire rules. Link the Fortifications guide rather than generalizing to every fireproof variant. |
| Sentry guns do not shoot friendlies, but allies in the firing lane can obstruct or be hit by fire. | Needs focused source check | The sentry targeting and projectile hit rules need to be checked together. Do not promise that friendlies are safe near an automated gun. For beginners, say to stay clear of its firing lane. |
| The M2 destroys barricades/walls in front of it, and can shoot down a floor. | Qualified / placement-specific | Weapon penetration, target selection, and vertical firing depend on its mount and configuration. Keep detail in the weapons/fortification pages after a focused check. |
| Walls should replace barricades at unwatched entrances. | Tactical advice | Context-dependent. Walls delay or redirect some enemies but may be breached or climbed. Encourage coordination with the team’s plan instead of a universal build order. |
| Fire spreads between Z levels; wetting nearby tiles slows it. | Needs focused source check | Fire definitions and fluid interactions include spread/wash parameters, but vertical spread and water suppression were not traced in this review. Verify before publishing exact claims. |
| Generators can be wired to APCs; power storage must be charged and configured. | Technical / specialized | This is beyond a new-player survival page. Direct readers to engineering help after validating each connection step against the current power system. |

### Incursion and specialist-role tips

| Community claim | Status | Finding and editorial treatment |
|---|---|---|
| Incendiary M41A ammo makes PAVN roll and pause to extinguish fire. | Mode-/ammo-specific, needs reproduction | The effect may be useful, but exact stun and return-fire timing should be checked in the PAVN combat behavior. Mark as a player tactic until tested. |
| Firebombs cannot be picked up and thrown back, and can disable a squad. | Needs focused source check | Throwback interaction and AI reaction were not checked. Do not publish “only throwable” or squad-wipe guarantees without checking the current store and item behavior. |
| Shooting PAVN hands can disarm them because gloves have no armor. | Needs focused source check | This combines armor, hit location, weapon damage, and AI behavior. The claim should be tested against current PAVN equipment and aim-zone rules before it is taught. |
| Sappers should run off-screen before using C4/fuel cells, then go prone. | Qualified / tactical | Explosive range and falloff vary. Prone mitigation has the conditional rule described above. “Off-screen” is not a reliable safety distance. Use the explosive’s measured blast range and stay farther away than that. |
| Firing over a barricade damages it except when standing directly next to it. | Needs in-game reproduction | This exact firing/structure interaction was not checked. Do not tell engineers to use this as a repair rule. |
| Sandbags should replace barricades at all costs and fit emplacements, block grenades, and resist blast/fire. | Unverified and overstated | “At all costs” is opinion. The Fortifications definitions should be used for specific blast/fire values and placement/fit rules. The existing Fortifications page compares cover values; this is not an all-purpose replacement recommendation. |
| Replace a starter pack, laptop, and webbing immediately to maximize inventory. | Personal optimization | This is a loadout preference, not a survival rule. Starting equipment differs by class and mode, and tools may be important to the role. Keep it out of the general beginner guide. |

## Recommended beginner-page scope

Use the New Player Guide for things that help almost every new player:

- Stay prone when firing from a line, and stay behind cover.
- Carry a ready-to-use extinguisher; understand that the safety starts on.
- Keep spare ammunition, fuel, and other flammables away from the firing position.
- Drink water and check injury/status indicators before leaving safety.
- Carry a health analyzer if your class has room; ask for a medic when it shows a serious injury.
- Ask the team for the hold, fallback route, supply area, and medical area.
- Learn your current weapon’s fire modes and role before copying a specialist’s setup.
- Avoid moving explosives or dismantling hazards without an experienced teammate.

Keep detailed zombie/Xeno/PAVN pathing, hold construction, engineering, melee DPS, scope behavior, and Anomaly emitter tactics in their respective specialist pages. These are too mode- or equipment-dependent for the opening checklist.

## Sources checked

Installed game definition files (under `Content/Core/Defs`):

- `ConvertedItems.xml` — extinguisher size, safety default, and use properties; `Loadouts.xml` and `Storage.xml` — carried kits and backpack limits.
- `Characters.xml`, `Conditions.xml`, `HealthTuning.xml` — needs, conditions, and injury behavior.
- `Explosions.xml`, `Explosives.xml`, `Structures.xml`, `Storage.xml`, `FireTypes.xml` — blast, fire, and cook-off families.
- `Traits.xml` and weapon definitions such as `M60.xml`, `M2Browning.xml`, and `Mk19.xml` — class modifiers and weapon-specific fire/scope settings.
- `ZombieCharacters.xml`, `EastCharacters.xml`, `XenoCharacters.xml`, `AnomalyCharacters.xml`, `AnomalyCreatures.xml`, and the game-mode files — enemy traversal and mode-specific behavior.
- `Loadouts.xml`, `Clothing.xml`, and `Storage.xml` — role starting kits, webbing variants, and carrying capacity.

Existing repository research: `.worklog/game-fortifications/enemy-pathfinding.md`.

The local Core runtime dump was used to confirm the conditional prone blast multiplier and the severe-dehydration stun. It remains outside the repository. Claims labeled **Unverified** should stay out of public-facing copy until the listed runtime or in-game check is completed.
