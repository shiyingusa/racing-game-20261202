// Copper Canyon Rush — rendering: a pre-painted track layer, the cars,
// dust and skid smoke, and all of the HUD (lap, position, speed, timer,
// minimap, messages). The HUD is drawn on the canvas so it is part of
// every screenshot.

import { GAME_NAME, TRACK_NAME, TOTAL_LAPS, VIEW_W, VIEW_H, WORLD } from './config.js';

// Deterministic speckles for the grass, so the world looks the same always.
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function paintTrackLayer(track) {
  const { x, y, w, h } = track.bounds;
  const layer = document.createElement('canvas');
  layer.width = Math.ceil(w);
  layer.height = Math.ceil(h);
  const c = layer.getContext('2d');
  c.translate(-x, -y);

  // Grass with a checker of two greens and speckles.
  c.fillStyle = WORLD.grassLight;
  c.fillRect(x, y, w, h);
  const CELL = 130;
  for (let gx = Math.floor(x / CELL); gx < Math.ceil((x + w) / CELL); gx++) {
    for (let gy = Math.floor(y / CELL); gy < Math.ceil((y + h) / CELL); gy++) {
      if ((gx + gy) % 2 === 0) {
        c.fillStyle = WORLD.grassDark;
        c.fillRect(gx * CELL, gy * CELL, CELL, CELL);
      }
    }
  }
  for (let i = 0; i < 2600; i++) {
    const sx = x + hash(i, 7) * w;
    const sy = y + hash(i, 13) * h;
    c.fillStyle = hash(i, 21) > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    c.fillRect(sx, sy, 3, 3);
  }

  // Sandy run-off ring around the track and a few rock clusters.
  const path = new Path2D();
  track.points.forEach(([px, py], i) => (i === 0 ? path.moveTo(px, py) : path.lineTo(px, py)));
  path.closePath();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = WORLD.sand;
  c.lineWidth = track.width + 64;
  c.stroke(path);
  for (let i = 0; i < 26; i++) {
    const rx = x + 80 + hash(i, 31) * (w - 160);
    const ry = y + 80 + hash(i, 47) * (h - 160);
    // Keep rocks off the asphalt.
    let clear = true;
    for (let k = 0; k < track.points.length; k += 12) {
      const [px, py] = track.points[k];
      if (Math.hypot(px - rx, py - ry) < track.width / 2 + 90) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    c.fillStyle = WORLD.rock;
    c.beginPath();
    c.ellipse(rx, ry, 14 + hash(i, 53) * 22, 10 + hash(i, 59) * 14, hash(i, 61) * 3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.15)';
    c.beginPath();
    c.ellipse(rx - 4, ry - 4, 6, 4, 0, 0, Math.PI * 2);
    c.fill();
  }

  // Kerb: alternating red/white dashes along both edges of the asphalt.
  const n = track.points.length;
  const DASH = 26;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < n; i += 2) {
      const p = track.points[i];
      const t = track.tangents[i];
      const nx = -t[1] * side;
      const ny = t[0] * side;
      const q = track.points[(i + 1) % n];
      const cx = (p[0] + q[0]) / 2 + nx * (track.width / 2 + 2);
      const cy = (p[1] + q[1]) / 2 + ny * (track.width / 2 + 2);
      const seg = Math.hypot(q[0] - p[0], q[1] - p[1]);
      c.fillStyle = Math.floor(i / 2) % 2 === 0 ? WORLD.kerbRed : WORLD.kerbWhite;
      c.save();
      c.translate(cx, cy);
      c.rotate(Math.atan2(t[1], t[0]));
      c.fillRect(-seg / 2 - 1, -5, seg + 2, 10);
      c.restore();
    }
  }

  // Asphalt, white edge lines and a dashed yellow centre line.
  c.strokeStyle = WORLD.asphaltEdge;
  c.lineWidth = track.width;
  c.stroke(path);
  c.strokeStyle = WORLD.asphalt;
  c.lineWidth = track.width - 8;
  c.stroke(path);
  c.strokeStyle = WORLD.centreLine;
  c.lineWidth = 4;
  c.setLineDash([26, 30]);
  c.stroke(path);
  c.setLineDash([]);

  // Start/finish line: a checkered band across the road at sample 0.
  const s0 = track.points[0];
  const t0 = track.tangents[0];
  const nx = -t0[1];
  const ny = t0[0];
  const half = track.width / 2 - 4;
  const SQUARE = 11;
  for (let r = -half; r < half; r += SQUARE) {
    for (let col = 0; col < 2; col++) {
      const along = col * SQUARE - SQUARE;
      const cx = s0[0] + t0[0] * along + nx * (r + SQUARE / 2);
      const cy = s0[1] + t0[1] * along + ny * (r + SQUARE / 2);
      const dark = (Math.floor(r / SQUARE) + col) % 2 === 0;
      c.fillStyle = dark ? WORLD.startBlack : WORLD.startWhite;
      c.save();
      c.translate(cx, cy);
      c.rotate(Math.atan2(t0[1], t0[0]));
      c.fillRect(-SQUARE / 2, -SQUARE / 2, SQUARE, SQUARE);
      c.restore();
    }
  }
  return { layer, bounds: track.bounds };
}

// Draw one car: a top-down silhouette with a nose, cockpit, spoiler, number
// roundel and headlights, plus a soft shadow.
export function drawCar(ctx, car) {
  const d = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: nose, cabin, rear wing.
  ctx.fillStyle = d.body;
  roundRect(ctx, -19, -9, 38, 18, 7);
  ctx.fill();
  ctx.fillStyle = d.trim;
  roundRect(ctx, -6, -7, 12, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#1c2733';
  roundRect(ctx, -4, -6, 9, 12, 3);
  ctx.fill();
  ctx.fillStyle = d.body;
  ctx.fillRect(-21, -11, 5, 22); // rear wing
  ctx.fillStyle = d.trim;
  ctx.fillRect(-21, -11, 2, 22);
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(17, -7, 2, 3);
  ctx.fillRect(17, 4, 2, 3);
  // Number roundel on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(1, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#181818';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(d.number), 1, 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const t = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}

export function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.42);
}

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(12, 18, 26, ${alpha ?? 0.78})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// The in-race HUD: lap + position top-left, speed + times top-right,
// minimap bottom-right, messages centre screen.
export function drawHUD(ctx, race) {
  const { player, cars, track, state } = race;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap and position.
  panel(ctx, 16, 14, 250, 74, 0.8);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  const pos = racePosition(cars, track, player);
  ctx.fillText(`${ordinal(pos)}  of  ${cars.length}`, 30, 74);

  // Top-right: speed, race time, best lap.
  panel(ctx, VIEW_W - 266, 14, 250, 96, 0.8);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${kmh(player.speed)}`, VIEW_W - 96, 50);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('km/h', VIEW_W - 30, 50);
  ctx.fillStyle = '#cfe3ff';
  ctx.font = '16px sans-serif';
  ctx.fillText(`TIME  ${formatTime(race.raceMs)}`, VIEW_W - 30, 76);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '13px sans-serif';
  ctx.fillText(`BEST LAP  ${formatTime(player.bestLapMs)}`, VIEW_W - 30, 98);

  // Bottom-left: next-gate hint and wrong-way warning.
  if (player.wrongWay && state === 'racing') {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ WRONG WAY — TURN AROUND', VIEW_W / 2, VIEW_H - 120);
  }
  if (race.flash) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(race.flash, VIEW_W / 2, 150);
  }

  // Countdown / GO, centre screen.
  if (state === 'countdown') {
    ctx.fillStyle = 'rgba(12,18,26,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = race.countdownText === 'GO!' ? '#7CFC66' : '#ffd23f';
    ctx.font = 'bold 110px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(race.countdownText, VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Hold UP / W to accelerate — brake before the hairpin!', VIEW_W / 2, VIEW_H / 2 + 96);
  }

  // Minimap bottom-right: the loop with a dot per car.
  const mapW = 210;
  const mapH = 150;
  const mapX = VIEW_W - mapW - 16;
  const mapY = VIEW_H - mapH - 16;
  panel(ctx, mapX, mapY, mapW, mapH, 0.72);
  const scale = Math.min((mapW - 24) / track.bounds.w, (mapH - 24) / track.bounds.h);
  const ox = mapX + 12 + ((mapW - 24) - track.bounds.w * scale) / 2 - track.bounds.x * scale;
  const oy = mapY + 12 + ((mapH - 24) - track.bounds.h * scale) / 2 - track.bounds.y * scale;
  ctx.strokeStyle = '#f4f1e6';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.points.forEach(([px, py], i) => {
    const mx = ox + px * scale;
    const my = oy + py * scale;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3c4148';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.def.body;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = car.isPlayer ? 2 : 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function racePosition(cars, track, me) {
  const order = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return raceProgressOf(b, track) - raceProgressOf(a, track);
  });
  return order.indexOf(me) + 1;
}

function raceProgressOf(car, track) {
  return (car.lap - 1) * track.length + track.cum[car.sample];
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

// Title screen: name, track, controls, and a clickable Start button.
export function drawMenu(ctx, mouse) {
  ctx.fillStyle = '#0e1a24';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Canyon sunset bands.
  const bands = ['#2b1d3a', '#7a2d3f', '#c65a2e', '#e8a13c', '#f6d47c'];
  bands.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, 120 + i * 90, VIEW_W, 90);
  });
  ctx.fillStyle = 'rgba(14,26,36,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText(GAME_NAME, VIEW_W / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '28px sans-serif';
  ctx.fillText(`${TRACK_NAME}  •  ${TOTAL_LAPS} laps  •  4 cars on the grid`, VIEW_W / 2, 240);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#e8f0f8';
  ctx.fillText('Out-brake the field into the hairpin, mind the sand, and own the canyon.', VIEW_W / 2, 282);

  // Controls card.
  panel(ctx, VIEW_W / 2 - 300, 330, 600, 150, 0.85);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('HOW TO PLAY', VIEW_W / 2, 362);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#dfe9f2';
  ctx.fillText('↑ / W  accelerate      ↓ / S  brake & reverse', VIEW_W / 2, 398);
  ctx.fillText('← → / A D  steer      Space  brake', VIEW_W / 2, 428);
  ctx.fillText('R  restart race      P  pause      M  sound on/off', VIEW_W / 2, 458);

  // Start button (also Enter).
  const btn = { x: VIEW_W / 2 - 130, y: 520, w: 260, h: 64 };
  const hover = mouse.x >= btn.x && mouse.x <= btn.x + btn.w && mouse.y >= btn.y && mouse.y <= btn.y + btn.h;
  ctx.fillStyle = hover ? '#ffb400' : '#ffd23f';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#181818';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('START RACE', VIEW_W / 2, btn.y + 42);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '15px sans-serif';
  ctx.fillText('or press Enter — click the button or tap a key', VIEW_W / 2, 620);
  return btn;
}

// Race-complete screen: final time, laps, best lap and the full standings.
export function drawFinish(ctx, race, mouse) {
  const { player, cars, track } = race;
  ctx.fillStyle = 'rgba(10,16,24,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 90, 660, 560, 0.94);
  ctx.textAlign = 'center';
  const pos = racePosition(cars, track, player);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW_W / 2, 160);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`You finished ${ordinal(pos)} of ${cars.length}`, VIEW_W / 2, 208);
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#dfe9f2';
  ctx.fillText(`Total time  ${formatTime(player.finishTime)}`, VIEW_W / 2, 252);
  ctx.fillText(`Best lap  ${formatTime(player.bestLapMs)}`, VIEW_W / 2, 284);
  ctx.fillText(`Laps  ${TOTAL_LAPS}  •  Track  ${TRACK_NAME}`, VIEW_W / 2, 316);

  // Standings table.
  const order = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return raceProgressOf(b, track) - raceProgressOf(a, track);
  });
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('FINAL STANDINGS', VIEW_W / 2, 368);
  ctx.font = '19px sans-serif';
  order.forEach((car, i) => {
    const y = 402 + i * 32;
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${ordinal(i + 1)}`, VIEW_W / 2 - 260, y);
    ctx.fillText(`#${car.def.number}  ${car.def.name}`, VIEW_W / 2 - 180, y);
    ctx.textAlign = 'right';
    ctx.fillText(car.finished ? formatTime(car.finishTime) : `Lap ${car.lap}`, VIEW_W / 2 + 260, y);
  });

  const btn = { x: VIEW_W / 2 - 130, y: 560, w: 260, h: 56 };
  const hover = mouse.x >= btn.x && mouse.x <= btn.x + btn.w && mouse.y >= btn.y && mouse.y <= btn.y + btn.h;
  ctx.fillStyle = hover ? '#ffb400' : '#ffd23f';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#181818';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN  (R)', VIEW_W / 2, btn.y + 37);
  return btn;
}

// Pause overlay.
export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,16,24,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '20px sans-serif';
  ctx.fillText('Press P or Esc to resume  •  R to restart', VIEW_W / 2, VIEW_H / 2 + 34);
}
