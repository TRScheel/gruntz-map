<template>
  <main class="replay-logger-guide">
    <header class="tool-hero">
      <p class="eyebrow">Tools</p>
      <h1>Replay Logger</h1>
      <p class="tool-intro">Save Gruntz rounds on your computer and replay them later. The setup is a few downloads and one guided setup step; you do not need to know how to code.</p>
      <a class="tool-download" href="https://github.com/TRScheel/gruntz-map/releases" target="_blank" rel="noopener noreferrer">
        <q-icon name="download" aria-hidden="true" />
        Download Replay Tools
      </a>
    </header>

    <section class="tool-section" aria-labelledby="what-it-does-title">
      <h2 id="what-it-does-title">What it does</h2>
      <p>While you play, the logger listens for network traffic between your computer and the Gruntz server. It saves that traffic locally, then turns completed rounds into replay files you can open in the local viewer. It does not change game files or send game commands.</p>
    </section>

    <section class="tool-section" aria-labelledby="downloads-title">
      <h2 id="downloads-title">Downloads you may need</h2>
      <ul class="download-list">
        <li><a href="https://www.python.org/downloads/" target="_blank" rel="noopener noreferrer">Python 3.10 or newer</a> — needed for setup and the logger menu.</li>
        <li><a href="https://nodejs.org/en/download" target="_blank" rel="noopener noreferrer">Node.js 22.12 or newer</a> — includes npm, which setup uses to install the replay viewer.</li>
        <li><a href="https://www.wireshark.org/download.html" target="_blank" rel="noopener noreferrer">Wireshark for Windows</a> — its installer includes <a href="https://npcap.com/#download" target="_blank" rel="noopener noreferrer">Npcap</a>, the Windows packet-capture driver. Keep Npcap selected during installation.</li>
        <li><a href="https://www.tcpdump.org/" target="_blank" rel="noopener noreferrer">tcpdump for Linux</a> — usually installed through your Linux distribution’s Software app or package manager.</li>
        <li><a href="https://www.google.com/chrome/" target="_blank" rel="noopener noreferrer">Google Chrome</a> and <a href="https://ffmpeg.org/download.html" target="_blank" rel="noopener noreferrer">FFmpeg</a> — only needed if you choose to make an MP4 video. They are not needed for live logging or replay viewing.</li>
      </ul>
      <p class="tool-note">You also need Gruntz installed on the computer. Setup asks you to point to its main folder; it does not copy the game.</p>
    </section>

    <section class="tool-section platform-section" aria-labelledby="windows-title">
      <h2 id="windows-title">Install on Windows</h2>
      <ol class="tool-steps">
        <li><strong>Download and extract Replay Tools.</strong> Use the download button above, then extract the downloaded ZIP to a folder you can find again. Do not run setup from inside the ZIP preview.</li>
        <li><strong>Install Python and Node.js if they are not already installed.</strong> Use the official download links above and accept the normal installer choices. Node.js includes npm. If setup later says <code>py</code> is missing, install Python from python.org and include the Python Launcher.</li>
        <li><strong>Install Wireshark with Npcap.</strong> Npcap is what lets Windows read packets from your network adapter. Leave the Npcap option selected in the Wireshark installer.</li>
        <li><strong>Run setup.</strong> In the extracted folder, double-click <code>packet-log\setup_replay.bat</code>. When asked for the Gruntz folder, choose the main folder that contains <code>Content\Core\Maps</code>. Setup downloads the small software packages it needs and saves that folder choice on your computer.</li>
        <li><strong>Start the menu.</strong> Double-click <code>run_replay.bat</code>, then choose <strong>1. Start live logger</strong>.</li>
        <li><strong>Allow the capture prompt.</strong> Windows asks for administrator permission so Npcap can listen to the network adapter. The logger uses that permission for packet capture; it does not edit Gruntz or send traffic. If you decline, the capture does not start.</li>
        <li><strong>Choose your network adapter.</strong> Pick the Wi-Fi or Ethernet connection your game uses. Enter the server address, or press Enter to use the default. Leave the port blank unless you know you want to limit capture to a specific server port.</li>
      </ol>
    </section>

    <section class="tool-section platform-section" aria-labelledby="linux-title">
      <h2 id="linux-title">Install on Linux</h2>
      <ol class="tool-steps">
        <li><strong>Download and extract Replay Tools.</strong> Use the download button above and keep the extracted folder together.</li>
        <li><strong>Install Python, Node.js, and tcpdump if needed.</strong> Python must be 3.10 or newer, and Node.js must be 22.12 or newer. Install Node.js from the official link above. On Ubuntu or Debian, open Terminal and run this to install Python’s virtual-environment support and tcpdump:
          <pre><code>sudo apt update
sudo apt install python3 python3-venv tcpdump</code></pre>
          On another Linux distribution, install those packages with its Software app or package manager.
        </li>
        <li><strong>Run setup.</strong> Open a terminal in the extracted Replay Tools folder and run <code>bash packet-log/setup_replay.sh</code>. When asked, enter the main Gruntz folder containing <code>Content/Core/Maps</code>. Setup downloads the decoder and viewer packages and saves the game folder path locally.</li>
        <li><strong>Start the menu.</strong> Run <code>bash run_replay.sh</code>, then choose <strong>1. Start live logger</strong>.</li>
        <li><strong>Enter your password when asked.</strong> Linux uses <code>sudo</code> to let <code>tcpdump</code> read packets from your network adapter. This is needed for capture and is limited to the logger’s capture process. It does not alter the game. If you decline, the capture does not start.</li>
        <li><strong>Choose the server and port.</strong> Enter the server address, or press Enter to use the default. Leave the port blank unless you know the specific server port you want to capture.</li>
      </ol>
    </section>

    <section class="tool-section" aria-labelledby="after-round-title">
      <h2 id="after-round-title">After a round</h2>
      <p>The logger builds a replay when it receives the round results. Return to the menu and choose <strong>4. Replay-only local site</strong> to open the viewer at <code>http://127.0.0.1:5174/replay</code>. Choose <strong>3. Create replay videos</strong> only when you want an MP4; that is when Chrome and FFmpeg are used.</p>
      <p>Choose <strong>2. Rebuild retained replay artifacts</strong> if you need to regenerate older replays after a tool update.</p>
    </section>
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
.tool-intro { max-width: 740px; margin: 14px 0 20px; color: var(--color-text-secondary, #bdc9bd); font-size: 1.08rem; line-height: 1.6; }
.tool-download { display: inline-flex; align-items: center; gap: 8px; min-height: 42px; padding: 9px 15px; border: 1px solid #55785a; border-radius: 8px; background: #315d39; color: #f2f6f0; font-weight: 700; text-decoration: none; }
.tool-download:hover { background: #3c7046; }
.tool-section { margin: 22px 0; padding: clamp(16px, 3vw, 24px); border: 1px solid var(--tool-border); border-radius: 12px; background: var(--tool-panel); }
.tool-section h2 { margin: 0 0 14px; font-size: 1.35rem; }
.tool-section p { margin: 0 0 12px; color: var(--color-text-secondary, #bdc9bd); line-height: 1.6; }
.tool-section p:last-child { margin-bottom: 0; }
.download-list { display: grid; gap: 11px; margin: 0; padding-left: 22px; color: var(--color-text-secondary, #bdc9bd); line-height: 1.55; }
.download-list a { color: var(--color-link, #a9d99b); text-underline-offset: 2px; }
.tool-note { margin-top: 16px !important; }
.tool-steps { display: grid; gap: 14px; margin: 0; padding-left: 24px; line-height: 1.6; }
.tool-steps li { padding-left: 4px; }
code { padding: 2px 5px; border: 1px solid #344438; border-radius: 4px; background: #101711; color: #d8e8d3; overflow-wrap: anywhere; }
pre { overflow-x: auto; margin: 10px 0 0; padding: 12px; border: 1px solid #344438; border-radius: 8px; background: #101711; }
pre code { padding: 0; border: 0; background: none; white-space: pre; }
@media (max-width: 700px) { .tool-hero h1 { font-size: 2.25rem; } }
</style>
