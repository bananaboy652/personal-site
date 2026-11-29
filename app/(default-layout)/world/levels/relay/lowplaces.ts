// The places of the low country, one function each. Who put each of them there
// and why is in the plan at the top of low.ts; this is only how they are made.
// Each is built in its own frame (lowkit.ts: Site): x to its right, y up, z out
// toward whoever it faces.
import type { Builder, V3 } from '../../engine/builder';
import { type RGB, TAU, lerp, noise2, smooth } from '../../engine/math';
import { type Glow, KIOSK, type Kit, type Mat, type Part, SODIUM, type Sense, Site, TUNGSTEN } from './lowkit';
import { LOW_SIGN } from './lowtex';
import { strut } from './station';

export type Kind = 'kiosk' | 'row' | 'desk' | 'door';

/** Where a place is, and which: worked out from its square of the grid and nothing else, so that it is always the same place. */
export interface Spec {
  key: string;
  kind: Kind;
  x: number;
  /** the level it is built at: the ground there, or the highest of the ground under it */
  y: number;
  z: number;
  yaw: number;
  seed: number;
}

/** What a place may ask of the country it stands in. */
export interface Api {
  /** A telephone: where its box stands and where its handset hangs. What it does each frame, and what lifting it does. */
  phone(base: V3, ear: V3): { tick(dt: number, s: Sense): void; lift(): void };
}

type Into = Site | Part;
const STEEL: RGB = [0.5, 0.53, 0.58];
const DARK: RGB = [0.2, 0.21, 0.24];
const GALV: RGB = [0.42, 0.46, 0.44];
const k3 = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** A flat panel facing +z in the builder's frame, textured from part of a sheet. */
function panel(b: Builder, w: number, h: number, uv: [number, number, number, number], col: RGB = [1, 1, 1]) {
  b.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], uv, col);
}

/** A round of ground under a lamp, cut fine enough to hold its light: it lies on the ground that is
 *  already drawn there and is coloured as that is, so that only the light shows where it is. */
function patch(s: Site, into: Into, lx: number, lz: number, r: number, rings = 6, seg = 14) {
  const kit = s.kit;
  const b = into.raw('ground');
  const [cx, , cz] = s.p(lx, 0, lz);
  const P = (k: number, i: number): V3 => {
    const rr = (r * k) / rings, a = (i / seg) * TAU;
    const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    return [x, kit.ground(x, z) + 0.05, z];
  };
  const C = (p: V3) => kit.tint(p[0], p[2]);
  const U = (p: V3): [number, number] => [p[0] / 4, p[2] / 4];
  const o = P(0, 0);
  for (let i = 0; i < seg; i++) {
    const p1 = P(1, i + 1), p0 = P(1, i);
    b.tri(o, p1, p0, U(o), U(p1), U(p0), C(o), C(p1), C(p0));
    for (let k = 1; k < rings; k++) {
      const a = P(k, i + 1), c = P(k + 1, i + 1), d = P(k + 1, i), e = P(k, i);
      b.tri(a, c, d, U(a), U(c), U(d), C(a), C(c), C(d));
      b.tri(a, d, e, U(a), U(d), U(e), C(a), C(d), C(e));
    }
  }
}

/** A level slab with its sides carried down into the ground: hard standing. Cut into pieces, to hold light. */
function pad(s: Site, m: Mat, x0: number, z0: number, x1: number, z1: number, y: number, col: RGB, cell = 1.2, drop = 0.8, uv = 0.5) {
  const b = s.at(m);
  const nx = Math.max(1, Math.round((x1 - x0) / cell)), nz = Math.max(1, Math.round((z1 - z0) / cell));
  const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const xa = x0 + i * dx, za = z0 + j * dz;
      b.quad([xa, y, za + dz], [xa + dx, y, za + dz], [xa + dx, y, za], [xa, y, za], [xa * uv, za * uv, (xa + dx) * uv, (za + dz) * uv], col);
    }
  }
  const lo = k3(col, 0.7);
  const w = (x1 - x0) * uv, d = (z1 - z0) * uv, h = drop * uv;
  b.quad([x0, y - drop, z1], [x1, y - drop, z1], [x1, y, z1], [x0, y, z1], [0, 0, w, h], lo, lo, col, col);
  b.quad([x1, y - drop, z1], [x1, y - drop, z0], [x1, y, z0], [x1, y, z1], [0, 0, d, h], lo, lo, col, col);
  b.quad([x1, y - drop, z0], [x0, y - drop, z0], [x0, y, z0], [x1, y, z0], [0, 0, w, h], lo, lo, col, col);
  b.quad([x0, y - drop, z0], [x0, y - drop, z1], [x0, y, z1], [x0, y, z0], [0, 0, d, h], lo, lo, col, col);
}

/** A street lamp of the road authority's pattern (there is one at the lay-by): a column, an arm, a
 *  lantern with its bowl underneath. The bowl goes into `lens`, in `bowl`'s colour. Returns where the
 *  light comes from. */
function streetLamp(s: Site, into: Into, lens: Into, lx: number, ly: number, lz: number, face: number, bowl: RGB): V3 {
  into.at('paint', lx, ly - 0.4, lz).prism(0.09, 0.06, 7.0, 7, { color: [0.32, 0.36, 0.34], colorTop: [0.48, 0.52, 0.5] });
  const arm = into.at('paint', lx, ly + 6.5, lz, face);
  strut(arm, [0, 0, 0], [0, 0.35, 1.3], 0.06, GALV);
  arm.translate(0, 0.3, 1.45).box(0.3, 0.14, 0.62, DARK);
  lens.at('glow', lx, ly + 6.5, lz, face).translate(0, 0.24, 1.45).box(0.22, 0.06, 0.46, bowl);
  return s.p(lx + Math.sin(face) * 1.45, ly + 6.7, lz + Math.cos(face) * 1.45);
}

/** A telephone box of the company's pattern (the one at the lay-by): four posts, a roof with its name
 *  on every side, glazing on three sides, a light in the roof, the instrument on a shelf and a card
 *  over it. Open toward +z. Returns where the handset hangs and where the light is. */
function kioskBox(s: Site, kx: number, y: number, kz: number): { ear: V3; lamp: V3 } {
  const post: RGB = [0.62, 0.17, 0.14];
  for (const [px, pz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]] as const) s.at('paint', kx + px, y, kz + pz).box(0.09, 2.3, 0.09, post, [0.8, 0.22, 0.18]);
  s.at('paint', kx, y + 2.3, kz).box(1.16, 0.24, 1.16, [0.7, 0.2, 0.16], [0.85, 0.25, 0.2]);
  s.at('paint', kx, y, kz).box(1.02, 0.07, 1.02, DARK);
  for (const [rot, off] of [[0, -0.48], [Math.PI / 2, 0.48], [-Math.PI / 2, 0.48]] as const) {
    s.at('grate', kx, y + 0.12, kz, rot).translate(0, 0, off).quad([-0.44, 0, 0], [0.44, 0, 0], [0.44, 2.1, 0], [-0.44, 2.1, 0], [0, 0, 0.5, 0.75], [0.9, 0.3, 0.26]);
  }
  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) panel(s.at('sign', kx, y + 2.33, kz, rot).translate(0, 0, 0.59), 0.9, 0.18, LOW_SIGN.phone, [1.8, 1.8, 1.8]);
  s.at('paint', kx, y + 0.95, kz - 0.36).box(0.6, 0.05, 0.24, DARK);
  s.at('paint', kx, y + 1.0, kz - 0.4).box(0.3, 0.42, 0.12, [0.25, 0.26, 0.3], [0.35, 0.36, 0.4]);
  s.at('felt', kx - 0.05, y + 1.42, kz - 0.36).rotateZ(1.3).box(0.06, 0.24, 0.06, [0.4, 0.4, 0.42]);
  panel(s.at('sign', kx, y + 1.56, kz - 0.455), 0.36, 0.17, LOW_SIGN.card, [1.5, 1.5, 1.5]);
  // the light: a panel let into the roof
  s.at('glow', kx, y + 2.27, kz).box(0.52, 0.03, 0.52, [KIOSK[0], KIOSK[1], KIOSK[2]]);
  return { ear: s.p(kx, y + 1.3, kz - 0.3), lamp: s.p(kx, y + 2.2, kz) };
}

/* ---- the kiosk: the telephone company's, out on the moor ------------------- */

function kiosk(s: Site, api: Api) {
  const top = 0.12;
  pad(s, 'conc', -1.7, -1.5, 1.7, 1.7, top, [0.74, 0.74, 0.76], 0.85);
  const k = kioskBox(s, 0, top, 0);
  // the exchange's cabinet beside it, and a marker for the cable that comes to it under the moor
  s.at('paint', -1.15, top, -0.95).box(0.62, 1.15, 0.34, [0.34, 0.42, 0.38], [0.44, 0.52, 0.48]);
  s.at('paint', -1.15, top + 1.15, -0.95).box(0.68, 0.04, 0.4, [0.3, 0.36, 0.33]);
  s.at('conc', 2.6, s.g(2.6, -0.4) - 0.25, -0.4).box(0.13, 0.75, 0.13, [0.7, 0.7, 0.7], [1.3, 1.1, 0.35]);
  patch(s, s, 0, 0, 10);
  s.light(k.lamp, 8.5, KIOSK);
  s.glow([k.lamp[0], k.lamp[1] - 0.45, k.lamp[2]], 0.8, k3(KIOSK, 0.8), 7);
  const ph = api.phone(s.p(0, top, 0), k.ear);
  s.thing('phone', 'Lift the receiver', k.ear, 0.5, () => ph.lift());
  s.tick = (dt, se) => ph.tick(dt, se);
  s.r = 11;
  s.floors.push({ x: s.x, z: s.z, r: 2.3, kind: 'concrete', y0: s.y - 0.5, y1: s.y + 1 });
}

/* ---- the row: the road authority's lamps, for a road that was never laid ---- */

function row(s: Site) {
  const a = s.kit.c.engine.audio;
  const N = 6, GAP = 30;
  const lamps: { part: Part; g: Glow; at: V3; on: boolean; lit: number }[] = [];
  for (let i = 0; i < N; i++) {
    const lz = (i - (N - 1) / 2) * GAP;
    const part = s.part();
    const gy = s.g(0, lz);
    const at = streetLamp(s, part, part, 0, gy, lz, Math.PI / 2, [1, 1, 1]);
    part.lights.push({ pos: at, color: SODIUM, range: 21 });
    patch(s, part, 1.45, lz, 16, 6, 14);
    // its number, and the pegs the surveyors left: the edges of the carriageway it was to light
    part.at('paint', 0, gy + 1.7, lz, Math.PI / 2).translate(0, 0, 0.1).box(0.16, 0.2, 0.02, [0.9, 0.85, 0.3]);
    for (const [px, pz] of [[0.9, -8], [0.9, 6], [7.3, -4], [7.3, 10]] as const) {
      const py = s.g(px, lz + pz);
      part.at('wood', px, py - 0.2, lz + pz).box(0.05, 0.62, 0.05, [0.62, 0.55, 0.45], [0.8, 0.72, 0.6]);
      part.at('paint', px, py + 0.34, lz + pz).box(0.02, 0.07, 0.16, [1.5, 0.45, 0.25]);
    }
    lamps.push({ part, g: s.glow(at, 1.5, k3(SODIUM, 1.25), 10), at, on: true, lit: 1 });
  }
  s.r = 100;
  s.tick = (dt, se) => {
    lamps.forEach((l, i) => {
      // lit only while nobody is in its light
      const d = Math.hypot(se.who.x - l.at[0], se.who.z - l.at[2]);
      const want = se.under > 0.5 ? (l.on ? d > 13 : d > 14.5) : true;
      if (want !== l.on) {
        l.on = want;
        const near = smooth(70, 8, d);
        if (dt > 0 && !want) {
          a.noise({ dur: 0.02, gain: 0.15 * near, f: 3000, q: 5 });
          a.tone({ f: [110, 60], dur: 0.3, type: 'sine', gain: 0.05 * near });
        } else if (dt > 0) a.noise({ dur: 0.06, gain: 0.09 * near, type: 'lowpass', f: 300, attack: 0.002 });
      }
      l.lit += ((l.on ? 1 : 0) - l.lit) * Math.min(1, dt * (l.on ? 0.9 : 16));
      const k = l.lit * (0.94 + 0.06 * noise2(se.time * 9, i * 3.1, 5));
      // (a sodium lamp strikes pink and warms to orange)
      const warm = smooth(0.1, 0.9, l.lit);
      l.part.baked = k;
      l.g.k = k;
      l.part.shine(0.07 + 1.9 * k, 0.07 + lerp(0.7, 1.1, warm) * k, 0.07 + lerp(1.1, 0.45, warm) * k);
    });
  };
}

/* ---- the desk: the relay company's clerk's, with the moor for an office ----- */

const DAYBOOK = [
  '07:10  Bus due.   07:10  Bus due.   07:10  Bus due.',
  'Received from No. 7: one light. Passed on: one light.',
  'Staff present: seven. Staff on site: none.',
  'A visitor on the low ground. Staff to keep twelve metres and show a light.',
  'Lamps to be left on for whoever is coming.',
  'Anybody lost: lift any receiver twice, and ask.',
  'Tea made. Nobody to drink it.',
];

function desk(s: Site, spec: Spec, kit: Kit) {
  const e = kit.c.engine;
  const a = e.audio;
  const top: RGB = [0.3, 0.36, 0.3], body: RGB = [0.46, 0.5, 0.48], hi: RGB = [0.6, 0.64, 0.62];
  // steel, with a linoleum top: drawers at one end, a panel at the other, a modesty board behind
  s.at('paint', 0, 0.72, 0).box(1.52, 0.035, 0.76, top, [0.36, 0.42, 0.36]);
  s.at('paint', 0.5, -0.12, 0).box(0.44, 0.84, 0.7, body, hi);
  s.at('paint', -0.72, -0.12, 0).box(0.035, 0.84, 0.7, body, hi);
  s.at('paint', -0.11, 0.3, -0.34).box(1.2, 0.42, 0.02, body, hi);
  for (let i = 0; i < 3; i++) s.at('paint', 0.5, 0.14 + i * 0.2, 0.355).box(0.16, 0.02, 0.02, DARK);
  // the chair, pushed back and left as it turned
  const ch = (x: number, y: number, z: number) => s.at('paint', 0.3, 0, 1.2, 0.6).translate(x, y, z);
  const vinyl: RGB = [0.2, 0.22, 0.3];
  ch(0, 0.44, 0).box(0.46, 0.05, 0.44, vinyl, [0.27, 0.29, 0.38]);
  ch(0, 0.64, 0.2).box(0.44, 0.4, 0.04, vinyl, [0.27, 0.29, 0.38]);
  for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]] as const) ch(lx, -0.12, lz).prism(0.016, 0.016, 0.57, 5, { color: STEEL });
  for (const lx of [-0.19, 0.19]) ch(lx, 0.46, 0.2).prism(0.014, 0.014, 0.2, 5, { color: STEEL });
  // the lamp: a weighted foot, two arms, a shade tipped over the work, the bulb in it
  const [fx, fy, fz] = [-0.46, 0.755, -0.18];
  s.at('paint', fx, fy, fz).prism(0.085, 0.07, 0.03, 8, { color: DARK, capTop: true });
  const arm = s.at('paint', fx, fy + 0.03, fz);
  strut(arm, [0, 0, 0], [-0.04, 0.3, -0.05], 0.018, STEEL);
  strut(arm, [-0.04, 0.3, -0.05], [0.14, 0.43, 0.1], 0.018, STEEL);
  s.at('paint', fx + 0.14, fy + 0.46, fz + 0.1).rotateZ(-0.45).rotateX(0.4).translate(0, -0.13, 0).prism(0.1, 0.035, 0.13, 8, { color: [0.2, 0.3, 0.26], colorTop: [0.26, 0.38, 0.33], capTop: true });
  s.at('glow', fx + 0.14, fy + 0.46, fz + 0.1).rotateZ(-0.45).rotateX(0.4).translate(0, -0.132, 0).prism(0.088, 0.088, 0.012, 8, { color: [1, 0.86, 0.6], capBottom: true });
  const bulb = s.p(fx + 0.2, fy + 0.3, fz + 0.16);
  s.light(bulb, 7.5, k3(TUNGSTEN, 1.15));
  s.glow(bulb, 0.26, k3(TUNGSTEN, 1.1), 3.4);
  // its flex, over the back of the desk and down to a box in the grass
  const flex = s.at('felt');
  strut(flex, [fx - 0.06, fy + 0.01, fz], [fx - 0.06, fy + 0.01, -0.4], 0.012, DARK);
  strut(flex, [fx - 0.06, fy + 0.01, -0.4], [fx - 0.1, s.g(fx - 0.1, -0.8) + 0.06, -0.8], 0.012, DARK);
  s.at('paint', fx - 0.1, s.g(fx - 0.1, -0.8) - 0.03, -0.8).box(0.2, 0.11, 0.14, [0.3, 0.31, 0.33]);
  // a mug, still steaming; the day book, open; a pen
  s.at('paint', 0.14, 0.755, 0.14).prism(0.04, 0.036, 0.09, 8, { color: [1.2, 1.15, 1.0] });
  s.at('felt', 0.14, 0.755, 0.14).prism(0.034, 0.034, 0.08, 8, { color: [1.4, 0.8, 0.4], capTop: true });
  s.at('paint', 0.19, 0.775, 0.14).box(0.03, 0.05, 0.012, [1.2, 1.15, 1.0]);
  s.at('paint', -0.12, 0.755, 0.17).box(0.32, 0.012, 0.22, [1.5, 1.45, 1.3]);
  s.at('felt', -0.12, 0.756, 0.17).box(0.008, 0.013, 0.22, DARK);
  s.at('paint', -0.02, 0.767, 0.15, 0.5).box(0.012, 0.01, 0.13, [0.15, 0.15, 0.4]);
  // the set, on low
  s.at('paint', 0.5, 0.755, -0.2, -0.3).box(0.3, 0.17, 0.11, [0.24, 0.21, 0.18], [0.32, 0.28, 0.24]);
  s.at('glow', 0.5, 0.755, -0.2, -0.3).translate(-0.04, 0.09, 0.057).box(0.14, 0.035, 0.004, [1.0, 0.62, 0.25]);
  strut(s.at('paint', 0.5, 0.925, -0.2, -0.3), [0.12, 0, 0], [0.2, 0.42, -0.05], 0.008, STEEL);
  patch(s, s, 0, 0.3, 8.5, 6, 14);
  s.r = 9;

  let page = spec.seed % DAYBOOK.length;
  s.thing('book', 'The day book', s.p(-0.12, 0.8, 0.17), 0.24, () => {
    e.hud.toast(DAYBOOK[page % DAYBOOK.length], 7);
    page++;
    a.noise({ dur: 0.12, gain: 0.2, type: 'highpass', f: 2600, attack: 0.03 });
  }, 2.6);
  // what the set plays: a slow waltz from a long way away; five figures and a gap; nothing
  let station = 0, wait = 0.5, n = 0;
  s.thing('set', () => `The set: ${['Dance band', 'Numbers', 'Off'][station]}`, s.p(0.5, 0.86, -0.2), 0.22, () => {
    station = (station + 1) % 3;
    wait = 0.5;
    n = 0;
    a.noise({ dur: 0.4, gain: 0.16, type: 'bandpass', f: [800, 3400], q: 1.5 });
  }, 2.6);
  const mug = s.p(0.14, 0.86, 0.14);
  const setAt = s.p(0.5, 0.85, -0.2);
  let puff = 0;
  s.tick = (dt, se) => {
    const d = Math.hypot(se.who.x - s.x, se.who.z - s.z);
    puff -= dt;
    if (puff <= 0 && d < 30) {
      puff = 0.22;
      kit.mist.spawn({ x: mug[0], y: mug[1], z: mug[2], vy: 0.22, life: 1.7, size: 0.045, grow: 2.6, color: [0.85, 0.85, 0.82], alpha: 0.2, wander: 0.14 });
    }
    const near = smooth(13, 1.5, d) * 0.55;
    if (dt <= 0 || station === 2 || near < 0.01) return;
    wait -= dt;
    if (wait > 0) return;
    const pan = Math.max(-0.6, Math.min(0.6, ((setAt[0] - se.who.x) * -se.fz + (setAt[2] - se.who.z) * se.fx) / 5));
    if (station === 0) {
      const tune = [7, 10, 14, 12, 10, 7, 3, 5, 7, 10, 7, 5, 3, 2, 0, -2];
      wait = n % 3 === 2 ? 0.9 : 0.45;
      a.tone({ f: a.hz(tune[n % tune.length], 1), dur: 0.5, type: 'triangle', gain: 0.07 * near, lp: 1500, vib: [5.5, 14], pan, send: 0.25 });
      if (n % 3 === 0) a.tone({ f: a.hz(tune[(n + 2) % tune.length] - 12, 0), dur: 0.9, type: 'triangle', gain: 0.05 * near, lp: 700, pan, send: 0.2 });
      if (Math.random() < 0.5) a.noise({ dur: 0.02, gain: 0.06 * near, f: 3000 + Math.random() * 3000, q: 2, pan });
    } else {
      const i = n % 7;
      wait = i < 5 ? 0.46 : 0.9;
      if (i < 5) a.tone({ f: a.hz([0, 2, 3, 7, 10][Math.floor(Math.random() * 5)], 1), dur: 0.2, type: 'square', gain: 0.05 * near, lp: 1500, pan, send: 0.1 });
    }
    n++;
  };
}

/* ---- the door: nobody's, in its frame, with a light under it ---------------- */

function door(s: Site, kit: Kit) {
  const e = kit.c.engine;
  const a = e.audio;
  const y = 0.1;
  const white: RGB = [1.25, 1.22, 1.12];
  // a stone step, the frame, and what is behind the door: brick, the width of the opening and no wider
  s.at('conc', 0, y - 0.6, 0.2).box(1.6, 0.6, 0.95, [0.6, 0.6, 0.62], [0.8, 0.8, 0.82], 0.5);
  for (const sx of [-0.5, 0.5]) s.at('paint', sx, y, 0).box(0.1, 2.08, 0.16, [0.9, 0.88, 0.82], white);
  s.at('paint', 0, y + 2.08, 0).box(1.1, 0.1, 0.16, white);
  s.at('brick', 0, y, -0.03).box(0.9, 2.08, 0.1, [1, 1, 1], [1, 1, 1], 1.67);
  // the door: four panels, a letter box, a knob, its number. Hung on the left; it opens toward you.
  const leaf = s.part([-0.45, y + 0.05, 0.055]);
  const green: RGB = [0.16, 0.3, 0.24], greenHi: RGB = [0.22, 0.4, 0.32];
  leaf.at('paint', 0.45, 0, 0).box(0.9, 1.98, 0.045, green, greenHi);
  for (const [px, py, ph] of [[0.25, 0.22, 0.6], [0.65, 0.22, 0.6], [0.25, 1.06, 0.74], [0.65, 1.06, 0.74]] as const) leaf.at('paint', px, py, 0.0225).box(0.3, ph, 0.014, [0.2, 0.36, 0.29], [0.26, 0.45, 0.36]);
  const brass: RGB = [1.3, 1.0, 0.45];
  leaf.at('paint', 0.45, 0.92, 0.0235).box(0.24, 0.05, 0.012, brass);
  leaf.at('paint', 0.82, 1.0, 0.02).rotateX(Math.PI / 2).prism(0.03, 0.022, 0.05, 8, { color: brass, capTop: true });
  panel(leaf.at('sign', 0.45, 1.52, 0.031), 0.11, 0.11, LOW_SIGN.seven, [1.4, 1.4, 1.4]);
  // the light under it
  const strip = s.part();
  strip.at('glow', 0, y + 0.004, 0.06).box(0.88, 0.042, 0.02, [1, 0.8, 0.5]);
  const under = s.glow(s.p(0, y + 0.06, 0.14), 0.3, k3(TUNGSTEN, 0.9), 1.5);
  let shut = 1;
  s.lamp(s.p(0, y + 0.14, 0.5), 4.4, TUNGSTEN, () => shut * 0.9);
  // a lamp over it, on a short upright off the head of the frame
  s.at('paint', 0, y + 2.18, 0.03).box(0.05, 0.16, 0.05, DARK);
  s.at('paint', 0, y + 2.26, 0.09).box(0.2, 0.14, 0.12, DARK);
  s.at('glow', 0, y + 2.275, 0.16).box(0.14, 0.1, 0.05, [1, 0.82, 0.55]);
  const porch = s.p(0, y + 2.3, 0.32);
  s.light(porch, 8.5, k3(TUNGSTEN, 0.95));
  s.glow(porch, 0.3, TUNGSTEN, 3.6);
  // a mat, and two bottles put out
  s.at('felt', 0, y, 0.36).box(0.7, 0.025, 0.42, [1.3, 1.0, 0.7]);
  for (const bx of [0.6, 0.7]) {
    s.at('paint', bx, y, 0.12).prism(0.035, 0.035, 0.15, 6, { color: [1.5, 1.5, 1.45] });
    s.at('paint', bx, y + 0.15, 0.12).prism(0.035, 0.016, 0.06, 6, { color: [1.5, 1.5, 1.45], capTop: true });
  }
  patch(s, s, 0, 0.5, 9.5, 6, 14);
  s.r = 10;
  s.floors.push({ x: s.x, z: s.z, r: 1.1, kind: 'concrete', y0: s.y - 0.5, y1: s.y + 0.6 });

  // open, the leaf stands out from the frame: something to walk round
  const OPEN = -1.75;
  const swung = s.seg(-0.45, 0.06, -0.45 + 0.9 * Math.cos(OPEN), 0.06 - 0.9 * Math.sin(OPEN), y, 2, false);
  let open = false, at = 0;
  const handle = s.thing('door', () => (open ? 'Shut the door' : 'Open the door'), s.p(0.28, y + 1.25, 0.1), 0.36, () => {
    open = !open;
    swung.on = open;
    const c = open ? s.p(-0.55, y + 1.2, 0.55) : s.p(0.28, y + 1.25, 0.1);
    handle.center!.set(c[0], c[1], c[2]);
    if (open) {
      a.noise({ dur: 0.03, gain: 0.2, f: 1800, q: 4 });
      a.tone({ f: [140, 96], dur: 0.7, type: 'sawtooth', gain: 0.028, lp: 500, attack: 0.1, vib: [9, 30] });
    } else a.noise({ dur: 0.09, gain: 0.2, type: 'lowpass', f: 220, at: 0.45 });
  }, 2.8);
  s.thing('letters', 'The letter box', s.p(-0.02, y + 0.97, 0.1), 0.15, () => {
    e.hud.toast(open ? 'Brick.' : 'A hall. A coat on a hook. A light on at the far end.', 5);
    a.noise({ dur: 0.04, gain: 0.16, f: 1400, q: 3 });
  }, 2.2);
  s.tick = (dt) => {
    at += ((open ? 1 : 0) - at) * Math.min(1, dt * 4.5);
    leaf.turn(OPEN * at);
    // (the light is only under it while it is shut)
    shut = 1 - smooth(0.02, 0.2, at);
    strip.group.visible = shut > 0.02;
    strip.shine(shut, shut, shut);
    under.k = shut;
  };
}

export function buildPlace(kit: Kit, spec: Spec, api: Api): Site {
  const s = new Site(kit, spec.key, spec.kind, spec.x, spec.y, spec.z, spec.yaw);
  if (spec.kind === 'kiosk') kiosk(s, api);
  else if (spec.kind === 'row') row(s);
  else if (spec.kind === 'desk') desk(s, spec, kit);
  else door(s, kit);
  s.finish();
  return s;
}
