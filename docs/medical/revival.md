# Revival and aftercare

## Use the remaining window

1. Start the HF2 scan and leave it open. Read Medical Advice and the timer. The game defines a 300-second base window. Successful CPR can extend it. The checked tuning sets a 7-second cooldown and a 7-second extension. The community tip to wait 10 seconds may be a conservative practice cadence. Follow the timer as it changes. [Revive update](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-e2a27ff2f.1495/).
2. Add the HF2’s BRUTE and BURN readings. Use **below 200%** as the working goal before a shock and confirm the live verdict. Use trauma or burn kits and surgical line or synth-graft on the relevant zones. A completed surgical line or synth-graft treatment removes half of the selected limb’s matching damage at the start of treatment. Each pass heals up to 10 points. The tool becomes available on that limb again when new damage of the same type lands.
3. Check blood, ongoing bleeding, and organs. If blood is too low, stop the bleeding and use compatible blood. Dialysis can address an active overdose and costs blood. Check the heart if the scan still shows a blocker.
4. If equipment blocks access, remove what the operation requires and keep track of it. Once the casualty returns, watch oxygen, blood, bleeding, and the heart. Stabilize them and return their gear when possible.

## Surgical line and synth-graft

The installed game’s `SutureRules.Capacity` sets the total healing budget to half the selected limb’s brute or burn damage, rounded down to the nearest hundredth of a point. `ApplySuture` marks that damage type treated when the budget is spent. `ClearTreatedOnDamage` clears the matching mark when fresh damage lands. The installed item definitions specify base pass times of 50 ticks for treatment of another player and 75 ticks for self-treatment. Finishing surgical line treatment clears external bleeding on that limb.

## Conflicting or unverified reports

| Community report | What to teach |
| --- | --- |
| Old advice uses 180% and another guide reports 220% with Epi | Use the live HF2 verdict. The installed revive code can consume 1 U of Epinephrine to add 20 points of healing to each of the brute, burn, and toxin tracks before the final health check. A single combined damage cutoff does not capture that behavior. [Epinephrine Codex update](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-3a645057b.1669/) |
| Repeated shocks harm the heart | Players report this. Favor kits and sutures during preparation and stabilize the casualty after the first successful revive. The quoted injury roll, failure chance, and effective blood-volume penalty remain unverified. |
| A revive followed by another death resets the timer | Player report. Look at the current timer before starting another attempt. |
| Changing hands leaves the defib running and charge is spent when the shock fires | Player reports. Use the action bar and charge indicator to confirm before relying on parallel actions. |
| Weak vitals can mean high damage or that the player departed | Weak vitals alone cannot identify the cause. Check the HF2 and in-game messages. Official patch notes describe a case where a released ghost’s body was still revivable. [Extraction revival fixes](https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-a3bd28861.1874/) |

If the game reports **GONE FOREVER**, move on to another casualty. If the HF2 still shows a treatable blocker, address it while there is time.
