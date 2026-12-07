# Live triage simulation

Open Triage Training from the homepage, use the Triage tab in Medical Reference, or go directly to `/triage`. Choose the revival or mixed-injury case at the top. The patient is ready to examine and the first valid treatment starts the simulation. A scan is optional. Use Play for normal speed or the ½× and ¼× buttons under the Gruntz Mapper logo to start or resume the clock manually. Pause freezes CPR, active treatments, and medicine processing. End run at the top left resets the patient and inventory so the case can be repeated.

In a live revival case, the countdown over the body starts at **5:00**. It follows game time, reflects extensions from CPR, and disappears after revival or expiry. Use an empty active hand on an eligible patient for CPR. Click the held defibrillator to ready it before use and secure it before storage. The action ring shows time remaining with the tool in the middle. Casualties stay lying down after revival.

The HF2 opens when the run starts. Use trauma kits for untreated brute damage or bleeding, and burn kits for untreated burns. At an eligible open surgery site, a trauma kit can also repair an organ. Surgical line and synth-graft can treat field wounds while the patient is standing. Use the normal inventory, hand, and body-zone controls. Alt-click a pill bottle to take a single pill. Use the patient with the pill or injector in the active hand. The **Training medicine log** shows medicine already in the blood as well as doses you give. Watch the configured metabolism rate, units cleared and damage healed on the last cycle, and the running totals. Clearance estimates assume no further doses and a living patient. Compare drugs by repeating the same case and treating at the same game time.

In the revival case, take the scalpel from the surgery kit and use it on the aimed zone. The HF2 shows the cut or retracted site and the available follow-up operations. Choose a tool based on the current site and the patient's other injuries. You can pause, change the target, or treat other injuries between operations.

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
| Field treatment and revival | The simulator uses the loaded item times and values for suturing, splinting, trauma kits, burn kits, and the defibrillator. CPR uses the loaded duration, cooldown, and revive extension. On a living unconscious patient, it can reduce oxygen damage. A defibrillator applies its healing before testing whether the patient can return. Epinephrine extends that healing when at least 1 U is consumed. |
| Surgical access and repair | Operation and tool definitions determine valid actions, gate changes, and timing. The trainer assumes a portable surgical bed with normal lighting. It models skin access and closure, clamping, internal bleeding repair, fracture repair, and the supported organ repairs. |
| Fractures and organ medicines | Osteracil advances each fracture while present. Splints speed progress and the HF2 estimates the remaining dose and time. Alkysine heals up to 3 brain damage per cycle and Imidazoline heals up to 1 eye damage per cycle. Ketamine checks its own 10 U knockout threshold before metabolism. |
| Pain and Inaprovaline | The strongest active pain reduction applies. Inaprovaline reduces effective pain and suppresses the separate oxygen gain from severe pain. Oxygenating drugs suppress the critical-state oxygen term. The trainer uses the available injury and medicine data for pain and surgical failure. |

The sources are the installed `HealthTuning.xml`, `Reagents.xml`, `CarrierReagents.xml`, `SurgeryOps.xml`, item definitions, and the installed engine's metabolism, health, oxygen, surgery, and revival methods. The simulator fixes each patient's starting state and aligns processing to its own simulation clock. The fixtures approximate circulation and recovery. Blood transfusions, dialysis, organ complications, anesthesia, limb replacement, and treatment interruptions are outside this simulator. See the [parity audit](game-parity-audit.md) for verified recommendations and limits.

## Triage Trials preview

Open `/triage?preview=trials` in the development build or on the separate preview site. Choose a difficulty and seed. The seed link reproduces the patient order, wounds and deadlines for that difficulty. The ten-minute trial uses game time. A new patient arrives at 2:00, 4:00, 6:00, and 8:00 even if other cases are still in progress.

| Difficulty | Starting patients | Opening pressure |
| --- | ---: | --- |
| Easy | 1 | One urgent revival with time to use the HF2 and set up. |
| Medium | 2 | A conscious casualty can help with CPR while you treat the first revival. |
| Hard | 3 | The first revive deadlines are 7.75, 14.75 and 21.75 seconds from the start. Three consecutive seven-second defibrillator actions can beat them. A first response more than 3.75 seconds late misses the earliest deadline even if you choose four-second CPR. |
| Impossible | 4 | Two initial patients expire after 7.75 seconds. The fastest intervention that could extend either timer is four-second CPR. One medic cannot complete two in 7.75 seconds, and a revived patient cannot regain consciousness that early. At least one loss is guaranteed. |

Press **T** and send **cpr**, then **Shift+middle-click** the patient who needs CPR. The selected conscious patient helps if available, otherwise another available conscious patient takes the assignment. A helper follows the same CPR action time and cooldown as a medic and stops once the recipient is up, expires, or the helper cannot continue.

Press **T** and send **good to go**, then **Shift+click** a conscious patient who is free to leave. Patients sent to the frontline leave the treatment area. The score shows patients who needed revival and are alive, patients lost, and total time contributed by patients on the frontline. Two patients on the frontline for one game minute contribute two gun-minutes.
