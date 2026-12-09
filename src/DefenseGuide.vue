<template>
  <main class="defense-guide">
    <header class="guide-hero">
      <p class="eyebrow">Guides</p>
      <h1>Defense Guide</h1>
      <p>Build defenses that shape the fight, protect the people behind them, and still hold up when the enemy adapts.</p>
      <p class="evidence-note"><strong>Mechanics checked:</strong> advice below separates current game definitions and changelog behavior from tactical suggestions. Map, mode, and enemy behavior can change what works.</p>
    </header>

    <nav class="guide-nav" aria-label="Guide sections">
      <a href="#principles">Principles</a>
      <a href="#trenches">Trenches</a>
      <a href="#barriers">Walls and hedgehogs</a>
      <a href="#wire">Wire</a>
      <a href="#mines">Mines</a>
      <a href="#layout">Putting it together</a>
    </nav>

    <section id="principles" class="guide-section">
      <div class="section-heading"><span>01</span><div><h2>Build a defense in depth</h2><p>Obstacles buy time and influence movement. They do not replace observation, crossfire, or a fallback plan.</p></div></div>
      <div class="principle-grid">
        <article><h3>Cover the approach</h3><p>Arrange firing positions so defenders can support one another and watch the routes enemies can actually use. A barrier facing the wrong direction can protect an attacker from your fire.</p></article>
        <article><h3>Shape movement, don’t assume control</h3><p>A gap can make one route easier to use, but current PAVN behavior can bridge holes, breach defenses, widen crossings, and send squads through openings. Treat a channel as a delay and a firing opportunity, not a guaranteed funnel.</p></article>
        <article><h3>Plan for the next attack</h3><p>Leave room to move, rearm, and repair. Avoid layouts where one breach, blocked passage, or grenade disables every position at once.</p></article>
      </div>
      <aside class="evidence-callout"><strong>Why checkerboard pits are risky against PAVN</strong><p>A changelog says squads path through checkerboards of single-tile pits, and soldiers count trenches as cover. In Incursion, engineers can fill isolated pits along a route when they are not fighting; the mode’s settings limit this pit-fill behavior to pits up to 2 tiles across. This supports avoiding checkerboard trenching as a dependable stop line; it does not mean PAVN always ignore trench cover or that every connected trench is useless.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-2c9eaf206.1774/" target="_blank" rel="noreferrer">PAVN trench pathing and cover changelog</a><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-5f515b6be.2014/" target="_blank" rel="noreferrer">PAVN engineers filling isolated pits</a></aside>
    </section>

    <section id="trenches" class="guide-section">
      <div class="section-heading"><span>02</span><div><h2>Use trenches for people</h2><p>Trench cover applies to a person in the trench. It is directional and posture-sensitive, and it does not make every object on that tile safe.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Trench</th><th>Rounds stopped<br>standing / lying</th><th>Blast reaching person<br>standing / lying</th><th>Key tradeoff</th></tr></thead><tbody>
        <tr><th>Dug</th><td>50% / 90%</td><td>40% / 10%</td><td>Fast to dig; weak structure</td></tr>
        <tr><th>Sandbagged</th><td>65% / 100%</td><td>30% / 5%</td><td>Better cover; uses a filled sandbag</td></tr>
        <tr><th>Concrete</th><td>75% / 100%</td><td>20% / 3%</td><td>Strongest listed shelter; slower to build and remove</td></tr>
      </tbody></table></div>
      <p class="fine-print">Percentages are from the installed game definitions/Codex snapshot and describe cover from fire or an explosion outside the trench. They are not personal armor. Cover ramps up from the lip (no cover at 1 tile, full at 3 in the Codex). Lying improves protection, but takes the defender out of a standing posture.</p>
      <div class="two-column-notes">
        <article><h3>Connected runs are not a wall</h3><p>PAVN soldiers prefer nearby ramps, stay in a trench run after entering, and count the trench as cover. Under fire they may dash across the lip and spend the climb time exposed. Put your firing positions where they can cover entries and exits; don’t assume the trench itself will stop an advance.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-2c9eaf206.1774/" target="_blank" rel="noreferrer">Trench movement changelog</a></article>
        <article><h3>Trench turns can interrupt blast spill</h3><p>The code traces an internal detonation toward each person in the trench. If that straight trace leaves the trench run, the trench’s posture-specific blast shelter can reduce the damage that reaches them; if it stays inside the run, that shelter check does not protect them. A zigzag can therefore interrupt a straight blast path and give lateral protection, but it is not a blanket shape bonus. A grenade or charge still damages people close to its detonation.</p></article>
      </div>
      <figure class="layout-figure">
        <div class="tile-diagram" role="img" aria-label="Conceptual connected trench with offset turns and firing lanes covering its approaches">
          <div class="diagram-ground"></div>
          <div class="trench-run trench-a"></div><div class="trench-run trench-b"></div><div class="trench-run trench-c"></div>
          <span class="defender defender-a">D</span><span class="defender defender-b">D</span>
          <i class="fire-lane lane-a"></i><i class="fire-lane lane-b"></i><i class="fire-lane lane-c"></i>
          <span class="diagram-label label-line">connected trench run</span><span class="diagram-label label-fire">overlapping fields of fire</span>
        </div>
        <figcaption>Concept sketch, not a tested “best” trench blueprint. Use turns and offsets only when defenders can cover the approaches; check the actual map, blast direction, access, and friendly movement.</figcaption>
      </figure>
    </section>

    <section id="barriers" class="guide-section">
      <div class="section-heading"><span>03</span><div><h2>Walls and hedgehogs do different jobs</h2><p>Don’t read an obstacle’s cover number as damage reduction for a person behind it.</p></div></div>
      <div class="principle-grid">
        <article><h3>Walls shelter adjacent people</h3><p>Sandbag walls and concrete palisades have explicit posture-based cover and explosive shelter. Their protection depends on the wall edge, the person’s distance, and where the attack comes from. The full wall gives better listed cover than a low or half-built wall.</p><a href="/fortifications">Compare wall and trench protection</a></article>
        <article><h3>Hedgehogs intercept some shots</h3><p>Cover 35 caps the random chance for an eligible shot to be intercepted at 35%; it does not mean the shooter loses 35% accuracy or the target takes 35% less damage. The actual chance can be lower or zero because projectile path, adjusted distance, effective accuracy, and scope affect the roll. A successful interception stops the shot unless its ammunition can pass through. The hedgehog is a full-tile object, not trench shelter for a person sharing its tile.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-07ad8b5c4.1550/" target="_blank" rel="noreferrer">Hedgehog cover changelog</a></article>
        <article><h3>Don’t seal yourself in</h3><p>PAVN engineers can breach walls, bridge holes, and call nearby squads through openings. Defensive works should preserve friendly routes and a second position instead of relying on one unbroken perimeter.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-7151b060d.1791/" target="_blank" rel="noreferrer">Concrete and PAVN engineering changes</a></article>
      </div>
    </section>

    <section id="wire" class="guide-section">
      <div class="section-heading"><span>04</span><div><h2>Use wire to slow and shape movement</h2><p>Wire is a hazard and a task for the enemy, not an indestructible barrier.</p></div></div>
      <div class="two-column-notes">
        <article><h3>Barbed wire</h3><p>It deals 3 damage per walking or running step and 6 per prone step. Crossing takes twice as long while walking or running and three times as long while prone. It has 500 HP and takes 20% bullet damage and 5% fire damage. PAVN squads try to stand off the wire when possible; if a cutting job cuts nothing, they try from the other side.</p></article>
        <article><h3>Razor wire</h3><p>Its 8 damage is the full running/prone value. Walking halves the damage to 4 and adds 50% to crossing time; running or going prone doubles crossing time. Each crossing also rolls a 30% chance to open a bleed and a 15% chance to embed shrapnel. It has 1,000 HP and takes 20% bullet damage and 5% fire damage. A continuous carpet can cause attackers to lie prone and cut a lane first.</p><a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-333772d15.1722/" target="_blank" rel="noreferrer">PAVN cutting a lane through wire</a></article>
      </div>
      <p class="fine-print">Exact movement timing depends on the actor and current game state. Use wire where defenders can watch it; a wire lane that is not covered can become a work site for the attacking engineers.</p>
    </section>

    <section id="mines" class="guide-section">
      <div class="section-heading"><span>05</span><div><h2>Mines punish a route; they don’t secure it</h2><p>Place them where movement is likely and friendly traffic is controlled. A minefield without observation can be bypassed or cleared.</p></div></div>
      <div class="two-column-notes">
        <article><h3>What the code says</h3><p>An armed landmine trips when a living mob enters its tile; it has no proximity trigger. Blast damage cannot trip it because the mine takes 0% blast damage. Bullets can destroy it at full damage, and fire damages it at 10%, which can also trigger its break-and-explode path. During preparation, the placed mine is unarmed; arming happens when the round begins.</p></article>
        <article><h3>What remains uncertain</h3><p>Mines have no tile-hazard route cost, so the pathfinder does not treat them like wire. The code we inspected does not show an AI mine-detection radius or a mine-avoidance rule. That does not prove every enemy type is unable to see or react to a mine through other perception systems, so don’t describe mines as invisible or guaranteed kills.</p></article>
      </div>
    </section>

    <section id="layout" class="guide-section">
      <div class="section-heading"><span>06</span><div><h2>A practical layout checklist</h2><p>Start from the approach and work backward toward the people you need to protect.</p></div></div>
      <ol class="checklist">
        <li><strong>Find likely approaches.</strong> Account for bridges, ramps, breaches, open ground, and routes the enemy can create.</li>
        <li><strong>Put defenders where they can support each other.</strong> Overlap fire on approaches and obstacle work sites; avoid firing lanes that cross friendly movement.</li>
        <li><strong>Use trench cover for people.</strong> Give them access to the trench and a covered way out. Don’t substitute a hedgehog or crate for a trench tile.</li>
        <li><strong>Layer obstacles with a purpose.</strong> Combine barriers, wire, mines, and trenches only when the layer slows or exposes an attacker to covered fire.</li>
        <li><strong>Test the weak point.</strong> Check what happens when a squad lies down, cuts wire, fills a pit, bridges a gap, or breaches one segment.</li>
        <li><strong>Keep a fallback.</strong> A defense that can be bypassed or breached should still leave defenders a route to regroup.</li>
      </ol>
    </section>

    <footer class="guide-footer"><strong>Evidence note</strong><p>Mechanical values on this page are drawn from the installed local game definitions and Codex screenshots available during research. Changelog links describe behavior changes but may not cover every map, mode, or later update. Tactical recommendations are hypotheses to test in a live round, not guarantees.</p></footer>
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
.tile-diagram { position: relative; height: clamp(210px, 32vw, 300px); overflow: hidden; border: 1px solid #657365; border-radius: var(--radius-control); background-color: #53684c; background-image: linear-gradient(#ffffff17 1px, transparent 1px), linear-gradient(90deg, #ffffff17 1px, transparent 1px), repeating-linear-gradient(28deg, #40523d 0 8px, #53684c 8px 16px); background-size: 40px 40px, 40px 40px, auto; }
.diagram-ground { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 52%, transparent 0 35%, #1d251a66 85%); }
.trench-run { position: absolute; height: 40px; border: 10px solid #9a8466; background: #35281f; box-shadow: inset 0 0 0 2px #cab18b, 0 1px 4px #1118; }
.trench-a { left: 14%; top: 38%; width: 30%; border-right: 0; }
.trench-b { left: 40%; top: 38%; width: 20%; height: 25%; border-top: 0; border-bottom: 0; }
.trench-c { left: 57%; top: 52%; width: 28%; border-left: 0; }
.defender { position: absolute; display: grid; place-items: center; width: 26px; height: 26px; border: 2px solid #d8eac1; border-radius: 50%; background: #345b3e; color: white; font-weight: 800; box-shadow: 0 2px 6px #0009; }
.defender-a { left: 26%; top: 41%; }.defender-b { left: 70%; top: 55%; }
.fire-lane { position: absolute; height: 2px; transform-origin: left; border-top: 2px dashed #f7cf6b; }
.lane-a { left: 28%; top: 44%; width: 47%; transform: rotate(-13deg); }.lane-b { left: 72%; top: 58%; width: 40%; transform: rotate(-25deg); }.lane-c { left: 28%; top: 45%; width: 32%; transform: rotate(23deg); }
.diagram-label { position: absolute; padding: 3px 7px; border-radius: 4px; background: #0c1510dd; color: #edf6e7; font-size: .75rem; }
.label-line { left: 42%; top: 29%; }.label-fire { right: 4%; bottom: 12%; }
figcaption { margin-top: 6px; color: var(--color-text-secondary); font-size: .82rem; line-height: 1.4; }
.checklist { display: grid; gap: 9px; margin: 0; padding-left: 1.35rem; }
.checklist li { padding-left: 4px; color: var(--color-text-secondary); line-height: 1.5; }
.checklist strong { color: var(--color-text-primary); }
.guide-footer { padding: 14px 2px 28px; color: var(--color-text-secondary); font-size: .86rem; line-height: 1.5; }
.guide-footer strong { color: var(--color-text-primary); }
.guide-footer p { margin: 5px 0 0; }
@media (max-width: 760px) { .principle-grid { grid-template-columns: 1fr; } .two-column-notes { grid-template-columns: 1fr; } th, td { padding: 7px; font-size: .82rem; } }
</style>
