import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rename, rm, stat } from 'node:fs/promises';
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
const baseUrl = new URL(opts.get('base-url') || 'http://127.0.0.1:5174');
const startMs = Number(opts.get('start-seconds') || 0) * 1000;
const endMs = opts.has('end-seconds') ? Number(opts.get('end-seconds')) * 1000 : null;
const durationLimit = opts.has('seconds') ? Number(opts.get('seconds')) * 1000 : null;
const floorOption = opts.has('floor') ? Number(opts.get('floor')) : null;
const boundsOption = opts.has('bounds') ? opts.get('bounds').split(',').map(Number) : null;
const zoomOption = opts.get('zoom') || 'max';
const tilesHighOption = opts.has('tiles-high') ? Number(opts.get('tiles-high')) : null;
const cameraOption = opts.get('camera') || 'follow';
const centerOption = opts.has('center') ? opts.get('center').split(',').map(Number) : null;
const output = opts.get('output') ? path.resolve(opts.get('output')) : path.join(captures, `${id}.replay/video.mp4`);
const tempOutput = `${output}.gruntz-${process.pid}.tmp.mp4`;
if (!id || !/^[\w-]+$/.test(id) || !Number.isFinite(fps) || fps <= 0 || fps > 20) {
  throw new Error('Usage: node scripts/prerender-replay.mjs ROUND_ID [--base-url=http://127.0.0.1:5174] [--fps=5] [--start-seconds=N] [--end-seconds=N | --seconds=N] [--floor=1-4] [--bounds=x,y,width,height] [--output=/tmp/test.mp4]');
}
if (!Number.isFinite(startMs) || startMs < 0 || (endMs != null && (!Number.isFinite(endMs) || endMs <= startMs))) {
  throw new Error('Replay render start/end times must be finite seconds with end later than start.');
}
if ((floorOption != null && (!Number.isInteger(floorOption) || floorOption < 1 || floorOption > 4))
  || (boundsOption && (boundsOption.length !== 4 || !boundsOption.every(Number.isFinite)
    || boundsOption[2] <= 0 || boundsOption[3] <= 0))
  || !['max', 'fit', 'tiles'].includes(zoomOption)
  || (zoomOption === 'tiles' && (!Number.isFinite(tilesHighOption) || tilesHighOption < 1))
  || !['follow', 'fixed'].includes(cameraOption)
  || (centerOption && (centerOption.length !== 2 || !centerOption.every(Number.isFinite)))
  || (cameraOption === 'fixed' && !centerOption)) {
  throw new Error('Use floor 1–4, bounds x,y,width,height, zoom max|fit|tiles (with --tiles-high=N), and camera follow|fixed (fixed requires --center=x,y).');
}
const replayDirectory = path.join(captures, `${id}.replay`);
await access(path.join(replayDirectory, 'meta.json'));
if (await exists(output) && !opts.has('force')) throw new Error(`Refusing to overwrite ${output}; pass --force to replace it.`);
const metadata = JSON.parse(await readFile(path.join(replayDirectory, 'meta.json'), 'utf8'));
const endAtMs = Math.min(metadata.durationMs || 0, endMs ?? Infinity, startMs + (durationLimit ?? Infinity));
const durationMs = endAtMs - startMs;
if (durationMs <= 0) throw new Error('Replay duration is empty.');
const chromeCommand = resolveExecutable('CHROME_PATH', process.platform === 'win32' ? [
  process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'),
  process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Google/Chrome/Application/chrome.exe'),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  'chrome.exe',
] : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']);
const ffmpegCommand = resolveExecutable('FFMPEG_PATH', ['ffmpeg.exe', 'ffmpeg']);
await mkdir(path.dirname(output), { recursive: true });
const ffmpegProbePath = path.join(path.dirname(output), `.gruntz-ffmpeg-probe-${process.pid}.mp4`);
const ffmpegProbe = spawnSync(ffmpegCommand, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=16x16:d=0.04:r=1',
  '-frames:v', '1', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', ffmpegProbePath,
], { encoding: 'utf8', windowsHide: true, timeout: 10_000 });
await rm(ffmpegProbePath, { force: true });
if (ffmpegProbe.error || ffmpegProbe.status !== 0) {
  const detail = ffmpegProbe.error?.message || ffmpegProbe.stderr?.trim() || `exited with status ${ffmpegProbe.status}`;
  throw new Error(`FFmpeg at ${ffmpegCommand} could not create a test MP4 in ${path.dirname(output)}: ${detail}. Install a working FFmpeg build or set FFMPEG_PATH to one that can write to this folder.`);
}

const temporaryProfile = await mkdtemp(path.join(os.tmpdir(), 'gruntz-replay-render-'));
let chrome;
let encoder;
let socket;
let interruptedSignal = null;
function requestStop(signalName) {
  if (interruptedSignal) return;
  interruptedSignal = signalName;
  process.exitCode = signalName === 'SIGINT' || signalName === 'SIGBREAK' ? 130 : 143;
  socket?.close();
  if (chrome && chrome.exitCode == null) chrome.kill('SIGTERM');
  if (encoder && encoder.exitCode == null) {
    encoder.stdin.destroy();
    encoder.kill('SIGTERM');
  }
}
process.on('SIGINT', () => requestStop('SIGINT'));
process.on('SIGTERM', () => requestStop('SIGTERM'));
if (process.platform === 'win32') process.on('SIGBREAK', () => requestStop('SIGBREAK'));
let nextCommand = 0;
const pending = new Map();
const messages = [];
function exists(file) { return access(file).then(() => true, () => false); }
function resolveExecutable(environmentKey, candidates) {
  if (process.env[environmentKey]) return process.env[environmentKey];
  const lookup = process.platform === 'win32' ? 'where.exe' : 'which';
  for (const candidate of candidates.filter(Boolean)) {
    if (path.isAbsolute(candidate) && existsSync(candidate)) return candidate;
    const result = spawnSync(lookup, [candidate], { encoding: 'utf8', windowsHide: true });
    const found = result.status === 0 ? result.stdout.trim().split(/\r?\n/)[0] : '';
    if (found) return found;
  }
  throw new Error(`Could not find ${environmentKey === 'CHROME_PATH' ? 'Google Chrome or Chromium' : 'FFmpeg'}. Install it or set ${environmentKey} to its executable path.`);
}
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
    if (stream.destroyed) return reject(stream.errored || new Error('MP4 encoder exited before the video finished.'));
    let settled = false;
    const onError = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    stream.once('error', onError);
    stream.write(chunk, (error) => {
      if (settled) return;
      settled = true;
      stream.off('error', onError);
      if (error) reject(error);
      else resolve();
    });
  });
}

try {
  let serverReady = false;
  for (let attempts = 0; attempts < 200; attempts++) {
    if (interruptedSignal) throw new Error('Replay render cancelled.');
    try {
      const response = await fetch(new URL('/api/health.json', baseUrl));
      if (response.ok) { serverReady = true; break; }
    } catch { /* Wait for the localhost review server to become ready. */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!serverReady) throw new Error('Start the localhost review server at ' + baseUrl.origin + ' before prerendering.');
  chrome = spawn(chromeCommand, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1280,720', '--remote-debugging-port=0', `--user-data-dir=${temporaryProfile}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'inherit'] });
  const activePortFile = path.join(temporaryProfile, 'DevToolsActivePort');
  let activePort;
  for (let attempts = 0; attempts < 200; attempts++) {
    if (interruptedSignal) throw new Error('Replay render cancelled.');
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
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
    socket.once('close', () => reject(new Error('Replay render cancelled.')));
  });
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
  socket.on('close', () => {
    if (interruptedSignal) {
      for (const waiter of pending.values()) waiter.reject(new Error('Replay render cancelled.'));
      pending.clear();
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  const pageUrl = new URL('/scripts/replay-prerender.html', baseUrl);
  pageUrl.searchParams.set('capture', id);
  if (floorOption != null) pageUrl.searchParams.set('floor', String(floorOption));
  if (boundsOption) pageUrl.searchParams.set('bounds', boundsOption.join(','));
  pageUrl.searchParams.set('zoom', zoomOption);
  if (tilesHighOption != null) pageUrl.searchParams.set('tilesHigh', String(tilesHighOption));
  pageUrl.searchParams.set('camera', cameraOption);
  if (centerOption) pageUrl.searchParams.set('center', centerOption.join(','));
  await send('Page.navigate', { url: pageUrl.toString() });
  await waitForMessage((message) => message.method === 'Page.loadEventFired');
  for (let attempts = 0; attempts < 300; attempts++) {
    const state = await evaluate('({ready: !!window.renderReady?.(), error: window.prerenderError || "", status: window.prerenderStatus || "starting"})');
    if (state?.error) throw new Error(state.error);
    if (state?.ready) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (attempts === 299) throw new Error(`Replay preview page did not finish loading (at ${state?.status || 'unknown'}).`);
  }
  await mkdir(path.dirname(output), { recursive: true });
  if (interruptedSignal) throw new Error('Replay render cancelled.');
  encoder = spawn(ffmpegCommand, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps),
    '-vcodec', 'mjpeg', '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', tempOutput],
  { stdio: ['pipe', 'ignore', 'inherit'] });
  let encoderError = null;
  encoder.on('error', (error) => { encoderError = error; });
  encoder.stdin.on('error', (error) => { encoderError ||= error; });
  const totalFrames = Math.ceil(durationMs / (1000 / fps));
  for (let index = 0; index < totalFrames; index++) {
    if (interruptedSignal) throw new Error('Replay render cancelled.');
    const at = Math.min(endAtMs, startMs + index * 1000 / fps);
    await evaluate(`window.renderAt(${at})`, true);
    // The embedded map canvas can acknowledge a camera update before the
    // browser compositor has finished painting every iframe. Let that paint
    // settle so a transient horizontal redraw strip is not recorded in a frame.
    await new Promise((resolve) => setTimeout(resolve, 60));
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85, fromSurface: true });
    const jpeg = Buffer.from(shot.data || '', 'base64');
    if (!jpeg.length) throw new Error(`Chrome returned an empty screenshot at ${at} ms.`);
    await writeWithBackpressure(encoder.stdin, jpeg);
    if (index === 0 || index % Math.max(1, Math.round(fps * 60)) === 0) {
      process.stdout.write(`\r${id}: ${index + 1}/${totalFrames} frames (${((index + 1) / totalFrames * 100).toFixed(1)}%)`);
    }
  }
  encoder.stdin.end();
  const exitCode = await new Promise((resolve) => encoder.once('close', resolve));
  if (encoderError) throw new Error(`FFmpeg failed while rendering: ${encoderError.message}`);
  if (exitCode !== 0) throw new Error(`FFmpeg exited with code ${exitCode}.`);
  await rename(tempOutput, output);
  const fileInfo = await stat(output);
  process.stdout.write(`\nWrote additive replay MP4: ${output} (${fileInfo.size} bytes, ${totalFrames} frames).\n`);
} finally {
  await rm(tempOutput, { force: true });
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
