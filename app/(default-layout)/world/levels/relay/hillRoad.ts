// Down to the halt. Four single-track passing places, gravel rutted
// between the wheels, and a cattle grid at the limit of the tarmac.
import { Builder, type V3 } from '../../engine/builder';
import type { AudioEngine } from '../../engine/audio';
import { play } from '../../engine/foley';
import { type RGB, clamp, noise2, rad, scaleRGB } from '../../engine/math';
import { ledge } from '../../engine/strata';
import type { Vehicle } from '../../engine/vehicle';
import { GRID, LAYBY, PASSING, ROAD, ROAD_HALF as W, type RoadPoint, gridMetres, gridSide, turnout } from './land';
import type { GroundAt } from './stays';
import { type Builders, DARK, GALV, STEEL, panel, strut } from './station';
import { SIGN } from './textures';

const root: RGB = [0.27, 0.258, 0.209];
const sand: RGB = [0.567, 0.544, 0.499];
const tar: RGB = [0.727, 0.778, 0.868];
const peg: RGB = [0.532, 0.46, 0.42];
const tip: RGB = [0.816, 0.721, 0.63];

export function vergeAt(p: RoadPoint, u: number, dy = 0, s = 0): V3 {
  return [p.x + p.dz * u + p.dx * s, p.y + 0.02 + dy, p.z - p.dx * u + p.dz * s];
}

const lay = (b: Builder, p: RoadPoint, x: number, h: number, z = 0) =>
  b.reset().translate(...vergeAt(p, x, h, z)).rotateY(Math.atan2(p.dx, p.dz));

interface Point { at: V3; col: RGB; u: number }

function row(p: RoadPoint, rough: boolean, ground: GroundAt): Point[] {
  const reach = turnout(p.s);
  const t = noise2(p.s * 0.059, 0.7, 918);
  const drift = (t - 0.5) * 0.312;
  const line: Point[] = [];
  const point = (u: number, y: number, col: RGB) => line.push({ at: vergeAt(p, u, y), col, u });
  const bank = (side: number) => {
    const edge = side * (W + (side < 0 ? reach : 0));
    const span = 1.37 + t * 0.92;
    const [x, , z] = vergeAt(p, edge + side * span);
    const low = Math.min(-0.74, ground(x, z) - p.y - 0.38);
    const grass = scaleRGB([0.427, 0.44, 0.312], 0.74 + 0.36 * noise2(x / 7, z / 7, 915));
    point(edge + side * span, low, root);
    point(edge + side * (0.51 + t * 0.27), -0.113, grass);
    point(edge + side * (0.21 + t * 0.06), -0.031, sand);
  };
  bank(-1);
  if (reach > 0) point(-W - reach, -0.037 * reach, root);
  const base = rough ? [0.745, 0.723, 0.695] as RGB : tar;
  const wear = (s: number) => scaleRGB(base, (rough ? 0.53 : 0.75) + (0.28 * noise2(p.s / 17, s, 67)));
  point(-W, 0, scaleRGB(base, 0.75));
  point(-0.79 + drift, -0.014, wear(4));
  point(0.038 + drift, Math.abs(p.s - GRID.s) < 4 ? 0 : 0.024, scaleRGB(base, rough ? 1.05 : 0.94));
  point(0.79 + drift, -0.014, wear(8));
  point(W, 0, scaleRGB(base, 0.75));
  const across = line.length;
  bank(1);
  return [...line.slice(0, across), ...line.slice(across).reverse()];
}

function lane(b: Builders, road: Builder, verge: Builder, ground: GroundAt) {
  let left = row(ROAD[0], true, ground);
  for (let i = 1; i < ROAD.length; i++) {
    const p = ROAD[i - 1], q = ROAD[i];
    if (p === GRID) left = row(p, false, ground);
    const b1 = row(q, p.s < GRID.s, ground);
    const lane = p.s >= GRID.s ? road : b.gravel;
    const u = p.s * 0.43, v = q.s * 0.43;
    const quad = (g: Builder, j: number, k: number) => {
      const l = left[j], r = left[j + 1], n = b1[k], m = b1[k + 1];
      g.reset().quad(l.at, n.at, m.at, r.at, [u, l.u * 0.48, v, m.u * 0.48], l.col, n.col, m.col, r.col);
    };
    for (let j = 0; j < 2; j++) quad(verge, j, j);
    const j = left.length - 8, k = b1.length - 8;
    // A tapered shoulder, wide enough to pull off the running track.
    quad(verge, 2, 2);
    if (j === 4 && k === 4) quad(b.gravel, 3, 3);
    else if (k === 4) b.gravel.reset().tri(left[3].at, b1[3].at, b1[4].at,
      [u, -1], [v, b1[3].u * 0.48], [v, -1], root, root, sand);
    else if (j === 4) b.gravel.reset().tri(left[3].at, b1[3].at, left[4].at,
      [u, left[3].u * 0.48], [v, -1], [u, -1], root, root, sand);
    for (let n = 0; n < 4; n++) quad(lane, j + n, k + n);
    for (let n = 4; n < 7; n++) quad(verge, j + n, k + n);
    left = b1;
  }
}

function plates(b: Builders, ground: GroundAt) {
  for (const centre of PASSING) {
    const p = ROAD.find(o => o.s >= centre)!;
    const x = -W - turnout(p.s) - 0.58;
    const [ax, , az] = vergeAt(p, x);
    const h = Math.min(-0.44, ground(ax, az) - p.y);
    lay(b.paint, p, x, h - 0.18).prism(0.042, 0.033, 1.92 - h, 6, { color: DARK, colorTop: GALV });
    lay(b.paint, p, x, 1.341).box(0.855, 0.43, 0.094, STEEL);
    for (const dir of [-1, 1]) {
      const board = lay(b.sign, p, x, 1.356, dir * 0.051);
      if (dir < 0) board.rotateY(Math.PI);
      panel(board, 0.826, 0.406, SIGN.passing, [1.53, 1.53, 1.54]);
    }
  }
  // More frequent on the three loops. On approach the headlamps
  // catch the short red panel. Coming back, the pale one.
  let next = 61;
  for (let i = 1; i < ROAD.length - 2; i++) {
    const p = ROAD[i], q = ROAD[i + 1];
    if (p.s < next || p.s > ROAD[ROAD.length - 1].s - 11) continue;
    if (Math.abs(p.s - LAYBY.s) < 18 || Math.abs(p.s - GRID.s) < 7) continue;
    const change = p.dz * q.dx - p.dx * q.dz;
    const outside = Math.abs(change) > 0.064 ? -Math.sign(change) : Math.sign(p.dz * p.x - p.dx * p.z);
    next = p.s + (Math.abs(change) > 0.092 ? 6.5 : 22.6);
    if (outside < 0 && turnout(p.s) > 0) continue;
    const at = outside * (W + 0.587);
    const post = lay(b.wood, p, at, -0.65);
    post.box(0.108, 1.44, 0.108, [0.91, 0.9, 0.84], [1.26, 1.25, 1.146], 1);
    lay(b.paint, p, at, 0.448).box(0.119, 0.312, 0.119, DARK);
    for (const dir of [-1, 1]) lay(b.paint, p, at, 0.55, dir * 0.061)
      .box(0.091, 0.138, 0.008, dir < 0 ? [2.32, 0.395, 0.215] : [1.87, 1.91, 1.8]);
  }
}

const BARS = 16, WIDTH = 2.72, pitch = WIDTH / BARS;
function grid(b: Builders, ground: GroundAt) {
  const i = ROAD.indexOf(GRID), a = ROAD[i - 1], c = ROAD[i + 1];
  const slope = Math.atan((a.y - c.y) / (c.s - a.s));
  const here = (g: Builder, x: number, y: number, z: number) =>
    lay(g, GRID, 0, 0).rotateX(slope).translate(x, y, z);
  // The void and the bearing bars follow the grade of the road.
  here(b.paint, 0, 0.011, 0).box(W * 2, 0.024, WIDTH, [0.092, 0.105, 0.112]);
  for (let n = 0; n < BARS; n++) {
    const z = (n + 0.5) * pitch - WIDTH / 2;
    here(b.paint, 0, 0.033, z).box(W * 2, 0.036, 0.085, DARK, GALV, 1);
  }
  for (const dir of [-1, 1]) {
    here(b.paint, 0, 0.023, dir * (WIDTH / 2 + 0.045)).box(W * 2, 0.033, 0.11, STEEL, GALV, 1);
    here(b.conc, dir * (W + 0.117), -0.61, 0).box(0.235, 0.728, 3.12, STEEL, GALV);
    // Stock fence. Follow the moor away from the wing walls and
    // carry the wire right down to the drop.
    let last: V3 | null = null;
    // On the downhill side the road doubles back 26 metres away.
    // The wires end at the lip of the outcrop above it.
    const end = dir > 0 ? 5 : 11;
    for (let j = 0; j <= end; j++) {
      const x = W + 0.32 + j * 2.68, z = Math.min(0, 2 - j) * dir * 0.24;
      const [px, , pz] = vergeAt(GRID, x * dir, 0, z);
      const py = j ? ground(px, pz) : GRID.y;
      const w = j ? 0.094 : 0.186;
      b.wood.reset().translate(px, py - 0.35, pz).box(w, 1.715, w, peg, tip, 1);
      if (last) for (const up of [0.33, 0.66, 1.12])
        strut(b.paint.reset(), [last[0], last[1] + up, last[2]], [px, py + up, pz], 0.016, GALV);
      last = [px, py, pz];
    }
    for (let i = -3; i <= 3; i++) {
      const x = (2.42 + end * 2.68) * dir + dir * (1.21 - 0.46 * Math.sin(i));
      const [px, , pz] = vergeAt(GRID, x, 0, i * 3 + Math.min(0, 2 - end) * dir * 0.24);
      const h = ground(px, pz) + 2.24 + Math.sin(i * 2.36) * 0.72;
      ledge(b.rock, null, { at: [px, h, pz], yaw: Math.atan2(GRID.dz, -GRID.dx),
        w: 2.48, d: 1.52, h: 5.64, lean: 0.038, color: [0.64, 0.68, 0.69] }, i + 333 + dir * 7);
    }
  }
  // Swung back clear of both wheel paths. Brace up to the latch.
  const gate = (x: number, y: number, z: number) =>
    lay(b.wood, GRID, -W - 0.33, 0.135).rotateY(-0.116).translate(x, y, z);
  for (let i = 0; i < 5; i++) gate(0, i * 0.236, 2.405).box(0.047, 0.076, 4.54, peg, tip, 0.6);
  for (const d of [0.154, 2.44, 4.66]) gate(0, -0.017, d).box(0.092, 1.084, 0.118, peg, tip);
  strut(gate(0, 0, 0), [-0.049, 0.034, 0.18], [-0.049, 0.986, 4.61], 0.049, tip, 0.076);
  for (const h of [0.207, 1.095]) lay(b.paint, GRID, -W - 0.346, h, 0.119).box(0.141, 0.088, 0.25, DARK);
  const sign = W + 1.38;
  lay(b.wood, GRID, sign, -0.81, 0.03).box(0.124, 2.04, 0.124, peg, tip);
  lay(b.paint, GRID, sign, 0.635, 0.147).box(0.941, 0.751, 0.074, STEEL);
  panel(lay(b.sign, GRID, sign, 0.647, 0.188), 0.913, 0.729, SIGN.private);
}

export function hillRoad(b: Builders, road: Builder, verge: Builder, ground: GroundAt) {
  lane(b, road, verge, ground);
  plates(b, ground);
  grid(b, ground);
}

// Let the two axles cross the individual bars at their actual speed.
// Several can pass under a tyre in one frame. Space those out on the
// audio clock instead of playing the lot in the very same sample.
export class Grid {
  private prior = [NaN, NaN];

  cross(a: AudioEngine, v: Vehicle | null, dt: number) {
    if (!v || v.o.kind !== 'car' || v.over || v.airborne ||
        Math.abs(v.y - GRID.y) > 1 || Math.abs(gridMetres(v.x, v.z)) > 4 || Math.abs(gridSide(v.x, v.z)) > W) {
      this.prior.fill(NaN);
      return;
    }
    const yaw = rad(v.heading);
    const dir = (GRID.dx * Math.sin(yaw) - GRID.dz * Math.cos(yaw)) * Math.cos(v.pitch);
    for (let i = 0; i < 2; i++) {
      const x = gridMetres(v.x, v.z) + (i ? -1 : 1) * dir * v.o.axles[i];
      const u = (x + WIDTH / 2) / pitch + 0.5, prev = this.prior[i];
      this.prior[i] = u;
      const speed = Math.abs(v.speed * dir);
      const gain = clamp(speed / 8.5);
      if (gain < 0.03 || !Number.isFinite(prev) || dt <= 0) continue;
      const next = clamp(Math.floor(u), 0, BARS), last = clamp(Math.floor(prev), 0, BARS);
      for (let k = 0; k < Math.abs(next - last); k++) {
        const bar = next > last ? last + k : last - k - 1;
        // The crossing is partway through this frame. Rounding the first
        // strike to zero each time gives a second note at the frame rate.
        const at = dt * clamp((bar + 1 - prev) / (u - prev));
        // The first and last bearings are bolted to the frame.
        if (!bar || bar === BARS - 1) {
          play(a, 'grid-frame', 0.454, m => {
            m.noise(0, 306, 0.93, 0.055, 0.43);
            m.ring(0.003, 91, 0.05, 0.67, 0.12);
            m.ring(0.008, 201, 0.083, 0.29, 0.08);
            m.grit(0.034, 0.073, 7, 2372, 0.186);
            m.ring(0.042, 1371, 0.12, 0.049);
          }, gain * 0.126, i ? 0.24 : -0.06, 0.114, i ? 0.91 : 1, at);
        }
        play(a, 'grid', 0.327, m => {
          m.ring(0, 137 + 21 * m.r(), 0.024, 0.37, 0.16, 0.002);
          m.ring(0, 457 + m.r() * 86, 0.052, 0.124, 0.025);
          m.ring(0.018, 1614 + m.r() * 164, 0.045, 0.056, -0.022);
          m.noise(0, 924, 1.5, 0.036, 0.31);
          m.noise(0.011, 3016, 0.84, 0.018, 0.151);
        }, gain * Math.sqrt(6.2 / Math.max(speed, 6.2)) * (i ? 0.081 : 0.073), i ? 0.153 : -0.124, 0.174, (i ? 0.926 : 0.98) + bar % 5 * 0.032, at);
      }
    }
  }
}
