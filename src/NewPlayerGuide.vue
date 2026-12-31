<template>
  <main class="new-player-guide">
    <header class="guide-hero">
      <p class="eyebrow">Guides</p>
      <h1>New Player Guide</h1>
      <p>Start with a few controls that make a big difference in your first round.</p>
    </header>

    <q-tabs v-model="section" align="left" no-caps active-color="positive" indicator-color="positive"
      aria-label="New Player Guide sections" class="guide-tabs">
      <q-tab name="first-steps" label="First steps" />
      <q-tab name="what-now" label="What now?" />
      <q-tab name="game-modes" label="Game modes" />
      <q-tab name="scratchpad" label="Scratchpad" />
    </q-tabs>

    <q-tab-panels v-model="section" class="guide-panels">
      <q-tab-panel name="first-steps" class="guide-panel">
        <section aria-labelledby="first-steps-title">
          <h2 id="first-steps-title">Learn these before heading out</h2>
          <p class="section-intro">These controls cover the basics you will use right away: interaction modes, handling items, using and inspecting tools, aiming, firing, moving, and climbing.</p>
          <ol class="control-list">
            <li>
              <kbd>1 · 2 · 3 · 4</kbd>
              <div><h3>Choose your interaction mode</h3><p><code>1</code> is Help, <code>2</code> is Disarm, <code>3</code> is Grab, and <code>4</code> is Harm. Leave Help selected for everyday movement and interactions. Switch to Harm when you are attacking with melee; use Disarm or Grab for those specific actions.</p><p class="important-control-note"><strong>Pushing friendlies around? Stuck against a small group of zombies?</strong> You are probably in Harm mode. Press <code>1</code> to return to Help and move through friendlies and past smaller zombie groups.</p></div>
            </li>
            <li>
              <kbd>X</kbd>
              <div><h3>Switch your active hand</h3><p>Use this to choose which hand is active when you use, aim, or attack with something you are holding. Check which item is active before you use it.</p></div>
            </li>
            <li>
              <kbd>E</kbd>
              <div><h3>Quickly draw or stow your main gun</h3><p>Press <code>E</code> to take out your main gun or put it away. This is the fastest way to switch between carrying your gun and having it ready.</p></div>
            </li>
            <li>
              <kbd>SHIFT + E</kbd>
              <div><h3>Quickly draw or stow your second gun</h3><p>Press <code>Shift+E</code> to take out or put away your second gun when you have one.</p></div>
            </li>
            <li>
              <kbd>CTRL + E</kbd>
              <div><h3>Quickly draw or stow your boot knife</h3><p>Press <code>Ctrl+E</code> to take out or put away your boot knife.</p></div>
            </li>
            <li>
              <kbd>Z</kbd>
              <div><h3>Hold a weapon with both hands</h3><p>Press <code>Z</code> to hold your weapon with both hands before firing. This makes it steadier and much more accurate than firing one-handed.</p></div>
            </li>
            <li>
              <kbd>NUMPAD</kbd>
              <div><h3>Choose an aim zone</h3><p>Use the <code>numpad</code> to choose the body area you are aiming at: head, eyes, chest, groin, arms and hands, or legs and feet. Your selected aim zone applies to melee attacks too, not just shots. Aim for a zombie’s head to kill it. Against PAVN, aim for the chest or head. Aim for the legs when slowing an advancing enemy matters more than killing it quickly.</p><p class="aim-zone-medical-note"><strong>Aim zone also controls medical treatment.</strong> Select the injured zone before bandaging yourself or someone else.</p></div>
            </li>
            <li>
              <kbd>V</kbd>
              <div><h3>Switch to semi-automatic fire</h3><p>Press <code>V</code> to use semi-auto for nearly all fighting. Automatic fire is for the rare situation when several enemies are within a few tiles and volume matters more than precision. It burns ammunition quickly and is inaccurate. Against zombies, stay on semi-auto: their numbers make spraying a waste of ammunition.</p></div>
            </li>
            <li>
              <kbd>SHIFT + R</kbd>
              <div><h3>Get down</h3><p>Press <code>Shift+R</code> to go prone. When teammates are firing past you, rounds crossing your tile pass over you if you are prone. Standing in that tile puts you in the path of every friendly shot crossing it. Stay clear of muzzles and firing lanes. <strong>If you have to drop a level,</strong> go prone first: you will take much less fall damage and are less likely to break a bone. Landing in water also reduces fall damage.</p><p class="important-control-note"><strong>When bullets are flying, get down and stay down.</strong> Stay down until the shooting stops.</p></div>
            </li>
            <li>
              <kbd>C</kbd>
              <div><h3>Climb</h3><p>Press <code>C</code> to climb. You can climb any rough-hewn wall, but not a man-made wall, when there is a floor tile to step onto in the direction you are moving. While prone, you can climb over half-height barriers such as sandbags and metal barriers. Stand up to climb a wall or get into a helicopter.</p></div>
            </li>
            <li>
              <kbd>SHIFT + C</kbd>
              <div><h3>GRENADE! Immediately dive into or out of a trench</h3><p><code>Shift+C</code> instantly takes you over a half-height wall and into or out of a trench. Use it to get behind cover fast or escape an incoming grenade.</p><p class="important-control-note"><strong>Danger:</strong> The dive hurts you and knocks you out for about a second.</p></div>
            </li>
            <li>
              <kbd>PGUP<br>PGDN</kbd>
              <div><h3>Look between floors</h3><p>Use <code>Page Up</code> and <code>Page Down</code> to move your view up and down through the floors. Check the floor above for rooftops and the floor below for basements, caves, or teammates beneath you.</p><p class="important-control-note"><strong>Visibility trick:</strong> Tap <code>Page Up</code> to peek through smoke and over nearby walls. It works for now; this is likely a bug and may be fixed.</p></div>
            </li>
            <li>
              <kbd>F1</kbd>
              <div><h3>Open the Codex for what you are looking at</h3><p>Hover over a supported object and press <code>F1</code> to open its Codex page. Use it to look up details about structures, vehicles, and other game objects.</p></div>
            </li>
            <li>
              <kbd>F2</kbd>
              <div><h3>Open the world map</h3><p>Press <code>F2</code> to check the world map and get your bearings across the whole level.</p><p class="important-control-note"><strong>Lost?</strong> The map shows your FOB (forward operating base, your team’s base) and extraction points so you can find where to regroup or where to go for extraction.</p></div>
            </li>
            <li>
              <kbd>F12</kbd>
              <div><h3>Cycle through UI layouts</h3><p>Each press of <code>F12</code> moves to the next UI visibility level. Keep pressing it to move through the reduced-clutter views and eventually circle back to the default view.</p><p class="important-control-note"><strong>In a trench firefight:</strong> Press <code>F12</code> at least once to clear UI clutter. If you are fighting north or south, press it again to clear even more, especially when facing south.</p></div>
            </li>
            <li>
              <kbd>Q · R</kbd>
              <div><h3>Drop with Q; throw with R</h3><p><code>Q</code> drops the item you are holding or the item under your cursor. <code>R</code> throws the item in your active hand. Check which item is selected before pressing either key.</p></div>
            </li>
            <li>
              <kbd>LEFT<br>CLICK</kbd>
              <div><h3>Use the item in your active hand</h3><p>Left-click a tile or object to use the item in your active hand there. This is how you shoot, place C4, or use a health scanner on someone. Left-click the item in your hand to use it on yourself, such as applying a bandage or taking medicine.</p></div>
            </li>
            <li>
              <kbd>RIGHT<br>CLICK</kbd>
              <div><h3>Inspect tiles and find item actions</h3><p>Right-click a tile to see the people and objects on it, then choose the one you want to inspect or interact with. Right-click an item in your inventory to see the actions available for that item.</p></div>
            </li>
            <li>
              <kbd>DRAG</kbd>
              <div><h3>Drag items to reload and store them</h3><p>Drag ammunition onto a gun to reload it. Drag an item into a bag or supply closet to put it away.</p><p class="important-control-note"><strong>Putting C4 or a gun away?</strong> Drag it into the supply closet. Clicking with C4 in hand can place it on the closet; clicking with a gun in hand can fire it instead of storing it.</p></div>
            </li>
          </ol>
          <aside class="aim-medical-callout" aria-labelledby="aim-medical-title">
            <span class="callout-label">Easy to miss</span>
            <h3 id="aim-medical-title">Your aim zone matters for medical work too</h3>
            <p>Before applying a bandage, set your aim to the injured zone. Choose the correct side for an arm or leg. Bandages use the selected zone, so a wrong target leaves the injury untreated.</p>
            <a href="/medical">See body-zone targeting in Medical Reference</a>
            <h3>Z also eats and drinks</h3>
            <p>Use <code>Z</code> to consume food or drink held in your hands.</p>
            <h3>You can click the aim zones</h3>
            <p>Select a body zone from the controls in the bottom-right of the screen as well as with the numpad.</p>
            <h3>Move game windows to another monitor</h3>
            <p>Drag chat, the health analyzer, the crew monitor, and other game windows to a second monitor. They lose the CRT effect there, which can make them easier to read, especially chat.</p>
          </aside>
        </section>
      </q-tab-panel>

      <q-tab-panel name="what-now" class="guide-panel">
        <section aria-labelledby="what-now-title">
          <h2 id="what-now-title">I don't know what to do with my hands</h2>
          <p class="section-intro">Check in with your team, find the biggest need nearby, and help with that.</p>
          <div class="what-now-sections">
            <section class="what-now-card">
              <h3>Check your kit and get oriented</h3>
              <p>Before leaving spawn, check your active hand, weapon, ammunition, role tools, food, and water. Open the <code>F2</code> map to find your FOB, or follow your CO to where the FOB will be; your CO has a crown over their head.</p>
              <p>Backpacks, rigs, helmets, boots, and other storage gear have a small square in the bottom-right corner. Click it to open or close that storage location while reviewing your equipment.</p>
              <p><strong class="inline-warning-text">Know where your emergency autoinjector, ammunition, MRE, and grenades are.</strong> Finding them quickly matters when you need them.</p>
              <p>The tracker in your helmet lets medics find you on the crew monitor if you go down. <strong class="inline-warning-text">Keep the tracker; do not discard it.</strong></p>
              <p><strong class="inline-warning-text">Keep your ammo pouches open during a firefight.</strong> That way, you can grab magazines and reload quickly. Pressing <code>F12</code> once to reduce UI clutter keeps your open ammo bags visible and available.</p>
              <p class="danger-control-note"><strong>Your emergency autoinjector is for emergencies only. Never take two or more at once.</strong></p>
            </section>
            <section class="what-now-card">
              <h3>Get your food and drink from an MRE</h3>
              <p>Depending on your class, you may be issued an MRE. Take it in your hand and open it to remove the items. Put the drink mix in your water bottle if you want to drink it. To add a spread such as peanut butter or cheese, open both the spread packet and the food, hold the spread packet, then left-click the food. The food can stay in your bag while you do this.</p>
              <p class="important-control-note"><strong>You cannot put items back into an MRE.</strong> Take out only what you need; once an item is removed, it cannot go back in.</p>
              <p class="important-control-note"><strong>Do not drink the MRE water bottle empty.</strong> You can refill it from a water cooler, water tank, river, or other water source, but once you drink it completely empty, it can no longer be refilled.</p>
            </section>
            <section class="what-now-card">
              <h3>Learn from the people and tools around you</h3>
              <p>Right-click a character and choose Examine to check their equipment and condition. The Examine window shows current health, temperature, and warmth for you and other people. Check these readings often, especially during winter operations.</p>
              <p class="important-control-note"><strong>Commend helpful players.</strong> Right-click a player to commend them; you can do it as a ghost too. Give commendations before the round ends, since the end-game lobby does not allow them. You can give three per round, one to each person.</p>
            </section>
            <section class="what-now-card">
              <h3>Ask where you are needed</h3>
              <p>Tell your team you are new and ask what needs doing. Follow team chat and the current hold or extraction call. If you spot an enemy approach, a broken barrier, a fire, or someone who needs medical help, call it out with the location and what help is needed.</p>
              <p>At the FOB and not sure what to do? These jobs are always useful:</p>
              <ul class="what-now-task-list">
                <li><strong>Fill sandbags.</strong> Hold empty sandbags in one hand and a shovel or expanded entrenching tool in the other, then click a dirt tile with the tool.</li>
                <li><strong>Stage fire extinguishers around the FOB.</strong> Turn their safeties OFF and leave them where teammates can grab one quickly. With the safety off, an extinguisher is ready to use as soon as someone picks it up during an emergency.</li>
                <li><strong>Store loose ammunition and fuel safely.</strong> Loose ammo, fuel, grenade boxes, and other explosive supplies can cook off, causing explosions that injure people and destroy gear. Put them in a supply closet or dedicated bunker, away from fires and the frontline. If you are unsure where they belong, ask someone before storing them.</li>
              </ul>
              <p class="danger-control-note"><strong>Never bring loose ammunition or explosives to the frontline, and never leave full magazines, loaded belts or holsters, grenades, or other explosives lying around.</strong></p>
            </section>
            <section class="what-now-card">
              <h3>Look after your condition</h3>
              <p>Drink before severe dehydration sets in. Use a health analyzer and get a medic for serious findings; internal bleeding and oxygen damage may not be obvious. Examine yourself or a body and check the DAMAGE, WARMTH, and TEMPERATURE tabs for injuries and exposure.</p>
              <p>If you feel unusually slow, check your movement chips and the LADEN list. Movement penalties add together, and crawling is affected less by them.</p>
              <h4>Important moodles</h4>
              <ul class="what-now-moodle-list">
                <li><strong>Hungry / thirsty:</strong> These worsen through stages: peckish to hungry to starving, and thirsty to parched to dehydrated. Eat or drink before they become severe; dehydration can stun you.</li>
                <li><strong>Cold / hypothermia:</strong> Your core temperature is dropping. Cold slows you and hurts your aim. <strong class="inline-warning-text">Freezing comes before hypothermia. If you reach freezing, seek warmth immediately.</strong> Severe hypothermia can make you pass out, drop what you are holding, or die. Get dry, get out of wind, put on warmer clothing, and stand near a fire or heater.</li>
                <li><strong>Wet / drenched:</strong> Wet clothing makes you much slower and drains your warmth faster, which is especially dangerous when you need to reach cover or retreat. A parka helps keep rain off, but it will not protect you from water after swimming. Get under cover, change into dry clothing, or warm up near a heat source.</li>
                <li><strong>Bleeding / pain / fracture:</strong> Bleeding means an open wound is costing blood; pain reflects your injuries and severe pain can knock you out; a fracture means a bone is broken. Bandage bleeding, splint a fracture, and get a medic for serious injuries.</li>
                <li><strong>Breathing trouble:</strong> Prolonged shooting in a confined space like a pillbox, or exposure to a smoke grenade, can make you cough or struggle to breathe. Move to fresh air. <strong class="inline-warning-text">Breathing trouble can also be a sign of IB (internal bleeding), a serious condition that needs medical attention immediately.</strong> If you cannot immediately connect the breathing trouble to smoke exposure or prolonged shooting in a confined space, get a medic urgently.</li>
                <li><strong>Coughing blood:</strong> This is likely a sign of damaged internal organs, which need medical intervention. Treat it as urgent: <strong class="inline-warning-text">get immediate medical evaluation.</strong></li>
                <li><strong>Unconscious:</strong> Randomly passing out is never normal. It can signal brain injury; severe pain or sedatives can also cause it. <strong class="inline-warning-text">Get immediate medical assistance.</strong></li>
              </ul>
            </section>
          </div>
        </section>
      </q-tab-panel>

      <q-tab-panel name="game-modes" class="guide-panel">
        <section aria-labelledby="game-modes-title">
          <h2 id="game-modes-title">Tips by game mode</h2>
          <p class="section-intro">The threats and round phases change by mode. Check the mode at the start, then keep these priorities in mind.</p>
          <div class="what-now-sections">
            <section class="what-now-card">
              <h3>Zombie Survival</h3>
              <ul class="what-now-task-list">
                <li>Save ammunition: aim for zombie heads and use controlled shots. Running and gunfire carry farther than crawling, so avoid making noise you do not need to make.</li>
                <li>Keep the base flag planted. A closed base with its flag planted prevents zombie spawns within 24 tiles, and timed supply income also requires a planted flag.</li>
                <li>When extraction starts, follow the team’s destination and move together. There are no respawns.</li>
              </ul>
              <a href="/enemies/zombies">Zombie guide</a>
            </section>
            <section class="what-now-card">
              <h3>Xeno Survival</h3>
              <ul class="what-now-task-list">
                <li>Use preparation to get ready before the hive becomes active. Drones hunt at night and return toward the nest at dawn; watch caves and vent routes.</li>
                <li>If a facehugger catches you, tell a medic immediately. An embryo needs to be removed before it reaches its final stage.</li>
                <li>Stay with your team during extraction and follow the called route. There are no respawns.</li>
              </ul>
              <a href="/enemies/xenos">Xeno guide</a>
            </section>
            <section class="what-now-card">
              <h3>Anomaly</h3>
              <ul class="what-now-task-list">
                <li>You cannot kill the Old One. Attacking it or setting its tile on fire starts a hunt, so do not treat it like an ordinary enemy.</li>
                <li>Follow command’s plan for containment emitters. Turning one on speeds up the Old One’s hunt cycle.</li>
                <li>Keep an eye on your team and the extraction call; the round moves from the anomaly event into containment, then extraction.</li>
              </ul>
              <a href="/enemies/anomalies">Anomaly guide</a>
            </section>
            <section class="what-now-card">
              <h3>Incursion</h3>
              <ul class="what-now-task-list">
                <li>PAVN use sight and sound to find people. Stay behind cover, move quietly when you can, and get prone when shots are passing nearby.</li>
                <li>Listen to Division’s mortar warnings. Once they start giving a bearing or location, leave that area and keep moving until the shelling ends.</li>
                <li>Follow the team’s calls through the assault and extraction. There are no respawns.</li>
              </ul>
              <a href="/enemies/incursion">Incursion guide</a>
            </section>
          </div>
        </section>
      </q-tab-panel>

      <q-tab-panel name="scratchpad" class="guide-panel">
        <section class="scratchpad" aria-labelledby="scratchpad-title">
          <div class="scratchpad-heading">
            <div>
              <h2 id="scratchpad-title">Scratchpad of topics to cover</h2>
              <p class="section-intro">Working outline only. These are ideas and details to sort into the guide or link to other pages; this is not finished player-facing copy. Remove a topic here once it is covered elsewhere.</p>
            </div>
            <span class="draft-label">Planning notes</span>
          </div>

          <ul class="scratchpad-list">
            <li><strong>Fire, fuel, and explosives</strong>
              <ul>
                <li>If a grenade lands outside a trench, stay down in cover; trench protection reduces some blast and fragment damage but does not make the blast harmless.</li>
                <li>Report a dangerous pile or fire and let an engineer or experienced teammate handle it.</li>
              </ul>
            </li>
            <li><strong>Weapons and firing lines</strong>
              <ul>
                <li>Use controlled fire and the fire mode that suits the weapon; scope and accuracy effects vary by weapon and traits.</li>
                <li>Consider close-range options carefully: melee damage depends on weapon and traits; a bayoneted gun in Harm intent can hit a teammate on the clicked tile.</li>
                <li>Shotgun shots can be heard at long range; the sound range does not mean AI hears them from the same distance.</li>
              </ul>
            </li>
            <li><strong>Cold-weather survival on LV759</strong>
              <ul>
                <li>LV759 starts in winter about two rounds in five; Anomaly on LV759 is always winter.</li>
                <li>Blizzards reduce movement, accuracy, and vision; eye protection helps with storm exposure and roofs block it.</li>
                <li>Wet clothing, wind, and water increase cooling. Damp, wet, and soaked clothing retain progressively less warmth.</li>
                <li>Cold, freezing, and hypothermia reduce movement and accuracy; severe hypothermia can cause unconsciousness, dropped items, or cardiac arrest.</li>
                <li>Frostnip can heal after warming. Frostbite needs treatment while warm; untreated frozen tissue can progress to necrosis, which needs surgery.</li>
                <li>Know nearby heat sources: fireplaces, fire barrels, radiators, and vehicle heaters. Reachable heat doubles drying speed (+100%) unless rain is reaching you or you are standing in water.</li>
                <li>Clear snow from a tile before digging; use Help intent with a shovel, spade, or open entrenching tool.</li>
                <li>Snow clothing is ordered from the supply console; parkas and snow suits close their pockets while worn.</li>
              </ul>
            </li>
            <li><strong>End of round and service</strong>
              <ul>
                <li>Explain citation voting requirements and the end-of-round board.</li>
                <li>Describe service ribbons and the hours or actions counted toward their milestones.</li>
              </ul>
            </li>
            <li><strong>Mode and role-specific callouts</strong>
              <ul>
                <li>Incursion: PAVN mortar warnings, moving during barrages, finding pits, and how trenches, tents, pillboxes, and bunkers handle shells.</li>
                <li>Helicopters: rotor wash, goggles, crosswind, drift, and safe movement around aircraft.</li>
                <li>Different enemy abilities and routes in Zombie, Xeno, Anomaly, and Incursion modes.</li>
                <li>Specialist topics to verify or link elsewhere: hold selection and fallback lines; barrier repair, fireproofing, and wire; zombie climbs and breaches; Xeno vents and acid; Anomaly emitters and Geiger counters; class webbing; cook-off thresholds; enemy armor; weapon and melee comparisons.</li>
                <li>Check code or reproduce in game before turning uncertain details into rules.</li>
              </ul>
            </li>
            <li><strong>Research and verification</strong>
              <ul>
                <li>Research note: <code>docs/discord-new-player-research.md</code> records the claim-by-claim review and items needing in-game reproduction.</li>
              </ul>
            </li>
          </ul>
        </section>
      </q-tab-panel>
    </q-tab-panels>
  </main>
</template>

<script setup>
import { ref } from 'vue';

const section = ref('first-steps');
</script>

<style scoped>
.new-player-guide { max-width: 1040px; margin: 0 auto; color: var(--color-text-primary); }
.guide-hero { margin-bottom: 22px; }
.guide-hero h1 { margin: 0 0 8px; font-size: clamp(2rem, 5vw, 3.25rem); letter-spacing: -.035em; }
.guide-hero p:last-child, .section-intro { color: var(--color-text-soft); line-height: 1.6; }
.guide-hero p:last-child { margin: 0; }
.eyebrow { margin: 0 0 8px; color: var(--color-positive-outline); font-size: .82rem; letter-spacing: .1em; text-transform: uppercase; }
.guide-tabs { margin-bottom: 12px; border-bottom: 1px solid var(--color-border-divider); }
.guide-panels { background: transparent; }
.guide-panel { padding: 14px 0 0; }
.guide-panel h2 { margin: 0 0 7px; font-size: clamp(1.35rem, 3vw, 1.8rem); }
.section-intro { margin: 0 0 20px; }
.control-list code, .aim-medical-callout code, .what-now-card code { display: inline-block; padding: 1px 5px; border: 1px solid var(--color-border-divider); border-radius: 4px; background: var(--color-surface-app); color: var(--color-positive-outline); font-family: inherit; font-size: .9em; font-weight: 700; line-height: 1.35; white-space: nowrap; }
.what-now-sections { display: grid; gap: 12px; }
.what-now-card { padding: 16px 18px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.what-now-card h3 { margin: 0 0 6px; font-size: 1.05rem; }
.what-now-card h4 { margin: 12px 0 6px; font-size: .95rem; }
.what-now-card p { margin: 0 0 9px; color: var(--color-text-soft); line-height: 1.6; }
.what-now-card p:last-child { margin-bottom: 0; }
.what-now-task-list { display: grid; gap: 9px; margin: 0 0 10px; padding-left: 20px; color: var(--color-text-soft); line-height: 1.6; }
.what-now-task-list strong { color: var(--color-text-primary); }
.what-now-moodle-list { display: grid; gap: 8px; margin: 0; padding-left: 20px; color: var(--color-text-soft); line-height: 1.6; }
.what-now-moodle-list strong { color: var(--color-text-primary); }
.inline-warning-text { color: #ffdf62 !important; }
.what-now-card a { color: var(--color-positive-outline); text-underline-offset: 3px; }
.control-list { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; counter-reset: controls; }
.control-list li { display: grid; grid-template-columns: minmax(88px, auto) minmax(0, 1fr); align-items: start; gap: 14px; padding: 16px 18px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.control-list kbd { align-self: start; justify-self: start; min-width: 58px; margin-top: 12px; padding: 6px 9px; border: 1px solid var(--color-border-divider); border-radius: 6px; background: var(--color-surface-app); color: var(--color-positive-outline); font-family: inherit; font-size: .85rem; font-weight: 700; line-height: 1.2; text-align: center; white-space: nowrap; }
.control-list h3 { margin: 0 0 5px; font-size: 1.02rem; }
.control-list p { margin: 0; color: var(--color-text-soft); line-height: 1.6; }
.control-list .aim-zone-medical-note { margin-top: 10px; padding: 9px 11px; border: 1px solid #e4c45b; border-left-width: 3px; border-radius: 6px; background: #3d351a; color: #f5e7ad; }
.control-list .important-control-note { margin-top: 10px; padding: 9px 11px; border: 1px solid #e4c45b; border-left-width: 3px; border-radius: 6px; background: #3d351a; color: #f5e7ad; }
.danger-control-note { margin: 10px 0 0; padding: 9px 11px; border: 1px solid #ed625e; border-left-width: 3px; border-radius: 6px; background: #3a1e1d; color: #ffd3cc; line-height: 1.6; }
.danger-control-note strong { color: #ff8f88; }
.aim-zone-medical-note strong, .important-control-note strong { color: #ffdf62; }
.aim-medical-callout { margin-top: 20px; padding: 18px 20px; border: 1px solid var(--color-positive-outline); border-left-width: 4px; border-radius: var(--radius-card); background: var(--color-surface-panel); }
.callout-label { display: inline-block; margin-bottom: 7px; color: var(--color-positive-outline); font-size: .75rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.aim-medical-callout h3 { margin: 0 0 6px; font-size: 1.05rem; }
.aim-medical-callout p { margin: 0 0 9px; color: var(--color-text-soft); line-height: 1.6; }
.aim-medical-callout a { color: var(--color-positive-outline); text-underline-offset: 3px; }
.scratchpad { padding: 20px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.scratchpad-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; }
.scratchpad-heading .section-intro { max-width: 760px; margin-bottom: 20px; }
.draft-label { flex: 0 0 auto; padding: 5px 9px; border: 1px solid var(--color-positive-outline); border-radius: 999px; color: var(--color-positive-outline); font-size: .75rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
.scratchpad-list, .scratchpad-list ul { display: grid; gap: 10px; margin: 0; padding-left: 1.25rem; color: var(--color-text-soft); line-height: 1.55; }
.scratchpad-list > li { padding-left: 3px; }
.scratchpad-list strong { color: var(--color-text-primary); }
.scratchpad-list ul { gap: 5px; margin-top: 5px; }
.scratchpad-list code { overflow-wrap: anywhere; }
@media (max-width: 640px) {
  .control-list li { grid-template-columns: 1fr; gap: 9px; }
  .control-list kbd { margin-top: 0; }
  .scratchpad { padding: 16px; }
  .scratchpad-heading { display: block; }
  .draft-label { display: inline-block; margin-bottom: 16px; }
}
</style>
