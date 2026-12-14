// THE BATH
// The village's outdoor bath. Hot water comes out of the hillside above the
// bench road; the village piped it under the road to the valley side and built
// a terrace of stone there, a little short of where the bench road meets the
// old one, because from that spot the valley opens between the knoll and the
// wooded shoulder: the town's lights, the tower over them, the moon.
//
// What is on the terrace, and why:
//   - a nook of packed snow off the road, to leave a truck in, and six stone
//     steps up from it (the terrace stands that much above the road so that
//     somebody sat in the water sees over the old road to the town);
//   - a changing hut at the head of the steps, its back to the wind off the
//     mountain and its doorway, with a short curtain, toward the pool: a
//     bench, pegs, a shelf of baskets (whoever is in the water has left their
//     top folded in one), a paper lantern under the eave;
//   - beside it a slab to wash on first: a stool, a bucket and ladle, a
//     standpipe with a bamboo spout running into a stone trough;
//   - the pool at the far end, where the terrace stops: a basin of stone with
//     a seat all round it under the water, edged with boulders except along
//     the brink, where flat stones are all there is between a bather and the
//     view. The water comes in down a bamboo pipe over a rock;
//   - a stone lantern by the pool, and a brushwood screen along the road side.
//
// Somebody who gets in sits in the nook on the hut's side, arms out along the
// stones, and looks down the valley. If Will rode here in the back of the
// truck he is in the water too, on the brink across from them.
//
// Everything here is only drawn for somebody walking about (see afield.ts).
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DoubleSide, DynamicDrawUsage, type Group, LinearFilter, Mesh, type PerspectiveCamera, RGBAFormat, type ShaderMaterial, UnsignedByteType, Vector3, Vector4 } from 'three';
import { OUTFIT } from '../../cast/outfit';
import { pointLight } from '../../engine/atmos';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { FlameBatch, type GlowBatch } from '../../engine/fx';
import { type RGB, clamp, hex, lerp, rad, rng, smooth } from '../../engine/math';
import type { Roofs } from '../../engine/roofs';
import type { Player, Vehicle } from '../../engine/player';
import { type Uniforms, customMaterial, psxMaterial } from '../../engine/shaders';
import type { Textures } from '../../engine/textures';
import type { Drive } from './drive';
import type { FindKit } from './finds';
import { type P3, ROAD_W } from './road';
import { D, N, at, nOf, tOf } from './terrain';

/** the middle of the pool, in road coordinates (t along the mountainside, n out toward the valley) */
export const BATH: [number, number] = [34.6, 143.3];
const [CT, CN] = BATH;
/** The way the bath looks: this many degrees east of straight out over the valley, which is where the
 *  town and the tower lie from here. */
const BEAR = 4;
const SB = Math.sin(rad(BEAR));
const CB = Math.cos(rad(BEAR));
/** the terrace: its west and east edges (t), and its south and north ends (n). The north end is the far
 *  edge of the pool: nothing stands between a bather and the valley but the stones they lean on. */
const TW = 30.4;
const TE = 39.0;
const NS = 132.6;
const NN = CN + 2.3 * CB;
/** how far the terrace stands above the road, and the water below the terrace */
const RISE = 1.1;
const BRIM = 0.06;
/** under the water: the seat that runs round the basin, and its bottom */
const SEAT = 0.42;
const DEEP = 0.7;
/** how far the stones that are leant on stand out of the water */
const LIP = 0.08;
/** the hut: the middle of its floor */
const HT = 36.3;
const HN = 134.4;
/** the nook off the road: where it begins and ends along the road (n), and the steps up from it */
const NOOK: [number, number] = [135.8, 143.4];
const STAIR: [number, number] = [136.4, 137.9];

const YAW_N = Math.atan2(N[0], N[1]);
const SNOW: RGB = [1.02, 1.07, 1.18];
const SNOW_LO: RGB = [0.86, 0.92, 1.06];
const SLUSH: RGB = [0.6, 0.66, 0.8];
const PACKED: RGB = [0.5, 0.54, 0.68];
const ROCK_A: RGB = [0.3, 0.32, 0.4];
const ROCK_B: RGB = [0.62, 0.66, 0.78];
const WET: RGB = [0.24, 0.26, 0.33];
const WALL_A: RGB = [0.46, 0.49, 0.58];
const WALL_B: RGB = [0.74, 0.78, 0.88];
const TIMBER: RGB = [0.62, 0.5, 0.42];
const TIMBER_HI: RGB = [0.84, 0.72, 0.6];
const DARK: RGB = [0.34, 0.27, 0.23];
const BRUSH: RGB = [0.3, 0.24, 0.18];
const BAMBOO: RGB = [0.6, 0.66, 0.36];
const INDIGO: RGB = [0.16, 0.22, 0.52];
const CREAM: RGB = [1.0, 0.96, 0.86];
const PAPER: RGB = [1.12, 0.9, 0.66];

/** A place on the terrace given the way the bath looks: `a` metres on toward the valley from the middle
 *  of the pool, `l` metres to the right of that (the road's side). In road coordinates. */
const tn = (a: number, l: number): [number, number] => [CT + a * SB + l * CB, CN + a * CB - l * SB];
const rc = (t: number, n: number, y: number): V3 => {
  const [x, z] = at(t, n);
  return [x, y, z];
};
const pt = (a: number, l: number, y: number): V3 => rc(...tn(a, l), y);
/** The same by angle: `deg` round from dead ahead toward the right, `r` metres out. */
const pol = (deg: number, r: number): [number, number] => [Math.cos(rad(deg)) * r, Math.sin(rad(deg)) * r];
/** Which way that angle points in the world (x, z). */
const dirOf = (deg: number): [number, number] => {
  const [a, l] = pol(deg, 1);
  const dt = a * SB + l * CB;
  const dn = a * CB - l * SB;
  return [dt * D[0] + dn * N[0], dt * D[1] + dn * N[1]];
};
/** The turn (rotateY) that points something's own +Z that way, and a walker's yaw for facing it. */
const turnOf = (deg: number) => Math.atan2(...dirOf(deg));
const yawOf = (deg: number) => {
  const [dx, dz] = dirOf(deg);
  return (Math.atan2(dx, -dz) * 180) / Math.PI;
};
/** Stand a builder at a place in road coordinates, its +Z toward the valley (so a box is `w` across the
 *  road's way, `d` along it). */
const put = (b: Builder, t: number, n: number, y: number) => {
  const [x, z] = at(t, n);
  return b.reset().translate(x, y, z).rotateY(YAW_N);
};

/** The water's edge, going round from the left of the nook where a bather sits: [angle, metres from the
 *  middle]. Close in along the brink (ahead), a lobe to either side, and at the back a nook as wide as
 *  somebody's shoulders between two stones. */
const NOOK_HALF = 0.36;
const NOOK_BACK = 2.2;
const SOUTH = 2.02;
const MOUTH = (Math.asin(NOOK_HALF / SOUTH) * 180) / Math.PI;
const CORNER = (Math.atan2(NOOK_HALF, NOOK_BACK) * 180) / Math.PI;
const SHORE: [number, number][] = [
  [-180 + MOUTH, SOUTH], [-150, 2.0], [-128, 2.12], [-106, 2.28], [-84, 2.25], [-66, 2.0], [-48, 1.8], [-27, 1.75], [-8, 1.75],
  [10, 1.77], [28, 1.85], [46, 2.02], [64, 2.24], [84, 2.34], [104, 2.26], [124, 2.08], [146, 2.0], [180 - MOUTH, SOUTH],
  [180 - CORNER, Math.hypot(NOOK_HALF, NOOK_BACK)], [180 + CORNER, Math.hypot(NOOK_HALF, NOOK_BACK)],
];

/** The edge with a few more corners put into it: one toward each corner of the terrace and some toward
 *  the hut, so that the paving round the pool can be laid as wedges that end square on the terrace's
 *  edges. Everything that meets the water (the basin, the paving, the water itself) is drawn from this. */
function shoreline(): [number, number][] {
  const pts = SHORE.map(([p, r]): [number, number] => [p, r]);
  const add = (p: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      if (p <= pts[i][0] + 0.5 || p >= pts[i + 1][0] - 0.5) continue;
      pts.splice(i + 1, 0, [p, lerp(pts[i][1], pts[i + 1][1], (p - pts[i][0]) / (pts[i + 1][0] - pts[i][0]))]);
      return;
    }
  };
  for (const [t, n] of [[TE, NN], [TW, NN], [TE, NS], [TW, NS]]) {
    const p = (Math.atan2((t - CT) * CB - (n - CN) * SB, (t - CT) * SB + (n - CN) * CB) * 180) / Math.PI;
    add(p < pts[0][0] ? p + 360 : p);
  }
  for (const p of [-158, 135, 158, 164, 176, 180, 184]) add(p);
  return pts;
}

/** Four corners of something flat, drawn to face `toward` whichever way round they were given, its
 *  texture laid by where it is in the world (so that neighbours match). */
function face(b: Builder, p: [V3, V3, V3, V3], toward: V3, c: RGB | [RGB, RGB, RGB, RGB], s = 0.22) {
  const [a, bb, cc] = p;
  const ux = cc[0] - bb[0], uy = cc[1] - bb[1], uz = cc[2] - bb[2];
  const wx = a[0] - bb[0], wy = a[1] - bb[1], wz = a[2] - bb[2];
  const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
  const flip = nx * (toward[0] - bb[0]) + ny * (toward[1] - bb[1]) + nz * (toward[2] - bb[2]) < 0;
  const level = Math.abs(ny) > 0.7 * Math.hypot(nx, ny, nz);
  const uv = (q: V3): [number, number] => (level ? [q[0] * s, q[2] * s] : [(q[0] + q[2]) * s, q[1] * s]);
  const col = (i: number): RGB => (typeof c[0] === 'number' ? (c as RGB) : (c as RGB[])[i]);
  const [i0, i1, i2, i3] = flip ? [1, 0, 3, 2] : [0, 1, 2, 3];
  b.tri(p[i0], p[i1], p[i2], uv(p[i0]), uv(p[i1]), uv(p[i2]), col(i0), col(i1), col(i2));
  b.tri(p[i0], p[i2], p[i3], uv(p[i0]), uv(p[i2]), uv(p[i3]), col(i0), col(i2), col(i3));
}

/** How much of the ridge the plough leaves along the bench road there is at a spot: none where the
 *  bath's nook opens off it. (afield.ts asks, when it lays that road's banks.) */
export function bathNook(x: number, z: number): number {
  const n = nOf(x, z);
  if (Math.abs(tOf(x, z) - 45) > 9) return 1;
  return 1 - smooth(1.6, 0.4, Math.max(NOOK[0] - n, n - NOOK[1]));
}

/** The pool's water: milky, lit from below, slowly turning over. The sky lies on it where it is looked
 *  along, the lantern's light where that is near, and rings spread on it from whatever disturbs it. It
 *  is drawn solid: nothing under it is ever seen. (`uv.x` is 0 in the middle and 1 at the stones.) */
function poolWater(shared: Uniforms, noise: Textures['waterNoise']) {
  return customMaterial(shared, {
    uniforms: {
      map: { value: noise },
      uOwn: { value: new Vector3(0.1, 0.38, 0.39) },
      uLamp: { value: new Vector4(0, 0, 0, 0) },
      uRing: { value: [new Vector4(0, 0, -99, 0), new Vector4(0, 0, -99, 0), new Vector4(0, 0, -99, 0), new Vector4(0, 0, -99, 0)] },
    },
    vertex: /* glsl */ `
      uniform vec3 uOwn;
      uniform vec4 uLamp;
      varying vec3 vCol;
      varying vec4 vFog;
      varying vec2 vA;
      varying vec2 vB;
      varying vec2 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // it laps: two slow swells crossing, quieter against the stones
        float a = wp.x * 2.1 + uTime * 0.8;
        float b = wp.z * 2.7 - uTime * 1.1 + wp.x * 0.9;
        float lap = 0.006 * (1.0 - 0.5 * uv.x);
        wp.y += (sin(a) + sin(b)) * lap;
        vec3 n = normalize(vec3(-(cos(a) * 2.1 + cos(b) * 0.9) * lap * 4.0, 1.0, -cos(b) * 2.7 * lap * 4.0));
        vec3 toV = wp.xyz - cameraPosition;
        float dist = length(toV);
        vec3 V = -toV / dist;
        float fres = pow(1.0 - max(dot(V, n), 0.0), 3.0);
        vec3 R = reflect(-V, n);
        R.y = abs(R.y);
        vec3 own = uOwn * mix(1.0, 0.5, uv.x * uv.x);
        vCol = mix(own, skyColor(normalize(R)) * 1.3, 0.7 * fres);
        vec3 L = uLamp.xyz - wp.xyz;
        float ld = length(L);
        float att = max(1.0 - ld / 7.5, 0.0);
        vCol += vec3(1.0, 0.56, 0.22) * uLamp.w * att * att * (0.1 + 0.5 * pow(max(dot(normalize(L / ld + V), n), 0.0), 20.0));
        vCol += spotLight(wp.xyz, vec3(0.0, 1.0, 0.0)) * 0.4;
        vW = wp.xz;
        vA = wp.xz * 0.17 + vec2(uTime * 0.011, uTime * 0.019);
        vB = wp.xz * 0.29 - vec2(uTime * 0.016, -uTime * 0.008);
        vFog = vec4(fogColor(toV), fogAmount(wp.xyz, dist));
        gl_Position = psxSnap(projectionMatrix * viewMatrix * wp);
      }`,
    fragment: /* glsl */ `
      uniform sampler2D map;
      uniform float uTime;
      uniform vec4 uRing[4];
      varying vec3 vCol;
      varying vec4 vFog;
      varying vec2 vA;
      varying vec2 vB;
      varying vec2 vW;
      void main() {
        float m = texture2D(map, vA).r * texture2D(map, vB).r;
        // a few flat shades of it, and pale flecks where two swirls cross
        vec3 col = vCol * (0.8 + 0.55 * floor(m * 5.0 + 0.5) / 5.0);
        col += vec3(0.08, 0.17, 0.16) * step(0.5, m);
        float ring = 0.0;
        for (int i = 0; i < 4; i++) {
          float age = uTime - uRing[i].z;
          if (age < 0.0 || age > 3.0) continue;
          float r = age * 0.5 + 0.04;
          float w = 0.035 + r * 0.06;
          ring += max(1.0 - abs(length(vW - uRing[i].xy) - r) / w, 0.0) * uRing[i].w * (1.0 - age / 3.0);
        }
        col += vec3(0.16, 0.3, 0.28) * min(ring, 1.2);
        gl_FragColor = vec4(mix(col, vFog.rgb, vFog.a), 1.0);
      }`,
  });
}

export interface BathCtx {
  roofs: Roofs;
  engine: Engine;
  /** hung in the world, but only shown while somebody is walking about */
  root: Group;
  tex: Textures;
  glows: GlowBatch;
  drive: Drive;
  /** the bench road's centre line: the nook is level with it */
  bench: P3[];
}

/* ---- the steam ---- */

/** how many wisps of it there can be at once */
const WISPS = 96;

/** What a wisp is drawn with: four shapes side by side on one small sheet, each standing on its foot.
 *  Three are tendrils (a veil that leaves the water broad and faint, gathers into strands that wander
 *  further the higher they get, and is drawn out to nothing) and the fourth is a billow, for what
 *  lies low on the water. They are what is left of a noise stretched upward where it is highest: so
 *  no two strands are alike, none of them has an edge, and nothing in any of them is round. The sheet
 *  is sampled smoothly, the one texture here that is: steam has no texels. */
function wispSheet(): DataTexture {
  const [TW, TH, N] = [32, 64, 4];
  const W = TW * N;
  const data = new Uint8Array(W * TH * 4);
  // (noise on a small lattice, smoothed between its points: the same every time)
  const lat = (ix: number, iy: number, s: number) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7 + s * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const noise = (x: number, y: number, s: number) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [smooth(0, 1, x - ix), smooth(0, 1, y - iy)];
    return (lat(ix, iy, s) * (1 - fx) + lat(ix + 1, iy, s) * fx) * (1 - fy) + (lat(ix, iy + 1, s) * (1 - fx) + lat(ix + 1, iy + 1, s) * fx) * fy;
  };
  for (let t = 0; t < N; t++) {
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const [u, v] = [(x + 0.5) / TW, (y + 0.5) / TH];
        let d = 0;
        if (t < 3) {
          const cx = 0.5 + (noise(v * 2.2, 3.7, t) - 0.5) * 0.5 * v + (noise(v * 5, 9.1, t) - 0.5) * 0.12 * v;
          const wide = 0.23 + 0.17 * Math.sin(Math.PI * Math.pow(v, 0.8));
          const across = Math.exp(-(((u - cx) / wide) ** 2) * 2.2);
          const warp = (noise(v * 3, 1.3, t + 5) - 0.5) * 1.6 * v;
          const strand = noise(u * 5.5 + warp, v * 2.4 + 11, t) * 0.65 + noise(u * 11 + warp * 2, v * 5 + 3, t + 9) * 0.35;
          const up = smooth(0, 0.24, v) * Math.pow(1 - smooth(0.3, 1, v), 1.2);
          d = across * up * (0.3 + 1.25 * smooth(0.4, 0.84, strand));
        } else {
          // (a soft lump with a ragged outline, more of it low down)
          const r = Math.hypot((u - 0.5) / 0.46, (v - 0.42) / 0.44);
          const rag = noise(u * 4.2, v * 4.2, 21) * 0.6 + noise(u * 8.5, v * 8.5, 33) * 0.4;
          d = smooth(1, 0.2, r + (rag - 0.5) * 0.9) * (0.45 + 0.7 * noise(u * 6, v * 3, 41));
        }
        // (the edges of every shape are empty, whatever the noise did: none of them runs into the next)
        const edge = smooth(0, 0.14, u) * smooth(0, 0.14, 1 - u) * smooth(0, 0.06, v) * smooth(0, 0.08, 1 - v);
        data.set([255, 255, 255, Math.round(255 * Math.min(1, d) * edge)], (y * W + t * TW + x) * 4);
      }
    }
  }
  const tex = new DataTexture(data, W, TH, RGBAFormat, UnsignedByteType);
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** One wisp, as it is asked for. */
interface Wisp {
  x: number;
  y: number;
  z: number;
  /** the way the air carries it, metres a second */
  vx: number;
  vy: number;
  vz: number;
  /** seconds it lasts */
  life: number;
  /** how wide it is, and how tall, as it leaves the water and by the time it has gone */
  w: [number, number];
  h: [number, number];
  /** how much of it there is, at its most */
  alpha: number;
  /** which shape: 0 to 2 a tendril, 3 a billow; and whether it is turned about */
  shape: number;
  flip: boolean;
  /** how far it loses its way sideways */
  wander: number;
}

/** THE STEAM off the bath. Each wisp is a card standing on its foot, turned about its own height to
 *  face whoever is looking and drawn with one of the shapes above. It rises, and is carried a little
 *  downwind. It gets taller much faster than it gets wider, so it is drawn out as it goes; its top
 *  has been in the moving air longer than its foot, so it leans the way the air is going; and from
 *  the moment it is all there it thins, until nothing is left. What lights it is what lights the bath:
 *  the cold of the night everywhere, and near either lantern the lantern, more on the side toward it. */
class Steam {
  readonly sheet = wispSheet();
  readonly mesh: Mesh;
  private mat: ShaderMaterial;
  /** each wisp: x y z, vx vy vz, age, life, width (first, last), height (first, last), alpha, shape (and a half if turned about), wander, a number of its own */
  private s = new Float32Array(WISPS * 16);
  private pos = new Float32Array(WISPS * 12);
  private card = new Float32Array(WISPS * 16);
  private look = new Float32Array(WISPS * 16);
  private next = 0;

  constructor(shared: Uniforms) {
    const g = new BufferGeometry();
    const index = new Uint16Array(WISPS * 6);
    for (let i = 0; i < WISPS; i++) {
      index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      // (a card's four corners: the two ends of its foot, then of its top)
      [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([cx, cy], n) => this.card.set([cx, cy, 0, 0], (i * 4 + n) * 4));
    }
    g.setIndex(new BufferAttribute(index, 1));
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('aCard', new BufferAttribute(this.card, 4).setUsage(DynamicDrawUsage));
    g.setAttribute('aLook', new BufferAttribute(this.look, 4).setUsage(DynamicDrawUsage));
    this.mat = customMaterial(shared, {
      uniforms: { map: { value: this.sheet }, uLampA: { value: new Vector4() }, uLampB: { value: new Vector4() } },
      blend: 'alpha',
      twoSided: true,
      vertex: /* glsl */ `
        attribute vec4 aCard;     // which corner (x: -1 or 1; y: 0 at the foot, 1 at the top), how wide, how tall
        attribute vec4 aLook;     // how far its top is carried for each metre of its height (x, z), how much of it there is, its shape
        uniform vec4 uLampA;      // a lantern: where, and how bright it is this moment
        uniform vec4 uLampB;
        varying vec2 vUv;
        varying vec4 vCol;
        void main() {
          vec3 toC = cameraPosition - position;
          vec3 right = normalize(vec3(toC.z, 0.0, -toC.x) + vec3(1e-4, 0.0, 0.0));
          vec3 wp = position + right * (aCard.x * 0.5 * aCard.z) + vec3(aLook.x, 1.0, aLook.y) * (aCard.y * aCard.w);
          float shape = floor(aLook.w);
          float u = aCard.x * 0.5 + 0.5;
          if (aLook.w - shape > 0.25) u = 1.0 - u;
          vUv = vec2((shape + u) * 0.25, aCard.y);
          float la = max(1.0 - distance(wp, uLampA.xyz) / 6.0, 0.0);
          float lb = max(1.0 - distance(wp, uLampB.xyz) / 7.0, 0.0);
          vec3 col = vec3(0.8, 0.86, 0.96) + vec3(0.8, 0.42, 0.12) * (la * la * uLampA.w + lb * lb * uLampB.w);
          // (it thins into the distance with everything else; and right in somebody's face there is none
          // of it, or a wisp rising under their nose would be a sheet across the whole view)
          float f = fogAmount(wp, length(wp - cameraPosition));
          vCol = vec4(col, aLook.z * (1.0 - f) * smoothstep(0.5, 2.2, length(toC.xz)));
          gl_Position = psxSnap(projectionMatrix * viewMatrix * vec4(wp, 1.0));
        }`,
      fragment: /* glsl */ `
        uniform sampler2D map;
        varying vec2 vUv;
        varying vec4 vCol;
        void main() {
          float a = texture2D(map, vUv).a * vCol.a;
          if (a < 0.006) discard;
          gl_FragColor = vec4(vCol.rgb, a);
        }`,
    });
    this.mesh = new Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 18;
  }

  /** Where the two lanterns are, and how bright each is this moment. */
  lamps(a: Vector3, ka: number, b: Vector3, kb: number) {
    (this.mat.uniforms.uLampA.value as Vector4).set(a.x, a.y, a.z, ka);
    (this.mat.uniforms.uLampB.value as Vector4).set(b.x, b.y, b.z, kb);
  }

  spawn(o: Wisp) {
    // (if there is no room, the oldest makes room)
    let i = this.next;
    for (let n = 0; n < WISPS; n++) {
      const j = (this.next + n) % WISPS;
      if (this.s[j * 16 + 7] <= 0) {
        i = j;
        break;
      }
    }
    this.next = (i + 1) % WISPS;
    this.s.set([o.x, o.y, o.z, o.vx, o.vy, o.vz, 0, o.life, o.w[0], o.w[1], o.h[0], o.h[1], o.alpha, o.shape + (o.flip ? 0.5 : 0), o.wander, i * 1.7], i * 16);
  }

  update(dt: number, time: number) {
    const { s, pos, card, look } = this;
    for (let i = 0; i < WISPS; i++) {
      const b = i * 16;
      let [w, h, a, lx, lz] = [0, 0, 0, 0, 0];
      if (s[b + 7] > 0) {
        s[b + 6] += dt;
        // 0 as it leaves the water, 1 when the last of it has gone
        const k = s[b + 6] / s[b + 7];
        if (k >= 1) s[b + 7] = 0;
        else {
          // carried, losing its way a little, and slower the longer it has been in the cold
          const drag = Math.exp(-0.32 * dt);
          s[b + 3] = (s[b + 3] + Math.sin(time * 0.9 + s[b + 15]) * s[b + 14] * dt) * drag;
          s[b + 5] = (s[b + 5] + Math.cos(time * 0.7 + s[b + 15] * 1.3) * s[b + 14] * dt) * drag;
          s[b + 4] *= drag;
          s[b] += s[b + 3] * dt;
          s[b + 1] += s[b + 4] * dt;
          s[b + 2] += s[b + 5] * dt;
          const e = 1 - (1 - k) * (1 - k);
          w = s[b + 8] + (s[b + 9] - s[b + 8]) * e;
          h = s[b + 10] + (s[b + 11] - s[b + 10]) * e;
          // (all there in the first sixth of its life, thinning from then on)
          a = s[b + 12] * Math.min(1, k * 6) * (1 - k) ** 1.4;
          lx = s[b + 3] * 1.6 * k;
          lz = s[b + 5] * 1.6 * k;
        }
      }
      for (let n = 0; n < 4; n++) {
        const v = i * 4 + n;
        pos.set([s[b], s[b + 1], s[b + 2]], v * 3);
        card[v * 4 + 2] = w;
        card[v * 4 + 3] = h;
        look.set([lx, lz, a, s[b + 13]], v * 4);
      }
    }
    const at0 = this.mesh.geometry.attributes;
    at0.position.needsUpdate = at0.aCard.needsUpdate = at0.aLook.needsUpdate = true;
  }
}

export class Bath {
  readonly interactables: Interactable[] = [];
  /** its two lamps, as light to bake into whatever is built near them */
  readonly lights: BakedLight[] = [];

  private water: ShaderMaterial;
  private steam: Steam;
  private flames: FlameBatch;
  private flame = 0;
  private glow: number[] = [];
  /** the stone lantern's flame, and the paper lantern under the hut's eave */
  private lamp = new Vector3();
  private paper = new Vector3();
  readonly level = { t: 0, w: 0 };
  /** where the water comes in, and the trough the spout runs into: steam, rings, the sound of it */
  private inlet = new Vector3();
  /** the middle of the pool, just over the water */
  private pool = new Vector3();
  private trough = new Vector3();
  private drain = new Vector3();
  /** where a top can be left folded: the three baskets on the hut's shelf */
  private baskets: V3[] = [];
  /** the visitor's own arms as they see them, sat in the water (see `elbow`): a forearm and a paw for each side */
  private fore: Mesh[] = [];
  private fur: ShaderMaterial;
  /** what has been left folded in the baskets */
  private clothes: Mesh;
  /** who is in the water */
  private you = false;
  private will = false;
  private since = 0;
  /** what happens when the picture has gone dark, and how long until it has */
  private then: (() => void) | null = null;
  private wait = 0;
  private said = -1;
  private tmp = new Vector3();
  private ring = 0;
  private drip = 0;
  private bubble = 0;
  private trickle = 0;
  private r = rng(404);

  constructor(private c: BathCtx, kit: FindKit) {
    const { engine, root, tex, glows } = c;
    const shared = engine.shared;
    const { wood, stone, snow, bits, hull, ground } = kit;

    // how high things are: the road beside the nook, the terrace, the water
    const road = (n: number) => {
      const p = c.bench.map((q) => ({ t: tOf(q.x, q.z), n: nOf(q.x, q.z), y: q.y }));
      let i = 0;
      while (i < p.length - 2 && p[i + 1].n < n) i++;
      const k = clamp((n - p[i].n) / (p[i + 1].n - p[i].n));
      return { t: lerp(p[i].t, p[i + 1].t, k), y: lerp(p[i].y, p[i + 1].y, k) };
    };
    const R = road((STAIR[0] + STAIR[1]) / 2).y + 0.03;
    const T = R + RISE;
    const W = T - BRIM;
    this.level = { t: T, w: W };
    const up = (p: V3): V3 => [p[0], p[1] + 50, p[2]];

    /* ---- the terrace: battered walls of stone, and steps up from the nook ---- */

    const corners: [number, number][] = [[TW, NS], [TE, NS], [TE, NN], [TW, NN]];
    corners.forEach(([t0, n0], i) => {
      const [t1, n1] = corners[(i + 1) % 4];
      // (which way is out from this side; and from the sides it meets at either end)
      const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      const [ot, on] = OUT[i];
      const parts = Math.ceil(Math.hypot(t1 - t0, n1 - n0) / 2.3);
      for (let k = 0; k < parts; k++) {
        const [ta, na] = [lerp(t0, t1, k / parts), lerp(n0, n1, k / parts)];
        const [tb, nb] = [lerp(t0, t1, (k + 1) / parts), lerp(n0, n1, (k + 1) / parts)];
        // The wall leans out to its foot. At a corner its foot is out both ways, where the next wall's
        // foot is too: each used to lean its own way only, and between the two there was a gap the
        // shape of a wedge, open from the ground to the coping, to see the hill through. (And its foot
        // goes well down into the snow: the land dips between one length of it and the next.)
        const foot = (t: number, n: number, end: number): V3 => {
          const [et, en] = end < 0 ? OUT[(i + 3) % 4] : end > 0 ? OUT[(i + 1) % 4] : [0, 0];
          const [ft, fn] = [t + (ot + et) * 0.14, n + (on + en) * 0.14];
          return rc(ft, fn, ground(...at(ft, fn)) - 0.9);
        };
        hull.add(stone, () => face(stone.reset(), [foot(ta, na, k === 0 ? -1 : 0), foot(tb, nb, k === parts - 1 ? 1 : 0), rc(tb, nb, T), rc(ta, na, T)], rc(ta + ot * 9, na + on * 9, T), [WALL_A, WALL_A, WALL_B, WALL_B], 0.3), false, true);
      }
    });
    // (a course of coping along the top of each, standing a hand's breadth proud of it: under snow on
    // the two sides nobody looks out over)
    for (const [t, n, w, d, white] of [[TW - 0.04, (NS + NN) / 2, 0.2, NN - NS + 0.28, 1], [TE + 0.04, (NS + NN) / 2, 0.2, NN - NS + 0.28, 0], [(TW + TE) / 2, NS - 0.04, TE - TW + 0.12, 0.2, 1], [(TW + TE) / 2, NN + 0.04, TE - TW + 0.12, 0.2, 0]]) {
      put(stone, t, n, T - 0.17).box(w, 0.165, d, WALL_A, WALL_B, 0.6);
      if (white) put(snow, t, n, T - 0.005).box(w, 0.06, d, SNOW_LO, SNOW);
    }
    const rise = (T - R) / 6;
    for (let i = 0; i < 6; i++) {
      const t = TE + 1.8 - 0.3 * (i + 0.5);
      put(stone, t, (STAIR[0] + STAIR[1]) / 2, R - 0.25).box(0.3, 0.25 + (i + 1) * rise, STAIR[1] - STAIR[0], WALL_A, WALL_B, 0.6);
    }
    // (The steps are only drawn. What is walked on is one even slope laid over them, from the nook's
    // snow a tread's depth in front of the first to the edge of the last, which is level with the
    // terrace: see FindKit.ghost.)
    kit.ghost.reset().quad(rc(TE + 2.1, STAIR[0], R), rc(TE + 2.1, STAIR[1], R), rc(TE + 0.3, STAIR[1], T), rc(TE + 0.3, STAIR[0], T));
    kit.ghost.quad(rc(TE + 0.3, STAIR[0], T), rc(TE + 0.3, STAIR[1], T), rc(TE - 0.1, STAIR[1], T), rc(TE - 0.1, STAIR[0], T));
    // a cheek of stone down each side of them, a hand higher than the treads: it holds the snow off
    // them, and nobody walks into the flight through its side
    for (const [n, out] of [[STAIR[0] - 0.09, -1], [STAIR[1] + 0.09, 1]]) {
      const q = (t: number, y: number, o: number): V3 => rc(t, n + o * 0.09, y);
      const [ya, yb] = [R + 0.14, T + 0.14];
      hull.add(stone, () => {
        for (const o of [-1, 1]) face(stone.reset(), [q(TE + 2.15, R - 0.35, o), q(TE - 0.02, R - 0.35, o), q(TE - 0.02, yb, o), q(TE + 2.15, ya, o)], rc(TE + 1, n + o * 9, T), [WALL_A, WALL_A, WALL_B, WALL_B], 0.6);
        face(stone.reset(), [q(TE + 2.15, R - 0.35, -1), q(TE + 2.15, R - 0.35, 1), q(TE + 2.15, ya, 1), q(TE + 2.15, ya, -1)], rc(TE + 9, n, T), [WALL_A, WALL_A, WALL_B, WALL_B], 0.6);
      }, false, true);
      face(stone.reset(), [q(TE + 2.15, ya, -1), q(TE - 0.02, yb, -1), q(TE - 0.02, yb, 1), q(TE + 2.15, ya, 1)], rc(TE + 1, n, T + 9), WALL_B, 0.6);
      face(snow.reset(), [q(TE + 2.1, ya + 0.04, -1.2 * out), q(TE, yb + 0.04, -1.2 * out), q(TE, yb + 0.04, 0.9 * out), q(TE + 2.1, ya + 0.04, 0.9 * out)], rc(TE + 1, n, T + 9), SNOW);
    }

    /* ---- the nook: packed snow level with the road, banked down to the land at either end ---- */

    hull.add(snow, () => {
      const rows = [NOOK[0] - 2.3, NOOK[0], lerp(NOOK[0], NOOK[1], 0.33), lerp(NOOK[0], NOOK[1], 0.67), NOOK[1], NOOK[1] + 2.3];
      const row = (n: number, k: number): V3 => {
        const rd = road(n);
        const t = lerp(TE - 0.02, rd.t - ROAD_W / 2 + 0.05, k);
        const end = n < NOOK[0] || n > NOOK[1];
        return rc(t, n, end ? ground(...at(t, n)) - 0.2 : rd.y + 0.03);
      };
      for (let i = 0; i < rows.length - 1; i++) {
        for (let k = 0; k < 2; k++) {
          const q: [V3, V3, V3, V3] = [row(rows[i], k / 2), row(rows[i], (k + 1) / 2), row(rows[i + 1], (k + 1) / 2), row(rows[i + 1], k / 2)];
          face(snow.reset(), q, up(q[0]), i === 0 || i === rows.length - 2 ? [0.8, 0.86, 1.0] : PACKED);
        }
      }
    }, true, false);
    // a board at the foot of the steps, for whoever is driving past: steam over a tub
    {
      const [st, sn] = [TE + 2.1, STAIR[0] - 0.45];
      put(wood, st, sn, R - 0.2).box(0.09, 1.65, 0.09, DARK, TIMBER);
      put(wood, st, sn, R + 0.9).box(0.05, 0.46, 0.6, TIMBER, TIMBER_HI, 2);
      put(snow, st, sn, R + 1.36).box(0.12, 0.07, 0.66, SNOW_LO, SNOW);
      for (const [dn, dy, h] of [[-0.14, 0.25, 0.14], [0, 0.27, 0.16], [0.14, 0.25, 0.14]]) put(bits, st + 0.03, sn + dn, R + 0.9 + dy).box(0.012, h, 0.035, CREAM);
      put(bits, st + 0.03, sn, R + 0.98).box(0.012, 0.12, 0.42, CREAM);
    }

    /* ---- the pool: its edge, the paving round it, the basin, the water ---- */

    const shore = shoreline();
    const M = shore.length;
    // how far out the terrace's edge is along the line through each corner of the pool's edge
    const far = shore.map(([p]) => {
      const [a, l] = pol(p, 1);
      const dt = a * SB + l * CB;
      const dn = a * CB - l * SB;
      const kt = dt > 1e-6 ? (TE - CT) / dt : dt < -1e-6 ? (TW - CT) / dt : 1e9;
      const kn = dn > 1e-6 ? (NN - CN) / dn : dn < -1e-6 ? (NS - CN) / dn : 1e9;
      return Math.min(kt, kn);
    });
    // the paving, laid out from the water in wedges: wet stone by the pool, then slush, then the snow
    // that lies on everything the steam does not reach
    const STEPS = [0, 0.55, 1.3, 2.3, 3.5, 4.9, 6.5, 8.3, 10.3, 99];
    const tint = (j: number, i: number): RGB => {
      if (j === 0) return WET;
      if (j === 1) return SLUSH;
      const k = 0.96 + 0.08 * (((i * 7 + j * 13) % 5) / 4);
      return j === 2 ? [0.8 * k, 0.86 * k, 1.0 * k] : [SNOW_LO[0] * k, SNOW_LO[1] * k, SNOW_LO[2] * k];
    };
    for (let i = 0; i < M; i++) {
      const j = (i + 1) % M;
      const at0 = (q: number, s: number): V3 => pt(...pol(shore[q][0], Math.min(far[q], shore[q][1] + STEPS[s])), T);
      for (let s = 0; s < STEPS.length - 1; s++) {
        if (shore[i][1] + STEPS[s] >= far[i] - 1e-3 && shore[j][1] + STEPS[s] >= far[j] - 1e-3) break;
        const b = s === 0 ? stone : snow;
        const q: [V3, V3, V3, V3] = [at0(i, s), at0(j, s), at0(j, s + 1), at0(i, s + 1)];
        hull.add(b, () => face(b.reset(), q, up(q[0]), s === 0 ? [WET, WET, ROCK_A, ROCK_A] : [tint(s, i), tint(s, j), tint(s + 1, j), tint(s + 1, i)]), true, false);
      }
    }
    // the basin: a wall down from the paving to a seat that runs all the way round under the water,
    // then down again to a bottom of stone. All of it is solid, and none of it is ever seen.
    const mid = pt(0, 0, W - DEEP);
    hull.add(stone, () => {
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M;
        const ring = (q: number, inset: number, y: number): V3 => pt(...pol(shore[q][0], shore[q][1] - inset), y);
        face(stone.reset(), [ring(i, 0, W - SEAT), ring(j, 0, W - SEAT), ring(j, 0, T), ring(i, 0, T)], mid, WET, 0.5);
        face(stone.reset(), [ring(i, 0.45, W - SEAT), ring(j, 0.45, W - SEAT), ring(j, 0, W - SEAT), ring(i, 0, W - SEAT)], up(mid), WET, 0.5);
        face(stone.reset(), [ring(i, 0.52, W - DEEP), ring(j, 0.52, W - DEEP), ring(j, 0.45, W - SEAT), ring(i, 0.45, W - SEAT)], mid, WET, 0.5);
        face(stone.reset(), [mid, ring(i, 0.52, W - DEEP), ring(j, 0.52, W - DEEP), mid], up(mid), WET, 0.5);
      }
    });
    const sheet = new Builder();
    for (let i = 0; i < M; i++) {
      const j = (i + 1) % M;
      // (it runs a hand's breadth in under the stones all round)
      const ring = (q: number, k: number): V3 => pt(...pol(shore[q][0], (shore[q][1] + 0.04) * k), W);
      [0, 0.5].forEach((k, s) => {
        const [k1, e0, e1] = [k + 0.5, s * 0.5, s * 0.5 + 0.5];
        if (s) sheet.reset().tri(ring(j, k), ring(i, k), ring(i, k1), [e0, 0], [e0, 0], [e1, 0]);
        sheet.reset().tri(ring(j, k), ring(i, k1), ring(j, k1), [e0, 0], [e1, 0], [e1, 0]);
      });
    }
    // (drawn from both sides, so that it does not matter which way round the edge was gone)
    this.water = poolWater(shared, tex.waterNoise);
    this.water.side = DoubleSide;
    const pond = new Mesh(sheet.build(), this.water);
    pond.frustumCulled = false;
    root.add(pond);

    /* ---- the stones round it ---- */

    // along the brink, flat ones, a hand's breadth out of the water: all there is between a bather
    // and the view, and what whoever sits there lays their arms on
    [[-70, 0.3, 0.36, 0.33, 0.2], [-49, 0.3, 0.34, 0.32, -0.3], [-27, 0.29, 0.33, 0.3, 0.1], [-6, 0.28, 0.32, 0.3, -0.2], [14, 0.29, 0.31, 0.31, 0.3], [31, 0.3, 0.25, 0.3, -0.1]].forEach(([p, out, wide, deep, turn], i) => {
      const [a, l] = pol(p, shore.reduce((best, s) => (Math.abs(s[0] - p) < Math.abs(best[0] - p) ? s : best))[1] + out);
      const top = W + LIP + ((i * 5) % 3) * 0.004;
      const [x, , z] = pt(a, l, 0);
      hull.add(stone, () => stone.reset().translate(x, top - 0.5, z).rotateY(turnOf(p) + turn).scale(wide * 2, 1, deep * 2).prism(0.55, 0.5, 0.5, 7, { color: WET, colorTop: ROCK_A, capTop: true }), true, false);
    });
    // at the back, hewn blocks either side of the nook and one behind it, standing on the bottom
    ([[-1.9, -1.07, 0.34, 1.0, 0], [-2.76, -1.93, 0.34, 1.02, 0.005], [-1.88, -1.05, -1.0, -0.34, 0.004], [-2.74, -1.91, -1.03, -0.34, -0.003], [-2.9, -2.2, -0.33, 0.33, 0.002]] as const).forEach(([a0, a1, l0, l1, dy]) => {
      const [x, , z] = pt((a0 + a1) / 2, (l0 + l1) / 2, 0);
      hull.add(stone, () => stone.reset().translate(x, W - DEEP - 0.05, z).rotateY(turnOf(0)).scale(l1 - l0, 1, a1 - a0).prism(0.735, 0.7071, DEEP + 0.05 + LIP + dy, 4, { twist: 0.5, color: WET, colorTop: [0.4, 0.43, 0.53], capTop: true }), true, false);
    });
    for (const [a, l, seed] of [[-2.52, 0.84, 61], [-2.5, -0.86, 62], [-2.7, 0.02, 63]]) snow.reset().translate(...pt(a, l, W + LIP + 0.012)).rotateY(seed).blob(0.19, { seed, jitter: 0.16, detail: 0, squash: [1.05, 0.24, 0.9], color: SNOW_LO, colorTop: SNOW, uvScale: 1.6 });
    // and everywhere else boulders, sunk in the paving, snow on the side of each that is away from the steam
    const boulder = (a: number, l: number, size: number, lift: number, squash: number, seed: number, p: number) => {
      const [x, , z] = pt(a, l, 0);
      hull.add(stone, () => stone.reset().translate(x, T + lift, z).rotateY(seed * 1.7).blob(size, { seed, jitter: 0.16, detail: 1, squash: [1.1, squash, 1], color: ROCK_A, colorTop: ROCK_B, uvScale: 1.3 }));
      const [ox, oz] = dirOf(p);
      snow.reset().translate(x + ox * size * 0.22, T + lift + size * squash * 0.74, z + oz * size * 0.22).rotateY(seed).blob(size * 0.6, { seed: seed + 50, jitter: 0.12, detail: 0, squash: [1.05, 0.3, 0.95], color: SNOW_LO, colorTop: SNOW, uvScale: 1.6 });
    };
    for (const [p, out, size, lift, squash, seed] of [[-143, 0.55, 0.42, 0.0, 0.7, 20], [-128, 0.42, 0.56, 0.08, 0.74, 11], [-106, 0.45, 0.62, 0.16, 0.8, 12], [-86, 0.4, 0.5, 0.05, 0.72, 13], [66, 0.5, 0.5, 0.06, 0.74, 15], [86, 0.45, 0.6, 0.14, 0.78, 16], [106, 0.42, 0.52, 0.05, 0.72, 17], [128, 0.4, 0.46, 0.02, 0.7, 18], [143, 0.55, 0.4, 0.0, 0.7, 19]]) {
      const edge = shore.reduce((best, s) => (Math.abs(s[0] - p) < Math.abs(best[0] - p) ? s : best))[1];
      boulder(...pol(p, edge + out), size, lift, squash, seed, p);
    }

    /* ---- where the water comes in: a box at the head of the pipe from the hill, a bamboo over a rock ---- */

    // (the box stands hard by the boulders, so that the bamboo crosses rock and never the way round the pool)

    const SRC: [number, number] = [1.38, 1.62];
    // (it stands as high as the bamboo that lies on it)
    boulder(SRC[0], SRC[1], 0.6, 0.39, 0.8, 31, 50);
    const head = pt(1.0, 3.3, T);
    hull.add(wood, () => wood.reset().translate(head[0], T, head[2]).rotateY(turnOf(0)).box(0.42, 1.04, 0.42, DARK, TIMBER, 1.5), false, true);
    wood.reset().translate(head[0], T + 1.04, head[2]).rotateY(turnOf(0)).box(0.5, 0.04, 0.5, TIMBER, TIMBER_HI);
    snow.reset().translate(head[0], T + 1.08, head[2]).rotateY(turnOf(0)).box(0.46, 0.1, 0.46, SNOW_LO, SNOW);
    const p0 = pt(1.02, 3.11, T + 0.93);
    const p1 = pt(1.45, 0.95, T + 0.79);
    {
      const [dx, dy, dz] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
      const len = Math.hypot(dx, dy, dz);
      wood.reset().translate(...p0).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(dy / len)).prism(0.042, 0.04, len, 6, { color: BAMBOO, colorTop: [0.74, 0.78, 0.46], uRepeat: 1, vRepeat: 4, capTop: true });
      // (its joints)
      for (const k of [0.22, 0.5, 0.78]) wood.reset().translate(p0[0] + dx * k, p0[1] + dy * k, p0[2] + dz * k).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(dy / len)).prism(0.048, 0.048, 0.025, 6, { color: [0.42, 0.46, 0.26] });
    }
    this.inlet.set(...pt(1.46, 0.9, W));
    this.pool.set(...pt(0, 0, W + 0.1));

    /* ---- the stone lantern: a foot, a shaft, a table, a fire box open on four sides, a cap under snow ---- */

    {
      const [x, , z] = pt(1.75, 3.15, 0);
      const s = (y: number) => stone.reset().translate(x, T + y, z).rotateY(turnOf(20));
      hull.add(stone, () => {
        s(0).prism(0.27, 0.22, 0.1, 6, { color: WALL_A, colorTop: WALL_B });
        s(0.1).prism(0.11, 0.09, 0.43, 6, { color: WALL_A, colorTop: WALL_B });
      }, false, true);
      s(0.53).prism(0.19, 0.27, 0.07, 6, { color: WALL_A, colorTop: WALL_B, capTop: true });
      for (const [cx, cz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) s(0.6).translate(cx, 0, cz).box(0.05, 0.24, 0.05, WALL_A, WALL_B);
      s(0.6).prism(0.055, 0.07, 0.025, 6, { color: [0.16, 0.14, 0.14], capTop: true });
      s(0.84).prism(0.45, 0.07, 0.2, 6, { color: WALL_A, colorTop: WALL_B, capBottom: true });
      s(1.04).prism(0.06, 0.035, 0.09, 6, { color: WALL_B, capTop: true });
      snow.reset().translate(x, T + 0.9, z).rotateY(turnOf(20)).prism(0.42, 0.1, 0.17, 6, { color: SNOW_LO, colorTop: SNOW });
      snow.reset().translate(x, T + 1.12, z).blob(0.06, { seed: 3, jitter: 0.1, detail: 0, squash: [1.2, 0.6, 1.2], color: SNOW });
      this.lamp.set(x, T + 0.72, z);
    }

    /* ---- the screen along the road side: brushwood between posts, snow along its top ---- */

    {
      const from = STAIR[1] + 0.2;
      const bays = 4;
      const bay = (NN - from) / bays;
      for (let i = 0; i <= bays; i++) put(wood, TE - 0.2, from + i * bay, T - 0.1).box(0.1, 1.55, 0.1, DARK, TIMBER);
      for (let i = 0; i < bays; i++) {
        const n = from + (i + 0.5) * bay;
        hull.add(wood, () => put(wood, TE - 0.2, n, T + 0.06).box(0.05, 1.2, bay - 0.1, BRUSH, [0.44, 0.35, 0.26], 2.5), false, true);
        for (const y of [0.22, 1.12]) put(wood, TE - 0.255, n, T + y).box(0.05, 0.06, bay - 0.1, DARK, TIMBER);
        put(snow, TE - 0.2, n, T + 1.26).box(0.15, 0.09, bay - 0.14, SNOW_LO, SNOW);
      }
    }
    // snow heaped along the two edges nobody looks out over
    put(snow, TW + 0.14, (NS + NN) / 2 - 0.9, T).box(0.36, 0.13, NN - NS - 2.2, SNOW_LO, SNOW);
    put(snow, (TW + TE) / 2, NS + 0.14, T).box(TE - TW - 0.1, 0.115, 0.36, SNOW_LO, SNOW);

    /* ---- the hut: a board floor, three walls, a doorway toward the pool, a roof that falls to the back ---- */

    // It is built for whoever walks into it: the lintel is a head and a half over the floor, the roof
    // at the back is not much lower, and there is a long stride of floor between the bench and the
    // doorway. (It was a head lower all round and a stride shallower: whoever went in looked out
    // over the top of its walls with the roof at their chin.) Its front stands where it stood.
    const FRONT = HN + 1.15;
    const BACK = HN - 1.55;
    const MID = (FRONT + BACK) / 2;
    const [hx, hz] = at(HT, MID + 0.25);
    c.roofs.add([hx, T + 1.27, hz], [4.4, 2.71, FRONT - BACK + 1.03], YAW_N);
    /** how high the roof is over the terrace at a place: it falls to the back */
    const roofAt = (n: number) => T + 2.44 + (n - BACK) * Math.tan(0.115);
    hull.add(wood, () => put(wood, HT, MID, T).box(3.9, 0.12, FRONT - BACK, DARK, TIMBER, 1), true, false);
    for (const dt of [-1.95, 1.95]) {
      put(wood, HT + dt, FRONT, T).box(0.11, 2.72, 0.11, DARK, TIMBER);
      put(wood, HT + dt, BACK, T).box(0.11, 2.42, 0.11, DARK, TIMBER);
      hull.add(wood, () => put(wood, HT + dt, MID, T).box(0.05, 2.42, FRONT - BACK - 0.1, DARK, TIMBER, 1.2), false, true);
      // (toward the pool it is boarded to the waist either side of the doorway, and open above)
      hull.add(wood, () => put(wood, HT + dt * 0.69, FRONT, T).box(1.1, 0.95, 0.05, DARK, TIMBER, 1.2), false, true);
      put(wood, HT + dt * 0.375, FRONT, T).box(0.1, 2.7, 0.1, DARK, TIMBER);
    }
    hull.add(wood, () => put(wood, HT, BACK, T).box(3.8, 2.42, 0.05, DARK, TIMBER, 1.2), false, true);
    put(wood, HT, FRONT, T + 2.58).box(4.0, 0.1, 0.1, DARK, TIMBER);
    put(wood, HT, BACK, T + 2.36).box(4.0, 0.08, 0.1, DARK, TIMBER);
    put(wood, HT, MID + 0.25, roofAt(MID + 0.25)).rotateX(-0.115).box(4.5, 0.06, FRONT - BACK + 1.2, [0.2, 0.17, 0.17], [0.3, 0.26, 0.25]);
    put(snow, HT, MID + 0.25, roofAt(MID + 0.25)).rotateX(-0.115).translate(0, 0.06, -0.04).box(4.4, 0.17, FRONT - BACK + 1.06, SNOW_LO, SNOW);
    // inside: a bench along the back, a shelf over it with three baskets, pegs and somebody's towel
    hull.add(wood, () => put(wood, HT - 0.4, BACK + 0.3, T + 0.48).box(2.6, 0.05, 0.38, TIMBER, TIMBER_HI, 1), true, false);
    for (const dt of [-1.1, 1.1]) put(wood, HT - 0.4 + dt, BACK + 0.3, T + 0.12).box(0.06, 0.36, 0.34, DARK, TIMBER);
    put(wood, HT, BACK + 0.18, T + 1.3).box(3.6, 0.04, 0.32, TIMBER, TIMBER_HI, 1);
    for (const dt of [-1.15, 0, 1.15]) {
      put(wood, HT + dt, BACK + 0.18, T + 1.34).scale(0.46, 1, 0.3).prism(0.6, 0.7071, 0.11, 4, { twist: 0.5, color: [0.46, 0.36, 0.22], colorTop: [0.8, 0.66, 0.42], uRepeat: 6, vRepeat: 2 });
      put(wood, HT + dt, BACK + 0.18, T + 1.345).box(0.36, 0.012, 0.22, [0.3, 0.24, 0.16]);
      this.baskets.push(rc(HT + dt, BACK + 0.18, T + 1.357));
    }
    for (const dn of [-0.45, 0.05, 0.55]) put(wood, HT + 1.89, HN + dn, T + 1.5).box(0.09, 0.03, 0.03, DARK);
    put(bits, HT + 1.85, HN + 0.05, T + 0.98).box(0.02, 0.53, 0.26, [0.82, 0.8, 0.74], CREAM);
    // the curtain in the doorway: three short lengths of blue cloth on a rod under the lintel, a pale
    // band along their hems, which hang clear of the head of whoever comes in
    put(wood, HT, FRONT + 0.05, T + 2.52).box(1.42, 0.03, 0.03, DARK);
    for (let i = -1; i <= 1; i++) {
      const cloth = () => put(bits, HT + i * 0.45, FRONT + 0.05, T + 2.52).rotateX(i * 0.05);
      cloth().translate(0, -0.38, 0).box(0.43, 0.38, 0.012, [INDIGO[0] * 0.8, INDIGO[1] * 0.8, INDIGO[2] * 0.8], INDIGO);
      cloth().translate(0, -0.33, 0.008).box(0.43, 0.05, 0.004, CREAM);
    }
    // a paper lantern hung under the eave, beside the doorway
    {
      const [lt, ln] = [HT + 1.35, HN + 1.62];
      const up = 0.62;
      put(bits, lt, ln, T + 1.88 + up).box(0.012, 0.25, 0.012, [0.1, 0.1, 0.12]);
      put(bits, lt, ln, T + 1.56 + up).prism(0.085, 0.13, 0.15, 8, { color: [PAPER[0] * 0.8, PAPER[1] * 0.75, PAPER[2] * 0.7], colorTop: PAPER });
      put(bits, lt, ln, T + 1.71 + up).prism(0.13, 0.085, 0.15, 8, { color: PAPER, colorTop: [PAPER[0] * 0.85, PAPER[1] * 0.8, PAPER[2] * 0.75] });
      put(bits, lt, ln, T + 1.535 + up).prism(0.09, 0.09, 0.025, 8, { color: [0.1, 0.09, 0.1], capBottom: true });
      put(bits, lt, ln, T + 1.86 + up).prism(0.09, 0.09, 0.025, 8, { color: [0.1, 0.09, 0.1], capTop: true });
      this.paper.set(...rc(lt, ln, T + 1.71 + up));
    }

    /* ---- the washing place: a slab, a stool, a bucket and ladle, a spout running into a trough ---- */

    {
      const [st, sn, sy] = [32.6, 135.0, T + 0.1];
      hull.add(stone, () => put(stone, st, sn, T).box(2.0, 0.1, 1.6, WET, ROCK_A, 0.6), true, false);
      put(wood, st - 0.4, sn - 0.7, sy).box(0.1, 0.95, 0.1, DARK, TIMBER);
      put(wood, st - 0.4, sn - 0.66, sy + 0.8).rotateX(Math.PI / 2 + 0.17).prism(0.03, 0.03, 0.44, 6, { color: BAMBOO, colorTop: [0.74, 0.78, 0.46], capTop: true });
      hull.add(stone, () => put(stone, st - 0.4, sn - 0.14, sy).prism(0.25, 0.3, 0.3, 7, { color: ROCK_A, colorTop: ROCK_B }), false, true);
      put(bits, st - 0.4, sn - 0.14, sy + 0.27).prism(0.27, 0.27, 0.004, 7, { color: [0.3, 0.62, 0.62], capTop: true });
      this.trough.set(...rc(st - 0.4, sn - 0.23, sy + 0.27));
      // the stool
      put(wood, st + 0.45, sn + 0.3, sy + 0.2).box(0.34, 0.04, 0.24, TIMBER, TIMBER_HI);
      for (const dt of [-0.14, 0.14]) put(wood, st + 0.45 + dt, sn + 0.3, sy).box(0.03, 0.2, 0.22, DARK, TIMBER);
      // the bucket: staves and two hoops, water in it, the ladle's cup inside and its handle on the rim
      const [bt, bn] = [st + 0.02, sn + 0.42];
      put(wood, bt, bn, sy).prism(0.14, 0.17, 0.25, 8, { color: DARK, colorTop: TIMBER_HI, uRepeat: 8, capBottom: true });
      for (const [y, r0] of [[0.05, 0.151], [0.18, 0.166]]) put(wood, bt, bn, sy + y).prism(r0, r0 + 0.004, 0.022, 8, { color: [0.16, 0.14, 0.14] });
      put(bits, bt, bn, sy + 0.19).prism(0.155, 0.155, 0.004, 8, { color: [0.3, 0.62, 0.62], capTop: true });
      put(wood, bt, bn, sy + 0.252).rotateY(0.7).translate(0, 0, 0.21).box(0.022, 0.018, 0.5, TIMBER, TIMBER_HI);
      put(wood, bt, bn, sy + 0.2).rotateY(0.7).translate(0, 0, -0.04).prism(0.045, 0.05, 0.07, 6, { color: TIMBER, colorTop: TIMBER_HI, capBottom: true });
    }

    /* ---- the water that runs: off the end of the bamboo into the pool, and from the spout into the trough ---- */

    const falls = new Builder();
    const fall = (top: V3, foot: number, wide: number) => {
      for (const turn of [turnOf(0), turnOf(90)]) falls.reset().translate(top[0], foot, top[2]).rotateY(turn).quad([-wide, 0, 0], [wide, 0, 0], [wide * 0.6, top[1] - foot, 0], [-wide * 0.6, top[1] - foot, 0], [0, 0, 1, (top[1] - foot) * 1.4]);
    };
    fall(pt(1.46, 0.92, T + 0.78), W - 0.02, 0.05);
    fall(rc(32.2, 134.3 + 0.44 + 0.03, T + 0.1 + 0.72), T + 0.37, 0.025);
    // The overflow passes through a scupper below the lip. An open
    // chute keeps the hot water off the stonework before it drops
    // into the grated return below the wall.
    const out = 34.83, end = NN + 0.843;
    const grate = ground(...at(out, end + 0.21)) + 0.234;
    const lip = T - 0.452;
    const green: RGB = [0.25, 0.47, 0.42];
    // Recessed flume, with dressed courses either side and a black
    // tide mark where the snow melts at the base of the wall.
    const course = rng(391);
    for (let i = 0; i < 9; i++) {
      const y = T - 0.48 - i * 0.286;
      let t = out - 2.64 + (i % 2) * 0.345;
      while (t < out + 2.36) {
        const w = 0.432 + course() * 0.563;
        const dark = i > 6 || Math.abs(t + w / 2 - out) < 0.365 && i > 1;
        const k = (0.79 + 0.42 * course()) * (dark ? 0.37 : 0.67);
        put(stone, t + w / 2, NN + 0.04 + 0.009 * i + 0.05 * course(), y)
          .box(w - 0.017, 0.277, 0.198, [0.67 * k, 0.71 * k, 0.8 * k], [0.89 * k, 0.92 * k, k], 1.49);
        t += w;
      }
    }
    put(stone, out, NN + 0.416, lip - 0.065).box(0.353, 0.066, 0.863, ROCK_A, WET);
    for (const side of [-1, 1]) {
      put(bits, out + side * 0.16, NN + 0.42, lip - 0.03).box(0.062, 0.137, 0.85, WET, green);
      put(bits, out + side * 0.187, NN + 0.126, lip - 0.35).rotateX(0.91).box(0.043, 0.532, 0.032, green);
    }
    hull.add(stone, () => put(stone, out, end + 0.12, grate - 0.72).box(1.374, 0.721, 1.57, WALL_A, ROCK_A), true, false);
    put(bits, out, end + 0.18, grate - 0.07).box(0.99, 0.079, 1.12, WET, [0.07, 0.09, 0.098]);
    for (let j = -6; j <= 6; j++) put(bits, out + j * 0.076, end + 0.18, grate - 0.035).box(0.036, 0.05, 1.11, WALL_A, green);
    falls.reset().quad(rc(out - 0.102, NN, lip + 0.012), rc(out + 0.102, NN, lip + 0.012),
      rc(out + 0.092, end, lip + 0.013), rc(out - 0.092, end, lip + 0.013), [0, 1.8, 1, 1]);
    const jet = (s: number, side: number) => rc(out + side * (0.091 - 0.039 * s), end + 0.234 * s, lerp(lip + 0.013, grate, s * s));
    for (let i = 0; i < 6; i++) {
      const s = i / 6, t = (i + 1) / 6;
      falls.reset().quad(jet(s, -1), jet(s, 1), jet(t, 1), jet(t, -1), [0, 1 - s * 3, 1, 1 - t * 3]);
    }
    this.drain.set(...jet(1, 0));
    const run = new Mesh(falls.build(), psxMaterial(shared, { map: tex.waterNoise, lit: false, twoSided: true, tint: [0.7, 0.95, 1.0], uv: [1, 1, 0, 1.7] }));
    run.frustumCulled = false;
    root.add(run);

    /* ---- light, steam, and what moves ---- */

    this.lights.push({ pos: [this.lamp.x, this.lamp.y, this.lamp.z], color: [0.93, 0.74, 0.52], range: 6.3 }, { pos: [this.paper.x, this.paper.y - 0.1, this.paper.z], color: [0.68, 0.57, 0.44], range: 7.8 });
    this.glow = [glows.add(this.lamp.x, this.lamp.y, this.lamp.z, 0.4, [0, 0, 0]), glows.add(this.paper.x, this.paper.y, this.paper.z, 0.46, [0, 0, 0])];
    this.flames = new FlameBatch(shared, tex.waterNoise, 2);
    this.flame = this.flames.add(this.lamp.x, this.lamp.y - 0.1, this.lamp.z, 0.12, 0.2, 0);
    this.steam = new Steam(shared);
    root.add(this.flames.mesh, this.steam.mesh);

    // the visitor's own arms (see `elbow`): for each side a forearm, fuller toward the wrist as fur is, an
    // elbow on the near end of it, and on the far end a paw flat on the stone: a pad, three toes, a thumb
    this.fur = psxMaterial(shared, { map: tex.white, vertexColors: true });
    const pad = (b: Builder, x: number, y: number, z: number, size: number, squash: V3, seed: number) => b.reset().translate(x, y, z).blob(size, { seed, jitter: 0.04, detail: size > 0.05 ? 1 : 0, squash, color: [0.8, 0.8, 0.8], colorTop: [1.05, 1.05, 1.05], uvScale: 1 });
    for (const side of [-1, 1]) {
      const b = new Builder();
      b.reset().rotateX(Math.PI / 2).prism(0.05, 0.064, 0.5, 7, { color: [0.7, 0.7, 0.7], colorTop: [1, 1, 1], smooth: true });
      pad(b, 0, 0, 0, 0.062, [1, 0.95, 1], 3);
      pad(b, 0, -0.014, 0.6, 0.082, [0.92, 0.5, 1.15], 5);
      for (let i = -1; i <= 1; i++) pad(b, i * 0.046, -0.032, 0.705 - Math.abs(i) * 0.012, 0.03, [0.9, 0.75, 1.2], 7 + i);
      pad(b, side * 0.08, -0.032, 0.61, 0.03, [0.9, 0.75, 1.1], 9);
      const m = new Mesh(b.build(), this.fur);
      m.frustumCulled = false;
      m.visible = false;
      root.add(m);
      this.fore.push(m);
    }
    this.clothes = new Mesh(new Builder().build(), psxMaterial(shared, { map: tex.white, vertexColors: true, baked: true }));
    this.clothes.frustumCulled = false;
    this.clothes.visible = false;
    root.add(this.clothes);

    this.interactables.push({
      id: 'bath',
      label: () => (this.you ? 'Get out' : 'Get in'),
      center: this.pool.clone(),
      radius: 1.5,
      reach: 5.5,
      walkOnly: true,
      marker: false,
      hidden: () => !!this.then,
      onClick: () => (this.you ? engine.rise() : this.getIn()),
    });
  }

  /** Where each of the visitor's elbows lies, sat in the nook: on the corner of the stone beside them.
   *
   *  Their arms are not where a body's would be. Arms laid out to either side are behind the edge of
   *  what an eye takes in, so, as in any view out of somebody's own eyes, they are drawn where they can
   *  be seen: the forearms lie forward along the stones to either side and come into the foot of the
   *  picture from its corners, splayed as far as the frame is wide. Only the forearms are drawn: what
   *  joins an elbow to a shoulder is nearer the eye than anything can be drawn. */
  private elbow(side: number): Vector3 {
    return this.tmp.set(...pt(-1.82, side * 0.37, this.level.w + LIP + 0.056));
  }

  /* ---- getting in and out ---- */

  /** Is the truck stood near, with Will in the back of it? */
  private get brought() {
    const v = this.c.drive.vehicle;
    const p = this.pool;
    return !!this.c.engine.people.will && !v.occupied && Math.abs(v.speed) < 0.6 && Math.hypot(v.x - p.x, v.z - p.z) < 34 && Math.abs(v.y - p.y) < 8;
  }

  /** Do something once the picture has gone dark (people change, and are then somewhere else). */
  private after(seconds: number, then: () => void) {
    void this.c.engine.fadeTo(1, seconds * 0.85);
    this.wait = seconds;
    this.then = then;
  }

  private getIn() {
    const e = this.c.engine;
    if (this.you || this.then || e.down || e.carried || e.explore.vehicle) return;
    // (off with the top, out of sight)
    e.audio.noise({ dur: 0.22, gain: 0.05, type: 'bandpass', f: [1800, 900], q: 0.8 });
    this.after(0.3, () => this.enter());
  }

  private enter() {
    const e = this.c.engine;
    const w = this.level.w;
    const [x, , z] = pt(-1.9, 0, 0);
    e.player.place(x, w - SEAT, z, yawOf(0));
    e.sit([x, w - SEAT, z], yawOf(0), -7);
    void e.fadeTo(0, 0.7);
    if (!e.seated) return;
    this.you = true;
    this.since = 0;
    this.aim(true);
    const [fx, , fz] = pt(-2.0, 0, 0);
    e.people.bath = { at: [fx, w - SEAT, fz], yaw: yawOf(0), ledge: SEAT + LIP };
    // the arms are the colour of whoever the visitor is
    const palette = new Map(e.people.you.look.palette ?? []);
    const fur = hex(palette.get('fur') ?? palette.get('skin') ?? '#c9a27a');
    (this.fur.uniforms.uTint.value as Vector3).set(fur[0], fur[1], fur[2]).multiplyScalar(1.3);
    // Will, if he rode down in the back of the truck: on the brink across the water, a little to the left of the view
    if (!this.will && this.brought) {
      const [a, l] = pol(-27, 1.55);
      const [wx, , wz] = pt(a, l, 0);
      e.people.will?.stay({ at: [wx, w - SEAT, wz], yaw: yawOf((Math.atan2(-l, -1.9 - a) * 180) / Math.PI), pose: 'soak', ledge: SEAT + LIP, bare: true, topic: 'soak' });
      this.will = true;
      this.said = 2.2;
      this.ripple(wx, wz, 1);
    }
    this.fold();
    // into the water
    const a = e.audio;
    a.noise({ dur: 0.6, gain: 0.09, type: 'lowpass', f: [900, 300], attack: 0.05 });
    for (let k = 0; k < 4; k++) a.tone({ f: [500 + k * 130, 900 + k * 160], dur: 0.05, gain: 0.03, at: 0.15 + k * 0.09 });
    this.ripple(x, z, 1);
  }

  /** Where the prompt is. From outside it is the pool. From in it, it is the water just in front of
   *  whoever sits there: looked down at, E gets them out; looked up from, the view is left clear. */
  private aim(inWater: boolean) {
    const it = this.interactables[0];
    if (inWater) (it.center as Vector3).set(...pt(-0.95, 0, this.level.w));
    else (it.center as Vector3).copy(this.pool);
    it.radius = inWater ? 0.3 : 1.5;
  }

  /** Up and out: dressed again, and stood on the terrace behind where they sat. */
  private leave() {
    const e = this.c.engine;
    this.you = false;
    this.aim(false);
    e.people.bath = null;
    e.people.you.bare = false;
    for (const m of this.fore) m.visible = false;
    this.fold();
    if (e.seated) e.rise();
    e.audio.noise({ dur: 0.45, gain: 0.07, type: 'lowpass', f: [500, 1100], attack: 0.04 });
    for (let k = 0; k < 3; k++) e.audio.tone({ f: [900 - k * 90, 1300 - k * 60], dur: 0.04, gain: 0.02, at: 0.3 + k * 0.16 });
    if (e.explore.vehicle) return;
    e.setFade(1);
    void e.fadeTo(0, 0.6);
    const [x, , z] = pt(-3.6, 0, 0);
    Object.assign(e.player, { x, y: this.level.t, z, vx: 0, vy: 0, vz: 0 });
  }

  /** Will goes back to the truck (he is simply there: `blink` darkens the picture for the moment of it). */
  private home(blink: boolean) {
    const e = this.c.engine;
    this.will = false;
    this.said = -1;
    e.people.will?.stay(null);
    this.fold();
    if (!blink) return;
    e.setFade(1);
    void e.fadeTo(0, 0.5);
  }

  /** What is left in the baskets: a top, folded, for each of them that is in the water. */
  private fold() {
    const b = new Builder();
    const pile = (at0: V3, cloth: RGB, mark: RGB | null) => {
      const lo: RGB = [cloth[0] * 0.75, cloth[1] * 0.75, cloth[2] * 0.75];
      b.reset().translate(...at0).rotateY(YAW_N).box(0.32, 0.07, 0.2, lo, cloth);
      b.reset().translate(at0[0], at0[1] + 0.07, at0[2]).rotateY(YAW_N + 0.08).box(0.3, 0.06, 0.19, lo, cloth);
      if (mark) b.reset().translate(at0[0], at0[1] + 0.131, at0[2]).rotateY(YAW_N + 0.08).box(0.07, 0.004, 0.07, mark);
    };
    const people = this.c.engine.people;
    if (this.you) pile(this.baskets[0], hex(new Map(people.you.look.palette ?? []).get('hoodie') ?? '#5f9d62'), null);
    if (this.will) pile(this.baskets[2], hex(OUTFIT.tee), hex(OUTFIT.mark));
    b.bake(this.lights);
    this.clothes.geometry.dispose();
    this.clothes.geometry = b.build();
    this.clothes.visible = this.you || this.will;
  }

  private ripple(x: number, z: number, strength: number) {
    const list = this.water.uniforms.uRing.value as Vector4[];
    list[this.ring++ % list.length].set(x, z, this.c.engine.time, strength);
  }

  /* ---- every frame ---- */

  /** While somebody is walking or driving about. */
  tick(dt: number, pl: Player, v: Vehicle | null) {
    const e = this.c.engine;
    if (this.then && (this.wait -= dt) <= 0) {
      const then = this.then;
      this.then = null;
      then();
    }
    // any wish to move gets them up (the engine sees to that): out they come
    if (this.you) {
      this.since += dt;
      if (!e.seated || v) this.leave();
    }
    if (this.will) {
      // he has something to say once he is settled; and he is back in the truck when it is wanted, or
      // when whoever brought him has gone off without him
      if (this.said > 0 && (this.said -= dt) <= 0 && !e.talk.open) e.people.will?.remark('soakin');
      const p = this.pool;
      const t = this.c.drive.vehicle;
      if (t.occupied || Math.abs(t.speed) > 1) this.home(t.occupied);
      else if (!this.you && Math.hypot(pl.x - p.x, pl.z - p.z) > 46) this.home(false);
    }
  }

  /** Every frame, whether anybody is out there or not. `shown` is whether any of it is being drawn. */
  update(dt: number, time: number, shown: boolean) {
    const c = this.c;
    const e = c.engine;
    const g = c.glows;
    const on = shown ? 1 : 0;
    const f = 0.82 + 0.18 * Math.sin(time * 9 + 1) * Math.sin(time * 5.3);
    g.setColor(this.glow[0], 1.3 * f * on, 0.8 * f * on, 0.36 * f * on);
    g.setColor(this.glow[1], 1.2 * on, 0.74 * on, 0.36 * on);
    this.flames.setPower(this.flame, on * (0.85 + 0.15 * f));
    if (!shown) return;
    const cam = e.camera.position;
    const far = Math.hypot(cam.x - this.inlet.x, cam.z - this.inlet.z);
    // The two lanterns are all the light there is here. The lamps at the bend are out of sight and
    // out of reach from the bath, so while somebody is near it two of the world's moving lights are
    // the bath's (the level sets its own again every frame, before this).
    if (far < 70) {
      pointLight(e.shared, 1, this.lamp.x, this.lamp.y, this.lamp.z, 5.8, 0.83 * f, 0.59 * f, 0.34 * f);
      pointLight(e.shared, 3, this.paper.x, this.paper.y - 0.2, this.paper.z, 6.5, 0.58, 0.51, 0.41);
    }
    (this.water.uniforms.uLamp.value as Vector4).set(this.lamp.x, this.lamp.y, this.lamp.z, f);
    const r = this.r;
    if (dt > 0 && far < 260) {
      // The steam (it shows from the lay-by, as the lanterns do). Off the whole pool, tendrils: each
      // leaves the water small and is drawn out to about the height of somebody standing as it thins
      // (no taller, or whoever is sat in the water looks at the valley through a curtain)...
      if (r() < dt * 9) {
        const [x, y, z] = pt(...pol(r() * 360, Math.sqrt(r()) * 1.7), this.level.w + 0.02);
        const big = r();
        this.steam.spawn({ x, y, z, vx: 0.1 + 0.08 * r(), vy: 0.24 + r() * 0.22, vz: 0.04 + 0.05 * r(), life: 3.4 + r() * 2.2, w: [0.45 + 0.25 * big, 0.95 + 0.45 * big], h: [0.5 + 0.3 * big, 1.25 + 0.65 * big], alpha: 0.66 + 0.2 * r(), shape: Math.floor(r() * 3) % 3, flip: r() < 0.5, wander: 0.28 });
      }
      // ...under them, what lies on the water and drifts across it: low and wide, and thickest there...
      if (r() < dt * 3.2) {
        const [x, y, z] = pt(...pol(r() * 360, Math.sqrt(r()) * 1.5), this.level.w - 0.05);
        this.steam.spawn({ x, y, z, vx: 0.12 + 0.1 * r(), vy: 0.04, vz: 0.05 + 0.06 * r(), life: 2.6 + r() * 1.6, w: [1.1, 2.1 + r() * 0.6], h: [0.42, 0.72 + r() * 0.25], alpha: 0.5, shape: 3, flip: r() < 0.5, wander: 0.1 });
      }
      // ...and where the hot water runs in, and over the trough by the washing slab, more of it and quicker.
      if (r() < dt * 4.5) {
        const p = r() < 0.636 ? this.inlet : r() > 0.44 ? this.trough : this.drain;
        this.steam.spawn({ x: p.x, y: p.y, z: p.z, vx: 0.08 + 0.06 * r(), vy: 0.4 + r() * 0.2, vz: 0.03, life: 1.7 + r() * 1.1, w: [0.26, 0.6 + r() * 0.2], h: [0.36, 1.25 + r() * 0.5], alpha: 0.95, shape: Math.floor(r() * 3) % 3, flip: r() < 0.5, wander: 0.22 });
      }
    }
    if (dt > 0 && far < 60) {
      // rings on it: where the water comes in, a bubble now and then, and round whoever is in it
      if ((this.drip -= dt) <= 0) {
        this.drip = 0.55;
        this.ripple(this.inlet.x, this.inlet.z, 0.7);
      }
      if ((this.bubble -= dt) <= 0) {
        this.bubble = 1.2 + r() * 2.2;
        const [x, , z] = this.will && r() < 0.4 ? pt(...pol(-27, 1.35), 0) : this.you && r() < 0.4 ? pt(-1.7, 0, 0) : pt(...pol(r() * 360, r() * 1.3), 0);
        this.ripple(x, z, 0.5);
        if (far < 14) e.audio.tone({ f: [380 + r() * 300, 700 + r() * 400], dur: 0.05, gain: 0.02 * (1 - far / 14), send: 0.2 });
      }
      // the water running in
      if (far < 12 && (this.trickle -= dt) <= 0) {
        this.trickle = 0.1 + r() * 0.05;
        e.audio.noise({ dur: 0.16, gain: 0.018 * (1 - far / 12), type: 'bandpass', f: 2200 + r() * 1800, q: 2.4 });
      }
    }
    this.steam.lamps(this.lamp, f, this.paper, 0.8);
    this.steam.update(dt, time);

    // the visitor's arms come up out of the water as they settle, and lie on the stones
    const k = this.you ? smooth(0.8, 1.5, this.since) : 0;
    const shownArms = k > 0;
    const lens = e.camera as PerspectiveCamera;
    const half = (Math.atan(Math.tan(rad(lens.fov / 2)) * lens.aspect) * 180) / Math.PI;
    const splay = clamp(6 + (half - 41) * 1.25, 4, 30);
    this.fore.forEach((m, i) => {
      m.visible = shownArms;
      if (!shownArms) return;
      const side = i ? 1 : -1;
      m.position.copy(this.elbow(side));
      m.position.y -= (1 - k) * 0.26;
      m.rotation.set(0, turnOf(side * splay), 0);
    });
  }

  dispose() {
    this.steam.sheet.dispose();
  }

  /** Somebody stepped in, or back out: on the way out everything is as it was found. */
  explore(on: boolean) {
    if (on) return;
    const e = this.c.engine;
    if (this.will) e.people.will?.stay(null);
    this.you = this.will = false;
    this.aim(false);
    this.then = null;
    this.said = -1;
    e.people.bath = null;
    e.people.you.bare = false;
    for (const m of this.fore) m.visible = false;
    this.clothes.visible = false;
  }
}
