// The old logging incline. Originally skids across the ravine,
// now a pair of wheelways over the cross timbers. It drops 41 metres
// in 158. The landing at the bottom runs on to the cabin and pier.
import { Mesh, type ShaderMaterial } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { play } from '../../engine/foley';
import { clamp, rad, rng, type RGB } from '../../engine/math';
import type { Shade } from '../../engine/shade';
import { psxMaterial } from '../../engine/shaders';
import type { Vehicle } from '../../engine/vehicle';
import type { Ctx } from './explore';
import { heightAt } from './terrain';
import { laid, layWay, offWay, rounded } from './ways';

export const TRESTLE = { top: [43.9, -3.3] as [number, number], foot: [-45.9, -133.3] as [number, number], width: 5, level: 8 };
export const TRACK_TOP: [number, number][] = [
  [17.6, -3.6], [22, 2.6], [29.5, 10.2], [36.5, 15.6], [43, 17.5], [47, 16.4],
  [49.9, 13.5], [51, 9.5], [49.6, 4.9], [46.6, 0.6],
];
export const TRACK_VALLEY: [number, number][] = [
  TRESTLE.foot, [-47.2, -139.2], [-43.8, -144.4], [-39.3, -145.8], [-30, -146], [-20, -145],
  [-10, -143.2], [-2, -142.6], [3.5, -144.5], [7, -152], [8.8, -162], [10.5, -176], [10.4, -190], [12.2, -199],
];

const [X, Z] = TRESTLE.top;
const [FX, FZ] = TRESTLE.foot;
const LENGTH = Math.hypot(FX - X, FZ - Z);
const DX = (FX - X) / LENGTH, DZ = (FZ - Z) / LENGTH;
const HEAD = Math.atan2(DX, DZ);
const SPANS = 22, SPAN = LENGTH / SPANS;
const W = TRESTLE.width;
const Y0 = Math.max(...[0, -2.7, -5.4].map(s => heightAt(X + DX * s, Z + DZ * s))) + 0.12;
const Y1 = Math.max(...[-2.5, 0, 2.5].map(u => heightAt(FX + u * DZ, FZ - u * DX))) + 0.085;
const SIDES = [-1, 1];
const DARK: RGB = [0.42, 0.38, 0.36];
const HEART: RGB = [0.62, 0.56, 0.5];
const SILVER: RGB = [0.94, 0.86, 0.76];
const IRON: RGB = [0.31, 0.29, 0.29];
const STONE: RGB = [0.696, 0.714, 0.744];

// The grade comes in gradually over the lip, and runs out into
// the grade of the track below. The wheels never meet a step.
export function deckY(s: number) {
  const u = clamp((s - TRESTLE.level) / (LENGTH - TRESTLE.level));
  const top = 0.16, foot = 0.08;
  const fall = u < top ? u * u / (2 * top) : u - top * 0.5;
  const toe = Math.max(0, u - 1 + foot);
  return Y0 + (Y1 - Y0) * (fall - 0.335 * toe * toe / foot) / (1 - top * 0.5 - 0.335 * foot);
}

const along = (x: number, z: number) => (x - X) * DX + (z - Z) * DZ;
const across = (x: number, z: number) => (x - X) * DZ - (z - Z) * DX;
const pt = (s: number, u: number, y: number): V3 => [X + DX * s + DZ * u, y, Z + DZ * s - DX * u];
const onDeck = (s: number, u: number, lift = 0) => pt(s, u, deckY(s) + lift);
const at = (b: Builder, s: number, u: number, y: number) => b.reset().translate(...pt(s, u, y)).rotateY(HEAD);

function beam(b: Builder, a: V3, p: V3, w: number, colour = DARK, end = HEART) {
  const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2];
  b.reset().translate(...a).rotateY(Math.atan2(x, z)).rotateX(Math.atan2(Math.hypot(x, z), y))
    .box(w, Math.hypot(x, y, z), w, colour, end, 0.56);
}

function supports(c: Ctx, b: Builder, shoes: Builder, shade: Shade) {
  let prior = -Infinity;
  for (let i = 1; i < SPANS; i++) {
    const s = i * SPAN, cap = deckY(s) - 0.78;
    const feet: number[] = [];
    // The upper end crosses the cliff obliquely. Each bent has four
    // posts of different lengths, each with its own bearing on rock.
    for (const u of [-2.08, -0.774, 0.774, 2.08]) {
      const [x, , z] = pt(s, u, 0);
      const ground = c.solid.floor(x, z, 1e8);
      const y = ground > -1e8 ? ground : heightAt(x, z);
      feet.push(y);
      if (y >= cap) continue;
      // Rough rock here. The piers go well into it, especially on
      // the face of the cliff. The sills are clear of wet ground.
      const shoe = Math.min(cap, y + 0.41);
      at(shoes, s, u, y - 1.7).box(0.822, shoe - y + 1.7, 0.87, IRON, STONE);
      at(shoes, s, u, shoe).box(0.62, 0.092, 0.67, DARK, STONE);
      if (cap > shoe) at(b, s, u, shoe).box(0.355, cap - shoe, 0.355, DARK, HEART, 0.46);
      if (y < cap - 1.38) c.solid.circle(x, z, 0.239, y - 1.1, cap - 1.38);
      shade.press(x, z, 1.37, 1.29, 0.72);
    }
    const [x, , z] = pt(s, 0, 0);
    shade.press(x, z, 5.2, SPAN * 1.21, 0.39, HEAD);
    at(b, s, 0, cap - 0.291).box(W + 0.37, 0.382, 0.51, DARK, HEART, 0.51);
    // The posts carry the deck. Cross bracing keeps a bent from
    // racking. Tie the bents to each other down both outside faces.
    const depth = cap - Math.min(...feet);
    const tiers = Math.max(1, Math.round(depth / 4.65));
    for (let t = 0; t < tiers && depth > 2.4; t++) {
      const low = cap - 0.22 - (t + 1) * (depth - 0.78) / tiers;
      const high = cap - 0.22 - t * (depth - 0.78) / tiers;
      at(b, s + 0.195, 0, low - 0.108).box(4.622, 0.216, 0.103, DARK, HEART);
      for (const side of SIDES) {
        beam(b, pt(s + 0.257 * side, -2.09 * side, low), pt(s + 0.257 * side, 2.09 * side, high), 0.155, HEART, SILVER);
        const u = side * 2.303;
        const prev = s - SPAN;
        const other = i % 2 ? low : high;
        if (other - cap > -prior + 0.38) {
          beam(b, pt(s, u, i % 2 ? high : low), pt(prev, u, deckY(prev) - 0.78 + other - cap), 0.148);
        }
      }
    }
    prior = depth;
  }
}

function boards(built: number[][], walk: Builder, wood: Builder, iron: Builder, wear: Builder) {
  const random = rng(9617);
  for (let i = 0; i < SPANS; i++) {
    const a = i * SPAN, b = (i + 1) * SPAN;
    const y = (deckY(a) + deckY(b)) / 2;
    const fall = deckY(a) - deckY(b);
    const theta = Math.atan2(fall, SPAN), len = Math.hypot(SPAN, fall);
    const mid = (m: Builder, u: number, lift: number) => at(m, (a + b) / 2, 0, y).rotateX(theta).translate(u, lift, 0);
    mid(wood, 0, -0.287).box(W, 0.247, len + 0.047, DARK, HEART, 0.4);
    // One continuous floor. The ends of a row of boxes would catch
    // the truck's chin on the climb back up.
    walk.reset().quad(onDeck(a, -W / 2), onDeck(a, W / 2), onDeck(b, W / 2), onDeck(b, -W / 2));
    for (const side of SIDES) {
      const rx = side * (W / 2 - 0.12);
      for (const u of [0.774, 2.08]) mid(wood, u * side, -0.768).box(0.317, 0.492, len + 0.096, DARK, HEART, 0.41);
      mid(wood, rx, -0.071).box(0.237, 0.272, len + 0.051, DARK, HEART);
      for (const h of [0.50, 1]) mid(wood, rx, h).box(0.112, 0.111, len + 0.06, HEART, SILVER, 0.62);
      for (let j = 0; j < (i === SPANS - 1 ? 4 : 3); j++) {
        const k = j / 3, s = a + k * SPAN, top = deckY(a) - fall * k;
        at(wood, s, rx, top - 0.24).box(0.167, 1.447, 0.174, DARK, SILVER);
        at(iron, s, rx, top + 0.12).box(0.18, 0.124, 0.21, IRON);
        if (j === 0 || j === 3) {
          at(iron, s, rx, top + 1.182).box(0.223, 0.057, 0.227, IRON, STONE);
          at(iron, s, rx, top + 0.838).box(0.127, 0.121, 0.209, [1.33, 0.852, 0.338]);
        }
      }
      walk.reset().quad(onDeck(a, rx, 0.05), onDeck(b, rx, 0.05), onDeck(b, rx, 1.12), onDeck(a, rx, 1.12));
      // Running planks in pairs. The end grain blackens in the wet.
      for (const u of [0.577, 0.975]) {
        mid(wood, u * side, -0.084).box(0.387, 0.088, len - 0.018, DARK, u < 0.65 ? SILVER : [0.86, 0.781, 0.694], 0.61);
        for (const j of [-1, 1]) {
          const h = j * (len / 2 - (u < 0.65 ? 0.012 : 0.146));
          mid(wear, u * side, 0.01).translate(0, 0, h)
            .quad([-0.19, 0, 0.019], [0.19, 0, 0.019], [0.19, 0, -0.019], [-0.19, 0, -0.019], [0, 0, 1, 1], IRON);
        }
      }
    }
    for (let j = 0; j < 22; j++) {
      const z = len * (j / 22 - 0.5);
      const hi = z + len / 22 - 0.013, light = 0.714 + random() * 0.108;
      const u = (random() - 0.5) * 0.035;
      mid(wood, u, -0.034).quad([-2.5, 0, hi], [2.5, 0, hi], [2.5, 0, z], [-2.5, 0, z],
        [0, 0, 1.5, 0.35], [light, light * 0.941, light * 0.87]);
    }
  }
  // The boards bed into a stone apron at either end.
  at(wood, -2.6, 0, Y0 - 0.35).box(W, 0.36, 5.4, HEART, SILVER, 0.3);
  // One short bevel at the head, and a much longer apron across
  // the camber at the foot. Lay it onto the ground on both sides.
  const bevel = (s: number, end: number, height: number) => {
    const edge = (u: number) => {
      const [x, , z] = pt(end, u, 0);
      return pt(end, u, heightAt(x, z) + 0.027);
    };
    for (let x = -2.5; x < 2.5; x += 0.5) {
      const a = end < s ? x : x + 0.5;
      const b = end < s ? x + 0.5 : x;
      const corners: [V3, V3, V3, V3] = [pt(s, a, height), pt(s, b, height), edge(b), edge(a)];
      walk.reset().quad(...corners);
      wood.reset().quad(...corners, [x, 0, x + 0.5, 1.6], HEART, HEART, SILVER, SILVER);
    }
    for (const u of [-2.5, 2.5]) {
      const [x, y, z] = edge(u);
      const a = pt(s, u, height), b = pt(s, u, height - 0.735);
      if (u * (end - s) > 0) wood.reset().quad(b, a, [x, y, z], [x, y - 0.736, z], [0, 0, 0.39, 1.9], DARK);
      else wood.reset().quad(a, b, [x, y - 0.736, z], [x, y, z], [0, 0, 0.39, 1.9], DARK);
    }
  };
  bevel(-5.3, -6.5, Y0 + 0.01);
  bevel(LENGTH, LENGTH + 4.6, Y1 + 0.002);
  at(walk, -2.6, 0, Y0 - 0.19).box(W, 0.2, 5.4);
  built.push([X - DX * 2.6, Z - DZ * 2.6, HEAD, W / 2, 2.8, Y0 - 0.6, Y0 + 0.8]);
}

// A steep-descent pictogram on the approach.
function sign(c: Ctx, wood: Builder, plate: Builder) {
  const [x, , z] = pt(-5.2, 3.457, 0);
  const y = heightAt(x, z);
  at(wood, -5.2, 3.457, y - 0.37).box(0.142, 2.74, 0.141, DARK, SILVER);
  c.solid.circle(x, z, 0.082, y, y + 2.37);
  const face = () => at(plate, -5.2, 3.457, y + 1.946).rotateY(Math.PI + 0.18).translate(0, 0, 0.092);
  const ink: RGB = [0.115, 0.098, 0.109];
  const ochre: RGB = [1.124, 0.748, 0.265];
  face().rotateZ(Math.PI / 4).translate(0, -0.421, 0).box(0.842, 0.842, 0.051, IRON);
  face().rotateZ(Math.PI / 4).translate(0, -0.394, 0.028).box(0.788, 0.788, 0.025, ochre);
  const tilt = () => face().translate(0, -0.064, 0.046).rotateZ(-0.41);
  tilt().translate(0, -0.072, 0).box(0.651, 0.041, 0.027, ink);
  tilt().translate(-0.037, 0.017, 0).box(0.412, 0.118, 0.027, ink);
  tilt().translate(0.1, 0.087, 0).box(0.113, 0.116, 0.029, ink);
  tilt().translate(0.209, 0.016, 0).box(0.088, 0.088, 0.029, ink);
  for (const u of [-0.162, 0.153]) tilt().translate(u, 0.026, 0.019).rotateX(Math.PI / 2)
    .prism(0.054, 0.054, 0.015, 7, { color: ink, capTop: true });
}

function tracks(c: Ctx, bed: Builder, ruts: Builder) {
  const ground = (x: number, z: number) => {
    const y = c.solid.floor(x, z, 1e8);
    return y > -1e8 ? y : heightAt(x, z);
  };
  const random = rng(902);
  for (const track of [TRACK_TOP, TRACK_VALLEY]) {
    const top = track === TRACK_TOP;
    const path = rounded(track, 0.745).filter(([x, z]) => top ? along(x, z) < -6.36 : along(x, z) > LENGTH + 4.25);
    layWay(bed, path, { half: 1.153, ground, fire: [c.fire.x, c.fire.z], seed: top ? 731 : 314, wear: 0.739,
      gravel: true, fadeIn: top ? 3.15 : 1.36, fadeOut: top ? 1.5 : 4.1 });
    for (const side of SIDES) {
      let prev: [V3, V3] | undefined;
      path.forEach(([x, z], i) => {
        const [nx, nz] = path[Math.min(i + 1, path.length - 1)];
        const [px, pz] = path[Math.max(i - 1, 0)];
        const w = Math.hypot(nx - px, nz - pz);
        const edge = (off: number): V3 => {
          const u = 0.768 * side + off;
          const a = x + (nz - pz) * u / w, b = z - (nx - px) * u / w;
          return [a, ground(a, b) + 0.082, b];
        };
        const cur: [V3, V3] = [edge(-0.134 - random() * 0.085), edge(0.126 + random() * 0.094)];
        const light = 0.463 + random() * 0.114;
        if (prev) ruts.quad(prev[1], prev[0], cur[0], cur[1], [0, i * 0.4, 0.3, i * 0.4 + 0.4],
          [light, 0.862 * light, 0.777 * light]);
        prev = cur;
      });
    }
  }
}

export class Trestle {
  private joints = [NaN, NaN];

  constructor(private c: Ctx, shade: Shade, meshes: Mesh[], built: number[][]) {
    const wood = new Builder(), shoes = new Builder(), iron = new Builder(), paint = new Builder();
    const walk = new Builder(), bed = new Builder(), ruts = new Builder(), wear = new Builder();
    tracks(c, bed, ruts);
    boards(built, walk, wood, iron, wear);
    supports(c, wood, shoes, shade);
    for (const [s, y] of [[-2.74, Y0], [LENGTH - 0.786, Y1]]) {
      at(shoes, s, 0, y - 1.733).box(5.278, 1.56, 1.45, IRON, STONE);
      const [x, , z] = pt(s, 0, 0);
      shade.press(x, z, 4.3, 5, 0.53, HEAD);
    }
    sign(c, wood, paint);

    const shared = c.engine.shared;
    const add = (b: Builder, mat: ShaderMaterial) => {
      const m = new Mesh(b.build(), mat);
      m.frustumCulled = false;
      c.root.add(m);
      meshes.push(m);
    };
    const painted = { vertexColors: true, roadShade: true, texFade: [80, 260] as [number, number] };
    add(wood, psxMaterial(shared, { map: c.tex.wood, ...painted }));
    add(shoes, psxMaterial(shared, { map: c.tex.stone, vertexColors: true }));
    add(iron, psxMaterial(shared, { map: c.tex.metal, vertexColors: true }));
    add(paint, psxMaterial(shared, { map: c.tex.white, vertexColors: true, tint: [2.04, 2.04, 1.573] }));
    add(wear, laid(psxMaterial(shared, { map: c.tex.white, ...painted }), 1.5));
    const gravel = () => psxMaterial(shared, { map: c.tex.ground, shade, twoSided: true, ...painted });
    add(bed, laid(gravel(), 2.5));
    add(ruts, laid(gravel(), 3.5));
    const ghost = new Mesh(walk.build());
    c.solid.add(ghost);
    ghost.geometry.dispose();
  }

  spans(x: number, z: number, y: number) {
    const s = along(x, z);
    return s > -6.5 && s < LENGTH + 4.6 && Math.abs(across(x, z)) < W / 2 + 0.2 && Math.abs(y - deckY(s)) < 1.27;
  }

  track(x: number, z: number) {
    if (z > -4.6 && z < 19.5 && x > 16 && x < 53) return offWay(TRACK_TOP, x, z) < 1.177;
    return z < -132 && z > -200.2 && x > -49 && x < 14 && offWay(TRACK_VALLEY, x, z) < 1.177;
  }

  // Each axle strikes its own joint. Braking changes the distance
  // between the two sounds, as does taking the ramp backwards.
  tick(v: Vehicle | null) {
    if (!v || v.o.kind !== 'car' || v.airborne || v.over || !this.spans(v.x, v.z, v.y)) {
      this.joints.fill(NaN);
      return;
    }
    const s = along(v.x, v.z);
    const yaw = rad(v.heading);
    const dir = (Math.sin(yaw) * DX - Math.cos(yaw) * DZ) * Math.cos(v.pitch);
    for (let i = 0; i < 2; i++) {
      const x = s + (i ? -1 : 1) * dir * v.o.axles[i];
      const n = Math.floor(x / SPAN);
      const prev = this.joints[i];
      this.joints[i] = n;
      const gain = clamp(Math.abs(v.speed) * 0.067);
      if (!isFinite(prev) || prev === n || gain < 0.076) continue;
      play(this.c.engine.audio, 'trestle', 0.646, m => {
        m.ring(0, 93 + m.r() * 3, 0.104, 0.91, 0.17);
        m.ring(0.013, 143, 0.059, 0.39, 0.086);
        m.noise(0, 648, 1.6, 0.065, 0.446);
        m.noise(0.009, 1798, 1.32, 0.031, 0.143);
        m.ring(0.037, 316, 0.027, 0.231, 0.136);
        m.noise(0.034, 287, 0.7, 0.157, 0.146);
        m.grit(0.023, 0.19, 7, 2578, 0.088);
      }, gain * (i ? 0.132 : 0.116), i ? 0.141 : -0.062, 0.112, (i ? 0.926 : 1.06) + n % 4 * 0.024);
    }
  }
}
