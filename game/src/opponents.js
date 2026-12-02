// Copper Canyon Rush — AI opponents: each one chases a point ahead of it on
// the centreline, brakes for corners, and rubber-bands gently so the field
// stays close for the whole race instead of spreading out.

import { pointAtDistance, nearestSample } from './track.js';
import { raceProgress } from './car.js';

const AI_LOOKAHEAD = 150;

export function createOpponents(defs, track, gridOffsets) {
  return defs.map((def, i) => {
    const car = {
      def,
      x: 0,
      y: 0,
      angle: 0,
      speed: 0,
      sample: 0,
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
      skid: 0,
      isPlayer: false,
      ai: {
        lane: (i % 2 === 0 ? -1 : 1) * (18 + i * 9),
        skill: 0.92 + i * 0.03, // top speed as a share of the player's
        aggression: 0.9 + i * 0.05,
      },
    };
    const start = pointAtDistance(track, gridOffsets[i]);
    const nx = -Math.sin(start.angle);
    const ny = Math.cos(start.angle);
    car.x = start.x + nx * car.ai.lane;
    car.y = start.y + ny * car.ai.lane;
    car.angle = start.angle;
    car.sample = start.index;
    return car;
  });
}

function angleDiff(a, b) {
  const TAU = Math.PI * 2;
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// One AI step: returns the drive input { throttle, brake, steer }.
// A car without an AI profile (the player, when autodriven by the test
// hook) drives the racing line with full skill.
export function aiDrive(car, track, playerProgress, dt) {
  const ai = car.ai ?? { lane: 0, skill: 1, aggression: 1 };
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const n = track.points.length;

  // Look ahead along the centreline, then shift sideways into this car's lane.
  const aheadIndex = (car.sample + Math.round(AI_LOOKAHEAD / (track.length / n))) % n;
  const target = track.points[aheadIndex];
  const tan = track.tangents[aheadIndex];
  const tx = target[0] - tan[1] * ai.lane;
  const ty = target[1] + tan[0] * ai.lane;

  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner ahead? The tightest bend within braking distance sets the
  // target speed: v = sqrt(lateral grip * radius), so hairpins demand
  // real braking while sweepers stay flat out.
  let maxCurve = 0;
  for (let k = 0; k < 16; k++) {
    const c = track.curvature[(car.sample + k * 2) % n];
    if (c > maxCurve) maxCurve = c;
  }
  const cornerSpeed = Math.max(170, Math.min(560, Math.sqrt(1000 / Math.max(maxCurve, 0.0004))));
  let targetSpeed = cornerSpeed * ai.skill;

  // Rubber-band: a car far behind the player gets a little extra pace, a
  // car far ahead eases off, so the field stays close.
  const gap = playerProgress - raceProgress(car, track);
  if (gap > 500) targetSpeed += 60;
  else if (gap > 200) targetSpeed += 30;
  else if (gap < -500) targetSpeed -= 55;
  else if (gap < -200) targetSpeed -= 25;
  targetSpeed = Math.max(140, Math.min(560, targetSpeed));

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 40 ? 1 : 0;
  return { throttle, brake, steer };
}
