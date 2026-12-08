# Live triage simulation

Triage Training and Triage Trials mimic the in-game desktop interface. The simulator shows a notice in portrait viewports up to 600 CSS pixels wide and landscape viewports up to 1024 × 500 CSS pixels. If the notice appears during a run, enlarge the window and resume the simulation.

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

## Triage Trials

Open Triage Trials from the homepage or use the Triage Trials button below Live case in Triage Training. The same difficulty and seed reproduce the case order, injury values, and deadlines. Trials run for ten game minutes. New patients arrive even while treatment is in progress.

| Difficulty | Starting patients | Reinforcement interval | Opening injuries |
| --- | ---: | --- | --- |
| Easy | 1 | 2 min | A conscious patient with field wounds. Later revival cases have generous treatment windows. |
| Medium | 2 | 2 min | One conscious casualty and one deceased patient with roughly 236–246 combined brute and burn damage. The deceased arrives with 135 seconds to treat and revive. |
| Hard | 3 | 1 min | Three deceased patients with severe brute and burn damage, broken hearts, and 45, 80, and 113 seconds left on their original revive windows. After repairing the heart, each still needs damage treatment even with Epinephrine. |
| Impossible | 4 | 1 min | Four deceased patients with major brute and burn injuries and broken hearts. All four original windows run out within 41 seconds. One can be saved with prompt wound care and surgery. Saving all four is impossible with one medic. |

### Surgical capacity

With the supplied tools and portable bed, opening an intact rib cage, repairing the heart, and shocking takes at least 32.75 game seconds. Field treatment, tool switching, closing the site, and mistakes can add to that. Hard has a demonstrated three-patient rescue path that takes 98.25 seconds of timed actions, with the first new casualty arriving at 60 seconds.

For Impossible, even treating all four original deadlines as 41 seconds and allowing CPR on broken hearts cannot save everyone. By second 52, no more than one surgery and shock can have finished, no revived helper can have woken up, and the next patient has yet to arrive. With one rescue, the other three each need at least two four-second CPR actions to survive past second 52. The minimum total is 32.75 plus 24 seconds, which exceeds the time available. Delaying the first rescue past second 52 also fails. Keeping all four alive through an additional seven seconds needs at least sixteen seconds of CPR. These are timing bounds for the simulated cases.

Press **T** and send **cpr**, then **Shift+middle-click** the patient who needs CPR. The selected conscious patient helps if available, otherwise another available conscious patient takes the assignment. A helper follows the same CPR action time and cooldown as a medic and stops once the recipient is up, expires, or the helper cannot continue.

Press **T** and send **good to go** or **ok**, then **Shift+middle-click** a conscious patient who is free to leave. Patients sent to the frontline leave the treatment area. The score shows patients who needed revival and are alive, patients lost, and total time contributed by patients on the frontline. Two patients on the frontline for one game minute contribute two gun-minutes.
