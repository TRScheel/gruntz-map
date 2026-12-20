<template>
  <main class="armor-guide">
    <p class="eyebrow">Gear Reference</p>
    <h1>Armor and penetration</h1>
    <p class="armor-lede">What protection percentages do to a hit, which pieces count, and what the ammo “penetration” number currently does in the game code.</p>

    <nav class="armor-nav" aria-label="Armor guide sections">
      <a href="#protection">Protection</a>
      <a href="#stacking">Stacking</a>
      <a href="#pavn-example">PAVN example</a>
      <a href="#gear-tradeoffs">Choosing gear</a>
    </nav>

    <section id="protection" class="armor-section">
      <h2>Protection reduces damage after the hit</h2>
      <p>A protection value is a percentage of damage removed when the matching kind of attack hits a body area the item covers. It is not a chance to block the hit.</p>
      <div class="armor-grid">
        <article class="armor-card">
          <h3>Example: 15% melee protection</h3>
          <p>A 10-damage melee hit becomes 8.5 damage. The armor saves 1.5 damage on that hit.</p>
          <p>That helps on every melee hit, though it does not always change the number of hits needed to kill. With repeated 10-damage hits, 100 health takes 12 hits to get through instead of 10.</p>
        </article>
        <article class="armor-card">
          <h3>Each percentage applies to its own damage type</h3>
          <p>Bullet, melee, blast, fire, and radiation protection are separate. A 15% melee value does nothing to a bullet hit. A bullet can deal brute damage, but it still uses the bullet protection value.</p>
        </article>
      </div>
      <div class="armor-zone-table-wrap">
        <table class="armor-zone-table">
          <caption>Body areas used by armor coverage</caption>
          <thead><tr><th scope="col">Armor coverage</th><th scope="col">Hit areas covered</th></tr></thead>
          <tbody>
            <tr><th scope="row">Head</th><td>Head and eyes</td></tr>
            <tr><th scope="row">Chest, groin</th><td>Each area is checked separately</td></tr>
            <tr><th scope="row">Arms, hands</th><td>Left and right are grouped by their armor area</td></tr>
            <tr><th scope="row">Legs, feet</th><td>Left and right are grouped by their armor area</td></tr>
          </tbody>
        </table>
      </div>
      <p class="armor-note">Protection only applies where the worn item says it covers. A helmet can protect the head and eyes while leaving the rest of the body to other clothing.</p>
    </section>

    <section id="stacking" class="armor-section">
      <h2>Armor values do not add together</h2>
      <p>For each hit, the game checks the worn items that cover that body area and uses the highest protection value for that damage type.</p>
      <div class="stack-example" aria-label="Armor stacking example">
        <div><span>Item A</span><strong>15% bullet</strong></div>
        <span class="stack-plus" aria-hidden="true">+</span>
        <div><span>Item B</span><strong>10% bullet</strong></div>
        <span class="stack-arrow" aria-hidden="true">→</span>
        <div class="stack-result"><span>Protection on the covered area</span><strong>15% bullet</strong></div>
      </div>
      <ul class="armor-list">
        <li>15% plus 15% gives 15%, not 30%.</li>
        <li>15% bullet and 20% melee protection can both apply to their matching attacks.</li>
        <li>A helmet and vest can protect different body areas; the value is recalculated for each struck area.</li>
        <li>The code checks worn equipment slots. Carrying spare armor in a bag does not protect you.</li>
      </ul>
    </section>

    <section id="pavn-example" class="armor-section">
      <h2>What the M41A magazine stats mean against PAVN</h2>
      <p>The screenshots compare standard rifle ammunition in an extended magazine with the M41A AP magazine:</p>
      <div class="ammo-table-wrap">
        <table class="ammo-table">
          <thead><tr><th scope="col">Ammo</th><th scope="col">Base brute damage</th><th scope="col">Penetration shown</th></tr></thead>
          <tbody>
            <tr><th scope="row">Standard rifle round</th><td>40</td><td>5</td></tr>
            <tr><th scope="row">M41A AP round</th><td>30</td><td>40</td></tr>
          </tbody>
        </table>
      </div>
      <p>Regular PAVN riflemen wear fatigues with 10% bullet protection on the chest, groin, arms, and legs, plus a Type 5 flak vest with 15% protection over those same areas. They wear a Type 4 helmet with 15% protection for the head and eyes. Where fatigues and vest overlap, the 15% vest value wins; they do not combine to 25%.</p>
      <div class="armor-grid ammo-example-grid">
        <article class="armor-card">
          <h3>Body hit</h3>
          <p>Against 15% body protection, a standard 40-damage hit deals about <strong>34</strong>. The 30-damage AP hit deals about <strong>25.5</strong>.</p>
        </article>
        <article class="armor-card">
          <h3>Head hit</h3>
          <p>The helmet also provides 15% protection, so the same simple calculation gives about <strong>34</strong> from a 40-damage hit or <strong>25.5</strong> from a 30-damage hit.</p>
        </article>
      </div>
      <aside class="armor-finding">
        <h3>Does 40 penetration beat PAVN armor?</h3>
        <p>In the current installed build, the ammo penetration value is copied into the bullet-hit record, but the damage resolver and armor calculation never read it. Armor reduction uses the target’s worn protection percentage. The code therefore gives no basis for saying the AP round bypasses PAVN clothing armor.</p>
        <p>With the values shown in the screenshots, the AP round has a higher penetration number but 10 less base damage. Against PAVN body or head protection, the current code applies the same 15% reduction to either hit. Range falloff, damage variation, hit modifiers, and other effects can change the actual damage.</p>
      </aside>
    </section>

    <section id="gear-tradeoffs" class="armor-section">
      <h2>Protection is one part of a gear choice</h2>
      <p>Compare armor by the area it covers and the damage types it resists. Then check what it costs you in movement, storage, and cold protection. A high protection number on a small area may matter less than reliable coverage for the hits you expect to take.</p>
      <div class="armor-grid">
        <article class="armor-card">
          <h3>Check coverage first</h3>
          <p>Use the equipment comparison page to see which body areas each item protects. Pair pieces to cover gaps; do not expect overlapping percentages to stack.</p>
          <a href="/equipment">Compare equipment</a>
        </article>
        <article class="armor-card">
          <h3>Check damage type and movement</h3>
          <p>Bullet protection will not stop a melee attack, and fire protection will not reduce bullet damage. Some armor also slows movement or trades storage and warmth for protection.</p>
          <a href="/weapons">Compare weapons and ammunition</a>
        </article>
      </div>
    </section>

    <p class="armor-source">Values and rules checked against the installed game definitions and current managed runtime. Damage examples use the displayed base damage before range falloff and random variation.</p>
  </main>
</template>

<style scoped>
.armor-guide { width: min(100%, 940px); margin: 0 auto; color: var(--color-text-primary); }
.eyebrow { margin: 0 0 .4rem; color: var(--color-positive-outline); font-size: .82rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
h1 { margin: 0; color: var(--color-positive-outline); font-size: clamp(1.8rem, 4vw, 2.6rem); }
.armor-lede { max-width: 70ch; margin: .65rem 0 1.2rem; color: var(--color-text-soft); font-size: 1.08rem; line-height: 1.55; }
.armor-nav { display: flex; flex-wrap: wrap; gap: .5rem; margin: 1rem 0 1.5rem; }
.armor-nav a,.armor-card a { color: var(--color-positive-outline); text-underline-offset: .2em; }
.armor-nav a { padding: .45rem .7rem; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-control); background: #1c2920; text-decoration: none; }
.armor-section { scroll-margin-top: 1rem; margin: 1.4rem 0; padding: clamp(1rem, 3vw, 1.4rem); border: 1px solid var(--color-border-subtle); border-radius: var(--radius-card); background: #172119; }
.armor-section h2 { margin: 0 0 .7rem; color: var(--color-positive-outline); font-size: clamp(1.25rem, 3vw, 1.6rem); }
.armor-section p { line-height: 1.55; }
.armor-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; margin: 1rem 0; }
.armor-card { min-width: 0; padding: 1rem; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-control); background: #202f24; }
.armor-card h3,.armor-finding h3 { margin: 0 0 .5rem; color: var(--color-positive-outline); font-size: 1.05rem; }
.armor-card p { margin: .45rem 0 0; }
.armor-zone-table-wrap,.ammo-table-wrap { max-width: 100%; overflow-x: auto; }
.armor-zone-table,.ammo-table { width: 100%; border-collapse: collapse; text-align: left; }
.armor-zone-table caption { padding: .6rem 0; color: var(--color-text-soft); text-align: left; }
.armor-zone-table th,.armor-zone-table td,.ammo-table th,.ammo-table td { padding: .65rem .7rem; border-bottom: 1px solid var(--color-border-subtle); }
.armor-zone-table th,.ammo-table th { color: var(--color-positive-outline); }
.armor-note,.armor-source { color: var(--color-text-soft); font-size: .92rem; }
.stack-example { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .6rem; margin: 1rem 0; padding: 1rem; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-control); background: #202f24; }
.stack-example div { display: grid; gap: .2rem; min-width: 140px; padding: .65rem .8rem; border-radius: var(--radius-control); background: #172119; }
.stack-example span { color: var(--color-text-soft); font-size: .84rem; }
.stack-example strong { color: var(--color-text-primary); }
.stack-example .stack-plus,.stack-example .stack-arrow { min-width: 0; padding: 0; background: transparent; color: var(--color-positive-outline); font-size: 1.2rem; }
.stack-example .stack-result { border: 1px solid var(--color-positive-outline); }
.armor-list { margin: .8rem 0 0; padding-left: 1.4rem; line-height: 1.65; }
.armor-finding { margin-top: 1rem; padding: 1rem; border-left: 4px solid var(--color-positive-outline); background: #202f24; }
.armor-finding p:last-child { margin-bottom: 0; }
.armor-source { margin: 1rem .2rem; }
@media (max-width: 640px) {
  .armor-grid { grid-template-columns: minmax(0, 1fr); }
  .stack-example { justify-content: flex-start; }
  .stack-example .stack-arrow { transform: rotate(90deg); }
  .armor-zone-table th,.armor-zone-table td,.ammo-table th,.ammo-table td { padding: .55rem; }
}
</style>
