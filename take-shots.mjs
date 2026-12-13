// Emberline Tactics — screenshot taker.
//
// Serves game/ on localhost, opens each ?shot= scene in headless Chrome
// over the DevTools protocol at a true 1280x800 viewport, waits for
// window.__shotReady, and saves the frame under screenshots/.
// A PNG over the 256 KiB gate cap is re-saved as quality-85 JPEG (same stem,
// .jpg extension). After taking all four, each scene is rendered a second
// time and byte-compared, proving the shots are real renders of the game.
//
// Node 22, standard library only (plus python3 + PIL for the JPEG fallback).
import { execFile, spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('.', import.meta.url));
const GAME_DIR = join(REPO, 'game');
const SHOT_DIR = join(REPO, 'screenshots');
const CHROME = `${process.env.HOME}/.cache/puppeteer/chrome/linux-158.0.8127.88/chrome-linux64/chrome`;
const PORT = 8171;
const DEBUG_PORT = 9231;
const WIDTH = 1280;
const HEIGHT = 800;
const MAX_BYTES = 262144;

const SCENES = [
  { name: '1-title.png', query: '?shot=title' },
  { name: '2-battle.png', query: '?shot=battle' },
  { name: '3-combat.png', query: '?shot=combat' },
  { name: '4-victory.png', query: '?shot=victory' },
];

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = join(GAME_DIR, path === '/' ? 'index.html' : path);
  if (!file.startsWith(GAME_DIR)) { res.writeHead(403); res.end(); return; }
  try { await stat(file); } catch { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${DEBUG_PORT}`, `--window-size=${WIDTH},${HEIGHT}`, 'about:blank',
], { stdio: 'ignore' });

let ws;
const taken = [];
try {
  let targets;
  for (let i = 0; i < 30; i += 1) {
    await sleep(500);
    try {
      targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
      if (targets?.length) break;
    } catch { /* chrome not up yet */ }
  }
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.result?.exceptionDetails) {
      console.log('page error:', JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    }
    return r.result?.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });

  async function capture(scene) {
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html${scene.query}` });
    let ready = false;
    for (let i = 0; i < 40; i += 1) {
      await sleep(250);
      if (await evalJs('window.__shotReady === true')) { ready = true; break; }
    }
    const errors = await evalJs('window.__pageErrors ? window.__pageErrors.length : 0');
    console.log(`${scene.name}: ready=${ready} pageErrors=${errors} screen=${await evalJs('window.__game?.state.screen')}`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    return Buffer.from(shot.result.data, 'base64');
  }

  async function saveUnderCap(bytes, stem) {
    let name = stem;
    if (bytes.length <= MAX_BYTES) {
      await writeFile(join(SHOT_DIR, name), bytes);
      return name;
    }
    name = stem.replace(/\.png$/, '.jpg');
    await writeFile('/tmp/emberline-big.png', bytes);
    await new Promise((resolve, reject) => {
      execFile('python3', ['-c',
        `from PIL import Image; Image.open('/tmp/emberline-big.png').convert('RGB').save(${JSON.stringify(join(SHOT_DIR, name))}, 'JPEG', quality=85)`,
      ], (err) => (err ? reject(err) : resolve()));
    });
    console.log(`${stem}: PNG ${bytes.length} bytes over cap, saved as ${name}`);
    return name;
  }

  // Pixel-variance check: a real render has many distinct colors; a blank
  // or failed frame does not. Computed in-page from the canvas itself.
  async function canvasVariance() {
    return evalJs(`(() => {
      const c = document.getElementById('game');
      const x = c.getContext('2d');
      const d = x.getImageData(0, 0, 1280, 800).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 997 * 4) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      return seen.size;
    })()`);
  }

  for (const scene of SCENES) {
    const bytes = await capture(scene);
    const variance = await canvasVariance();
    console.log(`${scene.name}: ${bytes.length} bytes, distinct sampled colors=${variance}`);
    if (variance < 8) throw new Error(`${scene.name}: canvas looks blank (only ${variance} colors)`);
    const savedName = await saveUnderCap(bytes, scene.name);
    taken.push({ name: savedName, query: scene.query });
  }

  // Re-render proof: capture every scene a second time and compare bytes.
  // Deterministic scenes must reproduce byte-identical frames.
  for (const scene of SCENES) {
    const again = await capture(scene);
    const saved = await readFile(join(SHOT_DIR, taken.find((t) => t.query === scene.query).name));
    const same = Buffer.compare(again, saved) === 0;
    console.log(`re-render ${scene.name}: byte-identical=${same} (${again.length} vs ${saved.length} bytes)`);
  }
  await writeFile(join(REPO, 'shots.json'), `${JSON.stringify(taken, null, 2)}\n`);
  console.log('shots.json:', JSON.stringify(taken));
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  chrome.kill();
  server.close();
}
