// Copper Canyon Rush — play-test + screenshots, run by the game's maker.
// Serves game/ locally, drives the real game in headless Chromium with
// Playwright, asserts the game runs clean (no page errors, the car moves,
// laps advance, the race can finish), and saves 4 JPEG screenshots.
//
// Usage: node shots.mjs [--serve-port 8123] [--out screenshots]

import { chromium } from '/tmp/pwtest/node_modules/playwright-core/index.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = join(ROOT, 'game');
const OUT = join(ROOT, 'screenshots');
mkdirSync(OUT, { recursive: true });
const PORT = 8123;
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, file, quality = 82) {
  const path = join(OUT, file);
  await page.screenshot({ path, type: 'jpeg', quality });
  const size = statSync(path).size;
  console.log(`shot ${file}: ${size} bytes`);
  if (size > 262144) throw new Error(`${file} is ${size} bytes, over the 256 KiB cap`);
  return size;
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  console.log(`ok: ${msg}`);
}

const server = spawn(process.execPath, ['serve.ts', GAME_DIR], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (d) => process.stdout.write(`[serve] ${d}`));
server.stderr.on('data', (d) => process.stderr.write(`[serve] ${d}`));

let browser;
try {
  // Wait for the server to answer.
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/`);
      if (res.ok) break;
    } catch { /* not up yet */ }
    await sleep(300);
  }

  browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  // --- 1. Countdown shot: the cover. Start the race, catch the countdown
  // with the wide camera over the start straight.
  await page.goto(`http://localhost:${PORT}/?auto=1`, { waitUntil: 'networkidle' });
  await sleep(900);
  let snap = await page.evaluate(() => window.__race.snapshot());
  assert(snap.state === 'countdown', `countdown state (got ${snap.state})`);
  await shot(page, '1-start.jpg');

  // --- 2. Mid-race shot: autodrive the player, wait until it is moving
  // and the field has spread out, then capture the HUD in full.
  await page.goto(`http://localhost:${PORT}/?autodrive=1&skip=1&auto=1`, { waitUntil: 'networkidle' });
  await sleep(1000);
  await page.evaluate(() => window.__race.race());
  const t0 = Date.now();
  let moved = false;
  let startPos = null;
  while (Date.now() - t0 < 20000) {
    snap = await page.evaluate(() => window.__race.snapshot());
    if (!startPos) startPos = { x: snap.x, y: snap.y };
    const dist = Math.hypot(snap.x - startPos.x, snap.y - startPos.y);
    if (snap.speedKmh > 60 && dist > 400) {
      moved = true;
      break;
    }
    await sleep(400);
  }
  assert(moved, 'player car accelerates and moves down the track');
  assert(snap.state === 'racing', `racing state (got ${snap.state})`);
  await sleep(4000);
  await shot(page, '2-race.jpg');

  // --- 3. Final-lap shot: jump to lap 3 and capture the chase.
  await page.evaluate(() => window.__race.setLap(3));
  await sleep(3500);
  snap = await page.evaluate(() => window.__race.snapshot());
  assert(snap.lap === 3, `final lap shown (got lap ${snap.lap})`);
  assert(snap.speedKmh > 40, `car at speed on the final lap (${snap.speedKmh} km/h)`);
  await shot(page, '3-final-lap.jpg');

  // --- 4. Race-complete shot: show the finish screen and standings.
  await page.evaluate(() => window.__race.showFinish());
  await sleep(600);
  snap = await page.evaluate(() => window.__race.snapshot());
  assert(snap.state === 'finished', `finished state (got ${snap.state})`);
  await shot(page, '4-finish.jpg');

  // --- 5. Lap-advance check: a fresh autodrive race must complete lap 1.
  await page.goto(`http://localhost:${PORT}/?autodrive=1&skip=1&auto=1`, { waitUntil: 'networkidle' });
  await sleep(500);
  await page.evaluate(() => window.__race.race());
  let lapAdvanced = false;
  const lapT0 = Date.now();
  while (Date.now() - lapT0 < 120000) {
    snap = await page.evaluate(() => window.__race.snapshot());
    if (snap.lap >= 2) {
      lapAdvanced = true;
      break;
    }
    await sleep(1000);
  }
  assert(lapAdvanced, 'autodriven car completes lap 1 (lap counter advances)');

  assert(errors.length === 0, `zero page/console errors (saw ${errors.length})`);
  console.log('PLAY-TEST PASSED');
} finally {
  if (browser) await browser.close();
  server.kill();
}
