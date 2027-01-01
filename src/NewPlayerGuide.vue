<template>
  <main class="new-player-guide">
    <header class="guide-hero">
      <p class="eyebrow">Guides</p>
      <h1>New Player Guide</h1>
      <p>Learn the controls, tune your settings, help your team, and handle each game mode.</p>
    </header>

    <q-tabs v-model="section" align="left" no-caps active-color="positive" indicator-color="positive"
      aria-label="New Player Guide sections" class="guide-tabs">
      <q-tab name="first-steps" label="First steps" />
      <q-tab name="what-now" label="What now?" />
      <q-tab name="game-modes" label="Game modes" />
      <q-tab name="settings" label="Settings" />
    </q-tabs>

    <q-tab-panels v-model="section" class="guide-panels">
      <q-tab-panel name="first-steps" class="guide-panel">
        <section aria-labelledby="first-steps-title">
          <h2 id="first-steps-title">Learn these before heading out</h2>
          <p class="section-intro">These controls cover the basics you will use right away: interaction modes, handling items, using and inspecting tools, aiming, firing, moving, and climbing.</p>
          <ol class="control-list">
            <li>
              <kbd>1 · 2 · 3 · 4</kbd>
              <div><h3>Choose your interaction mode</h3><p><code>1</code> is Help, <code>2</code> is Disarm, <code>3</code> is Grab, and <code>4</code> is Harm. Leave Help selected for everyday movement and interactions. Switch to Harm when you are attacking with melee. Grab is rarely needed; <code>Ctrl-click</code> to drag a person or item instead. Disarm is not useful in normal play.</p><p class="important-control-note"><strong>Pushing friendlies around? Stuck against a small group of zombies?</strong> You are probably in Harm mode. Press <code>1</code> to return to Help and move through friendlies and past smaller zombie groups.</p></div>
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
              <div><h3>Choose an aim zone</h3><p>Use the <code>numpad</code> to choose the body area you are aiming at: head, eyes, chest, groin, arms and hands, or legs and feet. Your selected aim zone applies to melee attacks too, not just shots. Aim for a zombie’s head to kill it. Against PAVN, aim for the chest or head. Aim for the legs when slowing an advancing enemy matters more than killing it quickly.</p><p class="aim-zone-medical-note"><strong>Aim zone also controls medical treatment.</strong> Select the injured zone, then left-click the person in the game to bandage or splint them. To treat yourself, left-click your own character.</p></div>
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
              <div><h3>Drop with Q; throw with R</h3><p><code>Q</code> drops the item you are holding or the item under your cursor. <code>R</code> throws the item in your active hand. Check which item is selected before pressing either key.</p><p class="important-control-note"><strong>Moving a downed teammate?</strong> If someone is ready to help on the other side, throwing them up a Z level or across a trench line is the fastest way to get them over the barrier.</p></div>
            </li>
            <li>
              <kbd>LEFT<br>CLICK</kbd>
              <div><h3>Use the item in your active hand</h3><p><code>Left-click</code> a tile or object to use the item in your active hand there. This is how you shoot, place C4, or use a health scanner on someone. To apply a bandage, splint, or trauma kit to yourself, select the injured zone and <code>left-click</code> your character in the game. Click food, drink, or medicine in your hand to consume it.</p></div>
            </li>
            <li>
              <kbd>RIGHT<br>CLICK</kbd>
              <div><h3>Inspect tiles and find item actions</h3><p><code>Right-click</code> a tile to see the people and objects on it, then choose the one you want to inspect or interact with. <code>Right-click</code> an item in your inventory to see the actions available for that item.</p></div>
            </li>
            <li>
              <kbd>CTRL +<br>CLICK</kbd>
              <div><h3>Drag a person or item</h3><p>Hold <code>Ctrl</code> and click to drag a person or item to move it without switching to Grab mode.</p></div>
            </li>
            <li>
              <kbd>DRAG</kbd>
              <div><h3>Drag items to reload and store them</h3><p><code>Drag</code> ammunition onto a gun to reload it. <code>Drag</code> an item into a bag or supply closet to put it away.</p><p class="danger-control-note"><strong>Putting C4 or a gun away?</strong> <code>Drag</code> it into the supply closet. <code>Left-clicking</code> with C4 in hand can place it on the closet; <code>Left-clicking</code> with a gun in hand can fire it instead of storing it.</p></div>
            </li>
          </ol>
          <aside class="aim-medical-callout" aria-labelledby="aim-medical-title">
            <span class="callout-label">Easy to miss</span>
            <h3 id="aim-medical-title">Your aim zone matters for medical work too</h3>
            <p>Before applying a bandage or splint, set your aim to the injured zone and choose the correct side for an arm or leg. Then <code>left-click</code> the person in the game; to treat yourself, click your own character. The item uses the selected zone, so a wrong target leaves the injury untreated.</p>
            <p>The character representation is mirrored: its right arm targets your left side, and its left arm targets your right side. If that is confusing, you can rebind the aim-zone keys in Options.</p>
            <a href="/medical">See body-zone targeting in Medical Reference</a>
            <h3>Z also eats and drinks</h3>
            <p>Use <code>Z</code> to consume food or drink held in your hands.</p>
            <h3>You can <code>click</code> the aim zones</h3>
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
              <p>Backpacks, rigs, helmets, boots, and other storage gear have a small square in the bottom-right corner. <code>Left-click</code> it to open or close that storage location while reviewing your equipment.</p>
              <p><strong class="inline-warning-text">Know where your emergency autoinjector, ammunition, MRE, and grenades are.</strong> Finding them quickly matters when you need them.</p>
              <p>The tracker in your helmet lets medics find you on the crew monitor if you go down. <strong class="inline-warning-text">Keep the tracker; do not discard it.</strong></p>
              <p><strong class="inline-warning-text">Keep your ammo pouches open during a firefight.</strong> That way, you can grab magazines and reload quickly. Pressing <code>F12</code> once to reduce UI clutter keeps your open ammo bags visible and available.</p>
              <p class="danger-control-note"><strong>Your emergency autoinjector is for emergencies only. Never take two or more at once.</strong></p>
            </section>
            <section class="what-now-card">
              <h3>Get your food and drink from an MRE</h3>
              <p>Depending on your class, you may be issued an MRE. Take it in your hand and open it to remove the items. Put the drink mix in your water bottle if you want to drink it. To add a spread such as peanut butter or cheese, open both the spread packet and the food, hold the spread packet, then <code>left-click</code> the food. The food can stay in your bag while you do this.</p>
              <p class="important-control-note"><strong>You cannot put items back into an MRE.</strong> Take out only what you need; once an item is removed, it cannot go back in.</p>
              <p class="important-control-note"><strong>Do not drink the MRE water bottle empty.</strong> You can refill it from a water cooler, water tank, river, or other water source, but once you drink it completely empty, it can no longer be refilled.</p>
            </section>
            <section class="what-now-card">
              <h3>Learn from the people and tools around you</h3>
              <p><code>Right-click</code> a character and choose Examine to check their equipment and condition. The Examine window shows current health, temperature, and warmth for you and other people. Check these readings often, especially during winter operations.</p>
              <p><code>Right-click</code> a player and choose Battle Buddy to mark them with a yellow heart above their head. You can only have one battle buddy at a time; it can help you stick with someone who can mentor you.</p>
              <p class="important-control-note"><strong>Commend helpful players.</strong> <code>Right-click</code> a player to commend them; you can do it as a ghost too. Give commendations before the round ends, since the end-game lobby does not allow them. You can give three per round, one to each person.</p>
            </section>
            <section class="what-now-card">
              <h3>Ask where you are needed</h3>
              <p>Tell your team you are new and ask what needs doing. Follow team chat and the current hold or extraction call. If you spot an enemy approach, a broken barrier, a fire, or someone who needs medical help, call it out with the location and what help is needed.</p>
              <p>At the FOB and not sure what to do? These jobs are always useful:</p>
              <ul class="what-now-task-list">
                <li><strong>Fill sandbags.</strong> Hold empty sandbags in one hand and a shovel or expanded entrenching tool in the other, then <code>left-click</code> a dirt tile with the tool.</li>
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
              <h3>Incursion</h3>
              <ul class="what-now-task-list">
                <li>PAVN use sight and sound to find people. Stay behind cover, move quietly when you can, and get prone when shots are passing nearby. At night, keep your lights off unless you are dealing with commandos; their night vision means darkness does not hide you from them.</li>
                <li>If a grenade lands outside a sandbagged trench or stronger cover, get down inside and stay there. The blast will do almost nothing to you. <strong class="inline-warning-text">If a grenade lands outside the trench, do not feel you need to grab it.</strong> Stay sheltered; reaching for it puts you and everyone in the trench at greater risk.</li>
                <li>If a live grenade lands in your trench, your active hand must be empty to pick it up. Think ahead about how you will free that hand—such as pressing <code>E</code> to stow your gun or <code>Q</code> to drop a held item—so you are not scrambling to remember under fire. Then <code>left-click</code> the grenade to pick it up; this automatically enables throw mode. <strong class="inline-warning-text">Do not press <code>R</code> to enable throw mode: it turns throw mode back off, leaving the grenade in your hand.</strong> With throw mode already on, <code>left-click</code> an enemy or tile to throw it back.</li>
                <li>Watch for incoming mortar rounds and avoid their landing spots. Stay down, and get into a trench or bunker if you are not already in one.</li>
                <li>A whistle blows before a banzai charge: the PAVN commander sends squads rushing toward a nearby position. Stay in cover and stop them before they reach your line.</li>
                <li>Stay out of PAVN smoke grenades and keep 5–10 tiles of clear sight around you; stay back from corners where they can appear at close range. <strong class="inline-warning-text">PAVN are extremely dangerous at melee range. Do not let them close in.</strong></li>
              </ul>
              <a href="/enemies/incursion">Incursion guide</a>
            </section>
            <section class="what-now-card">
              <h3>Zombie Survival</h3>
              <ul class="what-now-task-list">
                <li><strong class="inline-warning-text">Head targeting is a must against zombies.</strong></li>
                <li>Melee is extremely effective in Harm mode (<code>4</code>). <strong class="inline-warning-text">One standing player can stop an entire horde by body-blocking a one-tile gap</strong>, such as a cave entrance or doorway. Up to three players can melee zombies in the opening, keeping the horde away from teammates behind them and turning it into a manageable three-on-five fight.</li>
                <li>Loud gunfire can attract more zombies, and shots into a crowd can hit friendlies among them. Avoid unnecessary shooting and watch your line of fire. <strong class="inline-warning-text">Keep unsuppressed gunfire as a last resort: there is no zombie problem loud gunfire cannot make worse.</strong></li>
                <li><strong class="inline-warning-text">Keep pain and brute damage under control.</strong> Try to find Tramadol (“Tram”) for pain and Bicaridine (“Bica”) for brute damage; having your own pill bottle of each is ideal. If you cannot get your own supply, stick with a medic so they can keep you topped up regularly. In a last-ditch emergency, trauma kits can treat severe brute damage. Select each injured body part, then left-click your character with a kit in hand to treat that part; one kit does not treat your whole body. Try to carry at least 10 on you since they stack to 10 in one inventory tile.</li>
                <li><strong class="inline-warning-text">Staying mobile is often more valuable than extra protection.</strong> Armor that does not slow you down can be a better choice than heavier gear with more protection.</li>
                <li><strong>Surrounded by zombies?</strong> If you are alone, switch to Help mode (<code>1</code>), not Harm mode (<code>4</code>), aim at the heads in one direction, and fire. Immediately move through the opening before other zombies fill it. With a friend, both go prone and leapfrog: one player throws the other one tile ahead, then you swap roles. Fire is especially powerful here, but without proper protection it will kill you. Explosives can also clear space, but they may detonate too close and incapacitate you.</li>
              </ul>
              <a href="/enemies/zombies">Zombie guide</a>
            </section>
            <section class="what-now-card">
              <h3>Xeno Survival</h3>
              <ul class="what-now-task-list">
                <li>Facehuggers leap onto people, usually knock them unconscious, and implant an embryo. The embryo grows inside you and eventually bursts out. A helmet blocks a facehugger: its first leap knocks the helmet off, and the next can attach to your face. If you quickly put the helmet back on between leaps, it can fend them off essentially indefinitely. <strong class="inline-warning-text">Being facehugged is a life-or-death emergency. You need immediate medical intervention to remove the embryo or you will be permakilled and cannot be revived.</strong></li>
                <li>Xenos fear and avoid fire, but they can absorb a huge amount of bullets. Unless you have a flamethrower, <strong class="inline-warning-text">roaming alone is tantamount to suicide</strong>; stay with your team.</li>
                <li>Xeno drones hunt at night and return toward the hive at dawn. <strong class="inline-warning-text">When night falls, stay with your team or inside the base.</strong> Only move to extraction during the day, which often means waiting a few minutes after the extraction phase begins.</li>
                <li>Half-height walls like sandbags and concrete barriers can hold Xenos back, but if you stand right against one, they can still melee you through it. <strong class="inline-warning-text">A Xeno can amputate your limbs and incapacitate you extremely fast. Under no circumstances let one reach melee range.</strong></li>
              </ul>
              <a href="/enemies/xenos">Xeno guide</a>
            </section>
            <section class="what-now-card">
              <h3>Anomaly</h3>
              <ul class="what-now-task-list">
                <li>Watch for the DREAD moodlet: its hint says “Something is near,” and it grows as the Old One approaches. The whole game viewport distorts more as it gets closer; when it is very close, the distortion can make it almost impossible to see. You may also hear its whispers or breathing and see nearby lights flicker, doors slam, or loose objects move. Attacking it or setting its tile on fire starts a hunt. <strong class="inline-warning-text">The Old One cannot be killed. If it kills you, you are permadead and cannot be revived.</strong></li>
                <li>Containment emitters project laser beams that the team uses to form a powered field around the Old One. Powering an emitter speeds up its hunt cycle; trapping the Old One inside an active field is the goal of the mode. <strong class="inline-warning-text">Stay out of the lasers: crossing a beam sets you on fire. If it happens, do not panic-run through the FOB; you could set off other hazards.</strong></li>
                <li>Skitterers have very little health; a single hit from almost anything kills them. One or two layers of barbed or razor wire outside the FOB often kill them before they get inside. If they find a gap, ask engineers to wire it up. <strong class="inline-warning-text">The panic reaction to a skitterer inside the FOB is often worse than the skitterer itself.</strong></li>
                <li>Similar to Xenos, Anomaly creatures avoid fire but can take a huge amount of bullets, so do not travel alone. On the way to extraction, stay with someone carrying a flamethrower so they can keep the larger creatures at bay. <strong class="inline-warning-text">Do not expect to handle the larger Anomaly creatures alone without fire. Run and regroup instead.</strong></li>
                <li>In Anomaly, a FOB is often lost to a cook-off after someone catches fire from an emitter and sets off stored supplies. <strong class="inline-warning-text">Keep the FOB tidy:</strong> put away loose ammunition, fuel, and explosives. Spread fire extinguishers around the FOB, and carry one yourself so you can quickly help a teammate or put out a nearby fire.</li>
              </ul>
              <a href="/enemies/anomalies">Anomaly guide</a>
            </section>
          </div>
        </section>
      </q-tab-panel>

      <q-tab-panel name="settings" class="guide-panel">
        <section aria-labelledby="settings-title">
          <h2 id="settings-title">Settings worth checking</h2>
          <p class="section-intro">Open Options to make controls easy to reach, keep important information readable, and tune graphics for your computer.</p>
          <div class="what-now-sections">
            <section class="what-now-card">
              <h3>Controls</h3>
              <p>Rebind aim-zone keys if the numpad is awkward to use. Put important actions on keys you can reach quickly while moving.</p>
              <ul class="what-now-task-list">
                <li><strong>Use your mouse thumb buttons for attachments.</strong> Bind Toggle Rail and Toggle Underbarrel to <code>Mouse 5</code> and <code>Mouse 4</code> if your mouse has side buttons. You can switch a weapon attachment without moving your fingers off movement and aim.</li>
                <li><strong>Build a small emote shortcut cluster.</strong> Put frequent calls on easy-to-reach keys and pair related calls with Shift: for example, <code>F4</code> Medic / <code>Shift+F4</code> War Cry, <code>F5</code> Thanks / <code>Shift+F5</code> Panic, <code>F6</code> Sorry / <code>Shift+F6</code> Fall Back, and <code>F7</code> You Good / <code>Shift+F7</code> No Problem. Put Good to Go on <code>F8</code>, CPR on <code>Shift+F8</code>, and Over Here on <code>F</code>. This keeps quick team calls on nearby keys; leave rare emotes in the emote menu. Medic and CPR bindings send emotes, not medical treatment.</li>
                <li><strong>Make quick answers easy.</strong> The number-row <code>5</code> and <code>6</code> can be Roger and Negative, with <code>Shift+5</code> and <code>Shift+6</code> for Yes and No. This keeps short responses together so you can answer without typing.</li>
                <li><strong>Clear one-time toggles you no longer need.</strong> Turn on the FPS counter, then remove its key binding if you plan to leave it on. That keeps <code>F6</code> available for Sorry. Give each emote its own key too: pressing a key bound to multiple emotes sends all of them.</li>
              </ul>
            </section>
            <section class="what-now-card">
              <h3>Gameplay</h3>
              <ul class="what-now-task-list">
                <li><strong>Vehicle Look-Ahead:</strong> Leave it on. Helicopter pilots prefer it because the vehicle view looks ahead with the aircraft’s motion.</li>
                <li><strong>Predict Own Movement:</strong> Leave it off unless you have high ping. It can help at high ping, but on a struggling server it can make your movement rubberband, especially on busy zombie maps.</li>
                <li><strong>Always X-Ray Vehicle Roof:</strong> Leave it on; there is little reason to disable the vehicle-roof X-ray view.</li>
                <li><strong>Tile Pick Armed Grenades:</strong> With this on, in Help mode and with your active hand empty, click an empty spot in a tile to pick up an armed grenade there. Click an empty part of the tile, not a person, gun, or other object.</li>
                <li><strong>Auto-Throw Grenade Pickup:</strong> Keep it on unless you are deliberately practicing with automatic throw mode disabled. Picking up an armed grenade then automatically enables throw mode.</li>
              </ul>
            </section>
            <section class="what-now-card">
              <h3>Graphics</h3>
              <ul class="what-now-task-list">
                <li><strong>Bloom:</strong> Turn it off if fog or clusters of parachute flares make the screen hard to see.</li>
                <li><strong>Tonemap Gamma:</strong> Raise it to improve visibility in low light. The darkest areas still need a light source.</li>
              </ul>
            </section>
            <section class="what-now-card">
              <h3>Audio</h3>
              <ul class="what-now-task-list">
                <li><strong>Tinnitus Mode:</strong> Turn it on. After a grenade, it mutes the audio instead of playing the high-pitched ringing.</li>
                <li><strong>Emote on Throw:</strong> Leave it on. It is on by default and makes your character yell “Grenade!” when you throw one.</li>
                <li><strong>Parse Local Text:</strong> Leave it on to turn typed callouts into voiced emotes. Typing “medic” calls “Medic!” and “np” calls “No problem.”</li>
                <li><strong>Emote Voices:</strong> Mute individual voices you do not want to hear. The Moan emote is often spammed and has no useful callout, so it is a good one to mute; choose the rest to your taste.</li>
              </ul>
            </section>
            <section class="what-now-card">
              <h3>Interface</h3>
              <ul class="what-now-task-list">
                <li><strong>Frame Statistics:</strong> Turn it on to keep your frame stats visible. Once it is on, remove its key binding if you do not need to toggle it again.</li>
                <li><strong>Tile Coordinates:</strong> Keep them on. Exact tile positions make it easier to give teammates useful callouts.</li>
                <li><strong>Interface and HUD Scale:</strong> Adjust both so the layout fits your screen and the controls remain easy to click. Making them too small can make the interface difficult to use.</li>
                <li><strong>Other interface sizes:</strong> Adjust gauge, moodle, and chat scales, plus HUD and window transparency, to keep the information you use easy to read.</li>
                <li><strong>Scope Crosshair Width:</strong> The default 1 px crosshair can be hard to see in a fight. Increase it until it stands out clearly.</li>
              </ul>
            </section>
          </div>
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
.control-list code, .aim-medical-callout code, .what-now-card code { display: inline-block; padding: 1px 5px; border: 1px solid var(--color-border-divider); border-radius: 4px; background: var(--color-surface-app); color: var(--color-positive-outline); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .9em; font-weight: 700; line-height: 1.35; text-transform: uppercase; white-space: nowrap; }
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
.control-list .danger-control-note, .what-now-card .danger-control-note { margin-top: 10px; padding: 9px 11px; border: 1px solid #ed625e; border-left-width: 3px; border-radius: 6px; background: #3a1e1d; color: #ffd3cc; line-height: 1.6; }
.danger-control-note strong { color: #ff8f88; }
.aim-zone-medical-note strong, .important-control-note strong { color: #ffdf62; }
.aim-medical-callout { margin-top: 20px; padding: 18px 20px; border: 1px solid var(--color-positive-outline); border-left-width: 4px; border-radius: var(--radius-card); background: var(--color-surface-panel); }
.callout-label { display: inline-block; margin-bottom: 7px; color: var(--color-positive-outline); font-size: .75rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.aim-medical-callout h3 { margin: 0 0 6px; font-size: 1.05rem; }
.aim-medical-callout p { margin: 0 0 9px; color: var(--color-text-soft); line-height: 1.6; }
.aim-medical-callout a { color: var(--color-positive-outline); text-underline-offset: 3px; }
@media (max-width: 640px) {
  .control-list li { grid-template-columns: 1fr; gap: 9px; }
  .control-list kbd { margin-top: 0; }
}
</style>
