// Copper Canyon Rush — track geometry: a smooth closed loop built from a
// Catmull-Rom spline, plus the helpers that answer "where am I on the track?"
// for physics, laps, AI driving and the minimap.

import { TRACK_CONTROL_POINTS, TRACK_WIDTH, CHECKPOINT_COUNT } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

// Sample the closed spline into a dense polyline with arc-length data.
export function buildTrack() {
  const pts = TRACK_CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  const STEPS_PER_SEGMENT = 24;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < STEPS_PER_SEGMENT; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / STEPS_PER_SEGMENT));
    }
  }
  // Cumulative arc length per sample, plus a per-sample tangent.
  const cum = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[samples.length];
  const tangents = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    return [dx / m, dy / m];
  });
  // Curvature estimate per sample: the angle between tangents 6 samples
  // either side, divided by the distance between those points, so the
  // value is 1/radius in world units and comparable anywhere on the loop.
  const curvature = samples.map((_, i) => {
    const t0 = tangents[(i - 6 + samples.length) % samples.length];
    const t1 = tangents[(i + 6) % samples.length];
    const a = samples[(i - 6 + samples.length) % samples.length];
    const b = samples[(i + 6) % samples.length];
    const cross = t0[0] * t1[1] - t0[1] * t1[0];
    const dot = Math.max(-1, Math.min(1, t0[0] * t1[0] + t0[1] * t1[1]));
    const angle = Math.abs(Math.atan2(cross, dot));
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return angle / span;
  });
  // Checkpoint gates evenly spaced along the lap; gate 0 is the start line.
  const checkpoints = [];
  for (let g = 0; g < CHECKPOINT_COUNT; g++) {
    checkpoints.push(Math.floor((g * samples.length) / CHECKPOINT_COUNT));
  }
  // World bounds, with a margin for the off-track scenery.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of samples) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const margin = 260;
  return {
    points: samples,
    tangents,
    curvature,
    cum,
    length,
    width: TRACK_WIDTH,
    checkpoints,
    bounds: { x: minX - margin, y: minY - margin, w: maxX - minX + margin * 2, h: maxY - minY + margin * 2 },
  };
}

// Find the sample nearest to (x, y). The caller passes a hint index so the
// search stays local and cheap; the track is searched in a window around it.
export function nearestSample(track, x, y, hint) {
  const n = track.points.length;
  let best = hint;
  let bestD = Infinity;
  const WINDOW = 60;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (((hint + k) % n) + n) % n;
    const p = track.points[i];
    const dx = p[0] - x;
    const dy = p[1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the hint was stale (teleport / reset), fall back to a full scan.
  if (bestD > 400 * 400) {
    for (let i = 0; i < n; i++) {
      const p = track.points[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Arc-length distance along the track between two sample indices, forward.
export function forwardDistance(track, fromIndex, toIndex) {
  const n = track.points.length;
  let d = 0;
  let i = fromIndex;
  let guard = 0;
  while (i !== toIndex && guard++ <= n) {
    d += track.cum[i + 1] - track.cum[i];
    i = (i + 1) % n;
  }
  return d;
}

// Position + heading at an arc-length distance s along the loop.
export function pointAtDistance(track, s) {
  const total = track.length;
  let d = ((s % total) + total) % total;
  const n = track.points.length;
  // Binary search the cumulative table.
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const segLen = track.cum[i + 1] - track.cum[i];
  const t = segLen > 0 ? (d - track.cum[i]) / segLen : 0;
  const a = track.points[i];
  const b = track.points[(i + 1) % n];
  const x = a[0] + (b[0] - a[0]) * t;
  const y = a[1] + (b[1] - a[1]) * t;
  const tan = track.tangents[i];
  return { x, y, angle: Math.atan2(tan[1], tan[0]), index: i };
}

// True when (x, y) is on the asphalt (within half the track width).
export function isOnTrack(track, x, y, hint) {
  const near = nearestSample(track, x, y, hint);
  return { on: near.dist <= track.width / 2, sample: near.index, dist: near.dist };
}

// Signed lateral offset from the centreline at the nearest sample.
export function lateralOffset(track, x, y, sampleIndex) {
  const p = track.points[sampleIndex];
  const t = track.tangents[sampleIndex];
  const dx = x - p[0];
  const dy = y - p[1];
  // Normal is (-ty, tx); positive offset is to the left of travel.
  return -t[1] * dx + t[0] * dy;
}
