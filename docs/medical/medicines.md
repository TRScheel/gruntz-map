# Medicines and administration

## Use and dose references

Amounts are in-game reagent units. Stock amounts describe what the checked item delivers, including one use of an autoinjector where listed. An OD threshold is a total in the bloodstream, including prior doses and ingredients in mixes. Consult live Chemical Contents and allow for absorption before redosing.
Use the site’s Advanced tab at `/medical#advanced` to estimate a dose from the live damage reading and the amounts already in the bloodstream or awaiting absorption. It also compares splinted and unsplinted Osteracil budgets.

| Medicine | In-game use | Checked example | OD / critical |
| --- | --- | --- | --- |
| Bicaridine (Bica) | Brute damage | 15 U stock pill | 30 / 50 U |
| Meralyne (Mera) | Brute damage | 15 U stock autoinjector use | 15 / 25 U |
| Kelotane (Kelo) | Burns | 15 U stock pill | 30 / 50 U |
| Dermaline (Derm) | Burns | 15 U stock autoinjector use | 15 / 25 U |
| Dylovene (Dylo) | Toxin damage | 15 U stock pill | 30 / 50 U |
| Dexalin (Dex) | Reduces oxygen damage in steps and blocks oxygen damage from critical condition itself | 15 U stock pill | 30 / 50 U |
| Dexalin Plus (Dex+) | Clears existing oxygen damage in one metabolism cycle and blocks oxygen damage from critical condition itself | 1 U stock autoinjector use. Community example is a 7.5 U custom pill | 15 / 25 U |
| Inaprovaline (Inap) | Prevents oxygen damage from Severe and Horrible pain and provides some pain reduction. An overdose can stun. | 30 U stock pill | 60 / 100 U |
| Tramadol (Tram) | Pain relief, including surgery preparation | 15 U stock pill | 30 / 50 U |
| Oxycodone (Oxy) | Strong pain relief. Check for other sedating medicines | 10 U stock pill | 20 / 30 U |
| Coagulex (Coag) | Bleeding and IB | 15 U stock autoinjector use. Community examples include 1.5 U pills and smaller individually measured doses | 30 / 50 U |
| Peridaxon (Peri) | Temporarily suppresses organ complications. Read the organ damage separately | 7 U stock pill | 15 / 25 U |
| Osteracil (Oste) | Fractures. Splint and use the FRACTURE readout to follow progress | Official patch notes give 15 U for a splinted fracture | 30 / 50 U |
| Epinephrine (Epi) | Adds healing during an eligible defibrillator revive and reduces pain | 5.25 U stock autoinjector use | 10.5 / 20 U |
| Imidazoline (Imi) | Eye damage | 10 U in the community IA recipe | 30 / 50 U |
| Alkysine (Alk) | Brain damage | 10 U stock pill. The community IA recipe contains 5 U | 30 / 50 U |
| Tricordrazine (Tricord) | Brute, burn, toxin, and oxygen damage | 15 U stock autoinjector use | 30 / 50 U |
| Ketamine (Ket) | Reduces incoming suppression by 80% on its own and provides pain relief. The knockout check starts at 10 U in the bloodstream | Guide suggests 5 U pills | 15 / 25 U |
| Soporific | Puts you to sleep at 2.5 U in the bloodstream and causes narcotic impairment | No standard dose recommended | 30 / 50 U |

The installed reagent and item definitions back the table. [Official fracture guidance](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-2ebecf47f.1523/), [official suppression and Ketamine guidance](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-32f9fa078.1480/), [official Soporific changes](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-0879a5c60.1950/). Use the site’s Medical Reference for additional reagents such as Arithrazine and the cryo treatments.

## Delivery and preparation

- Pills require absorption and the amount varies by product or recipe. Check the container and wait for it to appear on the live HF2 before assuming a dose failed. Give needed pills early during triage when practical.
- The standard syringe definition has 5, 10, and 15 U presets and a 15 U capacity. The injector in a pressurized canister is useful for rapid delivery. Inspect the selected transfer amount and mixture, since capacity and per-use doses vary. [Official dose controls](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-ba4cbac21.1423/).
- Use F1 to find reagents and reactions. Use the dispenser for base reagents and the ChemMaster to separate, bottle, or press pills. Refill compatible containers at their original vendor where supported. Concentrated blends save slots but make overlapping ingredients easier to miss.
- Examples from the chemical guides include Bicaridine from Inaprovaline and carbon, Dex+ from Dexalin, carbon and iron, Kelotane from silicon and carbon, and Peridaxon from Bicaridine and Clonexadone with a Phoron catalyst. The Coagulex and Osteracil recipes use **Coagulation Factor** and **Ossein Extract** respectively. These precursors and finished treatments are separate reagents.
- Dialysis filters reagents at the cost of blood. Check blood before and during treatment. Dylovene addresses toxin **damage**. Check its effect separately from the OD flag.

### Oxygen damage and pain

The installed Gruntz build `2026.12.08.0114` gives Inaprovaline and Dathwei the `Cardiostabilizing` property. The game’s pain cycle suppresses the oxygen damage that Severe and Horrible pain would otherwise cause, and the pain calculation uses the strongest applicable reduction across the active reagents. The HF2 heart reading tracks a separate organ injury.

Dexalin and Dexalin Plus have the `Oxygenating` property. The game checks that property separately to prevent the oxygen damage that comes from critical condition itself. Peridaxon has `Organstabilize`, which also bypasses the oxygen penalties from damaged lungs and impaired circulation while the reagent is active. These distinctions come from the game’s pain, oxygen, and metabolism rules as well as the reagent definitions.

### Other effects confirmed in the game rules

- **Ketamine and Oxycodone.** Their `Dissociative` property reduces incoming suppression by 80% and 40% respectively when used alone. Ketamine’s knockout check starts at 10 U in the bloodstream, below its 15 U overdose threshold. [Official suppression and Ketamine guidance](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-32f9fa078.1480/).
- **Soporific.** The sleep effect starts at 2.5 U in the bloodstream, well below its 30 U overdose threshold. It also carries narcotic impairment, so do not treat it as a simple painkiller.
- **Epinephrine.** Once a patient passes the initial revive checks, the revive code can consume 1 U and add 20 points of healing to each of the brute, burn, and toxin tracks. The game checks whether the patient can return after applying that healing.
- **Ethylredoxrazine.** The `Focusing` property removes alcoholic reagents and reduces intoxication.
- **Arithrazine.** Its defined effect is toxin healing. The separate radiation protection property belongs to Potassium Iodide.

## Community combinations

| Name | Community-reported dose or pill contents | Use |
| --- | --- | --- |
| IB+ | About 1 U Coagulex + 1 U Dexalin Plus | Internal bleeding and oxygen damage. One player reports delivering it with a blood bag at its lowest flow for one game tick. The delivered amount is unverified. |
| Ketamine + Coagulex | No amounts reported | One medic reports using the mix for suppression and bleeding. They also use Tricordrazine for mixed damage. Adding Tricordrazine to the mix and trying it alongside Inaprovaline was an untested suggestion. Check the HF2 for existing doses and watch for sedation. |
| IA | 10 U Imi + 5 U Alk | Eye and brain injury. Players report that 1–2 U of each can be effective. Check the live organ readings before giving more. |
| ATD | 3.75 U Arithrazine + 7.5 U Tricord + 7.5 U Dylovene | Toxin damage and mixed injuries |
| BiMe / MeraBica | 7.5 U Meralyne + 7.5 U Bicaridine | Brute damage |
| KD / KeloDerm | 7.5 U Kelotane + 7.5 U Dermaline | Burn damage |

In the Keta + Coag discussion, another player suggested replacing Tricord with “MB” and a little “D+.” In context, those appear to mean MeraBica and Dexalin Plus. The player gave no quantities or test results for that variation.

The 15 U stock Dexalin pill lasts longer than the 1 U stock Dex+ injection. Both clear at 0.20 U per living metabolism visit. Their canister blends depend on mission and existing drugs. Read the per-use label, since a batch quantity says little about what lands in the patient.

## Corrections to the submitted guides

- Dex+ has a **15 U** OD threshold. The reported **30 U** applies to regular Dexalin.
- A checked stock Peridaxon pill contains **7 U**, despite an older **10 U** recommendation. Organ stabilization is not a substitute for checking or repairing a broken organ.
- Use the fracture readout and splint first rather than routinely giving 29 U Osteracil. The published 15 U case is for a splinted fracture.
- The guides give several Coagulex amounts. Those are player practice examples and are not interchangeable with the 15 U stock injector.
- The blanket two-pill rule and the idea that 30 U is safe if injected in several clicks do not account for different doses, thresholds, prior medicine, or mixes. Use the live readout instead.
- Ketamine’s explicit knockout check uses its own bloodstream amount, starting at 10 U. The reported blackout near 8 U with Oxycodone may have another cause.
