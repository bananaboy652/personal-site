// THE OVERLOOK: THE WAYS ABOUT IT
// Where feet (and a truck) have gone often enough, the grass has given up and
// there is beaten earth: a road down the valley from the foot of the stair to
// the pier, a way along the foot of the cliff to the rope, and a few yards of
// path at the head of the stair. Each is a ribbon laid on the land, textured
// as the land is and coloured into it at its edges (the colour the land is
// drawn with there, corner for corner: terrain.ts), so that it is the ground
// worn, not something put down on it. One may be laid over another, where two
// ways meet: the later then fades at its edges into the earlier, not into the
// land, and is drawn nearer than it (see `laid`), so that the two are one
// piece of worn ground and neither shows through the other.
import type { Material } from 'three';
import type { Builder, V3 } from '../../engine/builder';
import { type RGB, TAU, clamp, hex, mixRGB, noise2, smooth } from '../../engine/math';
import { landColour } from './terrain';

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
  /** metres beyond the worn part over which it thins into the colour of the land: 0.8 if not given */
  margin?: number;
  /** how bare it is trodden, from 0 (not at all) to 1 (a road: the default) */
  wear?: number;
  /** The upper trail is packed with light crushed stone. */
  gravel?: boolean;
  /** it comes and goes: whole stretches of it have grown over */
  patchy?: boolean;
  seed?: number;
  /** Made, not only worn: its bed is level across, this far either side of its middle. It lies at the
   *  height of the highest of the land under it, so on a side slope it is built up on the low side and
   *  dug in nowhere (the land is one sheet: nothing can be cut out of it), with a bank down to the land
   *  beyond each edge. */
  level?: number;
}

/** What is laid on the land is drawn a hair nearer than it lies: give its material to this. (Every corner
 *  in the picture is moved onto a coarse grid, the land's corners and the way's each to their own place
 *  on it; two sheets a hand's breadth apart, seen along the ground, then flicker through one another at
 *  any distance. The hair is measured in steps of that grid, so it is enough at every distance and at
 *  every angle.) `by` is how many such hairs: more for what lies on something that is itself laid. */
export function laid<T extends Material>(mat: T, by = 1.5): T {
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -by;
  mat.polygonOffsetUnits = -2 * by;
  return mat;
}

/** Every sheet laid so far, as the colour it is drawn with at a spot (null where it does not reach).
 *  Whatever is laid later, over one of them, takes that for the colour of what is under it. */
const sheets: ((x: number, z: number) => RGB | null)[] = [];
/** Forget them: a level is about to be built. */
export function clearWays() {
  sheets.length = 0;
}
/** The colour of what a sheet laid now at a spot would be lying on: the last of the sheets already there, or the land. */
function beneath(x: number, z: number, fire: [number, number]): RGB {
  for (let i = sheets.length - 1; i >= 0; i--) {
    const c = sheets[i](x, z);
    if (c) return c;
  }
  return landColour(x, z, fire);
}

const GRIT = hex('#9e9278');
const DIRT = hex('#7a6753');
/** the texture's own scale on the land (terrain.ts), and how much brighter than its colour the land is drawn */
const US = 0.22;
const LIT = 1.22;

/** Lay a way along a line: bare in the middle, thinning to the colour of the land at its edges.
 *  What comes back is how high its surface is at a spot along it, for whatever is to be set in it. */
export function layWay(b: Builder, line: [number, number][], o: Way): (x: number, z: number) => number {
  const soil = o.gravel ? GRIT : DIRT;
  const pts = rounded(line);
  let total = 0;
  const far = pts.map((p, i) => (i ? (total += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])) : 0));
  const land = (x: number, z: number): RGB => beneath(x, z, o.fire);
  const L = o.level ?? 0;
  const seed = o.seed ?? 0;
  /** how high its middle is at each of those points */
  const tops: number[] = [];
  /** across it at each of those points: how far to the right each of its columns is, and the colour there */
  const across: { off: number[]; c: RGB[] }[] = [];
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
    const wide = o.half * (0.8 + 0.4 * noise2(s * 0.3, 1.7, 40 + seed));
    // how worn it is here: never quite the same two paces running
    const kept = o.patchy ? smooth(0.36, 0.6, noise2(s * 0.13, 7.7, 70 + seed)) : 1;
    const worn = (0.72 + 0.28 * noise2(s * 0.55, 4.1, 50 + seed)) * there * (o.wear ?? 1) * kept;
    const margin = o.margin ?? 0.8;
    // Across it: an edge, the worn part (its two sides and its middle), an edge. A made way has the rim
    // of its bed either side of the worn part as well, and its edges are the feet of its banks: the more
    // it has been built up on a side, the further out that bank comes down.
    const high = L ? Math.max(o.ground(x - rx * L, z - rz * L), o.ground(x, z), o.ground(x + rx * L, z + rz * L)) : 0;
    const bank = (side: number) => Math.min(1.5, Math.max(0.3, (high - o.ground(x + rx * side * L, z + rz * side * L)) * 1.15));
    const cols: [number, 'edge' | 'side' | 'mid' | 'rim'][] = L
      ? [[-(L + bank(-1)), 'edge'], [-L, 'rim'], [-wide * 0.6, 'side'], [0, 'mid'], [wide * 0.6, 'side'], [L, 'rim'], [L + bank(1), 'edge']]
      : [[-(wide + margin), 'edge'], [-wide * 0.6, 'side'], [0, 'mid'], [wide * 0.6, 'side'], [wide + margin, 'edge']];
    tops.push((L ? high : o.ground(x, z)) + 0.045);
    const row = cols.map(([off, kind], k) => {
      // (the edges wander independently of each other, so that it has no straight sides)
      const wob = kind === 'edge' && !L ? 0.3 * (noise2(s * 0.5, k * 3.3, 60 + seed) - 0.5) : 0;
      const px = x + rx * (off + Math.sign(off) * wob);
      const pz = z + rz * (off + Math.sign(off) * wob);
      const grass = land(px, pz);
      const bare: RGB = [soil[0] * LIT * (kind === 'mid' ? 1.06 : 0.96), soil[1] * LIT * (kind === 'mid' ? 1.05 : 0.96), soil[2] * LIT * (kind === 'mid' ? 1.02 : 0.96)];
      const c = kind === 'edge' ? grass : mixRGB(grass, bare, worn * (kind === 'mid' ? 0.95 : kind === 'side' ? 0.8 : 0.5));
      // (the foot of a bank is a little under the land, so that it goes into it and not up to it)
      const py = !L ? o.ground(px, pz) + 0.045 : kind === 'edge' ? o.ground(px, pz) - 0.06 : high + 0.045;
      return { p: [px, py, pz] as V3, c, uv: [px * US, pz * US] as [number, number], off: off + Math.sign(off) * wob };
    });
    across.push({ off: row.map((q) => q.off), c: row.map((q) => q.c) });
    if (prev) {
      for (let k = 0; k < row.length - 1; k++) {
        const [a, b2, c2, d] = [prev[k], prev[k + 1], row[k + 1], row[k]];
        b.tri(a.p, b2.p, c2.p, a.uv, b2.uv, c2.uv, a.c, b2.c, c2.c);
        b.tri(a.p, c2.p, d.p, a.uv, c2.uv, d.uv, a.c, c2.c, d.c);
      }
    }
    prev = row;
  });
  // A cobble samples the same stretch of shore at each of its
  // corners. Rule out whole groups of distant paces by their bounds.
  const sections: { i: number; end: number; x0: number; x1: number; z0: number; z1: number }[] = [];
  for (let i = 0; i < pts.length - 1; i += 12) {
    const end = Math.min(i + 12, pts.length - 1);
    const group = pts.slice(i, end + 1);
    const xs = group.map(p => p[0]), zs = group.map(p => p[1]);
    sections.push({ i, end, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
  }
  /** Nearest stretch, distance along it as a fraction and offset to the right. */
  const nearest = (x: number, z: number): [number, number, number] => {
    let best = Infinity, at = 0, along = 0, side = 0;
    for (const b of sections) {
      const ex = x - clamp(x, b.x0, b.x1), ez = z - clamp(z, b.z0, b.z1);
      if (ex * ex + ez * ez >= best) continue;
      for (let i = b.i; i < b.end; i++) {
        const [ax, az] = pts[i];
        const dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / l2);
        const ox = x - ax - dx * t, oz = z - az - dz * t;
        const d = ox * ox + oz * oz;
        if (d >= best) continue;
        best = d;
        at = i;
        along = t;
        side = (oz * dx - ox * dz) / Math.sqrt(l2);
      }
    }
    return [at, along, side];
  };
  // (its own colour at a spot, for whatever is laid over it later)
  const reach = Math.max(...across.map((r) => Math.max(-r.off[0], r.off[r.off.length - 1])));
  const box = [Math.min(...pts.map((q) => q[0])) - reach, Math.max(...pts.map((q) => q[0])) + reach, Math.min(...pts.map((q) => q[1])) - reach, Math.max(...pts.map((q) => q[1])) + reach];
  const colourAt = (row: { off: number[]; c: RGB[] }, q: number): RGB | null => {
    if (q < row.off[0] || q > row.off[row.off.length - 1]) return null;
    let k = 1;
    while (k < row.off.length - 1 && row.off[k] < q) k++;
    return mixRGB(row.c[k - 1], row.c[k], (q - row.off[k - 1]) / (row.off[k] - row.off[k - 1] || 1));
  };
  sheets.push((x, z) => {
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return null;
    const [i, t, q] = nearest(x, z);
    const [c0, c1] = [colourAt(across[i], q), colourAt(across[i + 1], q)];
    return c0 && c1 ? mixRGB(c0, c1, t) : null;
  });
  return (x: number, z: number) => {
    const [i, t] = nearest(x, z);
    return tops[i] + (tops[i + 1] - tops[i]) * t;
  };
}

/** A patch of trodden ground: bare in the middle, thinning outward, and the colour of what it lies on
 *  at its edge, which is ragged: no two spokes of it reach the same distance. */
export function layPatch(b: Builder, x: number, z: number, radius: number, o: Pick<Way, 'ground' | 'fire' | 'seed'>) {
  const N = 18;
  const rings = [0, radius * 0.38, radius * 0.68, radius * 0.98, radius * 1.34];
  const wear = [0.95, 0.9, 0.66, 0.3, 0];
  const seed = o.seed ?? 0;
  // (the further out, the more each spoke goes its own way; but no ring of it crosses the one inside it)
  const reach = (ring: number, k: number) => rings[ring] * (1 + (0.06 + 0.06 * ring) * (2 * noise2(k * 1.3, ring * 2.1, 80 + seed) - 1));
  const corners = rings.map((_, ring) =>
    Array.from({ length: N }, (_, k) => {
      const a = (k / N) * TAU;
      let r = 0;
      for (let j = 1; j <= ring; j++) r = Math.max(r + radius * 0.12, reach(j, k));
      const px = x + Math.sin(a) * r;
      const pz = z - Math.cos(a) * r;
      const under = beneath(px, pz, o.fire);
      const bare: RGB = [DIRT[0] * LIT * 0.9, DIRT[1] * LIT * 0.87, DIRT[2] * LIT * 0.84];
      // (nor is it worn quite evenly)
      const c = ring === 4 ? under : mixRGB(under, bare, wear[ring] * (ring > 1 ? 0.75 + 0.5 * noise2(k * 0.9, ring * 1.7, 90 + seed) : 1));
      return { p: [px, o.ground(px, pz) + 0.045, pz] as V3, c, uv: [px * US, pz * US] as [number, number], r };
    }),
  );
  for (let ring = 0; ring < 4; ring++) {
    for (let k = 0; k < N; k++) {
      const [a, b2, c2, d] = [corners[ring][k], corners[ring][(k + 1) % N], corners[ring + 1][(k + 1) % N], corners[ring + 1][k]];
      // (wound to face up, as a way's are: it was wound the other way, lit as the underside of something, and lay there nearly black)
      if (ring) b.tri(a.p, b2.p, c2.p, a.uv, b2.uv, c2.uv, a.c, b2.c, c2.c);
      b.tri(a.p, c2.p, d.p, a.uv, c2.uv, d.uv, a.c, c2.c, d.c);
    }
  }
  // (its own colour at a spot, for whatever is laid over it later)
  sheets.push((px, pz) => {
    const far = Math.hypot(px - x, pz - z);
    if (far > rings[4] * 1.4) return null;
    let a = Math.atan2(px - x, -(pz - z));
    if (a < 0) a += TAU;
    const k = Math.floor((a / TAU) * N) % N;
    const f = (a / TAU) * N - Math.floor((a / TAU) * N);
    let [r0, c0] = [0, corners[0][0].c];
    for (let ring = 1; ring < 5; ring++) {
      const [p0, p1] = [corners[ring][k], corners[ring][(k + 1) % N]];
      const r1 = p0.r + (p1.r - p0.r) * f;
      const c1 = mixRGB(p0.c, p1.c, f);
      if (far <= r1) return mixRGB(c0, c1, (far - r0) / (r1 - r0 || 1));
      [r0, c0] = [r1, c1];
    }
    return null;
  });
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
