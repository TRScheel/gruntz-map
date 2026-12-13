# Chemistry and medical parity audit

Checked against the installed Gruntz build **2026.12.08.0114**. The review used the Core content manifest, the definitions it loads, and the Core assembly from that same installation. It covered the trainer’s chemistry recipes, stock dose references, reaction and medical runtime rules, and the supplied player preparation guide. The browser checks exercised Gruntz Mapper with the installed data. Multiplayer timing and vendor behavior still need live game verification.

**Current-build follow-up (2026.12.13.1210):** The latest install’s reagent definitions and the December 3 official update confirm Soporific causes sleep at 2.5 U in the bloodstream and has narcotic impairment. The full medical/chemistry parity audit below remains specific to the older build above; it has not been rerun against the new runtime.

## Chemistry

The Core manifest declares **202 reactions**. All **34** recipes offered by Chemistry Practice matched their installed amounts, ingredients, catalysts, and temperature bounds. The practice list now follows the game’s reaction registration order. The game checks catalyst requirements before firing, then sizes the whole batch from the available ingredients. A reagent can satisfy a catalyst requirement and also be consumed as an ingredient in that same batch. The remaining 168 definitions include drinks, food, non-practice liquid reactions, entity products, and special effects.

A heated beaker **keeps its temperature after ejection** in this build. The runtime heats the mixture itself. Ejection preserves it, and added liquid changes the temperature by volume, rounded down to a tenth of a degree. The site previews a full heating step immediately. The in-game heater changes temperature at 2 °C per second while powered, running, and loaded. Diethylamine and Ketamine both need a mixture at 100 °C or higher when their reaction fires. If a cold addition drops it below 100 °C, heat the mixture again. [Ahwoo chemistry update](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-be9b4103b.1484/).

### Player recipes

The yields below are Gruntz quantities. The replay followed the player’s stated order and used the installed liquid reaction rules. Peak volume includes incoming reagent before the reaction, so check the vessel. The ordinary, large, and high-capacity beakers hold 60, 120, and 500 U respectively.

| Player recipe | Verified batch result |
| --- | --- |
| ATD | 60 U Arithrazine, 120 U Tricordrazine, and 120 U Dylovene. It makes sixteen pills at 3.75 + 7.5 + 7.5 U. Peak input is 330 U before the ChemMaster removal. |
| IA | 320 U Imidazoline and 160 U Alkysine. That is **32** pills at 10 + 5 U. The written sequence peaks at 640 U. Split it into two half batches to fit a high-capacity beaker. Half the written ingredient amounts yield sixteen pills. |
| MeraBica | 240 U each of Bicaridine and Meralyne after the 20 U Inaprovaline removal. That is **32** pills at 7.5 + 7.5 U. The full sequence peaks at 500 U. A half batch yields sixteen pills at the same dose. |
| KeloDerm | 240 U each of Kelotane and Dermaline. That is **32** pills at 7.5 + 7.5 U. The full sequence takes 480 U of capacity. A half batch yields sixteen pills at the same dose. |
| Dexalin Plus | 120 U plus 20 U leftover Dexalin, which the guide removes. It makes sixteen 7.5 U pills. Peak input is 140 U. |
| Coagulex and Tricordrazine | Equal 20 U quantities of the three Coagulex ingredients produce 60 U. One 60 U bottle each of Dylovene and Inaprovaline produce 120 U of Tricordrazine. |
| 500 U MeraBicaOxyTric blend | The separate preparation yields 145 U Meralyne, 145 U Bicaridine, 70 U Oxycodone, and 140 U Tricordrazine after removals. The blend fills a 500 U vessel. A pressurized canister holds 480 U. A full refill of an empty 90 U autoinjector transfers up to 90 U, enough to explain why the guide tops the canister back up. |

The abbreviated Ketamine walkthrough lacks enough detail to confirm its total yield as written. Refill availability still depends on the specific item, vendor, and role.

## Medical rules and player doses

All **28** reference overdose and critical overdose thresholds and all **15** listed stock amounts matched the installed definitions. Thresholds use the current amount in the bloodstream and trigger strictly **above** the listed value. A living patient processes a medicine every two game seconds. A pill becomes eligible for absorption after ten game seconds, then waits for the next metabolism visit. Active drugs apply their effect before that visit removes reagent. The final partial dose normally applies the full effect for that visit. A bigger dose of a damage-healing medicine normally buys more visits. It can also cause overdose.

| Claim | Finding in the checked build |
| --- | --- |
| Inaprovaline holds the heart or prevents all critical oxygen damage | It suppresses oxygen damage caused by Severe or Horrible pain and has a pain reduction effect. Dexalin’s `Oxygenating` property suppresses the separate critical-state oxygen term. Check for blood loss or organ damage separately. Only the strongest active pain reduction applies. |
| Regular Dexalin lasts longer than Dexalin Plus | **True for the stock doses.** Both clear at 0.20 U per visit. The 15 U stock Dexalin pill gives 75 visits after absorption. The 1 U stock Dex+ injection gives five. At equal bloodstream amounts, duration is equal. Dexalin removes 2 oxygen damage per visit. Dex+ clears the current oxygen track each visit. |
| About 1 U Coagulex or the guide’s 1.5 U pill is enough | **Plausible, injury-dependent.** They give five and eight visits respectively. Each visit suppresses external blood loss and can reduce an internal bleed rate by 268 centi-units per limb. The injury and active effect determine whether the bleed closes. A stock autoinjector delivers 15 U. The “one tick through a blood bag” instruction still lacks a measured dose. |
| 1–2 U of each IA ingredient can help | **Supported for limited damage.** One unit of Imidazoline gives five visits at up to 1 eye damage healed each. One unit of Alkysine gives 20 visits at up to 3 brain damage healed each. The 10 + 5 U pill is a player recipe. Check the Eyes and Brain readings to size the treatment. |
| Ketamine helps suppression, and adding Oxycodone makes 8 U the blackout threshold | **Suppression claim confirmed.** Ketamine cuts incoming suppression by 80%, Oxycodone by 40%, and together leave 12% incoming. The explicit knockout check starts at **10 U Ketamine itself** and applies four game seconds on each qualifying visit. Oxycodone has no explicit sedative threshold of its own. Other effects or injuries may still account for the reported blackout. [Ahwoo suppression update](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-32f9fa078.1480/). |
| Peridaxon repairs bruised organs | It suppresses organ complications while active. Its stock pill contains 7 U and clears at 0.05 U per visit. Follow the organ damage reading and use the relevant repair when indicated. |
| 15 U Osteracil covers any splinted fracture | **Confirmed.** One splinted hand or foot needs 90 visits, an arm or leg 180, the head 300, and the torso or groin 360. At 0.04 U per visit, a fresh splinted fracture needs **3.6–14.4 U**. One dose works on all current fractures concurrently. Unsplinted progress is slower and can need up to 24 U. [Ahwoo fracture update](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-2ebecf47f.1523/). |
| Two stock doses are safe, or 30 U is safe if divided into clicks | **False as a general rule.** Two immediate 15 U Meralyne injections total 30 U, past its 25 U critical threshold. The bloodstream total and timing control the result. Syringe buttons select delivery amounts. [Ahwoo dose controls](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-ba4cbac21.1423/). |
| ATD treats overdoses and radiation | The blend heals toxin damage, with Tricordrazine also treating other damage tracks. It leaves the offending reagent to clear separately or be removed. Arithrazine treats toxin damage. Potassium Iodide reduces incoming radiation. |
| Iron has no standalone treatment effect | **Confirmed.** Iron has no effect property in these definitions. It still has metabolism and overdose values and is used in recipes. |
| 200% combined BRUTE and BURN is a hard defib cutoff | **False.** The game checks the revive window, blood above 122 U, head, body condition, and heart. A shock heals first, clears oxygen damage, then requires effective health above −100%. An eligible 1 U Epinephrine adds 20 healing points to each of brute, burn, and toxin. A successful shock adds 3–5 heart damage. A shock that reaches the health check and fails has a 25% chance to add the same damage. |
| Blood match chart | All **64** donor and patient pairings match the runtime. It follows basic ABO/Rh red-cell matching in this build. |

The player’s emergency mixes, mode preferences, and ratio for each canister are loadout choices. The game gives each detected reagent its own effect, consumption rate, and thresholds. The source provides no universal dose for all injuries or a single optimal mixture.

## Training coverage and remaining gaps

The trainer now follows the checked reaction priority and batch rules, strongest pain relief, fracture progress, Ketamine knockout, eye and brain healing, and the shock’s heart injury and eligibility rules. It exposes the supported treatments through the live HF2. It keeps the revived patient down and allows medicine while standing.

The trainer still uses repeatable wound fixtures and a local metabolism phase. It approximates knockouts from injury, circulation, drug overdose consequences, and surgical failure outcomes. The checks ruled in the reference behavior for blood compatibility and some organ effects. Full transfusion and dialysis workflows, anesthetic interactions, combat suppression, organ complications and random seizures, and surgical interruption remain outside the live trainer. Other game chemistry features such as vessel limits, side effects, machinery power and timing, and the complete reaction catalog remain outside the practice model.
