# Live triage simulation

Open the local `/triage` preview and choose the revival or mixed-injury case at the top. Use Play for normal speed or the ½× and ¼× buttons under the Gruntz Mapper logo. Each starts a new run or resumes the current run at that speed. Pause freezes the game clock, including CPR, active treatments, and medicine processing. End run resets the patient and inventory so the case can be repeated.

In a live revival case, the countdown over the body starts at **5:00**. It follows game time, reflects extensions from CPR, and disappears after revival or expiry.

The HF2 opens when the run starts. Use the normal inventory, hand, and body-zone controls. Alt-click a pill bottle to take a single pill. Use the patient with the pill or injector in the active hand. Under the HF2 readouts, **Training medicine log** shows each medicine given during the run, how much is still awaiting absorption or in the bloodstream, and how much damage that medicine healed. Clearance estimates assume no further doses and a living patient. Compare drugs by repeating the same case and treating at the same game time.

## Checked rules

| Rule | Game evidence |
| --- | --- |
| Simulation clock | The engine uses 20 ticks per second. Each patient is processed every 40 ticks. Changing training speed preserves the order and intervals of game ticks. |
| Pills | The stomach transfers medicine to the bloodstream on the first metabolism cycle at or after the 200-tick absorption delay. A new swallowed dose restarts the delay for the contents already in the stomach. |
| Injections | The game defines the dose per use and total payload on the item. An instant injector puts the dose into Chemical Contents immediately. |
| Metabolism | Effects run before the reagent is reduced by its metabolism rate. Effects stop while the patient is deceased. The normal effect per cycle is independent of dose for the modeled damage medicines. An increased dose can prolong the effect or trigger overdose. |
| Brute and burn medicines | Bicaridine and Kelotane heal 1 point per cycle, Meralyne and Dermaline 1.5 points, and Tricordrazine 0.5 points per matching physical track. Physical healing is distributed in proportion to each limb's damage. |
| Oxygen and toxin medicines | Dexalin removes 2 oxygen damage per cycle. Dexalin Plus clears the current oxygen damage each cycle. Tricordrazine removes 0.5 oxygen and 1 toxin damage per cycle. Dylovene removes 2 toxin damage per cycle. |
| Coagulex | While present, Coagulex suppresses external blood loss and lowers each internal bleed rate by 268 centi-units per cycle. It can close internal bleeds. It does not instantly bandage external wounds. |
| Field treatment and revival | The preview uses the loaded item times and values for suturing, splinting, trauma kits, burn kits, and the defibrillator. CPR has the loaded duration, cooldown, and window extension. A defibrillator applies its healing before testing whether the patient can return. Epinephrine extends that healing when at least 1 U is consumed. |

The sources are the installed `HealthTuning.xml`, `Reagents.xml`, `CarrierReagents.xml`, item definitions, and the installed engine's `MetabolismSystem`, `HealthCycle`, `SutureRules`, and revival methods. The preview fixes the patient starting state and uses default, unmodified treatment timings. It approximates circulatory decline and natural recovery. Bleed rates for the training patients are chosen for repeatability. Blood transfusions, organ-specific injury and medicine effects, sedation, most surgery operations, and randomized complications are outside this live preview.
