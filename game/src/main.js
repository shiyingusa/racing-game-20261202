// Copper Canyon Rush — main loop: game states (menu, countdown, racing,
// paused, finished), the camera, dust/skid particles, and the debug hooks
// the screenshot script uses (?autodrive=1, ?skip=1, window.__race).

import { CARS, GRID_OFFSETS, TOTAL_LAPS, VIEW_W, VIEW_H, COUNTDOWN_SECONDS } from './config.js';
import { buildTrack, pointAtDistance } from './track.js';
import { createInput } from './input.js';
import { createCar, updateCarPhysics, updateRaceProgress, separateCars, raceProgress } from './car.js';
import { createOpponents, aiDrive } from './opponents.js';
import { createAudio } from './audio.js';
import {
  paintTrackLayer,
  drawCar,
  drawHUD,
  drawMenu,
  drawFinish,
  drawPause,
  formatTime,
  kmh,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const AUTODRIVE = params.get('autodrive') === '1';
const SKIP_COUNTDOWN = params.get('skip') === '1';

const track = buildTrack();
const trackLayer = paintTrackLayer(track);
const input = createInput(canvas);
const audio = createAudio();

let state = 'menu'; // menu | countdown | racing | paused | finished
let cars = [];
let player = null;
let raceMs = 0;
let countdownLeft = COUNTDOWN_SECONDS;
let countdownText = '3';
let countdownTimer = 0;
let lastBeep = -1;
let flash = null;
let flashTimer = 0;
let particles = [];
let camera = { x: 0, y: 0, zoom: 1 };
let menuButton = null;
let finishButton = null;
let finishShownAt = 0;
let raceStartStamp = 0;

function setupRace() {
  cars = [];
  player = createCar(CARS[0], track, GRID_OFFSETS[0]);
  player.isPlayer = true;
  cars.push(player);
  const opponents = createOpponents(CARS.slice(1), track, GRID_OFFSETS.slice(1));
  for (const opp of opponents) cars.push(opp);
  raceMs = 0;
  countdownLeft = COUNTDOWN_SECONDS;
  countdownText = String(COUNTDOWN_SECONDS);
  countdownTimer = 0;
  lastBeep = -1;
  flash = null;
  flashTimer = 0;
  particles = [];
  // Camera opens wide on the start straight so the track reads at a glance.
  const start = pointAtDistance(track, 0);
  camera.x = start.x;
  camera.y = start.y;
  camera.zoom = 0.62;
}

function startCountdown() {
  setupRace();
  state = 'countdown';
  audio.unlock();
  raceStartStamp = performance.now();
}

function beginRacing() {
  state = 'racing';
  countdownText = 'GO!';
  audio.countdown(true);
  flash = 'GO!';
  flashTimer = 1.1;
}

function finishRace() {
  state = 'finished';
  finishShownAt = performance.now();
  audio.fanfare();
  audio.engine(0, false, false);
}

function restartRace() {
  startCountdown();
  if (SKIP_COUNTDOWN) beginRacing();
}

function spawnDust(car, n, color) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x: car.x + (Math.random() - 0.5) * 22,
      y: car.y + (Math.random() - 0.5) * 22,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
      life: 0.5 + Math.random() * 0.4,
      max: 0.9,
      size: 5 + Math.random() * 9,
      color,
    });
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  if (particles.length > 400) particles.splice(0, particles.length - 400);
}

function drivePlayer(dt) {
  if (AUTODRIVE) {
    // The test hook drives the player with the same AI brain as the field.
    return aiDrive(player, track, raceProgress(player, track), dt);
  }
  return { throttle: input.throttle(), brake: input.braking(), steer: input.steer() };
}

function update(dt) {
  if (state === 'countdown') {
    countdownTimer += dt;
    const shown = COUNTDOWN_SECONDS - Math.floor(countdownTimer);
    if (shown !== lastBeep && shown > 0) {
      lastBeep = shown;
      countdownText = String(shown);
      audio.countdown(false);
    }
    if (countdownTimer >= COUNTDOWN_SECONDS) {
      if (SKIP_COUNTDOWN && countdownTimer < COUNTDOWN_SECONDS + 0.05) {
        // Skip straight through on the test hook.
      }
      beginRacing();
    }
    // Ease the camera in while the lights count down.
    camera.zoom += (0.85 - camera.zoom) * Math.min(1, dt * 1.2);
    return;
  }
  if (state !== 'racing') return;

  raceMs += dt * 1000;
  const playerProgress = raceProgress(player, track);

  // Player.
  const drive = drivePlayer(dt);
  updateCarPhysics(player, drive, dt, track);
  const ev = updateRaceProgress(player, track, TOTAL_LAPS, raceMs);
  if (ev === 'lap') {
    if (player.lap > TOTAL_LAPS) {
      finishRace();
    } else {
      flash = player.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${player.lap}`;
      flashTimer = 1.6;
      audio.lapChime();
    }
  }
  if (player.offTrack && Math.abs(player.speed) > 60 && Math.random() < 0.5) {
    spawnDust(player, 1, 'rgba(217,176,106,0.55)');
  }
  if (player.skid > 0.5) spawnDust(player, 1, 'rgba(240,240,240,0.5)');

  // Opponents.
  for (const opp of cars) {
    if (opp.isPlayer || opp.finished) continue;
    const d = aiDrive(opp, track, playerProgress, dt);
    updateCarPhysics(opp, d, dt, track);
    const oev = updateRaceProgress(opp, track, TOTAL_LAPS, raceMs);
    if (oev === 'lap' && opp.lap > TOTAL_LAPS) {
      opp.finished = true;
      opp.finishTime = raceMs;
    }
    if (opp.offTrack && Math.abs(opp.speed) > 60 && Math.random() < 0.3) {
      spawnDust(opp, 1, 'rgba(217,176,106,0.5)');
    }
  }

  separateCars(cars);
  updateParticles(dt);

  // Camera chases the player, zooming out slightly with speed.
  const targetZoom = 0.92 - Math.min(0.22, Math.abs(player.speed) / 560 * 0.22);
  camera.zoom += (targetZoom - camera.zoom) * Math.min(1, dt * 2.5);
  const lookX = player.x + Math.cos(player.angle) * 70;
  const lookY = player.y + Math.sin(player.angle) * 70;
  camera.x += (lookX - camera.x) * Math.min(1, dt * 4);
  camera.y += (lookY - camera.y) * Math.min(1, dt * 4);

  if (flashTimer > 0) {
    flashTimer -= dt;
    if (flashTimer <= 0) flash = null;
  }
  audio.engine(Math.abs(player.speed) / 560, player.offTrack, true);
}

function draw() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (state === 'menu') {
    // A slow pan over the circuit behind the title.
    const t = performance.now() / 1000;
    const pan = pointAtDistance(track, (t * 60) % track.length);
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(0.42, 0.42);
    ctx.translate(-pan.x, -pan.y);
    ctx.drawImage(trackLayer.layer, trackLayer.bounds.x, trackLayer.bounds.y);
    ctx.restore();
    menuButton = drawMenu(ctx, input.mouse());
    return;
  }

  // World view. Paint grass first so the camera never shows void beyond
  // the track layer's edges.
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.fillStyle = '#6d9c42';
  ctx.fillRect(camera.x - VIEW_W, camera.y - VIEW_H, VIEW_W * 2, VIEW_H * 2);
  ctx.drawImage(trackLayer.layer, trackLayer.bounds.x, trackLayer.bounds.y);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.8;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - p.life / p.max), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Opponents first, player on top.
  for (const car of cars) if (!car.isPlayer) drawCar(ctx, car);
  drawCar(ctx, player);
  ctx.restore();

  const race = { player, cars, track, state, raceMs, countdownText, flash };
  drawHUD(ctx, race);
  if (state === 'paused') drawPause(ctx);
  if (state === 'finished') {
    finishButton = drawFinish(ctx, race, input.mouse());
  }
}

function handleInput() {
  const click = input.takeClick();
  if (input.wasPressed('mute')) audio.setMuted(!audio.isMuted());
  if (state === 'menu') {
    if (input.wasPressed('confirm') || (click && menuButton && click.x >= menuButton.x && click.x <= menuButton.x + menuButton.w && click.y >= menuButton.y && click.y <= menuButton.y + menuButton.h)) {
      audio.unlock();
      startCountdown();
    }
  } else if (state === 'racing') {
    if (input.wasPressed('pause')) state = 'paused';
    if (input.wasPressed('restart')) restartRace();
  } else if (state === 'paused') {
    if (input.wasPressed('pause')) state = 'racing';
    if (input.wasPressed('restart')) restartRace();
  } else if (state === 'finished') {
    if (input.wasPressed('restart') || input.wasPressed('confirm') || (click && finishButton && click.x >= finishButton.x && click.x <= finishButton.x + finishButton.w && click.y >= finishButton.y && click.y <= finishButton.y + finishButton.h)) {
      restartRace();
    }
  } else if (state === 'countdown') {
    if (input.wasPressed('restart')) restartRace();
  }
  input.consumePresses();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleInput();
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// Debug hooks for the maker's own screenshot / play-test script. They only
// move the game between states the player can reach by playing.
window.__race = {
  state: () => state,
  start: () => startCountdown(),
  race: () => beginRacing(),
  snapshot() {
    return {
      state,
      lap: player ? player.lap : 0,
      speedKmh: player ? kmh(player.speed) : 0,
      raceMs,
      x: player ? player.x : 0,
      y: player ? player.y : 0,
      position: player ? cars.slice().sort((a, b) => raceProgress(b, track) - raceProgress(a, track)).indexOf(player) + 1 : 0,
    };
  },
  // Jump the player to the start of a given lap (for screenshots).
  setLap(lap) {
    if (!player) return;
    player.lap = Math.max(1, Math.min(TOTAL_LAPS, lap));
    player.nextCheckpoint = 1;
    player.lapStart = raceMs;
    const start = pointAtDistance(track, 0);
    player.x = start.x;
    player.y = start.y;
    player.angle = start.angle;
    player.speed = 200;
    player.sample = 0;
  },
  // Show the finish screen with a plausible result (for screenshots).
  showFinish() {
    if (!player) return;
    if (state !== 'racing' && state !== 'countdown') startCountdown();
    state = 'racing';
    player.lap = TOTAL_LAPS;
    player.lapTimes = [84210, 83150, 82480];
    player.bestLapMs = 82480;
    player.lastLapMs = 82480;
    player.lapStart = 0;
    raceMs = 249840;
    player.finished = true;
    player.finishTime = 249840;
    const others = cars.filter((c) => !c.isPlayer);
    others[0].finished = true;
    others[0].finishTime = 251200;
    others[0].lapTimes = [85000, 84000, 82200];
    others[1].finished = false;
    others[1].lap = 3;
    others[2].finished = false;
    others[2].lap = 3;
    finishRace();
  },
};

setupRace();
state = 'menu';
if (params.get('auto') === '1') startCountdown();
if (SKIP_COUNTDOWN && state === 'countdown') beginRacing();
requestAnimationFrame(frame);
