// The other end of the sleeper. Its gauge, coping, truss spacing and
// lamps match the railway on the pass. Here the line has been lifted
// beyond the first span and the cutting at the other end has fallen in.
import type { V3 } from '../../engine/builder';
import type { Landing } from '../../engine/engine';
import { type RGB, lerp, noise2, rng, smooth } from '../../engine/math';
import { BAY, type Canopy, platformLight, platformTruss } from '../../engine/platform';
import { HALT } from './land';
import { type Kit, RED_LAMP, Site } from './lowkit';
import { DARK, GALV, STEEL, strut } from './station';

const TOP = 1.1;
const RUST: RGB = [0.45, 0.27, 0.19];
const BLACK: RGB = [0.11, 0.13, 0.16];
const SOOT: RGB = [0.25, 0.27, 0.29];
const PALE: RGB = [0.84, 0.87, 0.82];
const PAINT: RGB = [0.36, 0.51, 0.47];
const STONE: RGB = [0.51, 0.53, 0.52];
const YELLOW: RGB = [0.96, 0.77, 0.31];
const face = -HALT.yaw * 180 / Math.PI;

export const railLanding: Landing = {
  pos: [
    HALT.x + Math.cos(HALT.yaw) * 18 + Math.sin(HALT.yaw) * 2.95,
    HALT.y + TOP + 0.04,
    HALT.z - Math.sin(HALT.yaw) * 18 + Math.cos(HALT.yaw) * 2.95,
  ],
  yaw: face - 95,
  pitch: -3.4,
};

function track(s: Site) {
  const r = rng(861);
  // The rails just proud of the seat plates. Empty chairs where the
  // line has gone, beyond the last fishplates.
  s.at('gravel', 0.5, -1.35, 0).box(94, 1.14, 3.35, SOOT, STONE, 0.57);
  for (let i = 0; i < 163; i++) {
    const x = 45 - 0.68 * i;
    if (x < -47 && r() < 0.13) continue;
    s.at('wood', x, -0.257, 0, (r() - 0.5) * (x < -42 ? 0.076 : 0.016)).box(0.24, 0.115, 2.51, SOOT, r() > 0.5 ? [0.45, 0.37, 0.3] : [0.39, 0.31, 0.28], 1);
  }
  for (const side of [-1, 1]) {
    const z = side * 0.72;
    const end = side < 0 ? -53.2 : -56.6;
    for (let x = end; x < 45; x += 11.6) {
      const len = Math.min(11.57, 45 - x);
      const mid = x + len / 2;
      s.at('paint', mid, -0.15, z).box(len, 0.039, 0.133, SOOT, RUST);
      s.at('paint', mid, -0.112, z).box(len, 0.08, 0.03, RUST);
      s.at('paint', mid, -0.039, z).box(len, 0.039, 0.07, RUST, [1.07, 1.02, 0.91]);
      s.at('paint', x, -0.107, z).box(0.61, 0.068, 0.087, SOOT);
    }
    for (let i = 0; i < 38; i++) {
      const x = 26.64 - 1.36 * i;
      s.at('paint', x, -0.152, z).box(0.13, 0.042, 0.26, RUST);
    }
  }
  // The far end. Drainage wall, a stop block, the rockfall beyond it.
  for (let x = 27; x < 53; x += 2) {
    const h = 1.44 + (x - 25) * 0.14;
    for (const side of [-1, 1]) {
      s.at('brick', x, -1.6, side * 3.72).box(2, h, 0.97, SOOT, STONE, 0.83);
      s.at('conc', x, h - 1.6, side * 3.72).box(2, 0.14, 1.15, STONE, GALV, 0.6);
    }
  }
  for (const side of [-1, 1]) {
    const beam = s.at('paint', 35, 0, 0);
    strut(beam, [1.8, -0.18, side * 0.72], [0, 0.94, side * 0.72], 0.16, RUST);
    strut(beam, [-0.24, -0.21, side * 0.72], [0, 0.95, side * 0.72], 0.14, RUST);
  }
  s.at('wood', 34.87, 0.69, 0).box(0.23, 0.39, 2.86, SOOT, STONE);
  s.at('paint', 34.745, 0.75, 0).box(0.025, 0.25, 2.8, [0.78, 0.23, 0.16]);
  for (let i = 0; i < 42; i++) {
    const x = 39 + 16 * Math.pow(r(), 0.56), z = (r() - 0.5) * 7.6;
    s.at('conc', x, s.g(x, z) - 0.42, z).blob(0.65 + r() * 1.65, { seed: 951 + i, detail: 0, jitter: 0.37, squash: [1.4, 0.98, 1.08], color: SOOT, colorTop: STONE });
  }
  // Half a through-girder bridge. A pier and a single bearing continue
  // the line out into the fog. There is no glass wall at the broken end.
  for (const x of [-44, -65, -86]) {
    const lo = Math.min(-3.6, s.g(x, 0) - 3);
    s.at('brick', x, lo, 0).box(2.35, -1.89 - lo, 4.66, SOOT, STONE, 0.54);
    s.at('conc', x, -1.89, 0).box(2.77, 0.58, 5.08, STONE, GALV);
    for (const t of [-1, 1]) {
      if (x === -86 && t === -1) continue;
      s.at('paint', x, -1.31, t * 1.73).box(0.91, 0.42, 0.52, DARK, RUST);
    }
  }
  s.at('grate', -54.5, -0.29, 0).box(21, 0.04, 3.52, SOOT);
  for (const side of [-1, 1]) for (let j = 0; j < 10; j++) {
    const z = side * 1.74;
    const x = -45.05 - j * 2.1;
    s.at('paint', x, -0.89, z).box(2.1, 1.74, 0.116, SOOT, PAINT);
    for (const y of [-0.9, 0.85]) s.at('paint', x, y, z).box(2.1, 0.09, 0.33, RUST, STEEL);
    s.at('paint', x, -0.88, z).box(0.1, 1.73, 0.24, RUST, STEEL);
    if (side === 1) s.at('paint', x, -0.78, 0).box(0.23, 0.5, 3.57, DARK);
  }
}

// Across the railway. A line of old concrete cable troughs serves the
// ground frame and signal, crossing under the track at the phone box.
// The lids have slipped out of line in the soft ground.
function verge(s: Site) {
  const r = rng(463);
  for (let i = 0; i < 15; i++) {
    const x = -34 + 0.68 * i;
    const z = 3.9 + (r() - 0.5) * 0.046;
    const g = s.g(x, z);
    s.at('conc', x, g - 0.21, z).box(0.678, 0.36, 0.42, SOOT, STONE);
    if (i !== 1 && i !== 9) s.at('conc', x, g + 0.15, z, (r() - 0.5) * 0.15).box(0.669, 0.061, 0.438, STONE, GALV);
  }

  // A stock fence, still on the railway boundary all the way to the
  // bridge. Bare wire glints in the light of the train.
  let previous: V3 | null = null;
  for (let i = 0; i < 34; i++) {
    const x = 37 - i * 2.4, z = -6.5 + Math.sin(x * 0.14) * 0.35, y = s.g(x, z);
    s.at('wood', x, y - 0.19, z).rotateZ((r() - 0.5) * 0.21).box(0.12, 1.39, 0.13, SOOT, STONE, 1.2);
    if (previous && i !== 18) {
      for (const h of [0.58, 1.02]) {
        strut(s.at('felt'), [previous[0], previous[1] + h, previous[2]], [x, y + h, z], 0.017, STEEL);
      }
    }
    previous = [x, y, z];
  }

  // Coarse sedge in the wet ditch, nothing growing among the rails.
  const dried: RGB = [0.75, 0.66, 0.49];
  const back: RGB = [0.24, 0.25, 0.17];
  for (let j = 0; j < 95; j++) {
    const x = r() * 77 - 41;
    const z = j % 4 === 1 ? 8.64 + r() * 4 : -2.31 - 4.9 * r();
    if (z > 0 && Math.abs(x) < 16.8) continue;
    const scale = 0.24 + 0.65 * r();
    for (let f = 0; f < 9; f++) {
      const u = x + r() * 1.3, v = z + r() * 0.55, y = s.g(u, v) - 0.045;
      const h = (0.54 + r() * 0.46) * scale;
      const d = (r() - 0.58) * h, w = 0.036 + h * 0.056;
      const b = s.at('felt', u, y, v, r() * Math.PI * 2);
      b.quad([-w, 0, 0], [w, 0, 0], [d + w * 0.14, h, -0.12], [d, h, -0.12], [0, 0, 0.1, 0.6], back, back, dried, dried);
    }
  }
}

function platform(s: Site) {
  const c: Canopy = {
    panel: s.raw('paint'), dark: s.raw('felt'), white: s.raw('paint'), lamp: s.raw('glow'),
    at: (b, x, y, z) => s.frame(b, x, y, z),
  };
  // Platform face and worn copings. Each unit shares the same joints
  // as the pass, including the earthen ramps at either end.
  for (let i = 0; i < 32; i++) {
    const x = i * 1.5 - 23.25;
    s.at('brick', x, -1.69, 1.93).box(1.5, 2.61, 0.54, SOOT, STEEL, 0.79);
    s.at('conc', x, TOP - 0.186, 1.875).box(1.495, 0.186, 0.56, STONE, PALE, 1);
    for (let j = 0; j < 4; j++)
      s.at('tar', x, -1.32, 2.91 + j * 1.52).box(1.5, TOP + 1.32, 1.52, SOOT, [0.63, 0.67, 0.65], 0.47);
    s.at('paint', x, TOP + 0.008, 2.29).box(1.494, 0.012, 0.083, i % 7 === 1 ? [0.61, 0.52, 0.36] : YELLOW);
  }
  const ramp = (a: V3, b: V3, d: V3, e: V3) => s.at('conc').quad(a, b, d, e, [0, 0, 1, 1], STONE, STONE, PALE, PALE);
  for (const side of [-1, 1]) {
    const [u, v, y, h] = side < 0 ? [-32, -24, -0.14, TOP] : [24, 32, TOP, -0.14];
    for (let j = 0; j < 4; j++) {
      const a = lerp(u, v, j / 4), b = a + 2, c = lerp(y, h, j / 4), d = lerp(y, h, (j + 1) / 4);
      ramp([a, c, 3.42], [b, d, 3.42], [b, d, 1.65], [a, c, 1.65]);
      for (const z of [1.65, 3.42]) s.at('brick').quad([a, -1, z], [b, -1, z], [b, d, z], [a, c, z], [0, 0, 1, 1], SOOT, SOOT, STEEL, STEEL);
    }
  }
  // The way up from the road. The bus used to pull in along here.
  for (let j = -16; j < 16; j += 2) {
    const y = 0.87;
    ramp([j, y, 13.91], [j + 2, y, 13.91], [j + 2, TOP, 8.22], [j, TOP, 8.22]);
  }
  for (let i = -2; i <= 2; i++) platformTruss(c, i * BAY, TOP);
  for (let i = -2; i < 2; i++) platformLight(c, (i + 0.5) * BAY, TOP, i === -1 || i === 1);
  // Galvanised sheet in two pitches, short of two sheets at the broken end.
  for (let k = 0; k < 39; k++) {
    const x = -15.2 + k * 0.8;
    for (const [z, depth, slope] of [[3.1, 4.052, -0.144], [6.46, 2.822, 0.135]]) {
      if (k < 2 && z < 4) continue;
      const y = TOP + 3.66 + (z - 5.1) * -slope;
      s.at('paint', x, y, z).rotateX(slope).box(0.8, 0.069, depth, k % 3 ? STEEL : STONE, GALV);
      s.at('paint', x + 0.39, y + 0.05, z).rotateX(slope).box(0.034, 0.063, depth, DARK, GALV);
    }
  }
  for (const z of [1.12, 7.8, 5.1]) {
    const y = TOP + (z === 5.1 ? 3.67 : z < 3 ? 3.09 : 3.3);
    s.at('paint', 0, y, z).box(31.35, 0.16, 0.16, DARK, STEEL);
  }
  s.at('paint', 0, TOP + 3.14, 4.19).box(28, 0.13, 0.14, DARK);
  for (const x of [-14, 14]) {
    s.at('paint', x, TOP, 7.8).prism(0.071, 0.071, 3.3, 6, { color: DARK });
    s.at('grate', x, TOP + 0.01, 7.8).box(0.49, 0.025, 0.5, SOOT);
  }
}

function seats(s: Site) {
  // Varnish has gone from the front lip of each board. One bench was
  // taken away. Its pair of brackets is all that remains.
  for (const mid of [-10.5, -3.5, 10.5]) {
    const gone = mid === -10.5;
    for (const side of [-1, 1]) {
      const x = mid + side * 0.94;
      s.at('paint', x, TOP, 5.94).box(0.19, 0.057, 0.68, RUST);
      s.at('paint', x, TOP, 5.94).box(0.12, gone ? 0.14 : 0.42, 0.14, DARK, STEEL);
      if (!gone) {
        s.at('paint', x, TOP + 0.36, 6).box(0.082, 0.072, 0.63, SOOT);
        s.at('paint', x, TOP + 0.35, 6.24).rotateX(0.15).box(0.076, 0.61, 0.06, DARK);
        s.at('paint', x, TOP + 0.43, 5.73).box(0.055, 0.24, 0.053, PAINT);
        s.at('paint', x, TOP + 0.654, 6).box(0.078, 0.052, 0.65, PAINT, STEEL);
      }
    }
    if (gone) continue;
    for (let i = 0; i < 4; i++) {
      s.at('wood', mid, TOP + 0.43, 5.72 + 0.15 * i).box(2.6, 0.055, 0.135, STONE, [0.87, 0.77, 0.64], 1.3);
      if (i) s.at('wood', mid, TOP + 0.44 + 0.132 * i, 6.193 + 0.021 * i).rotateX(0.15).box(2.6, 0.117, 0.045, [0.53, 0.44, 0.34], STONE, 1);
    }
  }
  // The windbreak behind the seats. Two of its panes are gone.
  for (let i = 0; i <= 9; i++) {
    const x = i * 2.8 - 14;
    s.at('paint', x, TOP, 6.67).box(0.079, 2.43, 0.09, PAINT, STEEL);
    if (i === 9 || i === 5 || i === 6) continue;
    s.at('brick', x + 1.4, TOP, 6.67).box(2.72, 1.16, 0.21, STONE, STEEL, 1);
    s.at('paint', x + 1.4, TOP + 1.16, 6.67).box(2.75, 0.084, 0.33, STEEL, GALV);
    s.at('paint', x + 1.4, TOP + 2.41, 6.67).box(2.81, 0.076, 0.086, DARK);
    if (i !== 1 && i !== 4) s.at('grate', x + 1.4, TOP + 1.24, 6.67)
      .quad([-1.36, 0, 0], [1.36, 0, 0], [1.36, 1.17, 0], [-1.36, 1.17, 0], [0, 0, 2.2, 1.1], STEEL);
  }
}

function cabin(s: Site) {
  // Old down-line staff box. The wire to the distant signal still
  // comes in under the sill. The opening faces the platform.
  const x = -17.6, z = 5.28;
  s.at('conc', x, TOP, z).box(2.24, 0.19, 2.15, STONE, GALV);
  s.at('paint', x, TOP + 2.86, z).rotateX(0.075).box(2.41, 0.129, 2.36, STEEL, GALV);
  s.at('brick', x, TOP + 0.19, z + 0.8).box(1.87, 2.72, 0.21, STEEL, STONE, 0.83);
  for (const side of [-1, 1]) {
    s.at('brick', x + side * 0.86, TOP + 0.19, z).box(0.23, 1.12, 1.6, STONE, PALE, 1);
    s.at('paint', x + side * 0.86, TOP + 1.31, z).box(0.31, 0.064, 1.8, GALV);
    for (const t of [-1, 0, 1]) s.at('paint', x + side * 0.86, TOP + 1.374, z + t * 0.76).box(0.09, 1.5, 0.075, PAINT);
    s.at('paint', x + side * 0.66, TOP + 0.19, z - 0.8).box(0.51, 2.64, 0.15, PAINT);
  }
  s.at('paint', x, TOP + 2.43, z - 0.8).box(1.14, 0.39, 0.16, STEEL);
  s.at('wood', x, TOP + 1.25, z + 0.46).box(1.58, 0.06, 0.44, STONE, PALE);
  s.at('paint', x - 0.14, TOP + 1.35, z + 0.63).box(0.58, 0.86, 0.16, DARK, STEEL);
  for (const side of [-1, 1]) {
    s.at('paint', x - 0.14 + side * 0.16, TOP + 1.57, z + 0.54).box(0.16, 0.25, 0.06, SOOT, STEEL);
    s.at('paint', x - 0.14 + side * 0.16, TOP + 1.93, z + 0.53).box(0.085, 0.12, 0.08, BLACK);
  }
  s.at('felt', x - 0.14, TOP + 1.11, z + 0.4).box(0.088, 0.77, 0.116, BLACK);
  s.at('paint', x - 0.14, TOP + 1.08, z + 0.46).box(0.18, 0.09, 0.15, SOOT);
  s.at('paint', x - 0.14, TOP + 1.78, z + 0.46).box(0.18, 0.11, 0.17, SOOT);
  s.at('glow', x, TOP + 2.69, z).box(0.54, 0.054, 0.14, [0.86, 0.96, 0.85]);
  s.light(s.p(x, TOP + 2.57, z), 5.6, [1.13, 1.35, 1.14]);
  return s.p(x - 0.14, TOP + 1.56, z + 0.42);
}

export function buildHalt(kit: Kit) {
  const s = new Site(kit, 'halt', 'halt', HALT.x, HALT.y, HALT.z, HALT.yaw);
  const e = kit.c.engine, a = e.audio;
  s.r = 90;
  track(s);
  verge(s);
  platform(s);
  seats(s);
  const ear = cabin(s);
  const head = -34;
  s.at('conc', head, -1.8, 2.62).box(0.84, 2, 0.8, STONE, STEEL);
  s.at('paint', head, 0.2, 2.62).prism(0.109, 0.085, 4.57, 7, { color: STEEL });
  s.at('paint', head, 4.29, 2.62).box(0.33, 0.92, 0.47, SOOT);
  for (const y of [4.53, 4.95]) {
    s.at('paint', head + 0.27, y + 0.104, 2.62).box(0.33, 0.041, 0.41, BLACK);
    s.at('paint', head + 0.15, y, 2.62).rotateZ(-Math.PI / 2).prism(0.13, 0.13, 0.08, 9, { color: BLACK, capTop: true });
  }
  s.at('glow', head + 0.23, 4.53, 2.62).rotateZ(-Math.PI / 2).prism(0.106, 0.106, 0.017, 9, { color: RED_LAMP, capTop: true });
  const signal = s.glow(s.p(head + 0.29, 4.53, 2.62), 0.34, RED_LAMP, 3);
  for (let i = -21; i < 23; i += 5) {
    const [x, y, z] = s.p(i, TOP, 4.8);
    s.floors.push({ x, z, r: 4.8, y0: y - 0.28, y1: y + 1.3, kind: 'concrete' });
  }
  const lights = [-3.5, 10.5].map((x) => {
    const at = s.p(x, TOP + 2.67, 4.2);
    s.light(at, 8.6, [1.21, 1.39, 1.23]);
    return s.glow(at, 0.9, [0.54, 0.68, 0.58], 7);
  });

  // You hear it first. All you see before the cut are the three
  // lamps coming through the mist and the light running up the rails.
  const front = [[0, 3.24], [-0.89, 1.37], [0.89, 1.37]].map(([z, y]) => {
    const g = s.glow(s.p(-54, y, z), z ? 0.47 : 1.26, [1.08, 1.08, 0.96], z ? 2.95 : 10);
    g.k = 0;
    return g;
  });
  const wash = s.lamp(s.p(-54, 2.2, 0), 18, [1.4, 1.34, 1.22], () => front[0].k);
  const move = (g: V3, along: number) => {
    g[0] = HALT.x + Math.cos(HALT.yaw) * along;
    g[2] = HALT.z - Math.sin(HALT.yaw) * along;
  };
  let waiting = -1;
  let picked = -Infinity;
  s.thing('receiver', 'Lift the receiver', ear, 0.38, () => {
    if (kit.sense.time - picked < 3) return;
    picked = kit.sense.time;
    a.noise({ dur: 0.057, f: [370, 197], gain: 0.113, pan: -0.13 });
    a.noise({ dur: 2.5, f: [3800, 2190], gain: 0.027, attack: 0.12, q: 3, pan: -0.42 });
    // The two low notes of the train's whistle, through the earpiece.
    for (const f of [246.94, 369.99]) a.tone({ f: [f, f * 0.982], type: 'sawtooth', dur: 1.14, gain: 0.034, lp: 910, at: 0.42, attack: 0.16, pan: -0.47, send: 0.6 });
    a.noise({ dur: 0.035, at: 2.4, f: 380, gain: 0.11, pan: -0.2 });
  }, 2.35);
  for (const x of [-3.5, 10.5]) {
    const seat = s.thing('bench-' + x, 'Wait on the bench', s.p(x, TOP + 0.58, 6), 0.91, () => {
      if (e.down || e.carried) return;
      e.sit(s.p(x, TOP + 0.05, 5.39), face - 60, -6);
      if (e.seated) waiting = 0;
    });
    seat.hidden = () => e.down || waiting >= 0;
  }
  s.tick = (dt, sense) => {
    const hum = noise2(sense.time * 4, 33, 9);
    lights[0].k = 0.81 + hum * 0.16;
    lights[1].k = hum > 0.83 ? 0.46 : 0.87;
    if (waiting < 0) return;
    if (!e.seated) {
      waiting = -1;
      signal.k = 1;
      for (const g of front) g.k = 0;
      return;
    }
    const t = waiting;
    waiting += dt;
    if (t < 2.6 && waiting >= 2.6) {
      a.noise({ f: [77, 243], gain: 0.092, type: 'lowpass', dur: 5.1, attack: 2.5, send: 0.69, pan: -0.53 });
      a.tone({ f: [42, 57], type: 'triangle', dur: 4.9, gain: 0.053, attack: 2.4, send: 0.42 });
    }
    if (t > 3.3) {
      const k = smooth(3.3, 8.2, waiting);
      kit.shake = Math.max(kit.shake, k * 0.41);
      signal.k = 1 - k;
      const along = -54 + 8.2 * (t - 3.3);
      move(wash.p, along + 10);
      for (let i = 0; i < front.length; i++) {
        const g = front[i], offset = i === 0 ? 0 : i === 1 ? -0.89 : 0.89;
        move(g.p, along);
        g.p[0] += Math.sin(HALT.yaw) * offset;
        g.p[2] += Math.cos(HALT.yaw) * offset;
        g.k = smooth(4, 8.2, waiting) * (i === 0 ? 1.65 : 0.93);
        for (const sp of g.s) kit.glows.pos(sp.id, ...g.p);
      }
      if (Math.floor(t * 1.87) !== Math.floor(waiting * 1.87)) for (const at of [0, 0.068])
        a.noise({ f: [742, 172], type: 'bandpass', gain: k * 0.083, q: 1.4, at, dur: 0.149, pan: k * 1.25 - 0.67, send: 0.85 });
    }
    if (waiting >= 8.2) {
      waiting = -1;
      signal.k = 1;
      e.onTravel?.('switchback', 'sleeper');
    }
  };
  s.finish();
  return s;
}
