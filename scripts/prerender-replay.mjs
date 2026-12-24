import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const captures = path.join(root, 'packet-log/captures');
const id = process.argv[2];
const opts = new Map(process.argv.slice(3).map((arg) => {
  const [key, ...value] = arg.replace(/^--/, '').split('=');
  return [key, value.join('=') || 'true'];
}));
const fps = Number(opts.get('fps') || 5);
const startMs = Number(opts.get('start-seconds') || 0) * 1000;
const endMs = opts.has('end-seconds') ? Number(opts.get('end-seconds')) * 1000 : null;
const durationLimit = opts.has('seconds') ? Number(opts.get('seconds')) * 1000 : null;
const output = opts.get('output') ? path.resolve(opts.get('output')) : path.join(captures, `${id}.replay/video.mp4`);
if (!id || !/^[\w-]+$/.test(id) || !Number.isFinite(fps) || fps <= 0 || fps > 20) {
  throw new Error('Usage: node scripts/prerender-replay.mjs ROUND_ID [--fps=5] [--start-seconds=N] [--end-seconds=N | --seconds=N] [--output=/tmp/test.mp4]');
}
if (!Number.isFinite(startMs) || startMs < 0 || (endMs != null && (!Number.isFinite(endMs) || endMs <= startMs))) {
  throw new Error('Replay render start/end times must be finite seconds with end later than start.');
}
const replayDirectory = path.join(captures, `${id}.replay`);
await access(path.join(replayDirectory, 'meta.json'));
if (await exists(output) && !opts.has('force')) throw new Error(`Refusing to overwrite ${output}; pass --force to replace it.`);
const metadata = JSON.parse(await readFile(path.join(replayDirectory, 'meta.json'), 'utf8'));
const endAtMs = Math.min(metadata.durationMs || 0, endMs ?? Infinity, startMs + (durationLimit ?? Infinity));
const durationMs = endAtMs - startMs;
if (durationMs <= 0) throw new Error('Replay duration is empty.');

const temporaryProfile = await mkdtemp(path.join(os.tmpdir(), 'gruntz-replay-render-'));
let chrome;
let encoder;
let socket;
let nextCommand = 0;
const pending = new Map();
const messages = [];
function exists(file) { return access(file).then(() => true, () => false); }
function send(method, params = {}) {
  const id = ++nextCommand;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
function waitForMessage(predicate, timeoutMs = 20_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { clearInterval(interval); reject(new Error('Timed out waiting for Chrome DevTools.')); }, timeoutMs);
    const check = () => {
      const index = messages.findIndex(predicate);
      if (index < 0) return;
      clearTimeout(timer);
      clearInterval(interval);
      resolve(messages.splice(index, 1)[0]);
    };
    const interval = setInterval(check, 25);
    check();
  });
}
function evaluate(expression, awaitPromise = false) {
  return send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise }).then((result) => {
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Replay render page failed.');
    return result.result?.value;
  });
}
function writeWithBackpressure(stream, chunk) {
  return new Promise((resolve, reject) => {
    if (stream.destroyed) return reject(new Error('MP4 encoder exited before the video finished.'));
    stream.write(chunk, (error) => error ? reject(error) : resolve());
  });
}

try {
  let serverReady = false;
  for (let attempts = 0; attempts < 200; attempts++) {
    try {
      const response = await fetch('http://127.0.0.1:5173/api/health.json');
      if (response.ok) { serverReady = true; break; }
    } catch { /* Wait for the localhost review server to become ready. */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!serverReady) throw new Error('Start the localhost review server on port 5173 before prerendering.');
  chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1280,720', '--remote-debugging-port=0', `--user-data-dir=${temporaryProfile}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'inherit'] });
  const activePortFile = path.join(temporaryProfile, 'DevToolsActivePort');
  let activePort;
  for (let attempts = 0; attempts < 200; attempts++) {
    if (chrome.exitCode != null) throw new Error(`Chrome exited with code ${chrome.exitCode}.`);
    if (await exists(activePortFile)) {
      activePort = Number((await readFile(activePortFile, 'utf8')).split('\n')[0]);
      if (activePort) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!activePort) throw new Error('Chrome did not publish a DevTools port.');
  const response = await fetch(`http://127.0.0.1:${activePort}/json/new?about:blank`, { method: 'PUT' });
  const target = await response.json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  socket.on('message', (payload) => {
    const message = JSON.parse(payload.toString());
    if (message.id) {
      const waiter = pending.get(message.id);
      if (!waiter) return;
      pending.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result || {});
    } else messages.push(message);
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  const pageUrl = `http://127.0.0.1:5173/scripts/replay-prerender.html?capture=${encodeURIComponent(id)}`;
  await send('Page.navigate', { url: pageUrl });
  await waitForMessage((message) => message.method === 'Page.loadEventFired');
  for (let attempts = 0; attempts < 300; attempts++) {
    const state = await evaluate('({ready: !!window.renderReady?.(), error: window.prerenderError || "", status: window.prerenderStatus || "starting"})');
    if (state?.error) throw new Error(state.error);
    if (state?.ready) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (attempts === 299) throw new Error(`Replay preview page did not finish loading (at ${state?.status || 'unknown'}).`);
  }
  await mkdir(path.dirname(output), { recursive: true });
  encoder = spawn('gst-launch-1.0', ['-q', '-e', 'fdsrc', 'fd=0', '!', `image/jpeg,width=1280,height=720,framerate=${fps}/1`, '!', 'jpegparse', '!', 'jpegdec', '!',
    'videoconvert', '!', `video/x-raw,format=I420,framerate=${fps}/1`, '!', 'x264enc', 'tune=zerolatency',
    'speed-preset=ultrafast', `key-int-max=${Math.max(1, Math.round(fps * 2))}`, '!', 'h264parse', '!', 'qtmux', 'faststart=true',
    '!', 'filesink', `location=${output}`],
  { stdio: ['pipe', 'ignore', 'inherit'] });
  const totalFrames = Math.ceil(durationMs / (1000 / fps));
  for (let index = 0; index < totalFrames; index++) {
    const at = Math.min(endAtMs, startMs + index * 1000 / fps);
    await evaluate(`window.renderAt(${at})`, true);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85, fromSurface: true });
    const jpeg = Buffer.from(shot.data || '', 'base64');
    if (!jpeg.length) throw new Error(`Chrome returned an empty screenshot at ${at} ms.`);
    await writeWithBackpressure(encoder.stdin, jpeg);
    if (index === 0 || index % Math.max(1, Math.round(fps * 60)) === 0) {
      process.stdout.write(`\r${id}: ${index + 1}/${totalFrames} frames (${((index + 1) / totalFrames * 100).toFixed(1)}%)`);
    }
  }
  encoder.stdin.end();
  const exitCode = await new Promise((resolve, reject) => {
    encoder.once('error', reject);
    encoder.once('close', resolve);
  });
  if (exitCode !== 0) throw new Error(`GStreamer exited with code ${exitCode}.`);
  const fileInfo = await stat(output);
  process.stdout.write(`\nWrote additive replay MP4: ${output} (${fileInfo.size} bytes, ${totalFrames} frames).\n`);
} finally {
  socket?.close();
  if (chrome && chrome.exitCode == null) chrome.kill('SIGTERM');
  if (encoder && encoder.exitCode == null) { encoder.stdin.destroy(); encoder.kill('SIGTERM'); }
  for (const child of [chrome, encoder]) {
    if (child && child.exitCode == null) await new Promise((resolve) => child.once('close', resolve));
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await rm(temporaryProfile, { recursive: true, force: true });
      break;
    } catch (error) {
      if (!['ENOTEMPTY', 'EBUSY'].includes(error.code) || attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}
