<template>
  <main class="defense-guide">
    <header class="guide-hero">
      <p class="eyebrow">Guides</p>
      <h1>Defense Guide</h1>
      <p>Build defenses that shape the fight, protect the people behind them, and still hold up when the enemy adapts.</p>
      <p class="evidence-note">Mechanics and values come from the game definitions and linked update notes. Use them to build a defense that fits the map and mode.</p>
    </header>

    <nav class="guide-nav" aria-label="Guide sections">
      <a href="#principles">Principles</a>
      <a href="#trenches">Trenches</a>
      <a href="#barriers">Barriers and hedgehogs</a>
      <a href="#wire">Wire</a>
      <a href="#mines">Mines</a>
      <a href="#layout">Putting it together</a>
    </nav>

    <section id="principles" class="guide-section">
      <div class="section-heading"><span>01</span><div><h2>Build a defense in depth</h2><p>Obstacles buy time and influence movement. They do not replace observation, crossfire, or a fallback plan.</p></div></div>
      <div class="principle-grid">
        <article><h3>Cover the approach</h3><p>Place firing positions where they can support each other and cover the routes enemies can use. A barrier can also block your shots if it faces the wrong way.</p></article>
        <article><h3>Funnel the approach</h3><p>Use hedgehogs and wire to make side routes harder, but leave one route into your overlapping fire. That gives defenders one approach to cover instead of several places to watch as engineers clear a blocked front.</p><a href="https://curioandrelic.com/fieldmanuals/fm5-engineering/FM5-15EngineerFieldManualFieldFortifications.pdf#page=157" target="_blank" rel="noreferrer">Field fortification guidance on channeling an approach</a></article>
        <article><h3>Plan for the next attack</h3><p>Leave room to move, rearm, and repair. Avoid layouts where one breach, blocked passage, or grenade disables every position at once.</p></article>
      </div>
      <aside class="evidence-callout"><strong>Why checkerboard pits are risky against PAVN</strong><p>PAVN squads can cross checkerboard pits and use trenches as cover. Engineers can fill isolated pits up to two tiles wide. Don’t rely on checkerboard trenches to stop an advance.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-2c9eaf206.1774/" target="_blank" rel="noreferrer">PAVN trench pathing and cover</a><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-5f515b6be.2014/" target="_blank" rel="noreferrer">PAVN engineers filling isolated pits</a></aside>
      <div class="pathing-notes">
        <div class="pathing-heading"><h3>How enemies deal with obstacles</h3><p>Different enemies climb, breach, or clear their way through defenses.</p></div>
        <div class="principle-grid">
          <article><h3>PAVN</h3><p>Squads use trenches as cover. Engineers can fill qualifying pits up to two tiles wide, cut up to 12 razor-wire tiles, blast eligible blockers, and bridge route gaps up to six tiles. They can breach full-height walls and send nearby squads through. Cover the work sites and keep a fallback route.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-7151b060d.1791/" target="_blank" rel="noreferrer">PAVN engineering updates</a></article>
          <article><h3>Zombies</h3><p>Zombies chase prey, open doors, and climb walls in two seconds. A hit knocks them off. They attack breakable objects that block a chase, and chew through built walls when they cannot find a better route. Watch walls and doors as well as ground approaches.</p></article>
          <article><h3>Xenos and anomalies</h3><p>Climbing is common: facehuggers and larvae climb instantly; drones and royal guards climb in one second, queens in two. Some types use vents or tunnels, open doors, or smash blockers. Protect layer transitions as carefully as ground entrances.</p></article>
        </div>
      </div>
    </section>

    <section id="trenches" class="guide-section">
      <div class="section-heading"><span>02</span><div><h2>Use trenches for people</h2><p>Trenches protect people inside from bullets and blasts. Objects and buildings do not get this cover; they use their own damage resistance.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Trench</th><th>Bullet hit-chance reduction<br>standing / lying</th><th>Blast damage taken<br>standing / lying</th><th>Key tradeoff</th></tr></thead><tbody>
        <tr><th>Dug</th><td>50% / 90%</td><td>40% / 10%</td><td>Fast to dig; weak structure</td></tr>
        <tr><th>Sandbagged</th><td>65% / 100%</td><td>30% / 5%</td><td>Better cover; uses a filled sandbag</td></tr>
        <tr><th>Concrete</th><td>75% / 100%</td><td>20% / 3%</td><td>Strongest listed shelter; slower to build and remove</td></tr>
      </tbody></table></div>
      <p class="fine-print">Cover increases with distance from the trench lip: none at 1 tile, full at 3. Going prone improves protection but limits what the defender can do.</p>
      <aside class="evidence-callout"><strong>Trenches do not protect equipment</strong><p>An M60 in a trench takes damage by its own rules; the trench does not make the gun harder to destroy. If it explodes there, the trench can contain part of the blast before it reaches people outside. If the blast reaches someone in another trench arm, that person can get their own trench shelter.</p></aside>
      <figure class="layout-figure blast-figure">
        <svg class="blast-diagram" viewBox="0 0 520 280" role="img" aria-labelledby="blast-title blast-description">
          <title id="blast-title">Blast crosses between arms of a zigzag trench</title>
          <desc id="blast-description">An M60 explodes in one trench arm. Its blast crosses open ground and reaches a person in another arm, where the person's trench shelter applies.</desc>
          <defs>
          <pattern id="blast-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <rect width="40" height="40" fill="#52664a" />
              <path d="M40 0H0V40" fill="none" stroke="#c9d8ae" stroke-opacity=".22" stroke-width="1" />
            </pattern>
          </defs>
          <rect width="520" height="280" fill="url(#blast-grid)" />
          <path d="M25 60H150V155H260V60H370V155H495" fill="none" stroke="#715b43" stroke-width="66" stroke-linecap="square" stroke-linejoin="round" />
          <path d="M25 60H150V155H260V60H370V155H495" fill="none" stroke="#b39b73" stroke-width="56" stroke-linecap="square" stroke-linejoin="round" />
          <path d="M25 60H150V155H260V60H370V155H495" fill="none" stroke="#392b20" stroke-width="38" stroke-linecap="square" stroke-linejoin="round" />
          <path d="M90 60L430 155" fill="none" stroke="#ffd26f" stroke-width="4" stroke-dasharray="10 8" />
          <circle cx="90" cy="60" r="18" fill="#ed713f" stroke="#fff1c2" stroke-width="3" />
          <path d="M90 38V46M90 74V82M68 60H76M104 60H112M74 44L80 50M100 70L106 76M106 44L100 50M80 70L74 76" stroke="#fff1c2" stroke-width="3" />
          <circle cx="430" cy="155" r="13" fill="#b5e8a4" stroke="#102017" stroke-width="4" />
          <path d="M430 169V194M416 180H444M430 194L418 211M430 194L442 211" stroke="#102017" stroke-width="7" stroke-linecap="round" />
          <rect x="15" y="10" width="150" height="27" rx="5" fill="#101711e8" />
          <text x="90" y="29" fill="#fff4dc" text-anchor="middle" font-size="17" font-weight="700">M60 explodes</text>
          <rect x="375" y="217" width="110" height="27" rx="5" fill="#101711e8" />
          <text x="430" y="236" fill="#e7ffdd" text-anchor="middle" font-size="17" font-weight="700">Person</text>
          <rect x="195" y="95" width="130" height="25" rx="5" fill="#101711e8" />
          <text x="260" y="113" fill="#fff4dc" text-anchor="middle" font-size="15" font-weight="700">Blast path</text>
        </svg>
        <figcaption>The gun gets no trench protection. The blast leaves its trench arm and reaches a person sheltered in another arm.</figcaption>
      </figure>
      <div class="two-column-notes">
        <article><h3>Cover the entrances</h3><p>PAVN prefer nearby ramps, stay in a trench after entering, and use it as cover. Under fire, they may dash across the lip and are exposed while climbing. Cover the entrances and exits with your firing positions.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-2c9eaf206.1774/" target="_blank" rel="noreferrer">Trench movement update</a></article>
        <article><h3>Use turns to limit blast spill</h3><p>Blast shelter follows the path from the explosion to the person. A zigzag can make that path leave the trench before it reaches another trench arm, bringing the person's shelter into play.</p></article>
      </div>
    </section>

    <section id="barriers" class="guide-section">
      <div class="section-heading"><span>03</span><div><h2>Barriers and hedgehogs do different jobs</h2><p>Low barriers and full-height walls protect people at their edges. Hedgehogs can intercept shots that pass through their tile.</p></div></div>
      <div class="principle-grid">
        <article><h3>Barriers shelter nearby people</h3><p>Sandbag barricades and concrete palisades reduce hit chance and blast damage based on the edge, distance, attack direction, and posture. Low or unfinished barricades give less protection than complete ones.</p><a href="/fortifications">Compare barriers and trench protection</a></article>
        <article><h3>Hedgehogs intercept shots</h3><p>A hedgehog can intercept up to 35% of eligible shots. Distance, accuracy, and scope can lower the chance. It blocks fire through its tile in either direction, so it can stop shots from reaching the enemy or reaching you. An intercepted shot stops unless its ammunition penetrates.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-07ad8b5c4.1550/" target="_blank" rel="noreferrer">Hedgehog cover update</a></article>
        <article><h3>Leave a fallback route</h3><p>PAVN engineers can breach full-height walls and bridge holes. Keep friendly routes open and leave a second position behind the first.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-7151b060d.1791/" target="_blank" rel="noreferrer">Concrete and PAVN engineering update</a></article>
      </div>
    </section>

    <section id="wire" class="guide-section">
      <div class="section-heading"><span>04</span><div><h2>Use wire to slow and shape movement</h2><p>Wire damages and slows anyone crossing it. Enemy engineers can cut a path through.</p></div></div>
      <div class="two-column-notes">
        <article><h3>Barbed wire</h3><p>Walking or running through it deals 3 damage and doubles crossing time. Crawling deals 6 damage and triples the time. It has 500 HP, takes 20% bullet damage, and takes 5% fire damage.</p></article>
        <article><h3>Razor wire</h3><p>Walking deals 4 damage and adds 50% crossing time. Running or crawling deals 8 damage and doubles the time. Each crossing has a 30% chance to cause bleeding and a 15% chance to embed shrapnel. It has 1,000 HP, takes 20% bullet damage, and takes 5% fire damage.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-333772d15.1722/" target="_blank" rel="noreferrer">PAVN wire-clearing update</a></article>
      </div>
      <p class="fine-print">Place wire where defenders can cover it so engineers cannot clear it safely.</p>
    </section>

    <section id="mines" class="guide-section">
      <div class="section-heading"><span>05</span><div><h2>Use mines to punish traffic</h2><p>Place them on likely routes where friendly traffic is controlled, and keep the area watched.</p></div></div>
      <div class="two-column-notes">
        <article><h3>How mines work</h3><p>An armed mine explodes when someone enters its tile. Bullets deal full damage to it, blasts deal none, and fire deals 10% damage. Mines placed during preparation arm when the round starts.</p></article>
        <article><h3>Watch the approach</h3><p>Mines don’t slow pathfinding like wire. There’s no mine-detection or avoidance rule in the AI behavior; cover the route and be ready for enemies to clear or cross it.</p></article>
      </div>
    </section>

    <section id="layout" class="guide-section">
      <div class="section-heading"><span>06</span><div><h2>A practical layout checklist</h2><p>Start from the approach and work backward toward the people you need to protect.</p></div></div>
      <ol class="checklist">
        <li><strong>Find the approaches.</strong> Check bridges, ramps, open ground, and places engineers can breach or bridge.</li>
        <li><strong>Set overlapping fire.</strong> Cover the approaches and obstacle work sites without crossing friendly routes.</li>
        <li><strong>Use trench cover for people.</strong> Give them access to the trench and a covered way out. Don’t substitute a hedgehog or crate for a trench tile.</li>
        <li><strong>Layer obstacles with a purpose.</strong> Combine barriers, wire, mines, and trenches only when the layer slows or exposes an attacker to covered fire.</li>
        <li><strong>Test the weak points.</strong> Try prone attackers, wire cutters, filled pits, bridged gaps, and a breached wall section.</li>
        <li><strong>Keep a fallback.</strong> A defense that can be bypassed or breached should still leave defenders a route to regroup.</li>
      </ol>
    </section>

    <footer class="guide-footer"><strong>Sources</strong><p>Numbers come from the game definitions and Codex. Update notes are linked beside the relevant mechanics. Tactics can vary by map and mode.</p></footer>
  </main>
</template>

<style scoped>
.defense-guide { max-width: 1120px; margin: 0 auto; color: var(--color-text-primary); }
.guide-hero { margin-bottom: 20px; }
.eyebrow { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .78rem; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; }
h1 { margin: 0 0 8px; font-size: clamp(2rem, 5vw, 3.1rem); }
.guide-hero > p:not(.eyebrow) { max-width: 780px; color: var(--color-text-secondary); line-height: 1.5; }
.evidence-note { padding: 12px 14px; border-left: 3px solid var(--color-positive-outline); border-radius: var(--radius-control); background: #18251d; }
.guide-nav { display: flex; gap: 8px; overflow-x: auto; padding: 0 0 8px; margin: 0 0 18px; }
.guide-nav a { flex: 0 0 auto; padding: 7px 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); color: var(--color-text-primary); text-decoration: none; }
.guide-nav a:hover, .guide-nav a:focus-visible { border-color: var(--color-positive-outline); background: #203829; }
.guide-section { margin: 0 0 16px; padding: clamp(15px, 3vw, 24px); border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); scroll-margin-top: 20px; }
.section-heading { display: flex; gap: 13px; align-items: flex-start; margin-bottom: 16px; }
.section-heading > span { color: var(--color-positive-outline); font-size: .86rem; font-weight: 800; letter-spacing: .1em; }
.section-heading h2 { margin: 0 0 5px; font-size: clamp(1.25rem, 3vw, 1.7rem); }
.section-heading p { margin: 0; color: var(--color-text-secondary); line-height: 1.45; }
.principle-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.principle-grid article, .two-column-notes article { display: flex; min-width: 0; flex-direction: column; padding: 14px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: color-mix(in srgb, var(--color-surface-panel), #1e3427 30%); }
.principle-grid h3, .two-column-notes h3 { margin: 0 0 6px; color: #b9e4a9; font-size: 1rem; }
.principle-grid p, .two-column-notes p { margin: 0; color: var(--color-text-secondary); line-height: 1.5; }
a { color: #b9e4a9; text-underline-offset: 3px; }
.evidence-callout { display: grid; gap: 6px; margin-top: 12px; padding: 14px; border: 1px solid #8a783f; border-radius: var(--radius-control); background: #292719; }
.evidence-callout p { margin: 0; color: var(--color-text-secondary); line-height: 1.5; }
.evidence-callout a { width: fit-content; }
.pathing-notes { margin-top: 18px; }
.pathing-heading { margin-bottom: 10px; }
.pathing-heading h3 { margin: 0 0 4px; font-size: 1.1rem; }
.pathing-heading p { margin: 0; color: var(--color-text-secondary); line-height: 1.45; }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; text-align: left; }
th, td { padding: 9px 10px; border-bottom: 1px solid var(--color-border-divider); vertical-align: top; }
thead th { color: var(--color-text-secondary); font-size: .84rem; }
tbody th { white-space: nowrap; }
td { font-variant-numeric: tabular-nums; }
.fine-print { margin: 12px 0 0; color: var(--color-text-secondary); font-size: .86rem; line-height: 1.5; }
.two-column-notes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.principle-grid article > a, .two-column-notes article > a { display: inline-block; margin-top: auto; padding-top: 8px; }
.layout-figure { margin: 14px 0 0; }
.blast-diagram { display: block; width: 100%; height: auto; border: 1px solid #657365; border-radius: var(--radius-control); }
figcaption { margin-top: 6px; color: var(--color-text-secondary); font-size: .82rem; line-height: 1.4; }
.checklist { display: grid; gap: 9px; margin: 0; padding-left: 1.35rem; }
.checklist li { padding-left: 4px; color: var(--color-text-secondary); line-height: 1.5; }
.checklist strong { color: var(--color-text-primary); }
.guide-footer { padding: 14px 2px 28px; color: var(--color-text-secondary); font-size: .86rem; line-height: 1.5; }
.guide-footer strong { color: var(--color-text-primary); }
.guide-footer p { margin: 5px 0 0; }
@media (max-width: 760px) { .principle-grid { grid-template-columns: 1fr; } .two-column-notes { grid-template-columns: 1fr; } th, td { padding: 7px; font-size: .82rem; } }
</style>
