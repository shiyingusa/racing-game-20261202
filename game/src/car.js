// Copper Canyon Rush — car physics: one arcade model shared by the player
// and the AI, plus the per-car race state (lap, checkpoints, progress).

import { PHYSICS } from './config.js';
import { isOnTrack, nearestSample, lateralOffset, pointAtDistance } from './track.js';

export function createCar(def, track, gridSlot) {
  const start = pointAtDistance(track, gridSlot);
  // Stagger the grid across the road so cars do not start stacked.
  const lane = (gridSlot % 2 === 0 ? -1 : 1) * 26;
  const nx = -Math.sin(start.angle);
  const ny = Math.cos(start.angle);
  return {
    def,
    x: start.x + nx * lane,
    y: start.y + ny * lane,
    angle: start.angle,
    speed: 0,
    sample: start.index,
    offTrack: false,
    lateral: 0,
    lap: 1,
    nextCheckpoint: 1,
    progress: 0,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLapMs: null,
    bestLapMs: null,
    lapTimes: [],
    wrongWay: false,
    skid: 0, // 0..1, how hard the tyres are sliding (drives smoke + sound)
    isPlayer: false,
    ai: null,
  };
}

// Place a car back on the centreline at its last good sample, facing forward.
export function resetCarToTrack(car, track) {
  const p = pointAtDistance(track, track.cum[car.sample]);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle;
  car.speed = Math.min(car.speed, 120);
}

// One physics step. `drive` is { throttle, brake, steer } in -1..1.
export function updateCarPhysics(car, drive, dt, track) {
  const on = isOnTrack(track, car.x, car.y, car.sample);
  car.sample = on.sample;
  car.offTrack = !on.on;
  car.lateral = lateralOffset(track, car.x, car.y, car.sample);

  const topSpeed = car.offTrack ? PHYSICS.offTrackMaxSpeed : PHYSICS.maxSpeed;
  const accel = car.offTrack ? PHYSICS.offTrackAccel : PHYSICS.engineAccel;

  if (drive.throttle > 0) {
    car.speed += accel * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    if (car.speed > 5) {
      car.speed -= PHYSICS.brakeAccel * drive.brake * dt;
    } else {
      car.speed -= PHYSICS.reverseAccel * drive.brake * dt;
    }
  }
  // Drag grows with speed; rolling drag always applies.
  car.speed -= car.speed * PHYSICS.drag * dt * (Math.abs(car.speed) / PHYSICS.maxSpeed + 0.25);
  car.speed -= car.speed * PHYSICS.rollingDrag * dt;
  if (car.speed > topSpeed) car.speed = Math.max(topSpeed, car.speed - 600 * dt);
  if (car.speed < -PHYSICS.maxReverse) car.speed = -PHYSICS.maxReverse;
  if (Math.abs(car.speed) < 2 && drive.throttle === 0 && drive.brake === 0) car.speed = 0;

  // Steering bites harder at speed, but never spins the car at a standstill.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 220);
  const grip = PHYSICS.steerGrip + (1 - PHYSICS.steerGrip) * (1 - speedFactor);
  const steerAmount = drive.steer * PHYSICS.steerRate * speedFactor * grip;
  car.angle += steerAmount * dt * Math.sign(car.speed || 1);

  // Skid: hard steering while fast.
  const targetSkid = Math.abs(drive.steer) > 0.7 && Math.abs(car.speed) > 320 ? 1 : 0;
  car.skid += (targetSkid - car.skid) * Math.min(1, dt * 6);
  if (car.skid > 0.3) car.speed -= car.speed * 0.12 * car.skid * dt;

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
}

// Advance lap / checkpoint state after a physics step. Returns 'lap' when a
// lap was completed, 'checkpoint' when a gate was passed, or null.
export function updateRaceProgress(car, track, totalLaps, raceMs) {
  const n = track.points.length;
  const gateIndex = track.checkpoints[car.nextCheckpoint];
  // Distance forward from the car's sample to the next gate.
  let forward = gateIndex - car.sample;
  if (forward < 0) forward += n;
  const gateDist = (forward / n) * track.length;
  // The gate is crossed when it is close ahead of the car.
  if (gateDist < 60) {
    if (car.nextCheckpoint === 0) {
      // Crossing the start line completes a lap (only after every gate).
      const lapMs = raceMs - car.lapStart;
      car.lapTimes.push(lapMs);
      car.lastLapMs = lapMs;
      if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lap += 1;
      car.lapStart = raceMs;
      car.nextCheckpoint = 1;
      if (car.lap > totalLaps) {
        car.finished = true;
        car.finishTime = raceMs;
        car.lap = totalLaps;
      }
      return 'lap';
    }
    car.nextCheckpoint += 1;
    if (car.nextCheckpoint >= track.checkpoints.length) car.nextCheckpoint = 0;
    return 'checkpoint';
  }
  // Wrong way: the next gate is far ahead, so the car is travelling
  // backwards around the loop (normally a gate is never more than a
  // tenth of a lap ahead, plus a margin for off-track excursions).
  car.wrongWay = gateDist > track.length * 0.25;
  return null;
}

// Total race progress in track-length units (laps + distance along the lap),
// used for live positions and AI rubber-banding.
export function raceProgress(car, track) {
  const lapPart = (car.lap - 1) * track.length;
  const s = track.cum[car.sample];
  return lapPart + s;
}

// Simple circle push-apart so cars cannot drive through each other.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PHYSICS.carRadius * 2 + 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Scrub a little speed off both cars in a bump.
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }
}
