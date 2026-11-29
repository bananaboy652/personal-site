// THE OVERLOOK: THE WAYS ABOUT IT
// Where feet (and a truck) have gone often enough, the grass has given up and
// there is beaten earth: a road down the valley from the foot of the stair to
// the pier, a way along the foot of the cliff to the rope, and a few yards of
// path at the head of the stair. Each is a ribbon laid on the land, textured
// as the land is and coloured into it at its edges, so that it is the ground
// worn, not something put down on it.
import type { Builder, V3 } from '../../engine/builder';
import { type RGB, TAU, hex, mixRGB, noise2, smooth } from '../../engine/math';
import { biome, heightAt } from './terrain';

/** A line through some points, rounded off, as points about `step` metres apart. */
export function rounded(line: [number, number][], step = 1.1): [number, number][] {
  const out: [number, number][] = [];
  const at = (i: number) => line[Math.max(0, Math.min(line.length - 1, i))];
  for (let i = 0; i < line.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n;
      // (a spline through the points: it turns at each of them without a corner)
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

export interface Way {
  /** half the width of the worn part, metres (it wanders a little either side of this) */
  half: number;
  /** the land as it is drawn, at a spot */
  ground(x: number, z: number): number;
  /** where the camp's fire is (the land is coloured by it) */
  fire: [number, number];
  /** metres over which it comes out of the grass at its start, and goes back into it at its end */
  fadeIn?: number;
  fadeOut?: number;
  /** Metres beyond the worn part over which it thins into the colour of the land: 0.8 if not given.
   *  (Where the land's own triangles are large, down on the beaches, its colour as it is drawn is not
   *  quite its colour as it is worked out, and a wide margin shows as a band. A narrow way there wants
   *  a narrow one.) */
  margin?: number;
  /** how bare it is trodden, from 0 (not at all) to 1 (a road: the default) */
  wear?: number;
  /** it comes and goes: whole stretches of it have grown over */
  patchy?: boolean;
  seed?: number;
}

const DIRT = hex('#7a6753');
/** the texture's own scale on the land (terrain.ts), and how much brighter than its colour the land is drawn */
const US = 0.22;
const LIT = 1.22;

/** Lay a way along a line: bare in the middle, thinning to the colour of the land at its edges. */
export function layWay(b: Builder, line: [number, number][], o: Way) {
  const pts = rounded(line);
  let total = 0;
  const far = pts.map((p, i) => (i ? (total += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])) : 0));
  const land = (x: number, z: number): RGB => {
    const r = Math.hypot(x, z);
    const d = Math.max(0.4, r * 0.04);
    const sx = (heightAt(x + d, z) - heightAt(x - d, z)) / (2 * d);
    const sz = (heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
    const c = biome(x, z, heightAt(x, z), 1 - 1 / Math.sqrt(1 + sx * sx + sz * sz), r, o.fire);
    return [c[0] * LIT, c[1] * LIT, c[2] * LIT];
  };
  let prev: { p: V3; c: RGB; uv: [number, number] }[] | null = null;
  pts.forEach(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)];
    const [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    // (to the right of the way it is going)
    const rx = -(bz - az) / l;
    const rz = (bx - ax) / l;
    const s = far[i];
    const there = smooth(0, o.fadeIn ?? 0.01, s) * (1 - smooth(total - (o.fadeOut ?? 0.01), total, s));
    const wide = o.half * (0.8 + 0.4 * noise2(s * 0.3, 1.7, 40 + (o.seed ?? 0)));
    // how worn it is here: never quite the same two paces running
    const kept = o.patchy ? smooth(0.36, 0.6, noise2(s * 0.13, 7.7, 70 + (o.seed ?? 0))) : 1;
    const worn = (0.72 + 0.28 * noise2(s * 0.55, 4.1, 50 + (o.seed ?? 0))) * there * (o.wear ?? 1) * kept;
    const margin = o.margin ?? 0.8;
    const row = [-(wide + margin), -wide * 0.6, 0, wide * 0.6, wide + margin].map((off, k) => {
      // (the edges wander independently of each other, so that it has no straight sides)
      const wob = k === 0 || k === 4 ? 0.3 * (noise2(s * 0.5, k * 3.3, 60 + (o.seed ?? 0)) - 0.5) : 0;
      const px = x + rx * (off + Math.sign(off) * wob);
      const pz = z + rz * (off + Math.sign(off) * wob);
      const grass = land(px, pz);
      const bare: RGB = [DIRT[0] * LIT * (k === 2 ? 1.06 : 0.96), DIRT[1] * LIT * (k === 2 ? 1.05 : 0.96), DIRT[2] * LIT * (k === 2 ? 1.02 : 0.96)];
      const c = k === 0 || k === 4 ? grass : mixRGB(grass, bare, worn * (k === 2 ? 0.95 : 0.8));
      return { p: [px, o.ground(px, pz) + 0.045, pz] as V3, c, uv: [px * US, pz * US] as [number, number] };
    });
    if (prev) {
      for (let k = 0; k < 4; k++) {
        const [a, b2, c2, d] = [prev[k], prev[k + 1], row[k + 1], row[k]];
        b.tri(a.p, b2.p, c2.p, a.uv, b2.uv, c2.uv, a.c, b2.c, c2.c);
        b.tri(a.p, c2.p, d.p, a.uv, c2.uv, d.uv, a.c, c2.c, d.c);
      }
    }
    prev = row;
  });
}

/** A round patch of trodden ground: bare in the middle, the colour of the land at its edge. */
export function layPatch(b: Builder, x: number, z: number, radius: number, o: Pick<Way, 'ground' | 'fire' | 'seed'>) {
  const N = 14;
  const rings = [0, radius * 0.45, radius * 0.8, radius * 1.25];
  const at = (ring: number, k: number) => {
    const a = (k / N) * Math.PI * 2 + ring * 0.2;
    const r = rings[ring] * (ring ? 0.9 + 0.2 * noise2(k * 1.3, ring * 2.1, 80 + (o.seed ?? 0)) : 1);
    const px = x + Math.sin(a) * r;
    const pz = z - Math.cos(a) * r;
    const d = Math.max(0.4, Math.hypot(px, pz) * 0.04);
    const sx = (heightAt(px + d, pz) - heightAt(px - d, pz)) / (2 * d);
    const sz = (heightAt(px, pz + d) - heightAt(px, pz - d)) / (2 * d);
    const land = biome(px, pz, heightAt(px, pz), 1 - 1 / Math.sqrt(1 + sx * sx + sz * sz), Math.hypot(px, pz), o.fire);
    const grass: RGB = [land[0] * LIT, land[1] * LIT, land[2] * LIT];
    const bare: RGB = [DIRT[0] * LIT * 1.02, DIRT[1] * LIT, DIRT[2] * LIT * 0.98];
    const c = ring === 3 ? grass : mixRGB(grass, bare, [0.95, 0.9, 0.62][ring]);
    return { p: [px, o.ground(px, pz) + 0.045, pz] as V3, c, uv: [px * US, pz * US] as [number, number] };
  };
  for (let ring = 0; ring < 3; ring++) {
    for (let k = 0; k < N; k++) {
      const [a, b2, c2, d] = [at(ring, k), at(ring, k + 1), at(ring + 1, k + 1), at(ring + 1, k)];
      if (ring) b.tri(a.p, c2.p, b2.p, a.uv, c2.uv, b2.uv, a.c, c2.c, b2.c);
      b.tri(a.p, d.p, c2.p, a.uv, d.uv, c2.uv, a.c, d.c, c2.c);
    }
  }
}

/** How far a point is from a line through some points (as it is laid: rounded off). */
export function offWay(line: [number, number][], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** A flat stone set in the ground at a spot: a cobble in a path, a stepping stone. Every corner of it
 *  lies on the ground where the ground is, and its rim slopes outward and down into it: so on any slope
 *  it neither stands off the land nor is half under it. `size` is about half its width; `rand` is the
 *  caller's own dice. */
export function setStone(b: Builder, x: number, z: number, size: number, ground: (x: number, z: number) => number, rand: () => number) {
  const sides = 5 + Math.floor(rand() * 3);
  const turn = rand() * TAU;
  const k = 0.78 + rand() * 0.3;
  const top: RGB = [0.86 * k, 0.84 * k, 0.86 * k];
  const edge: RGB = [0.6 * k, 0.58 * k, 0.6 * k];
  const rim: [number, number][] = [];
  for (let j = 0; j < sides; j++) {
    const a = turn + (j / sides) * TAU;
    const d = size * (0.86 + rand() * 0.28);
    rim.push([x + Math.cos(a) * d, z + Math.sin(a) * d]);
  }
  const on = (px: number, pz: number, lift: number): V3 => [px, ground(px, pz) + lift, pz];
  const uv = (px: number, pz: number): [number, number] => [px * 1.3, pz * 1.3];
  b.reset();
  rim.forEach(([px, pz], j) => {
    const [qx, qz] = rim[(j + 1) % sides];
    // (its top, a little higher in the middle than at the corners)
    b.tri(on(x, z, 0.085), on(qx, qz, 0.062), on(px, pz, 0.062), uv(x, z), uv(qx, qz), uv(px, pz), top, edge, edge);
    const out = (vx: number, vz: number): [number, number] => [x + (vx - x) * 1.14, z + (vz - z) * 1.14];
    const [p2x, p2z] = out(px, pz);
    const [q2x, q2z] = out(qx, qz);
    b.quad(on(p2x, p2z, -0.03), on(px, pz, 0.062), on(qx, qz, 0.062), on(q2x, q2z, -0.03), [px * 1.3, 0, qx * 1.3, 0.2], edge);
  });
}
