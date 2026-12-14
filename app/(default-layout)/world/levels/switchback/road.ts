// The way down. From the framed view the road below is only a line of lamps;
// to be driven it has to be a real thing that joins up. So: a loop bridge
// springs from the far end of the lay-by (past the shelter, out of the
// picture), turns twice on its piers as it comes down the cliff, and runs off
// along the bench under the trees and straight on into the road down to the town.
// Mountain roads really do this where there is no room for a hairpin.
//
// Everything here is only drawn for somebody walking or driving about, so the
// framed view of the bend is what it always was.
import type { BufferGeometry } from 'three';
import { Builder } from '../../engine/builder';
import { type RGB, clamp, lerp, rad } from '../../engine/math';
import { Solid } from '../../engine/solid';
import { EMBER } from './props';
import { DESCENT, ROAD_HEAD, at, azOf, heightAt, nOf, polar, roadLift, tOf } from './terrain';

export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** The world's ground and walls, with one thing added. The engine's chase
 *  camera looks for ground up to thirty metres overhead so as not to sink into
 *  a hillside; under a bridge deck or a tunnel's lintel that would lift it on
 *  top of them. So while something is being driven, nothing far above its
 *  wheels counts as ground. */
export class Ground extends Solid {
  ceiling = Infinity;
  private build: (() => void) | null = null;
  private rough: ((x: number, z: number) => number) | null = null;

  /** None of this is needed until somebody steps into the scene, and working
   *  it out takes a moment: it is put off until then (the level calls ensure()
   *  when somebody steps in). `build` fills this in, and makes whatever else is
   *  only there to be walked about in. Anybody who asks where the ground is
   *  before that (the page's own view does, to stand a figure where it looks
   *  from) is told by `rough`, the lie of the land as a rule: being asked is
   *  not a reason to build a town. */
  defer(build: () => void, rough: (x: number, z: number) => number) {
    this.build = build;
    this.rough = rough;
  }

  ensure() {
    const build = this.build;
    if (!build) return;
    this.build = null;
    build();
  }

  floor(x: number, z: number, maxY = Infinity): number {
    if (this.build) return this.rough ? this.rough(x, z) : -Infinity;
    return super.floor(x, z, Math.min(maxY, this.ceiling));
  }

  push(p: { x: number; z: number }, y: number, r: number, heights?: number[]): boolean {
    if (this.build) return false;
    return super.push(p, y, r, heights);
  }
}

/** Notes which stretches of which builders are things to stand on or walk
 *  into, so that one mesh can hold a house's walls (solid) and the snow on its
 *  roof (not) and still be drawn in one go. */
export class Hull {
  private marks = new Map<Builder, [number, number, boolean, boolean][]>();

  /** Whatever `make` adds to `b` is solid. */
  add<T>(b: Builder, make: () => T, floor = true, wall = true): T {
    const from = b.triangles;
    const out = make();
    const list = this.marks.get(b) ?? [];
    list.push([from, b.triangles, floor, wall]);
    this.marks.set(b, list);
    return out;
  }

  /** Once a builder has been made into a mesh (in world space): hand its solid parts over. */
  commit(solid: Solid, b: Builder, geometry: BufferGeometry) {
    const p = geometry.attributes.position.array as ArrayLike<number>;
    for (const [from, to, floor, wall] of this.marks.get(b) ?? []) {
      for (let i = from * 9; i < to * 9; i += 9) solid.triangle(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5], p[i + 6], p[i + 7], p[i + 8], floor, wall);
    }
  }
}

/** the loop: its centre in road coordinates (t, n), the radius of its centre line, the width of the road */
export const LOOP_C: [number, number] = [36, 26];
export const LOOP_R = 11;
export const ROAD_W = 5.4;
/** where it leaves the lay-by: a gap in the rail centred on this bearing */
export const LOOP_GATE_AZ = 84;
/** the rail's posts are left out between these bearings */
export const LOOP_GAP: [number, number] = [75, 93];
/** Is this post of the guard rail one of those left out to let the bridge through? */
export const inGap = (x: number, z: number) => {
  const az = azOf(x, z);
  return az > LOOP_GAP[0] && az < LOOP_GAP[1] && Math.hypot(x, z) > 20;
};
/** how high the parapets stand */
const PARAPET = 0.8;
const SNOW: RGB = [1.02, 1.07, 1.18];
export const ROAD: RGB = [0.74, 0.78, 0.85];

export interface Loop {
  pts: P3[];
  /** for each point on the spiral, its angle round the loop in degrees (NaN on the span from the rim) */
  theta: number[];
  /** where the spiral lets go, heading straight out over the bench */
  exit: P3;
}

/** The centre line of the loop bridge, from just inside the rim to the bench.
 *  `startY` is the lay-by's surface where it begins, `endY` the road surface where it lands. */
export function loopPath(startY: number, endY: number): Loop {
  const [gx, gz] = polar(LOOP_GATE_AZ, 20.3);
  const et = tOf(gx, gz);
  const en = nOf(gx, gz);
  const [ct, cn] = LOOP_C;
  const R = LOOP_R;
  // The spiral runs anticlockwise seen from above (always turning toward the
  // valley). Find the point on it whose tangent points straight back at the gate.
  const miss = (th: number) => (ct + R * Math.sin(th) - et) * Math.sin(th) - (cn - R * Math.cos(th) - en) * Math.cos(th);
  let lo = 0;
  let hi = rad(70);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (miss(lo) * miss(mid) <= 0) hi = mid;
    else lo = mid;
  }
  const th0 = (lo + hi) / 2;
  const th1 = rad(90 + 720);
  const st = ct + R * Math.sin(th0);
  const sn = cn - R * Math.cos(th0);
  const span = Math.hypot(st - et, sn - en);
  const arc = (th1 - th0) * R;
  const ySpan = startY - span * 0.07;
  const pts: P3[] = [];
  const theta: number[] = [];
  const steps = Math.ceil(span / 2.2);
  for (let i = 0; i < steps; i++) {
    const k = i / steps;
    const [x, z] = at(lerp(et, st, k), lerp(en, sn, k));
    pts.push({ x, z, y: lerp(startY, ySpan, k) });
    theta.push(NaN);
  }
  const N = Math.ceil(((th1 - th0) * 180) / Math.PI / 6);
  for (let i = 0; i <= N; i++) {
    const th = lerp(th0, th1, i / N);
    const [x, z] = at(ct + R * Math.sin(th), cn - R * Math.cos(th));
    pts.push({ x, z, y: lerp(ySpan, endY, ((th - th0) * R) / arc) });
    theta.push((th * 180) / Math.PI);
  }
  return { pts, theta, exit: pts[pts.length - 1] };
}

/** The road along the bench from the foot of the loop, as (t, n). It ends where the road down to the
 *  town begins (ROAD_HEAD), heading the way that sets off: the two are one road. */
const BENCH: [number, number][] = [[47, 26], [46.8, 36], [45.6, 48], [44.6, 62], [44.5, 80], [44.5, 100], [45, 122], [45.5, 145], ROAD_HEAD[0]];

/** How far a spot is from the line of that road, metres. */
export function benchNear(x: number, z: number) {
  const t = tOf(x, z);
  const n = nOf(x, z);
  let best = Infinity;
  for (let i = 0; i < BENCH.length - 1; i++) {
    const [at0, an0] = BENCH[i];
    const [at1, an1] = BENCH[i + 1];
    const k = clamp(((t - at0) * (at1 - at0) + (n - an0) * (an1 - an0)) / ((at1 - at0) ** 2 + (an1 - an0) ** 2));
    best = Math.min(best, Math.hypot(t - lerp(at0, at1, k), n - lerp(an0, an1, k)));
  }
  return best;
}

/** Its centre line, lying a little above the ground. `ground` is the height of
 *  the land as drawn; `endY` says how high the old road is where they meet. */
export function benchPath(ground: (x: number, z: number) => number, startY: number, endY: (x: number, z: number) => number): P3[] {
  // round the corners off, then lay it on the ground
  let line = BENCH.map(([t, n]) => at(t, n));
  for (let pass = 0; pass < 2; pass++) {
    const next: [number, number][] = [line[0]];
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      next.push([lerp(a[0], b[0], 0.25), lerp(a[1], b[1], 0.25)], [lerp(a[0], b[0], 0.75), lerp(a[1], b[1], 0.75)]);
    }
    next.push(line[line.length - 1]);
    line = next;
  }
  const pts: P3[] = [];
  let s = 0;
  const lens: number[] = [0];
  for (let i = 1; i < line.length; i++) lens.push((s += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])));
  line.forEach(([x, z], i) => {
    const d = line[Math.min(i + 1, line.length - 1)];
    const p = line[Math.max(i - 1, 0)];
    const len = Math.hypot(d[0] - p[0], d[1] - p[1]) || 1;
    const sx = (-(d[1] - p[1]) / len) * 2.7;
    const sz = ((d[0] - p[0]) / len) * 2.7;
    let y = Math.max(ground(x, z), ground(x + sx, z + sz), ground(x - sx, z - sz)) + 0.4;
    // ease onto the heights it has to meet at either end
    y = lerp(startY, y, clamp(lens[i] / 16));
    y = lerp(endY(x, z) + 0.05, y, clamp((s - lens[i]) / 22));
    pts.push({ x, y, z });
  });
  // Carry the approach off the loop out across the first dip.
  for (let i = 1; i < pts.length - 1; i++) pts[i].y = Math.max(pts[i].y, pts[i - 1].y - (lens[i] - lens[i - 1]) * 0.116);
  return pts;
}

/** The old road down to the town as something to drive on: the same line the
 *  lamps follow, with its corners rounded, laid clear of the land as it is
 *  drawn, and carried on as the town's main street. */
export function descentPath(ground: (x: number, z: number) => number, streetEnd: number): P3[] {
  // It begins where the bench road ends, heading the way that was heading, and sweeps round onto
  // the old line where the first hairpin's straight began.
  // Include the first straight through town so that the bend onto
  // Main Street gets the same turning circle as the ones above it.
  const [street, corner] = DESCENT[DESCENT.length - 1];
  const start = corner + 36;
  const nodes = [...ROAD_HEAD, ...DESCENT.slice(2), [street, start]].map(([t, n]) => at(t, n));
  const line: [number, number][] = [];
  const CUT = 16;
  const straight = (a: [number, number], b: [number, number]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const parts = Math.max(1, Math.round(len / 9));
    for (let k = line.length ? 1 : 0; k <= parts; k++) line.push([lerp(a[0], b[0], k / parts), lerp(a[1], b[1], k / parts)]);
  };
  let from = nodes[0];
  for (let i = 1; i < nodes.length - 1; i++) {
    const [p, c, q] = [nodes[i - 1], nodes[i], nodes[i + 1]];
    const lin = Math.hypot(c[0] - p[0], c[1] - p[1]);
    const lout = Math.hypot(q[0] - c[0], q[1] - c[1]);
    const cut = Math.min(CUT, lin * 0.45, lout * 0.45);
    const a: [number, number] = [c[0] - ((c[0] - p[0]) / lin) * cut, c[1] - ((c[1] - p[1]) / lin) * cut];
    const b: [number, number] = [c[0] + ((q[0] - c[0]) / lout) * cut, c[1] + ((q[1] - c[1]) / lout) * cut];
    straight(from, a);
    // A quadratic here pinched down to less than a lane's width at
    // the apex. Set out a circular bend tangent to both straights.
    // Even at the sharpest the centre line has a radius of 6.53 m.
    const tx = (c[0] - p[0]) / lin, tz = (c[1] - p[1]) / lin;
    const ux = (q[0] - c[0]) / lout, uz = (q[1] - c[1]) / lout;
    const turn = Math.atan2(tx * uz - tz * ux, tx * ux + tz * uz);
    const count = Math.max(7, Math.ceil(Math.abs(turn) / rad(12)));
    const r = cut / Math.tan(turn / 2);
    for (let k = 1; k < count; k++) {
      const d = turn * k / count;
      const along = r * Math.sin(d), over = r * (1 - Math.cos(d));
      line.push([a[0] + tx * along - tz * over, a[1] + tz * along + tx * over]);
    }
    line.push(b);
    from = b;
  }
  straight(from, nodes[nodes.length - 1]);
  const pts: P3[] = line.map(([x, z], i) => {
    const d = line[Math.min(i + 1, line.length - 1)];
    const p = line[Math.max(i - 1, 0)];
    const len = Math.hypot(d[0] - p[0], d[1] - p[1]) || 1;
    const sx = (-(d[1] - p[1]) / len) * 3.8;
    const sz = ((d[0] - p[0]) / len) * 3.8;
    // (its head lies low, level with the bench road: see roadLift)
    const lift = roadLift(Math.hypot(x - nodes[0][0], z - nodes[0][1]));
    return { x, z, y: Math.max(heightAt(x, z) + lift, ground(x, z) + 0.3, ground(x + sx, z + sz) + 0.3, ground(x - sx, z - sz) + 0.3) };
  });
  // fill the sharpest dips: nothing lies far below the line between its neighbours
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < pts.length - 1; i++) pts[i].y = Math.max(pts[i].y, (pts[i - 1].y + pts[i + 1].y) / 2 - 0.6);
  // A road is graded. Where it goes over a rise it is built up on either side, so that the top of
  // the rise is a curve and not a corner: at a corner a truck going at any speed leaves the ground,
  // and lands hard on the far side of it. (Only ever built up: the land cannot be cut into.)
  const CREST = 30;                                       // the tightest a crest may curve, as a radius in metres
  const STEEP = 0.155;                                    // grade through the cut below the bath
  const gap = (i: number) => Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z) || 1;
  for (let pass = 0; pass < 6; pass++) {
    // (the foot of anything steeper is built out, so that it comes down over a longer run)
    for (let i = 2; i < pts.length - 1; i++) pts[i + 1].y = Math.max(pts[i + 1].y, pts[i].y - gap(i) * STEEP);
    for (let i = pts.length - 2; i > 2; i--) pts[i].y = Math.max(pts[i].y, pts[i + 1].y - gap(i) * STEEP);
    for (let i = 3; i < pts.length - 1; i++) {
      const [d1, d2] = [gap(i - 1), gap(i)];
      pts[i + 1].y = Math.max(pts[i + 1].y, pts[i].y + d2 * ((pts[i].y - pts[i - 1].y) / d1 - (d1 + d2) / (2 * CREST)));
    }
    for (let i = pts.length - 2; i > 3; i--) {
      const [d1, d2] = [gap(i - 1), gap(i)];
      pts[i - 1].y = Math.max(pts[i - 1].y, pts[i].y - d1 * ((pts[i + 1].y - pts[i].y) / d2 + (d1 + d2) / (2 * CREST)));
    }
  }
  // and it is laid in shorter lengths than it was surveyed in, each a little way round the curve
  // from the last, so that no one joint is much of a bend, up and down or side to side
  for (let i = pts.length - 2; i >= 2; i--) {
    if (gap(i) < 6) continue;
    const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[Math.min(i + 2, pts.length - 1)]];
    const mid = (a: number, b: number, c: number, d: number) => (-a + 9 * b + 9 * c - d) / 16;
    const x = mid(p0.x, p1.x, p2.x, p3.x);
    const z = mid(p0.z, p1.z, p2.z, p3.z);
    const len = gap(i);
    const sx = (-(p2.z - p1.z) / len) * 3.8;
    const sz = ((p2.x - p1.x) / len) * 3.8;
    const y = Math.max(mid(p0.y, p1.y, p2.y, p3.y), ground(x, z) + 0.3, ground(x + sx, z + sz) + 0.3, ground(x - sx, z - sz) + 0.3);
    pts.splice(i + 1, 0, { x, y, z });
  }
  // (the foot of a slope is a curve too: a hollow sharper than this is filled)
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 3; i < pts.length - 1; i++) {
      const [d1, d2] = [gap(i - 1), gap(i)];
      const chord = pts[i - 1].y + ((pts[i + 1].y - pts[i - 1].y) * d1) / (d1 + d2);
      pts[i].y = Math.max(pts[i].y, chord - (d1 * d2) / (2 * 35));
    }
  }
  // The midpoint samples above can pick up a little corner of the
  // hillside. Carry it out into a grade too, without moving the joints.
  for (let i = 2; i < pts.length - 2; i++) pts[i + 1].y = Math.max(pts[i + 1].y, pts[i].y - gap(i) * STEEP);
  for (let i = pts.length - 2; i > 2; i--) pts[i].y = Math.max(pts[i].y, pts[i + 1].y - gap(i) * STEEP);
  // and straight on down the town's main street, lying on the ground
  const end = pts[pts.length - 1];
  for (let n = start + 9; n < streetEnd + 9; n += 9) {
    const [x, z] = at(street, Math.min(n, streetEnd));
    pts.push({ x, z, y: lerp(end.y, ground(x, z) + 0.14, clamp((n - start) / 40)) });
  }
  return pts;
}

/** Where on a centre line a point is nearest to: which piece, how far along it, and the height there. */
export function nearest(pts: P3[], x: number, z: number): { i: number; k: number; y: number; d: number } {
  let best = { i: 0, k: 0, y: pts[0].y, d: Infinity };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const k = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
    const d = Math.hypot(x - a.x - dx * k, z - a.z - dz * k);
    if (d < best.d) best = { i, k, y: lerp(a.y, b.y, k), d };
  }
  return best;
}

/** Across the road at point i: a unit vector pointing to the right of the way it runs. */
export function across(pts: P3[], i: number): [number, number] {
  const a = pts[Math.max(i - 1, 0)];
  const b = pts[Math.min(i + 1, pts.length - 1)];
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return [-(b.z - a.z) / len, (b.x - a.x) / len];
}

type V = [number, number, number];

/** A face seen from the side `toward` points to, whichever way round its corners were given (a
 *  triangle, if the last two are the same place). */
function facing(b: Builder, p: V, q: V, r: V, s: V, toward: V, uv: [number, number, number, number], cp: RGB, cq: RGB = cp, cr: RGB = cq, cs: RGB = cp) {
  const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const [vx, vy, vz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
  const out = (uy * vz - uz * vy) * toward[0] + (uz * vx - ux * vz) * toward[1] + (ux * vy - uy * vx) * toward[2];
  if (out >= 0) b.quad(p, q, r, s, uv, cp, cq, cr, cs);
  else b.quad(s, r, q, p, uv, cs, cr, cq, cp);
}
const UP: V = [0, 1, 0];

/** The road surface: a ribbon along a centre line. (The line is in the world's own space, and so
 *  is the ribbon, whatever the builder was last used for.) */
export function ribbon(b: Builder, pts: P3[], width: number, color: RGB, lift = 0) {
  b.reset();
  const h = width / 2;
  let v = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const [ax, az] = across(pts, i);
    const [bx, bz] = across(pts, i + 1);
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    // (a tile to seven metres both ways: a wide road takes two across)
    b.quad([p.x - ax * h, p.y + lift, p.z - az * h], [p.x + ax * h, p.y + lift, p.z + az * h], [q.x + bx * h, q.y + lift, q.z + bz * h], [q.x - bx * h, q.y + lift, q.z - bz * h], [0, v, Math.max(1, Math.round(width / 7)), v + len / 7], color);
    v += len / 7;
  }
}

/** Banks of ploughed snow sloping away from both edges of a road down to the
 *  land, so that it sits on the ground instead of floating over it (and can be
 *  driven on and off anywhere).
 *
 *  A road that is kept open by a plough has what the plough throws aside lying
 *  along both edges of it: a ridge a foot or two high, a pace out from the
 *  edge, dirtier on the side the grit lands. `ridge` says how much of one
 *  there is at a point on the line, 0..1 (none at all unless it is given:
 *  there the bank is the plain slope it always was). It is still snow, and
 *  low enough to drive over.
 *
 *  Where the road stands high over the land the bank reaches further out, so
 *  that it is a slope to walk or drive down and never a cliff under the edge.
 *
 *  (The line is in the world's own space, and so are the banks, whatever the
 *  builder was last used for. They were once laid with whatever it had last
 *  been turned and moved by still on it: the bench road's and the airstrip's
 *  lay about the hillside as loose slabs, and both roads had bare edges.) */
export function banks(b: Builder, pts: P3[], width: number, color: RGB, ground: (x: number, z: number) => number, out = 3.8, ridge?: (p: P3, i: number) => number) {
  b.reset();
  const h = width / 2;
  /** how far out from the edge the bank comes down to the land, at a place */
  const reach = (p: P3, ax: number, az: number, s: number) => {
    let r = out;
    for (let k = 0; k < 3; k++) r = clamp((p.y - ground(p.x + ax * (h + r) * s, p.z + az * (h + r) * s)) * 1.55, out, out + 7);
    return r;
  };
  const foot = (p: P3, ax: number, az: number, s: number): [number, number, number] => {
    const o = h + reach(p, ax, az, s);
    const x = p.x + ax * o * s;
    const z = p.z + az * o * s;
    return [x, Math.min(p.y - 0.2, ground(x, z) - 0.2), z];
  };
  /** the top of the ridge: a pace out from the edge, and as far above the plain slope there as the ridge is high */
  const crest = (p: P3, i: number, ax: number, az: number, s: number): [number, number, number] => {
    const [fx, fy, fz] = foot(p, ax, az, s);
    const k = 1.05 / reach(p, ax, az, s);
    // (never the same height two lengths running, nor on both sides)
    const up = ridge ? ridge(p, i) * (0.48 + 0.22 * Math.sin(i * 1.9 + s * 1.3) * Math.cos(i * 0.7 - s)) : 0;
    const ex = p.x + ax * h * s;
    const ez = p.z + az * h * s;
    return [lerp(ex, fx, k), lerp(p.y, fy, k) + Math.max(0, up), lerp(ez, fz, k)];
  };
  const grit: RGB = [color[0] * 0.78, color[1] * 0.8, color[2] * 0.84];
  // (The snow on them is laid by the metre, as it is on the land beside them: so much of a tile across
  // the ridge, so much down the slope, and on along the road without a break. It was one tile to each
  // face whatever the face's size, and on a long one it was drawn out into streaks.)
  const US = 0.22;
  let v = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const [ax, az] = across(pts, i);
    const [bx, bz] = across(pts, i + 1);
    const v1 = v + Math.hypot(q.x - p.x, q.z - p.z) * US;
    for (const s of [-1, 1]) {
      const [e0, e1]: [number, number, number][] = [[p.x + ax * h * s, p.y, p.z + az * h * s], [q.x + bx * h * s, q.y, q.z + bz * h * s]];
      const [c0, c1] = [crest(p, i, ax, az, s), crest(q, i + 1, bx, bz, s)];
      const [f0, f1] = [foot(p, ax, az, s), foot(q, bx, bz, s)];
      const [ue, uf] = [1.05 * US, -Math.hypot(f0[0] - c0[0], f0[2] - c0[2]) * US];
      // (each face is wound to look up, whichever side of the road it is on)
      if (s < 0) {
        b.quad(c0, e0, e1, c1, [0, v, ue, v1], color, grit, grit, color);
        b.quad(f0, c0, c1, f1, [uf, v, 0, v1], color);
      } else {
        b.quad(e0, c0, c1, e1, [ue, v, 0, v1], grit, color, color, grit);
        b.quad(c0, f0, f1, c1, [0, v, uf, v1], color);
      }
    }
    v = v1;
  }
}

/** The two ends of a road that simply stops (an airstrip): a bank across each and round its corners,
 *  down to the land, like the banks along its sides and joined to them. */
export function bankEnds(b: Builder, pts: P3[], width: number, color: RGB, ground: (x: number, z: number) => number, out = 3.8) {
  b.reset();
  const h = width / 2;
  const low: RGB = [color[0] * 0.86, color[1] * 0.86, color[2] * 0.86];
  for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
    const [p, q] = [pts[i], pts[j]];
    const [ax, az] = across(pts, i);
    const len = Math.hypot(p.x - q.x, p.z - q.z) || 1;
    // (out past this end, the way the road was going)
    const [ox, oz] = [(p.x - q.x) / len, (p.z - q.z) / len];
    /** a place `side` across the road from its middle and `on` beyond its end, where the bank meets the land */
    const foot = (side: number, on: number): V => {
      let r = on > 0 ? out : 0;
      let w = Math.abs(side) > h ? out : 0;
      const at0 = (): [number, number] => [p.x + ax * (Math.abs(side) > h ? Math.sign(side) * (h + w) : side) + ox * r, p.z + az * (Math.abs(side) > h ? Math.sign(side) * (h + w) : side) + oz * r];
      for (let k = 0; k < 3; k++) {
        const far = clamp((p.y - ground(...at0())) * 1.55, out, out + 7);
        if (on > 0) r = far;
        if (Math.abs(side) > h) w = far;
      }
      const [x, z] = at0();
      return [x, Math.min(p.y - 0.2, ground(x, z) - 0.2), z];
    };
    const [eL, eR]: V[] = [[p.x - ax * h, p.y, p.z - az * h], [p.x + ax * h, p.y, p.z + az * h]];
    // across the end, and a fan round each corner to where the side's own bank comes down
    facing(b, eL, eR, foot(h, 1), foot(-h, 1), UP, [0, 0, width * 0.22, out * 0.22], color, color, low, low);
    for (const s of [-1, 1]) {
      const e = s < 0 ? eL : eR;
      const corner = foot(s * (h + 1), 1);
      facing(b, e, foot(s * h, 1), corner, corner, UP, [0, 0, 1, 1], color, low, low, low);
      facing(b, e, corner, foot(s * (h + 1), 0), foot(s * (h + 1), 0), UP, [0, 0, 1, 1], color, low, low, low);
    }
  }
}

/** Snow poles: thin stakes with a bright band, down alternate sides of a road,
 *  so that its edge can be found when everything is white. */
export function poles(b: Builder, pts: P3[], width: number, every: number, from = 0, to = pts.length - 1) {
  let gone = every * 0.5;
  let side = 1;
  for (let i = Math.max(from, 1); i <= to; i++) {
    gone += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (gone < every) continue;
    gone = 0;
    side = -side;
    const [ax, az] = across(pts, i);
    const x = pts[i].x + ax * (width / 2 + 0.5) * side;
    const z = pts[i].z + az * (width / 2 + 0.5) * side;
    b.reset().translate(x, pts[i].y - 0.5, z).box(0.07, 2.1, 0.07, [0.8, 0.82, 0.9]);
    b.reset().translate(x, pts[i].y + 1.3, z).box(0.09, 0.26, 0.09, EMBER);
  }
}

export interface Works {
  /** small lamps set in the parapet */
  lamps: P3[];
}

/** Everything about the loop that is not the road surface: parapets, the edge
 *  and underside of the slab, piers down to the ground and the beams between
 *  them. The parapets and piers are solid. */
export function loopWorks(conc: Builder, snow: Builder, hull: Hull, loop: Loop, ground: (x: number, z: number) => number): Works {
  const { pts, theta } = loop;
  const h = ROAD_W / 2;
  const cA: RGB = [0.62, 0.65, 0.74];
  const cB: RGB = [0.86, 0.89, 0.98];
  const T = 0.55;                    // how thick the slab is
  const K = PARAPET;
  type V = [number, number, number];
  const up = (v: V, d: number): V => [v[0], v[1] + d, v[2]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const [ax, az] = across(pts, i);
    const [bx, bz] = across(pts, i + 1);
    // underneath
    conc.reset().quad([p.x + ax * h, p.y - T, p.z + az * h], [p.x - ax * h, p.y - T, p.z - az * h], [q.x - bx * h, q.y - T, q.z - bz * h], [q.x + bx * h, q.y - T, q.z + bz * h], [0, 0, 1, 1], cA);
    for (const s of [-1, 1]) {
      const o = h + 0.32;
      const e1: V = [p.x + ax * h * s, p.y, p.z + az * h * s];
      const e2: V = [q.x + bx * h * s, q.y, q.z + bz * h * s];
      const o1: V = [p.x + ax * o * s, p.y, p.z + az * o * s];
      const o2: V = [q.x + bx * o * s, q.y, q.z + bz * o * s];
      // the parapet's inner face (the part that is solid), its top under snow, and its outer face down past the slab
      hull.add(conc, () => (s > 0 ? conc.quad(e2, e1, up(e1, K), up(e2, K), [0, 0, 1, 0.5], cA, cA, cB, cB) : conc.quad(e1, e2, up(e2, K), up(e1, K), [0, 0, 1, 0.5], cA, cA, cB, cB)));
      if (s > 0) snow.reset().quad(up(e1, K), up(o1, K), up(o2, K), up(e2, K), [0, 0, 0.3, 1], SNOW);
      else snow.reset().quad(up(o1, K), up(e1, K), up(e2, K), up(o2, K), [0, 0, 0.3, 1], SNOW);
      if (s > 0) conc.quad(up(o1, -T), up(o2, -T), up(o2, K), up(o1, K), [0, 0, 1, 0.8], cA, cA, cB, cB);
      else conc.quad(up(o2, -T), up(o1, -T), up(o1, K), up(o2, K), [0, 0, 1, 0.8], cA, cA, cB, cB);
    }
  }
  // piers: a pair every eighth of a turn, standing from the ground to the highest deck above them
  const lamps: P3[] = [];
  const pier = (x: number, z: number, top: number) => {
    const g = ground(x, z) - 1.2;
    if (top - g < 1) return;
    hull.add(conc, () => conc.reset().translate(x, g, z).box(0.8, top - g, 0.8, cA, cB, 0.25), false);
  };
  const o = h + 0.96;
  // Where a pier stands, out from the middle of the deck on side `s`. One that would come down in
  // the road along the bench (which leaves the foot of the loop and passes under its other turns)
  // is stood beyond the road's far edge instead, and the beam is carried out over the road to it.
  // The straight approach crosses both turns. Leave the entire
  // carriageway below it clear, including the inside parapet.
  const clear = (x: number, z: number) => {
    const radius = Math.hypot(tOf(x, z) - LOOP_C[0], nOf(x, z) - LOOP_C[1]);
    return Math.abs(radius - LOOP_R) > h + 0.91 && benchNear(x, z) > h + 1.1;
  };
  const stand = (i: number, s: number) => {
    const p = pts[i];
    const [ax, az] = across(pts, i);
    let d = o;
    while (d < o + 14 && !clear(p.x + ax * d * s, p.z + az * d * s)) d += 0.5;
    return d;
  };
  const beam = (i: number) => {
    const p = pts[i];
    const [ax, az] = across(pts, i);
    conc.reset().translate(p.x, p.y - T - 0.6, p.z).rotateY(Math.atan2(ax, az)).box(0.8, 0.6, ROAD_W + 2.78, cA, cB, 0.25);
    for (const s of [-1, 1]) {
      const d = stand(i, s);
      if (d > o) conc.reset().translate(p.x + (ax * s * (o + d)) / 2, p.y - T - 0.6, p.z + (az * s * (o + d)) / 2).rotateY(Math.atan2(ax, az)).box(0.8, 0.6, d - o + 0.8, cA, cB, 0.25);
    }
  };
  const seen = new Map<number, { i: number; y: number }>();
  for (let i = 0; i < pts.length; i++) {
    if (Number.isNaN(theta[i])) continue;
    const a = Math.round(theta[i] / 45);
    if (Math.abs(theta[i] - a * 45) > 3.1) continue;
    const slot = ((a % 8) + 8) % 8;
    beam(i);
    const top = seen.get(slot);
    if (!top || pts[i].y > top.y) seen.set(slot, { i, y: pts[i].y });
    // a small lamp in the outer parapet (the outside of the curve is on the right)
    if (a % 2 === 0) {
      const p = pts[i];
      const [ax, az] = across(pts, i);
      conc.reset().translate(p.x + ax * (h + 0.16), p.y + K, p.z + az * (h + 0.16)).box(0.22, 0.2, 0.22, [0.3, 0.32, 0.38]);
      lamps.push({ x: p.x + ax * (h - 0.05), y: p.y + K + 0.1, z: p.z + az * (h - 0.05) });
    }
  }
  seen.forEach(({ i, y }) => {
    const p = pts[i];
    const [ax, az] = across(pts, i);
    for (const s of [-1, 1]) {
      const d = stand(i, s);
      pier(p.x + ax * d * s, p.z + az * d * s, y - T);
    }
  });
  // and two pairs under the span from the rim
  const first = theta.findIndex((t) => !Number.isNaN(t));
  for (const k of [0.4, 0.8]) {
    const i = Math.round(first * k);
    const p = pts[i];
    const [ax, az] = across(pts, i);
    beam(i);
    for (const s of [-1, 1]) {
      const d = stand(i, s);
      pier(p.x + ax * d * s, p.z + az * d * s, p.y - T);
    }
    lamps.push({ x: p.x + ax * (h - 0.05), y: p.y + K + 0.1, z: p.z + az * (h - 0.05) });
  }
  return { lamps };
}

/** Where the loop meets the ground at its two ends, so that it reads as built into the hillside and
 *  not laid on it. At the top: an abutment under the first of the deck where it leaves the rim, and a
 *  pier at the head of each parapet. At the foot: a pier closing each parapet, a wing wall running on
 *  from it and sinking toward the bank beside the road, the space under the last of the deck walled
 *  up as it comes down to the ground, snow banked against those walls, and snow lying in over both
 *  edges of the road (`onward`, the road it runs on into) where the two meet. What is wall is solid. */
export function loopEnds(conc: Builder, snow: Builder, hull: Hull, loop: Loop, onward: P3[], ground: (x: number, z: number) => number) {
  const { pts } = loop;
  const h = ROAD_W / 2;
  const cA: RGB = [0.62, 0.65, 0.74];
  const cB: RGB = [0.86, 0.89, 0.98];
  const T = 0.55;
  const K = PARAPET;
  const bank: RGB = [0.8, 0.86, 1.0];
  const low: RGB = [0.68, 0.73, 0.86];
  /** (snow lying so thin that the road shows through it) */
  const thin: RGB = [0.47, 0.51, 0.65];
  const uv: [number, number, number, number] = [0, 0, 1, 0.5];
  /** a pier at the end of a parapet: square, a head taller than the parapet, snow on its cap */
  const pier = (x: number, y: number, z: number, yaw: number) => {
    hull.add(conc, () => conc.reset().translate(x, y - 0.9, z).rotateY(yaw).box(0.54, K + 1.2, 0.54, cA, cB, 0.3), false);
    conc.reset().translate(x, y + K + 0.3, z).rotateY(yaw).box(0.66, 0.08, 0.66, cB);
    snow.reset().translate(x, y + K + 0.38, z).rotateY(yaw).box(0.6, 0.09, 0.6, SNOW);
  };

  /* ---- the top: where it leaves the rim ---- */
  {
    const p = pts[0];
    const [ax, az] = across(pts, 0);
    const [dx, dz] = [az, -ax];                                 // the way it sets off
    const yaw = Math.atan2(ax, az);
    for (const s of [-1, 1]) pier(p.x + ax * (h + 0.16) * s, p.y, p.z + az * (h + 0.16) * s, yaw);
    // the abutment: a block of concrete under the first two paces of the deck, down into the face of the cliff
    let foot = Infinity;
    for (const s of [-1, 0, 1]) for (const on of [-0.3, 0.8, 1.9]) foot = Math.min(foot, ground(p.x + ax * (h + 0.3) * s + dx * on, p.z + az * (h + 0.3) * s + dz * on));
    const top = p.y - T + 0.02;
    hull.add(conc, () => conc.reset().translate(p.x + dx * 0.8, foot - 0.8, p.z + dz * 0.8).rotateY(yaw).box(2.2, top - foot + 0.8, ROAD_W + 0.64, cA, cB, 0.25), false);
  }

  /* ---- the foot: where it comes down onto the bench ---- */
  const n = pts.length - 1;
  const e = pts[n];
  const [ax, az] = across(pts, n);
  const [dx, dz] = [az, -ax];                                   // the way it runs on
  const yaw = Math.atan2(ax, az);
  for (const s of [-1, 1]) {
    const [cx, cz] = [e.x + ax * (h + 0.16) * s, e.z + az * (h + 0.16) * s];
    pier(cx, e.y, cz, yaw);
    // The wing wall: on from the pier beside the road, turned a little outward, its top coming down
    // from the height of the parapet to a hand above the road's edge, its foot well into the bank.
    const [sx, sz] = [cx + dx * 0.27, cz + dz * 0.27];
    const [wx, wz] = [cx + dx * 4.8 + ax * s * 0.75, cz + dz * 4.8 + az * s * 0.75];
    const len = Math.hypot(wx - sx, wz - sz);
    const [tx, tz] = [(wx - sx) / len, (wz - sz) / len];
    // (out from the road, square to the wall)
    const turn = (-tz * ax + tx * az) * s >= 0 ? 1 : -1;
    const [mx, mz] = [-tz * turn, tx * turn];
    const half = 0.17;
    const top0 = e.y + K;
    const top1 = Math.max(nearest(onward, wx, wz).y, ground(wx, wz)) + 0.14;
    const base = Math.min(e.y, ground(sx, sz), ground(wx, wz)) - 0.9;
    const at0 = (k: number, o: number, y: number): V => [(k ? wx : sx) + mx * o, y, (k ? wz : sz) + mz * o];
    hull.add(conc, () => {
      conc.reset();
      facing(conc, at0(0, -half, base), at0(1, -half, base), at0(1, -half, top1), at0(0, -half, top0), [-mx, 0, -mz], [0, 0, len / 2, 0.8], cA, cA, cB, cB);
      facing(conc, at0(0, half, base), at0(1, half, base), at0(1, half, top1), at0(0, half, top0), [mx, 0, mz], [0, 0, len / 2, 0.8], cA, cA, cB, cB);
      facing(conc, at0(1, -half, base), at0(1, half, base), at0(1, half, top1), at0(1, -half, top1), [tx, 0, tz], [0, 0, 0.2, 0.5], cA, cA, cB, cB);
      facing(conc, at0(0, -half, top0), at0(1, -half, top1), at0(1, half, top1), at0(0, half, top0), UP, [0, 0, len / 2, 0.2], cB);
    });
    snow.reset();
    facing(snow, at0(0, -half - 0.03, top0 + 0.07), at0(1, -half - 0.03, top1 + 0.07), at0(1, half + 0.03, top1 + 0.07), at0(0, half + 0.03, top0 + 0.07), UP, [0, 0, len / 2, 0.2], SNOW);

    // Under the last of the deck, as far back as there is no room to walk beneath it: a wall from the
    // slab down into the ground, flush with the parapet's outer face, and snow banked up against it.
    const o = h + 0.32;
    for (let i = n - 1; i >= 1; i--) {
      const [p, q] = [pts[i], pts[i + 1]];
      const [px, pz] = across(pts, i);
      const [qx, qz] = across(pts, i + 1);
      const o1: V = [p.x + px * o * s, p.y - T, p.z + pz * o * s];
      const o2: V = [q.x + qx * o * s, q.y - T, q.z + qz * o * s];
      const [g1, g2] = [ground(o1[0], o1[2]), ground(o2[0], o2[2])];
      if (o1[1] - g1 > 2.5) break;
      hull.add(conc, () => facing(conc.reset(), [o1[0], g1 - 0.6, o1[2]], [o2[0], g2 - 0.6, o2[2]], o2, o1, [px * s, 0, pz * s], [0, 0, 1, 0.8], cA, cA, cB, cB), false);
      const lean = (v: V, g: number, ux: number, uz: number): [V, V] => {
        const up = Math.min(v[1] - 0.04, g + 0.85);
        return [[v[0] + ux * s * 0.03, up, v[2] + uz * s * 0.03], [v[0] + ux * s * 1.9, Math.min(up, ground(v[0] + ux * s * 1.9, v[2] + uz * s * 1.9)) - 0.15, v[2] + uz * s * 1.9]];
      };
      const [a1, f1] = lean(o1, g1, px, pz);
      const [a2, f2] = lean(o2, g2, qx, qz);
      hull.add(snow, () => facing(snow.reset(), a1, a2, f2, f1, UP, uv, bank, bank, low, low), true, false);
    }

    // Snow lies in over the edge of the road where the two meet, in tongues of no two widths: back
    // along the last of the deck and on down the road, thinning as it goes.
    const edge: P3[] = [pts[n - 3], pts[n - 2], pts[n - 1], ...onward.slice(0, 7)];
    const acr = edge.map((_, i) => (i < 3 ? across(pts, n - 3 + i) : across(onward, i - 3)));
    snow.reset();
    for (let i = 0; i + 1 < edge.length; i++) {
      const lie = (j: number): [V, V] => {
        const w = (0.34 + 0.3 * Math.abs(Math.sin(j * 1.9 + s))) * (1 - j / (edge.length + 2));
        const [qx, qz] = acr[j];
        const y = edge[j].y + 0.03;
        return [[edge[j].x + qx * (h - 0.02) * s, y, edge[j].z + qz * (h - 0.02) * s], [edge[j].x + qx * (h - w) * s, y, edge[j].z + qz * (h - w) * s]];
      };
      const [oa, ia] = lie(i);
      const [ob, ib] = lie(i + 1);
      facing(snow, oa, ob, ib, ia, UP, uv, bank, bank, thin, thin);
    }
  }
}

