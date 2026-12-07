# Live triage simulation

Open the Triage tab from Medical Training or go directly to `/triage`. Choose the revival or mixed-injury case at the top. The patient is ready to examine and the first valid treatment starts the simulation. A scan is optional. Use Play for normal speed or the ½× and ¼× buttons under the Gruntz Mapper logo to start or resume the clock manually. Pause freezes CPR, active treatments, and medicine processing. End run at the top left resets the patient and inventory so the case can be repeated.

In a live revival case, the countdown over the body starts at **5:00**. It follows game time, reflects extensions from CPR, and disappears after revival or expiry. Use an empty active hand on an eligible patient for CPR. Click the held defibrillator to ready it before use and secure it before storage. The action ring shows time remaining with the tool in the middle. Casualties stay lying down after revival.

The HF2 opens when the run starts. Use the normal inventory, hand, and body-zone controls. Alt-click a pill bottle to take a single pill. Use the patient with the pill or injector in the active hand. The **Training medicine log** shows medicine already in the blood as well as doses you give. Watch the configured metabolism rate, units cleared and damage healed on the last cycle, and the running totals. Clearance estimates assume no further doses and a living patient. Compare drugs by repeating the same case and treating at the same game time.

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
