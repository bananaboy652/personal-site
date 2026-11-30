// THE PICKUP
// A small old farm pickup, its ochre paint gone flat in the sun, left under
// the pines at the back of the camp, off to the right of where the page's view
// ends. It is there to be driven: the engine's Vehicle does the driving
// (weight, springs, gears and noise are its own, see engine/vehicle.ts); this
// is the truck itself, its lamps, and the inside of its cab.
//
// It is made the way a car was made for a console of that time: not out of
// blocks, but out of a few flat panels cut to its outline. Its sides are one
// sheet with an arch cut out over each wheel; the bonnet falls to the nose,
// the windscreen leans back, the cab narrows to its roof.
//
// Whoever drives it is seen at the wheel from outside, so the cab is a real
// one: a tub with a bench in it, pillars with glass that can be seen through,
// and a roof high enough to sit under.
//
// The model stands on its wheels at its own origin with its nose down -Z.
import { type DataTexture, Group, Mesh, type Object3D, type ShaderMaterial, Vector3 } from 'three';
import { spotLight } from '../../engine/atmos';
import { Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import type { Engine } from '../../engine/engine';
import type { GlowBatch } from '../../engine/fx';
import { type RGB, clamp, hash2, lerp, mixRGB, noise2 } from '../../engine/math';
import { Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { type Textures, makeTexture } from '../../engine/textures';

/** how far ahead of and behind the middle the axles are, half the distance between the wheels, and their radius */
const AXLES: [number, number] = [1.3, 1.28];
const TRACK = 0.74;
const WHEEL = 0.33;

/** Along its length: the nose, the foot of the windscreen, the front and the back of the roof, the back of the cab, the tailgate. */
const NOSE = -2.08;
const SCUTTLE = -0.9;
const SCREEN = -0.36;
const BACKLIGHT = 0.42;
const CAB = 0.5;
const TAIL = 2.12;
/** Up it: the sills, the line along the top of its sides, the edge of the roof. */
const SILL = 0.36;
const BELT = 0.96;
const ROOF = 1.64;
/** Across it (half widths): the body, the foot of the glasshouse, the roof. */
const BODY = 0.82;
const GLASS = 0.79;
const TOP = 0.64;
/** where its lamps are: a headlamp and a tail lamp (the other of each is across from it) */
const HEAD: V3 = [0.51, 0.66, NOSE];
const REAR: V3 = [0.73, 0.72, TAIL];

const PAINT: RGB = [0.92, 0.76, 0.46];
const PAINT_HI: RGB = [1.06, 0.93, 0.62];
const PAINT_LO: RGB = [0.58, 0.42, 0.27];
const STEEL: RGB = [0.66, 0.69, 0.74];
const STEEL_LO: RGB = [0.4, 0.42, 0.46];
const RIM: RGB = [1.05, 1.0, 0.9];
const RIM_LO: RGB = [0.78, 0.74, 0.66];
const BLACK: RGB = [0.2, 0.2, 0.23];
const DARK: RGB = [0.1, 0.1, 0.12];
const LINING: RGB = [0.8, 0.76, 0.66];
const UP: V3 = [0, 1, 0];

/** Paintwork: flat and faded, chipped here and there. It is grey, so that the colour comes from the model. */
function paint(): DataTexture {
  return makeTexture(32, 32, (x, y) => {
    const n = noise2(x / 5, y / 5, 71, 6);
    const chip = hash2(x, y, 17) > 0.992 ? 1 : 0;
    const k = 0.84 + n * 0.16 + ((x + y) & 1) * 0.015;
    // worn spots go dull and a little brown
    return chip ? [k * 0.76, k * 0.66, k * 0.58] : [k, k, k];
  });
}

/** Window glass: dark, with the sky lying across it in a streak. */
function glass(): DataTexture {
  return makeTexture(16, 16, (x, y) => {
    const s = (x + y) % 16;
    const streak = s === 9 || s === 10 || s === 13 ? 1 : 0;
    const k = 0.75 + streak * 0.55 + hash2(x, y, 4) * 0.08;
    return [k, k, k * 1.04];
  });
}

/** A tyre: round the tread it is grooved; on its wall it is plain. */
function rubber(): DataTexture {
  return makeTexture(16, 16, (x, y) => {
    const groove = x % 4 === 0 || (y % 8 === 3 && x % 8 < 5) ? 1 : 0;
    const k = 0.8 - groove * 0.35 + hash2(x, y, 9) * 0.12;
    return [k, k, k];
  });
}

/** The paint at a height: rusty and dull down by the sills, bleached along the top. */
function paintAt(p: V3): RGB {
  const k = clamp((p[1] - SILL) / (ROOF - SILL));
  return k < 0.3 ? mixRGB(PAINT_LO, PAINT, k / 0.3) : mixRGB(PAINT, PAINT_HI, (k - 0.3) / 0.7);
}

/** One flat panel: three corners or more, in order round its edge, turned to face the way `out` points
 *  whichever way round they are given. `tone` is its colour, or its colour at each corner. The texture is
 *  laid across it by the metre. */
function panel(b: Builder, pts: V3[], out: V3, tone: RGB | ((p: V3) => RGB)) {
  const [a, c, d] = [pts[0], pts[1], pts[2]];
  const nx = (c[1] - a[1]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[1] - a[1]);
  const ny = (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]);
  const nz = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
  const q = nx * out[0] + ny * out[1] + nz * out[2] >= 0 ? pts : [...pts].reverse();
  const [ax, ay, az] = [Math.abs(out[0]), Math.abs(out[1]), Math.abs(out[2])];
  const uv = (p: V3): [number, number] => (ax >= ay && ax >= az ? [p[2], p[1]] : ay >= az ? [p[0], p[2]] : [p[0], p[1]]);
  const col = (p: V3) => (typeof tone === 'function' ? tone(p) : tone);
  // (its corners are given in the truck's own space, whatever the builder was last turned to)
  b.reset();
  for (let i = 1; i + 1 < q.length; i++) b.tri(q[0], q[i], q[i + 1], uv(q[0]), uv(q[i]), uv(q[i + 1]), col(q[0]), col(q[i]), col(q[i + 1]));
}

/** A bar with a flat top and bottom: an outline seen from above ([x, z], in order round it), stood between two heights. */
function bar(b: Builder, outline: [number, number][], y0: number, y1: number, lo: RGB, hi: RGB) {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
  const cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
  outline.forEach(([x, z], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length];
    panel(b, [[x, y0, z], [x1, y0, z1], [x1, y1, z1], [x, y1, z]], [(x + x1) / 2 - cx, 0, (z + z1) / 2 - cz], (p) => (p[1] > (y0 + y1) / 2 ? hi : lo));
  });
  panel(b, outline.map(([x, z]): V3 => [x, y1, z]), UP, hi);
  panel(b, outline.map(([x, z]): V3 => [x, y0, z]), [0, -1, 0], lo);
}

export class Pickup {
  readonly vehicle: Vehicle;
  readonly group = new Group();
  private cabin: Mesh[] = [];
  private panes: Mesh;
  private head: ShaderMaterial;
  private tail: ShaderMaterial;
  private glows: number[];
  private owned: DataTexture[];
  private lit = 0;
  private stop = 0;
  private tmp = new Vector3();
  private dir = new Vector3();

  /** `x, y, z` is where it is parked (y the ground there) and `heading` the way it faces, in degrees
   *  like a walker's yaw. `spot` is which of the level's two cones of light its headlamps may use. */
  constructor(private engine: Engine, root: Object3D, tex: Textures, private glowBatch: GlowBatch, x: number, y: number, z: number, heading: number, private spot = 0) {
    const shared = engine.shared;
    const paintTex = paint();
    const glassTex = glass();
    const rubberTex = rubber();
    this.owned = [paintTex, glassTex, rubberTex];
    const body = new Builder();
    const wood = new Builder();
    const pane = new Builder();
    const lampF = new Builder();
    const lampR = new Builder();
    const inside = new Builder();

    /* ---- its sides: one sheet each, from the nose to the tail ---- */
    /** half its width along its length: it draws in a little to the nose */
    const wide = (z: number) => (z < -1.78 ? lerp(0.72, BODY, (z - NOSE) / (-1.78 - NOSE)) : BODY);
    /** the top edge of the sheet: the wings climb from the nose to the foot of the windscreen, and it runs level from there */
    const top = (z: number) => (z < SCUTTLE ? lerp(0.78, BELT, (z - NOSE) / (SCUTTLE - NOSE)) : BELT);
    /** the bottom edge: the sills, swept up a little at either end, with an arch cut out over each wheel */
    const ARCH = WHEEL + 0.11;
    const arches = [-AXLES[0], AXLES[1]].map((zc) =>
      [0, 1, 2, 3, 4, 5, 6].map((i): [number, number] => {
        const a = Math.PI * (1 - i / 6);
        return [zc + Math.cos(a) * ARCH, Math.max(SILL, WHEEL + Math.sin(a) * ARCH)];
      }),
    );
    const under: [number, number][] = [[NOSE, 0.46], ...arches[0], ...arches[1], [TAIL, 0.46]];
    const low = (z: number) => {
      for (let i = 0; i + 1 < under.length; i++) if (z <= under[i + 1][0]) return lerp(under[i][1], under[i + 1][1], (z - under[i][0]) / (under[i + 1][0] - under[i][0]));
      return under[under.length - 1][1];
    };
    const stations = [...under.map((p) => p[0]), -1.78, SCUTTLE].sort((a, b) => a - b);
    for (const s of [-1, 1]) {
      for (let i = 0; i + 1 < stations.length; i++) {
        const [z0, z1] = [stations[i], stations[i + 1]];
        panel(body, [[s * wide(z0), low(z0), z0], [s * wide(z1), low(z1), z1], [s * wide(z1), top(z1), z1], [s * wide(z0), top(z0), z0]], [s, 0, 0], paintAt);
      }
      arches.forEach((arch, k) => {
        const zc = k ? AXLES[1] : -AXLES[0];
        /** a point of the arch, moved out from the hub by a share of its radius, so far from the middle of the truck */
        const at = (i: number, grow: number, x: number): V3 => [s * x, WHEEL + (arch[i][1] - WHEEL) * grow, zc + (arch[i][0] - zc) * grow];
        for (let i = 0; i < 6; i++) {
          // (which way is out from the hub, here)
          const oy = (arch[i][1] + arch[i + 1][1]) / 2 - WHEEL;
          const oz = (arch[i][0] + arch[i + 1][0]) / 2 - zc;
          // a lip round the arch, standing out from the sheet: a ridge with an underside and a top
          panel(body, [at(i, 1, BODY), at(i + 1, 1, BODY), at(i + 1, 1.09, BODY + 0.05), at(i, 1.09, BODY + 0.05)], [s * 0.4, -oy, -oz], paintAt);
          panel(body, [at(i, 1.09, BODY + 0.05), at(i + 1, 1.09, BODY + 0.05), at(i + 1, 1.24, BODY), at(i, 1.24, BODY)], [s, oy, oz], PAINT_HI);
          // and the dark of the housing behind the wheel
          panel(body, [at(i, 1, BODY), at(i + 1, 1, BODY), at(i + 1, 1, 0.56), at(i, 1, 0.56)], [0, -oy, -oz], DARK);
          panel(body, [[s * 0.56, WHEEL, zc], at(i, 1, 0.56), at(i + 1, 1, 0.56)], [s, 0, 0], DARK);
        }
      });
    }

    /* ---- the nose ---- */
    /** the bonnet's edge at a place along it: half its width, and its height. It falls toward the nose. */
    const deck = (z: number): [number, number] => {
      const k = (z - NOSE) / (SCUTTLE - NOSE);
      return [lerp(0.6, 0.68, k), lerp(0.88, BELT, k)];
    };
    const hood = [NOSE, -1.78, SCUTTLE];
    for (let i = 0; i + 1 < hood.length; i++) {
      const [z0, z1] = [hood[i], hood[i + 1]];
      const [x0, y0] = deck(z0);
      const [x1, y1] = deck(z1);
      panel(body, [[-x0, y0, z0], [x0, y0, z0], [x1, y1, z1], [-x1, y1, z1]], UP, PAINT_HI);
      // a slope from the bonnet down to the top of each wing
      for (const s of [-1, 1]) panel(body, [[s * x0, y0, z0], [s * x1, y1, z1], [s * wide(z1), top(z1), z1], [s * wide(z0), top(z0), z0]], [s, 1, 0], paintAt);
    }
    // its face: flat, with the top corners cut off; and what is under its chin
    const [fx, fy] = deck(NOSE);
    panel(body, [[-0.72, 0.46, NOSE], [0.72, 0.46, NOSE], [0.72, 0.78, NOSE], [fx, fy, NOSE], [-fx, fy, NOSE], [-0.72, 0.78, NOSE]], [0, 0, -1], paintAt);
    panel(body, [[-0.72, 0.46, NOSE], [0.72, 0.46, NOSE], [0.56, 0.32, -1.8], [-0.56, 0.32, -1.8]], [0, -1, -0.4], DARK);
    // the grille: one dark panel across the face with a few bars in it, and a round lamp set in either end
    const zf = NOSE - 0.012;
    panel(body, [[-0.66, 0.52, zf], [0.66, 0.52, zf], [0.66, 0.8, zf], [-0.66, 0.8, zf]], [0, 0, -1], [0.13, 0.13, 0.15]);
    for (let i = 0; i < 3; i++) panel(body, [[-0.36, 0.575 + i * 0.075, zf - 0.006], [0.36, 0.575 + i * 0.075, zf - 0.006], [0.36, 0.605 + i * 0.075, zf - 0.006], [-0.36, 0.605 + i * 0.075, zf - 0.006]], [0, 0, -1], STEEL_LO);
    for (const s of [-1, 1]) {
      body.reset().translate(s * HEAD[0], HEAD[1], zf).rotateX(-Math.PI / 2).prism(0.132, 0.106, 0.022, 8, { color: STEEL_LO, colorTop: STEEL });
      lampF.reset().translate(s * HEAD[0], HEAD[1], zf - 0.006).rotateX(-Math.PI / 2).prism(0.104, 0.104, 0.012, 8, { capTop: true });
      // a small amber lamp under it
      lampR.reset().translate(s * HEAD[0], 0.53, zf - 0.012).box(0.14, 0.035, 0.02, [1.4, 0.7, 0.2]);
    }
    // bumpers: a plain steel bar across each end, its corners turned back; a plate on each
    bar(body, [[-0.86, NOSE + 0.05], [-0.86, NOSE - 0.01], [-0.66, NOSE - 0.13], [0.66, NOSE - 0.13], [0.86, NOSE - 0.01], [0.86, NOSE + 0.05]], 0.37, 0.5, STEEL_LO, STEEL);
    bar(body, [[-0.86, TAIL - 0.04], [-0.86, TAIL + 0.03], [-0.7, TAIL + 0.14], [0.7, TAIL + 0.14], [0.86, TAIL + 0.03], [0.86, TAIL - 0.04]], 0.35, 0.47, STEEL_LO, STEEL);
    panel(body, [[-0.15, 0.385, NOSE - 0.138], [0.15, 0.385, NOSE - 0.138], [0.15, 0.485, NOSE - 0.138], [-0.15, 0.485, NOSE - 0.138]], [0, 0, -1], [1.3, 1.25, 1.0]);
    panel(body, [[-0.15, 0.36, TAIL + 0.148], [0.15, 0.36, TAIL + 0.148], [0.15, 0.46, TAIL + 0.148], [-0.15, 0.46, TAIL + 0.148]], [0, 0, 1], [1.3, 1.25, 1.0]);

    /* ---- the cab ---- */
    /** A point of the glasshouse: `u` across it (-1 its left side, 1 its right), `v` up it (0 on the belt
     *  line, 1 at the roof), `t` along it (0 at the windscreen, 1 at the back). The screen leans back, the
     *  back leans forward a little and the sides lean in, so it is narrower and shorter at the roof. */
    const gh = (u: number, v: number, t: number): V3 => [u * lerp(GLASS, TOP, v), lerp(BELT, ROOF, v), lerp(lerp(SCUTTLE, SCREEN, v), lerp(CAB, BACKLIGHT, v), t)];
    /** A wall with a window in it: what lies between its four corners and the four corners of the opening
     *  (both in the same order round), and the glass. It is given a back as well, a finger's width in, for
     *  whoever looks out through the cab from the far side. */
    const wall = (outer: V3[], hole: V3[], out: V3) => {
      const back = (p: V3): V3 => [p[0] - out[0] * 0.012, p[1] - out[1] * 0.012, p[2] - out[2] * 0.012];
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        panel(body, [outer[k], outer[n], hole[n], hole[k]], out, paintAt);
        panel(inside, [back(outer[k]), back(outer[n]), back(hole[n]), back(hole[k])], [-out[0], -out[1], -out[2]], LINING);
      }
      pane.quad(hole[0], hole[1], hole[2], hole[3], [0, 0, 2.4, 1]);
    };
    wall([gh(-1, 0, 0), gh(1, 0, 0), gh(1, 1, 0), gh(-1, 1, 0)], [gh(-0.9, 0.1, 0), gh(0.9, 0.1, 0), gh(0.88, 0.9, 0), gh(-0.88, 0.9, 0)], [0, 0.62, -0.78]);
    wall([gh(-1, 0, 1), gh(1, 0, 1), gh(1, 1, 1), gh(-1, 1, 1)], [gh(-0.74, 0.16, 1), gh(0.74, 0.16, 1), gh(0.72, 0.86, 1), gh(-0.72, 0.86, 1)], [0, 0.12, 0.99]);
    for (const s of [-1, 1]) {
      wall([gh(s, 0, 0), gh(s, 0, 1), gh(s, 1, 1), gh(s, 1, 0)], [gh(s, 0.09, 0.09), gh(s, 0.09, 0.93), gh(s, 0.9, 0.93), gh(s, 0.9, 0.09)], [s * 0.98, 0.22, 0]);
      // the ledge the glasshouse stands on
      panel(body, [[s * BODY, BELT, SCUTTLE], [s * BODY, BELT, CAB], [s * GLASS, BELT, CAB], [s * GLASS, BELT, SCUTTLE]], UP, PAINT_HI);
      // the line of the door, and its handle
      for (const dz of [SCUTTLE + 0.06, CAB - 0.07]) body.reset().translate(s * (BODY + 0.006), 0.4, dz).box(0.012, BELT - 0.42, 0.02, [0.4, 0.28, 0.16]);
      body.reset().translate(s * (BODY + 0.014), 0.82, 0.26).box(0.028, 0.035, 0.13, STEEL_LO, STEEL, 2);
      // a mirror on a stalk
      body.reset().translate(s * (BODY + 0.05), BELT + 0.02, SCUTTLE + 0.18).box(0.14, 0.02, 0.02, BLACK);
      body.reset().translate(s * (BODY + 0.13), BELT - 0.03, SCUTTLE + 0.18).box(0.03, 0.13, 0.1, BLACK, STEEL_LO, 2);
    }
    // the roof: its edge, and a low crown inside that
    const eave = [gh(-1, 1, 0), gh(1, 1, 0), gh(1, 1, 1), gh(-1, 1, 1)];
    const crown: V3[] = [[-0.55, ROOF + 0.045, SCREEN + 0.11], [0.55, ROOF + 0.045, SCREEN + 0.11], [0.55, ROOF + 0.045, BACKLIGHT - 0.09], [-0.55, ROOF + 0.045, BACKLIGHT - 0.09]];
    for (let k = 0; k < 4; k++) panel(body, [eave[k], eave[(k + 1) % 4], crown[(k + 1) % 4], crown[k]], UP, PAINT_HI);
    panel(body, crown, UP, PAINT_HI);

    /* ---- the bed ---- */
    const INNER = 0.73;                       // half the width of the bed inside
    const BED = 0.58;                         // its floor
    const [bF, bR] = [CAB + 0.06, TAIL - 0.06];
    for (const s of [-1, 1]) {
      // a rail along the top of each side, and the inside of the side under it
      panel(body, [[s * BODY, BELT, CAB], [s * BODY, BELT, TAIL], [s * INNER, BELT, TAIL], [s * INNER, BELT, CAB]], UP, PAINT_HI);
      panel(body, [[s * INNER, BED, bF], [s * INNER, BED, bR], [s * INNER, BELT, bR], [s * INNER, BELT, bF]], [-s, 0, 0], paintAt);
      // the hump of the wheel housing, inside
      body.reset().translate(s * (INNER - 0.085), BED, AXLES[1]).box(0.17, 0.25, 0.98, PAINT_LO, PAINT, 1);
      // tail lamps: a red one on each corner
      lampR.reset().translate(s * REAR[0], REAR[1] - 0.12, TAIL + 0.004).box(0.1, 0.24, 0.02, [1.5, 0.16, 0.1]);
    }
    // the wall behind the cab and the tailgate: each has a top, an inside and (the tailgate) an outside
    panel(body, [[-INNER, BELT, CAB], [INNER, BELT, CAB], [INNER, BELT, bF], [-INNER, BELT, bF]], UP, PAINT_HI);
    panel(body, [[-INNER, BELT, bR], [INNER, BELT, bR], [INNER, BELT, TAIL], [-INNER, BELT, TAIL]], UP, PAINT_HI);
    panel(body, [[-INNER, BED, bF], [INNER, BED, bF], [INNER, BELT, bF], [-INNER, BELT, bF]], [0, 0, 1], paintAt);
    panel(body, [[-INNER, BED, bR], [INNER, BED, bR], [INNER, BELT, bR], [-INNER, BELT, bR]], [0, 0, -1], paintAt);
    panel(body, [[-BODY, 0.46, TAIL], [BODY, 0.46, TAIL], [BODY, BELT, TAIL], [-BODY, BELT, TAIL]], [0, 0, 1], paintAt);
    // (a pressed panel in the tailgate, and what is under the tail)
    panel(body, [[-0.5, 0.58, TAIL + 0.01], [0.5, 0.58, TAIL + 0.01], [0.5, 0.86, TAIL + 0.01], [-0.5, 0.86, TAIL + 0.01]], [0, 0, 1], PAINT_HI);
    panel(body, [[-BODY, 0.46, TAIL], [BODY, 0.46, TAIL], [0.56, 0.32, 1.84], [-0.56, 0.32, 1.84]], [0, -1, 0.4], DARK);
    // boards on the floor of it
    wood.reset().translate(0, BED - 0.04, (bF + bR) / 2).box(INNER * 2, 0.04, bR - bF, [0.7, 0.62, 0.52], [0.95, 0.85, 0.72], 1.2);
    // what has been left in the back: a tool box, a few split logs, a can and a folded tarpaulin
    wood.reset().translate(-0.32, BED, 0.92).rotateY(0.3).box(0.56, 0.24, 0.32, [0.42, 0.5, 0.56], [0.6, 0.7, 0.76], 2);
    wood.reset().translate(-0.32, BED + 0.24, 0.92).rotateY(0.3).box(0.2, 0.03, 0.05, [0.9, 0.9, 0.95]);
    for (let i = 0; i < 4; i++) wood.reset().translate(0.2 + (i % 2) * 0.19, BED + 0.08 + Math.floor(i / 2) * 0.15, 0.62).rotateX(Math.PI / 2).rotateY(i * 1.1).prism(0.08, 0.075, 0.5, 5, { color: [0.72, 0.6, 0.48], colorTop: [1.05, 0.9, 0.7], capTop: true, capBottom: true });
    body.reset().translate(0.42, BED, 1.92).box(0.22, 0.32, 0.16, [0.5, 0.6, 0.42], [0.66, 0.78, 0.54], 2);
    body.reset().translate(0.42, BED + 0.32, 1.92).prism(0.03, 0.03, 0.05, 5, { color: BLACK, capTop: true });
    wood.reset().translate(-0.22, BED, 1.84).rotateY(-0.2).box(0.76, 0.09, 0.44, [0.36, 0.42, 0.34], [0.5, 0.58, 0.46], 1.5);

    /* ---- underneath ---- */
    body.reset().translate(0, 0.3, 0).box(1.12, 0.12, 3.76, DARK, DARK, 1);
    for (const az of [-AXLES[0], AXLES[1]]) body.reset().translate(0, WHEEL - 0.04, az).box(1.36, 0.08, 0.1, BLACK, BLACK, 1);
    body.reset().translate(0, WHEEL - 0.13, AXLES[1]).prism(0.14, 0.14, 0.22, 6, { color: BLACK, colorTop: [0.3, 0.3, 0.34], capTop: true, capBottom: true });
    // the exhaust, out under the tail on the right
    body.reset().translate(0.46, 0.3, 1.92).rotateX(Math.PI / 2).prism(0.035, 0.035, 0.3, 5, { color: [0.45, 0.42, 0.4], colorTop: [0.3, 0.28, 0.27], capTop: true });

    /* ---- inside: for whoever is at the wheel, and for whoever looks in at them ---- */
    const IN = BODY - 0.04;                   // the inside of the doors
    const FLOOR = 0.44;
    const [cF, cR] = [SCUTTLE + 0.1, CAB - 0.03];
    const trim: RGB = [0.78, 0.62, 0.38];
    const trimLo: RGB = [0.46, 0.34, 0.22];
    const tub = (p: V3): RGB => mixRGB(trimLo, trim, clamp((p[1] - FLOOR) / 0.5));
    // the floor of the tub, the wall under the dash, the wall behind the bench and the insides of the doors
    panel(inside, [[-IN, FLOOR, cF], [IN, FLOOR, cF], [IN, FLOOR, cR], [-IN, FLOOR, cR]], UP, [0.24, 0.22, 0.22]);
    panel(inside, [[-IN, FLOOR, cF], [IN, FLOOR, cF], [IN, 0.9, cF], [-IN, 0.9, cF]], [0, 0, 1], tub);
    panel(inside, [[-IN, FLOOR, cR], [IN, FLOOR, cR], [IN, BELT, cR], [-IN, BELT, cR]], [0, 0, -1], tub);
    for (const s of [-1, 1]) panel(inside, [[s * IN, FLOOR, cF], [s * IN, FLOOR, cR], [s * IN, BELT, cR], [s * IN, BELT, cF]], [-s, 0, 0], tub);
    // the dash, with a dark top to it
    inside.reset().translate(0, 0.84, SCUTTLE + 0.2).box(IN * 2 - 0.02, 0.14, 0.34, trimLo, trim, 1);
    inside.reset().translate(0, 0.98, SCUTTLE + 0.17).box(IN * 2 - 0.04, 0.012, 0.3, [0.2, 0.2, 0.22]);
    // dials: one big, two small, and a radio that has not worked in years
    const dashZ = SCUTTLE + 0.375;
    for (const [dx, r] of [[-0.36, 0.06], [-0.22, 0.035], [-0.5, 0.035]] as const) inside.reset().translate(dx, 0.915, dashZ).rotateX(Math.PI / 2).prism(r, r, 0.01, 8, { color: [1.3, 1.25, 1.05], capTop: true });
    inside.reset().translate(0.14, 0.87, dashZ).box(0.28, 0.08, 0.02, [0.55, 0.55, 0.6], [0.8, 0.8, 0.86], 3);
    // the wheel on its column, in front of the driver, who sits on the left (see `seat`, below)
    const [wx, wy, wz] = [-0.36, 1.045, -0.24];
    inside.reset().translate(wx, wy - 0.149, wz - 0.26).rotateX(1.05).prism(0.025, 0.025, 0.3, 5, { color: BLACK });
    inside.reset().translate(wx, wy, wz).rotateX(-0.52).helm(0.2, [0.3, 0.28, 0.27], 0.03);
    for (let i = 0; i < 3; i++) inside.push().rotateZ((i / 3) * Math.PI * 2 + 0.5).translate(0, 0, 0).box(0.03, 0.2, 0.02, [0.3, 0.28, 0.27]).pop();
    // a bench with a back to it
    inside.reset().translate(0, 0.5, 0.17).box(IN * 2 - 0.1, 0.22, 0.5, [0.5, 0.42, 0.34], [0.72, 0.62, 0.5], 1.2);
    inside.reset().translate(0, 0.62, 0.4).box(IN * 2 - 0.1, 0.5, 0.1, [0.5, 0.42, 0.34], [0.72, 0.62, 0.5], 1.2);
    // the lining of the roof
    panel(inside, eave.map((p): V3 => [p[0], p[1] - 0.02, p[2]]), [0, -1, 0], LINING);
    // a rear-view mirror, and a paper pine hanging from it
    inside.reset().translate(0, ROOF - 0.15, SCREEN + 0.1).box(0.26, 0.07, 0.02, [0.5, 0.55, 0.62], [0.75, 0.8, 0.9], 2);
    inside.reset().translate(0.02, ROOF - 0.33, SCREEN + 0.11).prism(0.05, 0, 0.13, 3, { color: [0.3, 0.75, 0.4], colorTop: [0.45, 0.95, 0.5] });

    /* ---- put together ---- */
    const paintMat = psxMaterial(shared, { map: paintTex, vertexColors: true });
    // (these are left to be culled when they are out of sight: from the page's view the truck costs nothing)
    const add = (b: Builder, mat: ShaderMaterial) => {
      const mesh = new Mesh(b.build(), mat);
      this.group.add(mesh);
      return mesh;
    };
    add(body, paintMat);
    add(wood, psxMaterial(shared, { map: tex.wood, vertexColors: true }));
    // (glass that is mostly clear: a streak of sky across it, and whoever is inside seen through it)
    this.panes = add(pane, psxMaterial(shared, { map: glassTex, tint: [0.42, 0.56, 0.78], twoSided: true, blend: 'alpha', alpha: 0.22 }));
    this.panes.renderOrder = 6;
    this.head = psxMaterial(shared, { map: tex.white, lit: false, tint: [0.42, 0.4, 0.34] });
    this.tail = psxMaterial(shared, { map: tex.white, lit: false, vertexColors: true, tint: [0.3, 0.3, 0.3] });
    add(lampF, this.head);
    add(lampR, this.tail);
    const cab = add(inside, psxMaterial(shared, { map: paintTex, vertexColors: true, twoSided: true }));
    cab.visible = false;
    this.cabin.push(cab);
    // four wheels, each a thing of its own with its hub at its origin and its axle along X: the engine
    // rolls them, steers the front pair and moves them on the springs
    const tyre = new Builder();
    tyre.rotateZ(-Math.PI / 2).translate(0, -0.11, 0).prism(WHEEL, WHEEL, 0.22, 10, { color: [0.3, 0.3, 0.33], colorTop: [0.3, 0.3, 0.33], uRepeat: 10, vRepeat: 1 });
    const hub = new Builder();
    for (const side of [-1, 1]) {
      // the wall of the tyre, a plain steel wheel inside it, and a small cap in the middle
      hub.reset().rotateZ(-side * Math.PI / 2).translate(0, 0.11, 0).prism(WHEEL, 0.215, 0.012, 10, { color: [0.26, 0.26, 0.29], colorTop: [0.34, 0.34, 0.37] });
      hub.reset().rotateZ(-side * Math.PI / 2).translate(0, 0.1, 0).prism(0.215, 0.12, 0.03, 10, { color: RIM_LO, colorTop: RIM });
      hub.reset().rotateZ(-side * Math.PI / 2).translate(0, 0.128, 0).prism(0.12, 0.075, 0.02, 8, { color: STEEL_LO, colorTop: STEEL, capTop: true });
    }
    const tyreGeo = tyre.build();
    const hubGeo = hub.build();
    const rubberMat = psxMaterial(shared, { map: rubberTex, vertexColors: true });
    const wheels: Object3D[] = [];
    for (const [sx, sz] of [[-1, -AXLES[0]], [1, -AXLES[0]], [-1, AXLES[1]], [1, AXLES[1]]] as const) {
      const w = new Group();
      w.position.set(sx * TRACK, WHEEL, sz);
      for (const m of [new Mesh(tyreGeo, rubberMat), new Mesh(hubGeo, paintMat)]) w.add(m);
      this.group.add(w);
      wheels.push(w);
    }
    this.group.position.set(x, y, z);
    this.group.rotation.y = (-heading * Math.PI) / 180;
    root.add(this.group);
    this.glows = [0, 1].map(() => glowBatch.add(x, -1e4, z, 0.9, [0, 0, 0])).concat([0, 1].map(() => glowBatch.add(x, -1e4, z, 0.45, [0, 0, 0])));
    this.vehicle = new Vehicle(engine, {
      object: this.group,
      kind: 'car',
      make: 'pickup',
      label: 'Drive',
      half: [0.88, 2.2],
      axles: AXLES,
      track: TRACK,
      wheel: WHEEL,
      wheels,
      chase: [7, 2.9],
      // behind the wheel, which is on the left: the driver's eye. (Their hips are 0.62 m under it, on the
      // bench, with their back to its back; the wheel is 0.4 m in front of their chest.)
      seat: [-0.36, 1.36, 0.14],
      // (the wheel on its column, for their hands: see where it is built, above)
      helm: { at: [-0.36, 1.045, -0.24], radius: 0.2, lean: 0.52 },
      // (the roof's lining is just under nine tenths of a metre over the driver's hips)
      headroom: 0.88,
      reach: 3.6,
      // what meets the ground when it goes over: the corners of its bumpers, of the bonnet, of its sides and of the roof
      hull: [
        [-0.84, 0.42, NOSE - 0.1], [0.84, 0.42, NOSE - 0.1], [-0.84, 0.4, TAIL + 0.12], [0.84, 0.4, TAIL + 0.12],
        [-0.7, 0.84, NOSE], [0.7, 0.84, NOSE], [-BODY, BELT, SCUTTLE], [BODY, BELT, SCUTTLE], [-BODY, BELT, TAIL], [BODY, BELT, TAIL],
        [-TOP, ROOF, SCREEN], [TOP, ROOF, SCREEN], [-TOP, ROOF, BACKLIGHT], [TOP, ROOF, BACKLIGHT],
      ],
    });
    // What of it is solid to somebody on foot, and can be jumped onto and ridden (deck.ts): its body
    // all round up to the belt line; the bonnet, the windscreen (which is a way up from the one to the
    // other) and the roof; the sides and the back of the cab; the bed, and the tops of its sides and
    // of its tailgate, which are stepped over coming and going.
    this.vehicle.deck = new Deck(
      this.group,
      new DeckShape()
        .box(-BODY, BODY, NOSE - 0.1, TAIL + 0.1, 0.3, BELT, false)
        .face([-0.78, 0.89, NOSE], [0.78, 0.89, NOSE], [0.78, BELT + 0.01, SCUTTLE], [-0.78, BELT + 0.01, SCUTTLE])
        .face([-GLASS, BELT, SCUTTLE], [GLASS, BELT, SCUTTLE], [TOP, ROOF + 0.03, SCREEN], [-TOP, ROOF + 0.03, SCREEN])
        .floor(-TOP, TOP, SCREEN, BACKLIGHT, ROOF + 0.03)
        .face([-GLASS, BELT, SCUTTLE], [-GLASS, BELT, CAB], [-TOP, ROOF, BACKLIGHT], [-TOP, ROOF, SCREEN])
        .face([GLASS, BELT, SCUTTLE], [GLASS, BELT, CAB], [TOP, ROOF, BACKLIGHT], [TOP, ROOF, SCREEN])
        .face([-GLASS, BELT, CAB], [GLASS, BELT, CAB], [TOP, ROOF, BACKLIGHT], [-TOP, ROOF, BACKLIGHT])
        .floor(-0.73, 0.73, CAB + 0.06, TAIL - 0.06, 0.58)
        .floor(-BODY, -0.71, CAB, TAIL, BELT)
        .floor(0.71, BODY, CAB, TAIL, BELT)
        .floor(-BODY, BODY, TAIL - 0.08, TAIL + 0.02, BELT)
        .build(),
      'metal',
    );
  }

  /** It is not where it was parked. */
  get away() {
    return this.vehicle.occupied || this.vehicle.moved;
  }

  /** Every frame while somebody is walking about. `driving` is whether they are at its wheel. */
  tick(dt: number, driving: boolean) {
    const e = this.engine;
    const seat = driving && e.explore.seat;
    // (the inside of the cab is there for anybody who is about: the glass can be seen through)
    for (const m of this.cabin) m.visible = true;
    this.panes.visible = !seat;
    // lamps: on while somebody is driving, and for a moment after they get out
    this.lit += ((driving ? 1 : 0) - this.lit) * Math.min(1, dt * (driving ? 8 : 1.2));
    const braking = driving && (e.controls.jump || e.controls.f < 0) ? 1 : 0;
    this.stop += (braking - this.stop) * Math.min(1, dt * 14);
    this.lamps();
  }

  /** Set the lamps, their glows and the cone of light on the ground from how lit they are. */
  private lamps() {
    const k = clamp(this.lit);
    const u = this.engine.shared;
    (this.head.uniforms.uTint.value as Vector3).set(0.42 + 2.2 * k, 0.4 + 1.9 * k, 0.34 + 1.3 * k);
    const t = 0.3 + k * 0.6 + this.stop * 1.6;
    (this.tail.uniforms.uTint.value as Vector3).set(t, t, t);
    const g = this.group;
    g.updateWorldMatrix(true, false);
    [-1, 1].forEach((side, i) => {
      const p = this.tmp.set(side * HEAD[0], HEAD[1], HEAD[2] - 0.06).applyMatrix4(g.matrixWorld);
      this.glowBatch.setPos(this.glows[i], p.x, p.y, p.z);
      this.glowBatch.setColor(this.glows[i], 1.5 * k, 1.3 * k, 0.85 * k);
      const q = this.tmp.set(side * REAR[0], REAR[1], REAR[2] + 0.05).applyMatrix4(g.matrixWorld);
      this.glowBatch.setPos(this.glows[2 + i], q.x, q.y, q.z);
      const r = (0.25 * k + this.stop * 0.9) * (k > 0.02 || this.stop > 0.02 ? 1 : 0);
      this.glowBatch.setColor(this.glows[2 + i], 1.3 * r, 0.12 * r, 0.08 * r);
    });
    if (k > 0.02) {
      const p = this.tmp.set(0, 0.8, NOSE).applyMatrix4(g.matrixWorld);
      this.dir.set(0, -0.09, -1).transformDirection(g.matrixWorld);
      spotLight(u, this.spot, p, this.dir, 24, 46, 1.7 * k, 1.5 * k, 1.05 * k);
    } else spotLight(u, this.spot, this.tmp.set(0, -1e5, 0), this.dir.set(0, -1, 0), 5, 1, 0, 0, 0);
  }

  /** Somebody has stepped back out to the page (the engine parks the truck again itself). */
  reset() {
    this.lit = 0;
    this.stop = 0;
    for (const m of this.cabin) m.visible = false;
    this.panes.visible = true;
    this.lamps();
  }

  dispose() {
    for (const t of this.owned) t.dispose();
  }
}
