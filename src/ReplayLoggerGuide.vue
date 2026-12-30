<template>
  <main class="replay-logger-guide">
    <header class="tool-hero">
      <p class="eyebrow">Tools</p>
      <h1>Replay Logger</h1>
      <p class="tool-intro">Record Gruntz rounds on your computer, browse them in the replay viewer, and make a video when you need one.</p>
      <a class="tool-download" href="https://github.com/TRScheel/gruntz-map/releases" target="_blank" rel="noopener noreferrer">
        <q-icon name="download" aria-hidden="true" />
        Get Replay Logger
      </a>
    </header>

    <section class="tool-section" aria-labelledby="start-logger-title">
      <h2 id="start-logger-title">Start a live capture</h2>
      <ol class="tool-steps">
        <li><strong>Download and set it up.</strong> Get the latest release, extract the folder, and run <code>packet-log/setup_replay.bat</code> on Windows or <code>packet-log/setup_replay.sh</code> on Linux. Setup asks where Gruntz is installed.</li>
        <li><strong>Open the replay tools.</strong> Run <code>run_replay.bat</code> on Windows or <code>./run_replay.sh</code> on Linux.</li>
        <li><strong>Choose Live packet logger.</strong> Select your network interface and approve the administrator or sudo prompt so it can capture game traffic.</li>
        <li><strong>Open the finished replay.</strong> The logger builds replay files after round results arrive. Choose <strong>Replay-only local site</strong> from the menu to browse them at <code>http://127.0.0.1:5174/replay</code>.</li>
      </ol>
    </section>

    <section class="tool-section" aria-labelledby="other-tools-title">
      <h2 id="other-tools-title">Replay tools</h2>
      <div class="tool-cards">
        <article>
          <h3>Browse a round</h3>
          <p>Play, pause, and scrub through captured rounds. Follow a player, inspect event markers, and review the final result.</p>
        </article>
        <article>
          <h3>Make a video on request</h3>
          <p>Choose <strong>Create replay videos</strong> from the menu when you want an MP4. Video creation requires Chrome or Chromium and FFmpeg.</p>
        </article>
        <article>
          <h3>Keep captures private</h3>
          <p>Replay data stays on your computer. Raw captures can include player names, chat, and positions, so keep those files private.</p>
        </article>
      </div>
    </section>

    <p class="tool-footer">For older rounds, use <strong>Rebuild retained replay artifacts</strong> from the replay tools menu.</p>
  </main>
</template>

<style scoped>
.replay-logger-guide {
  --tool-border: var(--color-border-divider, #3c5140);
  --tool-panel: var(--color-surface-panel, #1a251d);
  width: min(100%, 1040px);
  margin: 0 auto;
  color: var(--color-text-primary, #e7eee7);
}
.tool-hero { padding: 0 0 24px; }
.eyebrow { margin: 0 0 7px; color: var(--color-positive-outline, #9bca8c); font-size: .8rem; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
.tool-hero h1 { margin: 0; font-size: clamp(2rem, 5vw, 3.2rem); line-height: 1.08; }
.tool-intro { max-width: 720px; margin: 14px 0 20px; color: var(--color-text-secondary, #bdc9bd); font-size: 1.08rem; line-height: 1.6; }
.tool-download { display: inline-flex; align-items: center; gap: 8px; min-height: 42px; padding: 9px 15px; border: 1px solid #55785a; border-radius: 8px; background: #315d39; color: #f2f6f0; font-weight: 700; text-decoration: none; }
.tool-download:hover { background: #3c7046; }
.tool-section { margin: 22px 0; padding: clamp(16px, 3vw, 24px); border: 1px solid var(--tool-border); border-radius: 12px; background: var(--tool-panel); }
.tool-section h2 { margin: 0 0 14px; font-size: 1.35rem; }
.tool-steps { display: grid; gap: 13px; margin: 0; padding-left: 24px; line-height: 1.55; }
.tool-steps li { padding-left: 4px; }
code { padding: 2px 5px; border: 1px solid #344438; border-radius: 4px; background: #101711; color: #d8e8d3; overflow-wrap: anywhere; }
.tool-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.tool-cards article { min-width: 0; padding: 15px; border: 1px solid var(--tool-border); border-radius: 9px; background: #202d23; }
.tool-cards h3 { margin: 0 0 8px; font-size: 1rem; }
.tool-cards p, .tool-footer { margin: 0; color: var(--color-text-secondary, #bdc9bd); line-height: 1.55; }
.tool-footer { margin: 20px 4px 4px; }
@media (max-width: 700px) { .tool-cards { grid-template-columns: 1fr; } }
</style>
