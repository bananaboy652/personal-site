// THE SWITCHBACK: THE SUMMIT TUNNEL
// The pass road comes into the valley through the mountain. Past the lay-by the shelf it runs on
// narrows to a notch between the mountainside and the wooded shoulder, and where the notch closes
// the road authority drove a tunnel: a horseshoe mouth in board-marked concrete with its name on a
// plate, a lamp over it, and sodium lamps in steel fittings going back along the crown of the bore.
// It is how the bus, the plough and the little truck get here, and the only way out by road in
// winter.
//
// Nobody gets out by it. The bore runs straight for a hundred and eighty metres, lit for sixty at
// either end and dark between (the lamps there are out); it is the same from either end, lamp for
// lamp. Whoever goes on into the dark past the middle, on foot or at a wheel, is turned about the
// middle point as they go: same speed, same side of the road, facing the way they came, with the
// lamps they were making for still ahead of them. They come out of the mouth they went in by.
// There is no wall, no door and no word said. It is the one strange thing on the road, and it is
// why the valley is a world of its own.
//
// The land is one sheet with no underneath, so the mouth is cut out of it: `summitCut` is a box
// (the bore's own width, from the apron in front of the mouth to where the hillside has risen over
// the roof) that is left out of the land's picture and, by `addCut`, out of what is solid. What
// fills it is built here: floor, walls and roof.
import {
  Matrix4, Mesh, MeshBasicMaterial, NearestFilter, type Object3D, PerspectiveCamera, PlaneGeometry,
  type Scene, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { Engine } from '../../engine/engine';
import type { BakedLight, Builder, V3 } from '../../engine/builder';
import { type RGB, hash2, lerp, rng, smooth } from '../../engine/math';
import type { Roofs } from '../../engine/roofs';
import type { Solid } from '../../engine/solid';
import { write } from './make';
import type { Hull } from './road';
import { D, N, at, shelfY } from './terrain';

/** the mouth: how far along the shelf road it stands, and where the bore's middle line runs (t, n) */
const FACE = 160;
const LINE = -4.2;
/** the bore: half its width, where the arch springs from, how far the arch rises over that */
const H = 4.2;
const SPRING = 2.9;
const RISE = 3.3;
const CROWN = SPRING + RISE;
/** how far in the middle is (where whoever goes on is turned about); the bore is twice that long */
const MIDDLE = 90;
/** how far in from either end the lamps burn */
const LIT = 60;
/** the concrete round the bore, and the top of the roof slab */
const SHELL = 0.4;
const ROOF = CROWN + SHELL;
const HS = H + SHELL;
/** how far the tunnel's own floor reaches out in front of the mouth, and how far in the hillside
 *  has risen clear over the roof: between them the land is cut away */
const APRON = 8;
const COVER = 18;
/** the top of the headwall over the mouth */
const TOP = ROOF + 2;

const [OX, OZ] = at(FACE, LINE);
const Y0 = shelfY(FACE);
const YAW = Math.atan2(D[0], D[1]);

const CONCRETE_A: RGB = [0.66, 0.68, 0.76];
const CONCRETE_B: RGB = [0.95, 0.97, 1.05];
const PALE: RGB = [1.05, 1.07, 1.14];
const ASPHALT: RGB = [0.44, 0.45, 0.52];
const STEEL: RGB = [0.2, 0.22, 0.28];
const SODIUM: RGB = [1.9, 1.25, 0.6];
const SNOW: RGB = [1.02, 1.07, 1.18];
const ICE: RGB = [0.8, 0.95, 1.15];

/** A spot of the tunnel out in the world: x metres toward the valley from its middle line, y above
 *  its floor, z in from the mouth. */
const out = (x: number, y: number, z: number): V3 => [OX + x * N[0] + z * D[0], Y0 + y, OZ + x * N[1] + z * D[1]];
/** ...and a spot of the world in the tunnel's own terms: [across, up, in]. */
const into = (x: number, y: number, z: number): V3 => [(x - OX) * N[0] + (z - OZ) * N[1], y - Y0, (x - OX) * D[0] + (z - OZ) * D[1]];

/** The box that is cut out of the land (see the top of this file), as the matrix that takes the world into it. */
export function summitCut(): Matrix4 {
  const hx = HS + 0.05;
  const [yc, hy] = [(ROOF - 2) / 2, (ROOF + 2) / 2];
  const [zc, hz] = [(COVER - APRON) / 2, (COVER + APRON) / 2];
  return new Matrix4().set(
    N[0] / hx, 0, N[1] / hx, -(OX * N[0] + OZ * N[1]) / hx,
    0, 1 / hy, 0, -(Y0 + yc) / hy,
    D[0] / hz, 0, D[1] / hz, -(OX * D[0] + OZ * D[1] + zc) / hz,
    0, 0, 0, 1,
  );
}

/** Hand a mesh's triangles to what is solid, all but what lies inside a box (`cut`, as summitCut
 *  gives it): a triangle that crosses the box's side is trimmed to it. */
export function addCut(solid: Solid, mesh: Mesh, cut: Matrix4) {
  const p = mesh.geometry.attributes.position.array as ArrayLike<number>;
  const e = cut.elements;
  type Pt = { w: V3; q: V3 };
  const pt = (x: number, y: number, z: number): Pt => ({ w: [x, y, z], q: [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] });
  const mid = (a: V3, b: V3, f: number): V3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
  for (let i = 0; i < p.length; i += 9) {
    const tri = [pt(p[i], p[i + 1], p[i + 2]), pt(p[i + 3], p[i + 4], p[i + 5]), pt(p[i + 6], p[i + 7], p[i + 8])];
    // (nearly all of the land is nowhere near it)
    if ([0, 1, 2].some((a) => tri.every((v) => v.q[a] >= 1) || tri.every((v) => v.q[a] <= -1))) {
      solid.triangle(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5], p[i + 6], p[i + 7], p[i + 8]);
      continue;
    }
    // Take the box's six faces in turn: what of the piece lies beyond a face is outside the box and
    // is kept; what is left after all six is inside it, and is not.
    let inside = tri;
    for (let a = 0; a < 3 && inside.length; a++) {
      for (const s of [1, -1]) {
        const keep: Pt[] = [];
        const rest: Pt[] = [];
        for (let k = 0; k < inside.length; k++) {
          const [u, v] = [inside[k], inside[(k + 1) % inside.length]];
          const [du, dv] = [s * u.q[a] - 1, s * v.q[a] - 1];
          (du > 0 ? keep : rest).push(u);
          if (du > 0 !== dv > 0) {
            const f = du / (du - dv);
            const m = { w: mid(u.w, v.w, f), q: mid(u.q, v.q, f) };
            keep.push(m);
            rest.push(m);
          }
        }
        for (let k = 1; k + 1 < keep.length; k++) solid.triangle(...keep[0].w, ...keep[k].w, ...keep[k + 1].w);
        inside = rest;
      }
    }
  }
}

/** How far into the tunnel a spot is (metres in from the mouth; less than nothing on the apron in
 *  front of it), or null if it is not in it at all. */
export function inSummit(x: number, y: number, z: number): number | null {
  const [across, up, deep] = into(x, y, z);
  return Math.abs(across) < H + 0.3 && up > -1.5 && up < CROWN + 1 && deep > -1 && deep < MIDDLE * 2 ? deep : null;
}

/** Where somebody who has gone on past the middle of the tunnel is put: the same spot turned about
 *  the middle point (the caller turns their heading and their speed about with them). Null for
 *  anybody who has not. */
export function summitTurn(x: number, y: number, z: number): [number, number] | null {
  const deep = inSummit(x, y, z);
  return deep === null || deep <= MIDDLE ? null : summitAbout(x, z);
}

/** A spot turned about the tunnel's middle point, on the flat. */
export function summitAbout(x: number, z: number): [number, number] {
  const [across, , deep] = into(x, 0, z);
  const w = out(-across, 0, MIDDLE * 2 - deep);
  return [w[0], w[2]];
}

export function enclosed(p: { x: number; y: number; z: number }) {
  const d = inSummit(p.x, p.y, p.z);
  return d === null ? 0 : smooth(-1, 10, d);
}

// The first return of the engine, the horn or a boot is off the walls
// and the arch. A train of weaker arrivals follows it down the bore,
// each a little further out of time and with a little less top.
export function concreteEcho(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate;
  const ir = ctx.createBuffer(2, Math.ceil(rate * 1.67), rate);
  const random = rng(388);
  for (const ear of [0, 1]) {
    const wave = ir.getChannelData(ear);
    const speed = 333;
    for (let i = 1; i <= 26; i++) {
      for (const distance of [H * 2, 2 * (CROWN - 1.53), 2 * Math.hypot(H, SPRING)]) {
        const t = (distance * i + (ear ? -0.216 : 0.216) + random() * i * 0.297) / speed;
        const first = Math.floor(rate * t);
        const gain = 0.159 * Math.exp(-t * 4.3) / Math.sqrt(i);
        const n = Math.max(2, Math.round(rate * (0.00016 + t * 0.0018)));
        for (let j = 0; j < n; j++) wave[first + j] += gain * 2 * (n - j) / (n * (n + 1));
      }
    }
    let low = 0;
    for (let j = Math.round(rate * 0.04); j < wave.length; j++) {
      const t = j / rate;
      low += (0.453 / (1 + t * 5)) * (random() * 2 - 1 - low);
      wave[j] += low * 0.024 * Math.sqrt(48000 / rate) * Math.exp(-3.45 * t);
    }
  }
  return ir;
}

// The road seen through the other end of the bore. Look out of the real
// mouth from the corresponding place in the other half. The near plane
// cuts away everything nearer than the opening, so it can't catch a second
// image of the lamps, or of the approaching vehicle. From 90 m away the
// whole thing is usually only thirty pixels across.
export class OtherEnd {
  private target = new WebGLRenderTarget(96, 72, {
    minFilter: NearestFilter, magFilter: NearestFilter, stencilBuffer: false,
  });
  private view = new PerspectiveCamera();
  private pane = new Mesh(new PlaneGeometry(H * 2, CROWN), new MeshBasicMaterial({ map: this.target.texture }));
  private last = new Vector3(0, -999, 0);
  private forward = new Vector3();

  constructor(private e: Engine, root: Object3D) {
    this.pane.position.set(...out(0, CROWN / 2, MIDDLE * 2));
    this.pane.rotation.y = YAW + Math.PI;
    this.pane.userData.noHook = true;
    root.add(this.pane);
    e.mirrors.add(this);
  }

  render(r: WebGLRenderer, scene: Scene, viewer: PerspectiveCamera) {
    const { x, y, z } = viewer.position;
    const [a, h, d] = into(x, y, z);
    if (h < -1 || h > CROWN || Math.abs(a) > H + 1 || d < -44 || d > MIDDLE + 10) return;
    const f = viewer.getWorldDirection(this.forward);
    if (f.x * D[0] + f.z * D[1] < 0.21) return;
    if (Math.abs(d - this.last.z) < (d < 50 ? 60 : 18) && Math.abs(a - this.last.x) < 1.7 && Math.abs(h - this.last.y) < 1.2) return;
    this.last.set(a, h, d);
    const behind = MIDDLE * 2 - d;
    const cam = this.view;
    cam.position.set(...out(-a, h, behind));
    cam.rotation.y = YAW;
    cam.updateMatrixWorld();
    cam.near = behind;
    cam.far = viewer.far;
    cam.projectionMatrix.makePerspective(-H + a, H + a, CROWN - h, -h, cam.near, cam.far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const sh = this.e.shared;
    const px = sh.uPx.value;
    const { x: sx, y: sy } = sh.uSnap.value;
    const before = r.getRenderTarget();
    this.pane.visible = false;
    try {
      sh.uPx.value = 72 * behind / CROWN;
      sh.uSnap.value.set(96, 72);
      r.setRenderTarget(this.target);
      r.render(scene, cam);
    } finally {
      this.pane.visible = true;
      sh.uPx.value = px;
      sh.uSnap.value.set(sx, sy);
      r.setRenderTarget(before);
    }
  }

  dispose() {
    this.e.mirrors.delete(this);
    this.target.dispose();
  }
}

export interface TunnelKit {
  roofs: Roofs;
  /** board-marked concrete out of doors; the same within, lit by the bore's lamps alone; lying snow and ice; what shines */
  concrete: Builder;
  lining: Builder;
  tar: Builder;
  letters: Builder;
  snow: Builder;
  flames: Builder;
  hull: Hull;
}

export interface Tunnel {
  /** the lamps that burn: the one over the mouth first, then those along the bore */
  lamps: { at: V3; size: number }[];
  /** their light, worked out beforehand: on the concrete outside, and on the lining */
  outside: BakedLight[];
  inside: BakedLight[];
}

export function buildTunnel(kit: TunnelKit): Tunnel {
  const { concrete, lining, tar, letters, snow, flames, hull } = kit;
  kit.roofs.add(out(0, CROWN / 2, MIDDLE), [HS * 2, ROOF + 0.5, MIDDLE * 2 + 0.02], YAW);
  const put = (b: Builder) => b.reset().translate(OX, Y0, OZ).rotateY(YAW);
  const lamps: Tunnel['lamps'] = [];
  const outside: BakedLight[] = [];
  const inside: BakedLight[] = [];
  /** a flat four-sided piece, textured by where it is */
  const piece = (b: Builder, q: V3[], uv: (v: V3) => [number, number], col: RGB | ((v: V3) => RGB)) => {
    const c = (v: V3) => (typeof col === 'function' ? col(v) : col);
    b.tri(q[0], q[1], q[2], uv(q[0]), uv(q[1]), uv(q[2]), c(q[0]), c(q[1]), c(q[2]));
    b.tri(q[0], q[2], q[3], uv(q[0]), uv(q[2]), uv(q[3]), c(q[0]), c(q[2]), c(q[3]));
  };
  const SEG = 8;
  /** the arch, from the mountain side over to the valley side: [x, y] at step k of SEG, `more` further out */
  const arch = (k: number, more = 0): [number, number] => [-(H + more) * Math.cos((k / SEG) * Math.PI), SPRING + (RISE + more) * Math.sin((k / SEG) * Math.PI)];

  /* ---- the bore: floor, walls and arch, the same from either end ---- */

  const profile: [number, number][] = [[-H, 0], ...Array.from({ length: SEG + 1 }, (_, k) => arch(k)), [H, 0]];
  const girth = [0];
  for (let i = 1; i < profile.length; i++) girth.push(girth[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  const STEP = 2;
  const rings = (MIDDLE * 2) / STEP;
  const wall = (from: number, to: number) => {
    put(lining);
    for (let r = 0; r < rings; r++) {
      const [z0, z1] = [r * STEP, (r + 1) * STEP];
      for (let i = from; i < to; i++) {
        const [a, b] = [profile[i], profile[i + 1]];
        const pour = Math.min(r, rings - 1 - r);
        const cool = (pour + 2) % 5 === 0 || pour > 29;
        const wall: RGB = cool ? [0.56, 0.63, 0.79] : [0.67, 0.75, 0.89];
        const damp: RGB = [0.27, 0.38, 0.52];
        lining.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [girth[i] / 2.6, z0 / 2.6, girth[i + 1] / 2.6, z1 / 2.6], a[1] ? wall : damp, b[1] ? wall : damp, b[1] ? wall : damp, a[1] ? wall : damp);
      }
    }
  };
  hull.add(lining, () => wall(0, 1), false, true);
  wall(1, profile.length - 2);
  hull.add(lining, () => wall(profile.length - 2, profile.length - 1), false, true);
  // Crown of the road, two wheel ruts in each lane. Smaller faces than
  // on the walls so even a dipped beam catches the paint on the road.
  const MARK: RGB = [1.61, 1.68, 1.86];
  const BUFF: RGB = [2.1, 1.41, 0.46];
  const GUTTER: RGB = [0.29, 0.34, 0.43];
  const tarY = (x: number) => -0.015 * Math.abs(x);
  const paint = (x: number, w: number, a: number, b: number, color: RGB) => {
    const y = tarY(x) + 0.016;
    put(lining).quad([x - w, y, a], [x - w, y, b], [x + w, y, b], [x + w, y, a], [0, 0, 0.09, 0.45], color);
  };
  hull.add(tar, () => {
    put(tar);
    for (let r = 0; r < rings; r++) {
      const a = r * STEP;
      const b = a + STEP;
      const k = 0.94 + hash2(r, 2, 182) * 0.08;
      const road: RGB = [0.69 * k, 0.8 * k, 0.96 * k];
      for (let i = 0; i < 10; i++) {
        const x = (i / 5 - 1) * H, y = x + H / 5;
        tar.quad([x, tarY(x), b], [y, tarY(y), b], [y, tarY(y), a], [x, tarY(x), a],
          [i / 10, b / 8, (i + 1) / 10, a / 8], road);
      }
      paint(0, 0.061, a, b, BUFF);
      for (const s of [-1, 1]) paint(s * 3.18, 0.082, a, b, MARK);
    }
  }, true, false);
  // Two narrow cable trenches with removable lids. The low kerb
  // returns through the middle in the other half of the same bore.
  for (const s of [-1, 1]) {
    hull.add(lining, () => {
      for (let z = 0; z < MIDDLE * 2; z += 5) {
        put(lining).translate(s * 3.85, -0.078, z + 2.5).box(0.7, 0.251, 4.99, GUTTER, [0.99, 1.04, 1.17], 0.48);
      }
    }, true, false);
    for (let z = 5; z < MIDDLE * 2; z += 10) {
      put(lining).translate(s * 4.11, 0.21, z).box(0.18, 0.49, 0.31, GUTTER, STEEL);
      const stud = (x: number, a: number, c: RGB) => put(lining).translate(s * x, 0.36, z + a).box(0.172, 0.21, 0.038, c);
      // Red in one direction, white in the other.
      stud(4.091, -0.17, s === 1 ? [3.6, 0.59, 0.28] : MARK);
      stud(4.091, 0.17, s === 1 ? MARK : [3.6, 0.59, 0.28]);
      for (const h of [1.01, 1.14]) {
        put(lining).translate(s * 4.122, h, z).box(0.079, 0.074, 10, STEEL, [0.52, 0.59, 0.71]);
      }
      for (const dz of [-3.3, 0, 3.3]) {
        put(lining).translate(s * 4.09, 0.97, z + dz).box(0.18, 0.269, 0.076, GUTTER);
      }
      // Vertical joint in the lining. A light-coloured skirt below.
      put(lining).translate(s * 4.19, 0.2, z).box(0.046, 0.64, 9.96, [0.51, 0.62, 0.79], [1.17, 1.23, 1.29], 0.54);
      put(lining).translate(s * 4.18, 0.81, z + 4.95).box(0.068, 2.11, 0.087, GUTTER);
      // Conduit on the vault with a short drop to each fitting.
      put(lining).translate(s * 0.42, CROWN - 0.165, z).box(0.089, 0.097, 10, GUTTER, STEEL);
    }
  }
  // Blue light from the opening reaches just past the first fitting.
  for (const z of [0, MIDDLE * 2]) inside.push({ pos: out(0, 2.6, z), color: [0.45, 0.67, 1.3], range: 12 });
  // its lamps: a steel fitting hung from the crown every ten metres. Those within sixty metres of
  // either end burn; the ones between are out
  for (let z = 5; z < MIDDLE * 2; z += 10) {
    const on = z < LIT || z > MIDDLE * 2 - LIT;
    put(lining).translate(0, CROWN - 0.44, z).box(1.2, 0.16, 0.46, STEEL, [0.3, 0.32, 0.4]);
    for (const s of [-0.42, 0.42]) put(lining).translate(s, CROWN - 0.3, z).box(0.05, 0.3, 0.05, STEEL);
    if (!on) {
      put(lining).translate(0, CROWN - 0.49, z).box(1.0, 0.05, 0.32, [0.1, 0.1, 0.12]);
      continue;
    }
    put(flames).translate(0, CROWN - 0.49, z).box(1.0, 0.05, 0.32, SODIUM);
    lamps.push({ at: out(0, CROWN - 0.55, z), size: 0.8 });
    inside.push({ pos: out(0, CROWN - 0.95, z), color: [1.82, 1.11, 0.55], range: 11.8 });
  }
  /* ---- the mouth: headwall, the concrete over the bore until the hill covers it, apron and wings ---- */

  const XL = -10.5;
  const XR = 12.5;
  const BAND = 0.5;
  const BASE = -2.5;
  const shade = (v: V3): RGB => {
    const k = Math.min(1, Math.max(0, (v[1] - BASE) / (TOP - BASE)));
    return [lerp(CONCRETE_A[0], CONCRETE_B[0], k), lerp(CONCRETE_A[1], CONCRETE_B[1], k), lerp(CONCRETE_A[2], CONCRETE_B[2], k)];
  };
  const face = (v: V3): [number, number] => [v[0] * 0.4, v[1] * 0.4];
  const f = (x: number, y: number): V3 => [x, y, 0];
  hull.add(
    concrete,
    () => {
      put(concrete);
      // either side of the mouth (the valley side steps down toward the shoulder), and the paler band round it
      piece(concrete, [f(-H - BAND, BASE), f(XL, BASE), f(XL, TOP), f(-H - BAND, TOP)], face, shade);
      piece(concrete, [f(XR, BASE), f(H + BAND, BASE), f(H + BAND, TOP), f(XR, TOP - 2.6)], face, shade);
      piece(concrete, [f(-H, BASE), f(-H - BAND, BASE), f(-H - BAND, SPRING), f(-H, SPRING)], face, PALE);
      piece(concrete, [f(H + BAND, BASE), f(H, BASE), f(H, SPRING), f(H + BAND, SPRING)], face, PALE);
      for (let k = 0; k < SEG; k++) {
        const [p0, p1, q0, q1] = [arch(k + 1), arch(k), arch(k + 1, BAND), arch(k, BAND)];
        piece(concrete, [f(...p0), f(...p1), f(...q1), f(...q0)], face, PALE);
        piece(concrete, [f(...q0), f(...q1), f(q1[0], TOP), f(q0[0], TOP)], face, shade);
      }
    },
    false,
    true,
  );
  // its coping, with snow on the lip
  put(concrete).translate((XL + H + BAND) / 2, TOP, 0.1).box(H + BAND - XL + 0.3, 0.3, 0.9, CONCRETE_B, PALE, 0.4);
  put(snow).translate((XL + H + BAND) / 2, TOP + 0.3, 0.1).box(H + BAND - XL + 0.2, 0.16, 0.8, SNOW);
  {
    const [run, drop] = [XR - H - BAND, 2.6];
    const len = Math.hypot(run, drop);
    const tilt = -Math.atan2(drop, run);
    put(concrete).translate(H + BAND, TOP, 0.1).rotateZ(tilt).translate(len / 2, 0, 0).box(len, 0.3, 0.9, CONCRETE_B, PALE, 0.4);
    put(snow).translate(H + BAND, TOP, 0.1).rotateZ(tilt).translate(len / 2, 0.3, 0).box(len - 0.1, 0.16, 0.8, SNOW);
  }
  // icicles: from the coping, and a few from the lip of the arch
  for (let i = 0; i < 13; i++) {
    const x = -6.2 + i * 0.98 + (hash2(i, 1, 63) - 0.5) * 0.5;
    const len = 0.35 + hash2(i, 2, 63) * 0.85;
    put(snow).translate(x, TOP - len, -0.28).prism(0.012, 0.055, len, 4, { color: PALE, colorTop: ICE });
  }
  for (let i = 0; i < 6; i++) {
    const k = 2.2 + i * 0.72;
    const [x, y] = [-H * Math.cos((k / SEG) * Math.PI), SPRING + RISE * Math.sin((k / SEG) * Math.PI)];
    const len = 0.2 + hash2(i, 3, 63) * 0.5;
    put(snow).translate(x, y - len, -0.03).prism(0.01, 0.045, len, 4, { color: PALE, colorTop: ICE });
  }
  // the name plate, and the lamp over the mouth on its arm
  put(concrete).translate(0, CROWN + BAND + 0.28, -0.05).box(2.9, 0.62, 0.06, STEEL, [0.26, 0.28, 0.36]);
  write(put(letters).translate(0, CROWN + BAND + 0.415, -0.087).rotateY(Math.PI), 'SUMMIT   180 M', 0.238, PALE);
  put(concrete).translate(0, TOP - 0.62, -0.5).box(0.08, 0.08, 1.0, STEEL);
  put(concrete).translate(0, TOP - 0.76, -1.05).box(0.95, 0.16, 0.44, STEEL, [0.3, 0.32, 0.4]);
  put(flames).translate(0, TOP - 0.81, -1.05).box(0.78, 0.05, 0.3, SODIUM);
  lamps.unshift({ at: out(0, TOP - 0.86, -1.05), size: 1.3 });
  outside.push({ pos: out(0, TOP - 1.3, -1.6), color: [1.9, 1.12, 0.46], range: 16 }, { pos: out(0, CROWN - 0.95, 5), color: [1.9, 1.12, 0.46], range: 13 });

  // the concrete over and beside the bore, back to where the hillside covers it: a roof under snow, two sides
  hull.add(snow, () => put(snow).quad([-HS, ROOF, 0], [-HS, ROOF, COVER], [HS, ROOF, COVER], [HS, ROOF, 0], [0, 0, 3, 6], SNOW), true, false);
  hull.add(
    concrete,
    () => {
      put(concrete);
      const side = (v: V3): [number, number] => [v[2] * 0.4, v[1] * 0.4];
      piece(concrete, [[HS, BASE, COVER], [HS, BASE, 0], [HS, ROOF, 0], [HS, ROOF, COVER]], side, shade);
      piece(concrete, [[-HS, BASE, 0], [-HS, BASE, COVER], [-HS, ROOF, COVER], [-HS, ROOF, 0]], side, shade);
    },
    false,
    true,
  );
  // the apron: the tunnel's own floor carried out to meet the road (which climbs toward the lay-by)
  const climb = (z: number) => shelfY(FACE + z) - Y0;
  hull.add(concrete, () => put(concrete).quad([-HS, climb(-APRON), -APRON], [-HS, 0, 0], [HS, 0, 0], [HS, climb(-APRON), -APRON], [0, 0, 3, 3], ASPHALT), true, false);
  // a wing wall either side holding back the bank, lower as it comes forward; snow has drifted
  // against the end of the mountain side's
  const [W0, W1] = [4.6, 1.5];
  const slope = Math.atan2(W0 - W1, APRON);
  const run = Math.hypot(APRON, W0 - W1);
  for (const s of [-1, 1]) {
    hull.add(
      concrete,
      () => {
        put(concrete);
        const side = (v: V3): [number, number] => [v[2] * 0.4, v[1] * 0.4];
        const [x0, x1] = [s * HS, s * (HS + 0.4)];
        // (each face is wound to look outward, whichever side of the road it is on)
        const fl = (q: V3[]): V3[] => (s > 0 ? [q[0], q[3], q[2], q[1]] : q);
        piece(concrete, fl([[x1, BASE, -APRON], [x1, BASE, 0], [x1, W0, 0], [x1, W1, -APRON]]), side, shade);
        piece(concrete, fl([[x0, -1, 0], [x0, -1, -APRON], [x0, W1, -APRON], [x0, W0, 0]]), side, shade);
        piece(concrete, fl([[x1, W1, -APRON], [x1, W0, 0], [x0, W0, 0], [x0, W1, -APRON]]), side, PALE);
        piece(concrete, fl([[x0, -1, -APRON], [x1, -1, -APRON], [x1, W1, -APRON], [x0, W1, -APRON]]), face, shade);
      },
      false,
      true,
    );
    put(snow).translate(s * (HS + 0.2), W1, -APRON).rotateX(-slope).translate(0, 0, run / 2).box(0.36, 0.12, run, SNOW);
  }
  put(snow).translate(-HS + 0.7, 0.35, -APRON - 0.5).blob(1.7, { seed: 44, jitter: 0.14, detail: 1, squash: [1, 0.75, 1.5], color: [0.9, 0.95, 1.06], colorTop: SNOW, uvScale: 0.8 });
  // A heavy return on the valley face. The footing sits in a bank of
  // ploughed snow, stained at the bottom by grit from the carriageway.
  hull.add(concrete, () => {
    for (const [x, z, h, w] of [[6.19, -0.26, 6.22, 0.91], [9.67, -0.18, 4.87, 0.76]]) {
      put(concrete).translate(x, BASE, z).box(w, h - BASE, 0.72, CONCRETE_A, CONCRETE_B, 0.5);
      put(concrete).translate(x, h - 0.062, z).box(w + 0.16, 0.18, 0.86, CONCRETE_A, PALE);
      put(snow).translate(x, h + 0.118, z).box(w + 0.12, 0.083, 0.84, SNOW);
    }
  });
  hull.add(snow, () => {
    put(snow);
    const bank = (u: number, i: number): V3 => {
      const d = i / 8;
      const verge = 1.74 * Math.sin(u * 2.93 + 0.52 * d);
      const grit = hash2(i, Math.round(u * 7), 44);
      const y = -2.19 + 5.23 * d + 1.62 * u + verge + 0.455 * grit - 1.88 * u ** 4;
      return [HS + 0.17 + 7.71 * u, y, d * 12.43 - 11.96 + 0.162 * grit];
    };
    const drift = (u: number, i: number): RGB => {
      const k = 0.73 + 0.14 * u + 0.12 * hash2(i, Math.round(u * 7), 38);
      return [k, k + 0.043, k + 0.105];
    };
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 7; j++) {
        const a = j / 7, b = (j + 1) / 7;
        snow.quad(bank(a, i), bank(a, i + 1), bank(b, i + 1), bank(b, i),
          [i / 4, a, (i + 1) / 4, b], drift(a, i), drift(a, i + 1), drift(b, i + 1), drift(b, i));
      }
    }
  }, true, false);
  // and on the valley side a low parapet runs on from the wing's end, splayed out to where the guard rail ends
  {
    const [dx, dz] = [7.4 - HS, -4.6];
    const len = Math.hypot(dx, dz);
    const turn = Math.atan2(dx, dz);
    hull.add(concrete, () => put(concrete).translate(HS + 0.2, -0.2, -APRON).rotateY(turn).translate(0, 0, len / 2).box(0.4, 1.45, len, CONCRETE_A, CONCRETE_B, 0.4), false, true);
    put(snow).translate(HS + 0.2, 1.25, -APRON).rotateY(turn).translate(0, 0, len / 2).box(0.36, 0.12, len - 0.1, SNOW);
  }
  return { lamps, outside, inside };
}
