// THE OVERLOOK'S FLOATPLANE
// Round the point from the pier, under the cliff to the east of the camp where
// the camp's own view cannot see (the spur the camp stands on is in the way,
// on every shape of window), there is a raft moored off the shore with a small
// floatplane tied alongside, its nose to the open bay. The way to it is along
// the shore from the pier: a made path that leaves the road at the pier's
// steps, cobbled, and level across wherever the shore tips, with lanterns on
// stakes down its seaward side and a cairn here and there; then, where the
// beach gives out at the point, a boardwalk on piles round the foot of the
// cliff; then a gangway out to the raft. Nothing says where it goes.
//
// The aeroplane itself is the engine's (engine/plane.ts): this is where it is
// kept.
import { type Parts, assemble } from '../../engine/approach';
import { Mesh, type Object3D, type ShaderMaterial, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import type { Particles } from '../../engine/fx';
import { type RGB, TAU, rng } from '../../engine/math';
import { Plane } from '../../engine/plane';
import type { Player } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { Shed } from './shed';
import { SEA, brinkZ, heightAt } from './terrain';
import { laid, layWay, offWay, rounded, setStone } from './ways';

/** What the dock needs of the level round it (explore.ts gives it its own helpers). */
export interface DockKit {
  engine: Engine;
  root: Object3D;
  tex: Textures;
  solid: Solid;
  spray: Particles;
  rand(): number;
  /** where the pier leaves the shore */
  pierFoot: { x: number; z: number };
  /** where the camp's fire is (the land is coloured by it, and so is a path laid on the land) */
  fire: [number, number];
  thing(id: string, label: string | (() => string), center: Vector3, radius: number, onClick: () => void, reach?: number): Interactable;
  lamp(pos: Vector3, color: RGB, size: number, near: number, light?: number, on?: () => number, gain?: number): void;
  read(id: string, pages: string[][], at: Vector3): void;
  /** things made of boards, as boxes lying flat: see Explore.boards */
  boards: number[][];
}

const WOOD_A: RGB = [0.62, 0.56, 0.5];
const WOOD_B: RGB = [0.92, 0.85, 0.77];
const DARK: RGB = [0.42, 0.38, 0.36];
const IRON: RGB = [0.34, 0.34, 0.38];
const LAMP: RGB = [1.15, 0.7, 0.34];

/** The gangway runs out from the shore at this x. */
const X0 = 87.5;
/** Where the land goes under the water at a given x, by the lie of the land. (Only roughly where it is
 *  seen to: see `land`, below. The raft is moored by this, and the stakes are spaced by it.) */
function waterline(x: number) {
  let z = brinkZ(x) - 18;
  while (heightAt(x, z) > SEA + 0.05 && z > -420) z -= 0.25;
  return z;
}
/** the tops of the boardwalk, the gangway and the raft */
const WALK = SEA + 0.8;
const GANG = SEA + 0.72;
const RAFT = SEA + 0.62;
/** Which way the plane's nose points. The tower bears 9 degrees from here, and a plane left to itself
 *  flies straight: so it is moored turned well to the left of the tower, which then goes by down its
 *  right-hand side. This way it clears the end of the pier by 26 m, the gate's island by 60 m and the
 *  stack beyond it by 50 m, and after that there is nothing but water for as far as it is let go.
 *  (Any further to the left and the pier's end is in the way at two hundred metres.) */
const HEADING = -9;

/** A lantern on the head of a post: an iron foot, four bars, a cap with a knob on it, and between them
 *  the glass, which is its own light (it goes in a mesh that the hour does not light, so it is as bright
 *  seen from behind as from in front, and its glow sits in the middle of it). `put` stands a builder on
 *  the middle of the head of the post; `k` is its size (1 is a hand and a half across). The middle of
 *  the glass, where its glow and its light belong, is LANTERN_MID * k above that. */
export function lanternHead(put: (b: Builder) => Builder, iron: Builder, glass: Builder, k = 1) {
  const bar: RGB = [0.3, 0.28, 0.3];
  const plate: RGB = [0.34, 0.32, 0.34];
  put(iron).box(0.24 * k, 0.03 * k, 0.24 * k, plate);
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(iron).translate(cx * 0.085 * k, 0.03 * k, cz * 0.085 * k).box(0.026 * k, 0.25 * k, 0.026 * k, bar);
  put(glass).translate(0, 0.03 * k, 0).rotateY(Math.PI / 4).prism(0.105 * k, 0.105 * k, 0.25 * k, 4, { color: [1.25, 0.76, 0.34], colorTop: [1.7, 1.25, 0.68] });
  put(iron).translate(0, 0.28 * k, 0).rotateY(Math.PI / 4).prism(0.21 * k, 0.04 * k, 0.11 * k, 4, { color: plate, colorTop: [0.5, 0.47, 0.48], capBottom: true, capTop: true });
  put(iron).translate(0, 0.39 * k, 0).box(0.036 * k, 0.045 * k, 0.036 * k, bar);
}
export const LANTERN_MID = 0.155;

/** A flat four-cornered face, turned to face the way `out` points whichever way round its corners are given. */
function face(b: Builder, p: [V3, V3, V3, V3], out: V3, uv: [number, number, number, number], c0: RGB, c1: RGB = c0) {
  const [a, q, c] = p;
  const [ux, uy, uz, vx, vy, vz] = [c[0] - q[0], c[1] - q[1], c[2] - q[2], a[0] - q[0], a[1] - q[1], a[2] - q[2]];
  if ((uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2] >= 0) b.quad(p[0], p[1], p[2], p[3], uv, c0, c0, c1, c1);
  else b.quad(p[1], p[0], p[3], p[2], uv, c0, c0, c1, c1);
}

export class Dock {
  plane!: Plane;
  shed!: Shed;
  /** where the raft is: its middle, and half its width and length */
  raft!: { x: number; z: number; hw: number; hl: number };
  /** the way to it on foot, from where the path leaves the road at the pier's steps to the middle of the raft: [x, z] points (handy for checking it can be walked) */
  readonly route: [number, number][] = [];
  /** the path along the shore, as it was drawn before it was rounded off: [x, z] points */
  private shore: [number, number][] = [];
  private shown: Mesh[] = [];
  readonly piles: Mesh[] = [];
  private sock!: Mesh;
  private lines!: Mesh;
  private knock = 4;
  private flap = 3;
  private gust = 0;

  constructor(private k: DockKit, parts?: Parts) {
    assemble(parts, this.prepare(k));
  }

  private *prepare(k: DockKit) {
    const wood = new Builder();
    const walk = new Builder();          // what can be stood on, or gets in the way (never drawn)
    const fence = new Builder();         // what gets in the way but is not stood on (never drawn)
    const metal = new Builder();
    const glass = new Builder();         // the lit part of each lantern: drawn as bright as it is, whatever the hour
    const cloth = new Builder();
    const rock = new Builder();
    const shore = waterline(X0);
    // The land as it is drawn. Its triangles are several metres across out here, so the beach that is
    // seen is not quite the one heightAt describes: at the point the two are eight metres apart. Whatever
    // stands on this shore, or has to keep clear of it, goes by this. (The boardwalk went by heightAt,
    // and half of it was inside the foot of the cliff.)
    const land = (x: number, z: number) => {
      const g = k.solid.floor(x, z, 1e9);
      return g > -1e8 ? g : heightAt(x, z);
    };
    const sea = (x: number, z: number) => Math.min(land(x, z), SEA) - 0.6;
    /** a post that cannot be walked through */
    const post = (x: number, z: number, from: number, to: number, r = 0.09) => k.solid.circle(x, z, r, from, to);
    /** a lantern on the head of a post that stands upright, and its light: `y` is the top of the post */
    const lantern = (x: number, y: number, z: number, size: number, glow: number, near: number, light: number, gain?: number) => {
      lanternHead((b) => b.reset().translate(x, y, z), metal, glass, size);
      k.lamp(new Vector3(x, y + LANTERN_MID * size, z), LAMP, glow, near, light, undefined, gain);
    };

    /* ---- the boardwalk round the foot of the cliff, from the point to the raft ---- */
    // It stands in the water on piles, its near edge clear of the beach all the way. Its line starts as a
    // rough one drawn by hand along the water's edge; each point of that is then carried straight out to
    // sea (the sea is on the left hand, going this way) until it is CLEAR beyond where the land comes up
    // out of the water.
    const CLEAR = 0.75;
    const HALF = 0.625;
    const guide: [number, number][] = [[66.6, -54.4], [67.6, -52], [67.2, -49.6], [68.2, -47.5], [70.4, -46], [73.2, -46.4], [76, -45], [78.8, -44.6], [81.6, -44.3], [84.2, -44.1]];
    const outward = guide.map(([gx, gz], i) => {
      const [ax, az] = guide[Math.max(0, i - 1)];
      const [bx, bz] = guide[Math.min(guide.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, bz - az);
      const n: [number, number] = [(bz - az) / l, -(bx - ax) / l];
      let t = -2.5;
      while (t < 6 && land(gx + n[0] * t, gz + n[1] * t) > SEA + 0.1) t += 0.1;
      return { n, t };
    });
    // (Each point goes its own distance out, and a line of points that do is a zig-zag: so none of them
    // is left standing much nearer in than the two either side of it.)
    for (let pass = 0; pass < 2; pass++) {
      const was = outward.map((o) => o.t);
      outward.forEach((o, i) => {
        if (i && i < outward.length - 1) o.t = Math.max(was[i], (was[i - 1] + 2 * was[i] + was[i + 1]) / 4);
      });
    }
    const out = guide.map(([gx, gz], i): { at: [number, number]; n: [number, number] } => {
      const { n, t } = outward[i];
      return { at: [gx + n[0] * (t + CLEAR), gz + n[1] * (t + CLEAR)], n };
    });
    // Its head: back up the beach from the first of those, to where the sand is at the height of the
    // underside of the boards. They end there on a sill, and the step up onto them is the thickness of a board.
    const head = ((): [number, number] => {
      const { at, n } = out[0];
      const sand = (d: number) => Math.max(...[-HALF, 0, HALF].map((side) => land(at[0] - n[0] * d - n[1] * side, at[1] - n[1] * d + n[0] * side)));
      let t = 0;
      while (t < 8 && sand(t + 0.2) < WALK - 0.14) t += 0.05;
      return [at[0] - n[0] * t, at[1] - n[1] * t];
    })();
    // (and where it comes to the square of deck that the gangway leaves from: in at its side, and no further)
    const way: [number, number][] = [head, ...out.map((o) => o.at)];
    const squareZ = Math.max(shore - 2.95 + HALF + 0.05, Math.min(way[way.length - 1][1], shore - 1.0));
    way.push([X0 - 1.8, squareZ]);
    yield;
    // The boards are one run. It is rounded off through those points in short straight lengths, and where
    // two lengths meet they are cut to each other on the line that halves the turn; its last cut lies
    // along the side of the square. (It was a box to each length: at every bend the ends of two of them
    // lay over one another in the same plane, with their corners standing out either side.)
    const run = rounded(way, 1.7);
    const m = run.length - 1;
    const dir = (i: number): [number, number] => {
      const from = Math.min(Math.max(i, 0), m - 1);
      const [[ax, az], [bx, bz]] = [run[from], run[from + 1]];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      return [(bx - ax) / l, (bz - az) / l];
    };
    /** each joint: where it is, which way is across it (toward the sea), and its two corners, seaward and landward */
    const joints = run.map(([x, z], i): { at: [number, number]; n: [number, number]; e: [[number, number], [number, number]] } => {
      const [ax, az] = dir(i - 1);
      const [bx, bz] = dir(i);
      let nx = az + bz;
      let nz = -(ax + bx);
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl;
      nz /= nl;
      // (the sharper the turn, the longer the cut)
      let w = HALF / Math.max(0.5, nx * bz - nz * bx);
      let [px, pz] = [x, z];
      if (i === 0) [px, pz] = [x - bx * 0.17, z - bz * 0.17];
      if (i === m) {
        w = Math.min(HALF * 2, HALF / Math.max(0.5, Math.abs(bx)));
        [nx, nz] = [0, bx < 0 ? 1 : -1];
      }
      return { at: [px, pz], n: [nx, nz], e: [[px + nx * w, pz + nz * w], [px - nx * w, pz - nz * w]] };
    });
    const at3 = (q: [number, number], y: number): V3 => [q[0], y, q[1]];
    let far = 0;
    for (let i = 0; i < m; i++) {
      const [a, b] = [joints[i], joints[i + 1]];
      const len = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
      const [v0, v1] = [far * 0.5, (far + len) * 0.5];
      far += len;
      wood.reset();
      face(wood, [at3(a.e[1], WALK), at3(a.e[0], WALK), at3(b.e[0], WALK), at3(b.e[1], WALK)], [0, 1, 0], [0, v0, HALF, v1], WOOD_B);
      face(wood, [at3(a.e[1], WALK - 0.1), at3(a.e[0], WALK - 0.1), at3(b.e[0], WALK - 0.1), at3(b.e[1], WALK - 0.1)], [0, -1, 0], [0, v0, HALF, v1], WOOD_A);
      for (const side of [0, 1] as const) {
        const outward3: V3 = side ? [-a.n[0], 0, -a.n[1]] : [a.n[0], 0, a.n[1]];
        face(wood, [at3(a.e[side], WALK - 0.1), at3(b.e[side], WALK - 0.1), at3(b.e[side], WALK), at3(a.e[side], WALK)], outward3, [v0, 0, v1, 0.05], WOOD_A, WOOD_B);
      }
      // (what is stood on is its top, one length joined to the next along the cut they share)
      walk.reset().quad(at3(a.e[1], WALK), at3(a.e[0], WALK), at3(b.e[0], WALK), at3(b.e[1], WALK));
      k.boards.push([(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2, Math.atan2(b.at[0] - a.at[0], b.at[1] - a.at[1]), 0.8, len / 2 + 0.3, WALK - 0.6, WALK + 0.7]);
      // a pair of piles under every other joint, and a bearer across them on the line of the cut
      if (i % 2 === 0 && i + 1 < m) {
        const j = joints[i + 1];
        for (const side of [-0.52, 0.52]) {
          const px = j.at[0] + j.n[0] * side;
          const pz = j.at[1] + j.n[1] * side;
          const foot = sea(px, pz);
          wood.reset().translate(px, foot, pz).box(0.16, WALK - 0.1 - foot, 0.16, DARK, WOOD_A, 0.6);
        }
        wood.reset().translate(j.at[0], WALK - 0.22, j.at[1]).rotateY(Math.atan2(-j.n[1], j.n[0])).box(1.4, 0.12, 0.14, DARK, WOOD_A, 0.6);
      }
    }
    // (the end of it that shows: the one on the beach)
    {
      const [dx, dz] = dir(0);
      const e = joints[0].e;
      face(wood.reset(), [at3(e[0], WALK - 0.1), at3(e[1], WALK - 0.1), at3(e[1], WALK), at3(e[0], WALK)], [-dx, 0, -dz], [0, 0, HALF, 0.05], WOOD_A, WOOD_B);
    }
    {
      // the sill under its head, bedded in the sand, and a lantern on a post beside it, to walk toward
      const [hx, hz] = head;
      const [nx, nz] = out[0].n;
      wood.reset().translate(hx - nx * 0.1, WALK - 0.4, hz - nz * 0.1).rotateY(Math.atan2(nx, nz)).box(1.6, 0.3, 0.22, DARK, WOOD_A, 0.6);
      // (on the side the path does not come up on)
      const [lx, lz] = [hx - nx * 0.25 - nz * 1.0, hz - nz * 0.25 + nx * 1.0];
      const ly = land(lx, lz);
      wood.reset().translate(lx, ly - 0.3, lz).box(0.1, 2.2, 0.1, DARK, WOOD_A, 0.8);
      lantern(lx, ly + 1.9, lz, 1.15, 0.5, 90, 8);
      post(lx, lz, ly - 0.3, ly + 2.2);
    }

    /* ---- the way along the shore to it, from the road at the pier's steps ---- */
    yield;
    // The shore runs north from the pier to the point, the water on its east side. The path keeps a couple
    // of strides in from the water's edge as it is drawn, taking its corners easy, and nowhere wet.
    const edge = (z: number, from: number) => {
      let x = from;
      while (x < 140 && land(x, z) > SEA + 0.05) x += 0.2;
      return x;
    };
    const path: [number, number][] = [];
    for (let z = k.pierFoot.z + 6, x = k.pierFoot.x + 8; z < head[1] - 4; z += 6) {
      x = edge(z, x - 6);
      path.push([x - 2.2, z]);
    }
    const rough = path.map((p) => p[0]);
    path.forEach((p, i) => {
      if (i && i < path.length - 1) p[0] = (rough[i - 1] + 2 * rough[i] + rough[i + 1]) / 4;
      while (land(p[0], p[1]) < SEA + 0.4 && p[0] > 0) p[0] -= 0.2;
    });
    // (it leaves the road beside the stone at the foot of the pier's steps, and passes the signpost)
    path.unshift([k.pierFoot.x + 1.5, k.pierFoot.z + 2.7], [k.pierFoot.x + 4.5, k.pierFoot.z + 3.9]);
    path.push([head[0] - out[0].n[0] * 0.3, head[1] - out[0].n[1] * 0.3]);
    /** where the path is, at a given z along the shore */
    const pathX = (z: number) => {
      let i = 1;
      while (i < path.length - 1 && path[i][1] < z) i++;
      const [[ax, az], [bx, bz]] = [path[i - 1], path[i]];
      return ax + (bx - ax) * Math.min(1, Math.max(0, (z - az) / (bz - az || 1)));
    };
    yield;
    // The path is made, not only worn. Its bed is level across: where the shore tips it is built up on the
    // low side, with a bank down to the beach; and it is cobbled the whole way, in the same stone as the
    // path at the cabin's door. It is one piece, and it can be stood on. (It was a foot's width of worn
    // sand that tipped with the shore, and gave out at each cairn for a few flat stones.)
    const CAIRNS = [-189, -161, -126, -94, -66];
    const made = new Builder();
    const bed = layWay(made, path, { half: 0.42, level: 0.62, wear: 0.85, ground: land, fire: k.fire, seed: 7, fadeIn: 2.5, fadeOut: 1.2 });
    yield;
    const bedMesh = new Mesh(made.build(), laid(psxMaterial(k.engine.shared, { map: k.tex.ground, vertexColors: true, twoSided: true, texFade: [70, 300] })));
    this.shown.push(bedMesh);
    // (from here on `land` is the path wherever the path is: what stands beside it stands on its banks)
    k.solid.add(bedMesh);
    this.shore = path;
    const cr = rng(2203);
    const rows = rounded(path, 0.4);
    rows.forEach(([x, z], i) => {
      if (i === rows.length - 1) return;
      const [ax, az] = rows[Math.max(0, i - 1)];
      const [bx, bz] = rows[Math.min(rows.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      // (two to a row, and each row set a little to one side of the last, so that no joint runs on)
      for (const across of [-0.2, 0.2]) {
        const off = across + (i % 2 ? 0.09 : -0.09) + (cr() - 0.5) * 0.07;
        const along = (cr() - 0.5) * 0.07;
        setStone(rock, x - ((bz - az) / l) * off + ((bx - ax) / l) * along, z + ((bx - ax) / l) * off + ((bz - az) / l) * along, 0.165 + cr() * 0.045, bed, cr);
      }
    });
    /** A place beside the path at a given z, so far off it: on its seaward side, unless that is wet there. */
    const beside = (z: number, off: number) => (land(pathX(z) + off, z) > SEA + 0.3 ? pathX(z) + off : pathX(z) - off);
    // lantern stakes down the seaward side of it, each in sight of the next
    for (const sx of [21, 29, 37, 45, 53]) {
      const z = waterline(sx) + 2.2;
      // (where they always were, but for those the path would otherwise brush past)
      const x = sx > pathX(z) + 1 && land(sx, z) > SEA + 0.3 ? sx : beside(z, 1);
      const y = land(x, z);
      // (each stake leans a little, as it was driven; its lantern stands square on the head of it all the same)
      const lean = ((sx % 3) - 1) * 0.04;
      const stake = (b: Builder) => b.reset().translate(x, y - 0.3, z).rotateZ(lean);
      stake(wood).box(0.09, 1.75, 0.09, DARK, WOOD_A, 0.8);
      lanternHead((b) => stake(b).translate(0, 1.75, 0), metal, glass, 0.9);
      const mid = 1.75 + LANTERN_MID * 0.9;
      k.lamp(new Vector3(x - Math.sin(lean) * mid, y - 0.3 + Math.cos(lean) * mid, z), LAMP, 0.42, 75, 6);
      post(x, z, y - 0.3, y + 1.45, 0.07);
    }
    // Between the lanterns, a cairn at the path's side every so often: enough to say that somebody keeps
    // this way, and comes by it.
    const r = rng(1877);
    const stoneA: RGB = [0.74, 0.72, 0.76];
    const stoneB: RGB = [1.02, 1.0, 1.0];
    for (const z of CAIRNS) {
      const cz = z + (r() - 0.5);
      const cx = beside(cz, 0.95);
      const cy = land(cx, cz);
      let up = -0.05;
      for (const size of [0.26, 0.2, 0.15, 0.1]) {
        rock.reset().translate(cx + (r() - 0.5) * size * 0.3, cy + up + size * 0.5, cz + (r() - 0.5) * size * 0.3).rotateY(r() * TAU);
        rock.blob(size, { seed: Math.floor(r() * 1e6), jitter: 0.2, detail: 0, squash: [1, 0.6, 1], color: stoneA, colorTop: stoneB, uvScale: 1.1 });
        up += size * 0.95;
      }
      post(cx, cz, cy, cy + 0.6, 0.2);
      // (Five flat stones lay in the path by each cairn, before it was cobbled. The dice they were thrown
      // with are thrown still, so that every cairn after the first is the pile it was.)
      for (let i = 0; i < 5; i++) {
        r();
        r();
        r();
        const sides = 5 + Math.floor(r() * 3);
        for (let j = 0; j < sides + 2; j++) r();
      }
    }
    this.route.push(...path, ...way.slice(1));

    /* ---- the gangway, out from the shore to the raft ---- */
    // A square of deck where the boardwalk turns onto it, so that the corner can be cut. (Its landward
    // side stops short of the beach, as the boardwalk's does: it ran on into the foot of the cliff.)
    const sq = { x: X0 - 0.45, z0: shore - 2.95, z1: shore - 0.05 };
    while (sq.z1 > squareZ + HALF + 0.1 && [-1.35, 0, 1.35].some((dx) => land(sq.x + dx, sq.z1) > WALK - 0.35)) sq.z1 -= 0.05;
    wood.reset().translate(sq.x, WALK - 0.1, (sq.z0 + sq.z1) / 2).box(2.7, 0.1, sq.z1 - sq.z0, WOOD_A, WOOD_B, 0.5);
    walk.reset().translate(sq.x, WALK - 0.1, (sq.z0 + sq.z1) / 2).box(2.7, 0.1, sq.z1 - sq.z0);
    k.boards.push([sq.x, (sq.z0 + sq.z1) / 2, 0, 1.45, (sq.z1 - sq.z0) / 2 + 0.1, WALK - 0.6, WALK + 0.7]);
    for (const [dx, z] of [[-1.25, sq.z0 + 0.15], [1.25, sq.z0 + 0.15], [-1.25, sq.z1 - 0.15], [1.25, sq.z1 - 0.15]]) wood.reset().translate(sq.x + dx, sea(sq.x + dx, z), z).box(0.16, WALK - 0.1 - sea(sq.x + dx, z), 0.16, DARK, WOOD_A, 0.6);
    yield;
    // the gangway itself: from under the edge of that square to the edge of the raft
    const gz0 = sq.z0 + 0.3;
    const gz1 = shore - 6.5;
    wood.reset().translate(X0, GANG - 0.1, (gz0 + gz1) / 2).box(1.3, 0.1, gz0 - gz1 + 0.25, WOOD_A, WOOD_B, 0.5);
    walk.reset().translate(X0, GANG - 0.1, (gz0 + gz1) / 2).box(1.3, 0.1, gz0 - gz1 + 0.25);
    k.boards.push([X0, (gz0 + gz1) / 2, 0, 0.8, (gz0 - gz1) / 2 + 0.4, GANG - 0.6, GANG + 0.7]);
    // A rope rail down each side of it, on three stanchions: for as far as it is a bridge with water under
    // it and no further, from the edge of the square to the edge of the raft. (There was one rail, down
    // one side, and it started in the middle of the square.) Nobody walks through the rope.
    for (const side of [-0.69, 0.69]) {
      const [ra, rb] = [sq.z0 - 0.12, gz1 + 0.12];
      // (the stanchions are fixed to the gangway's sides, to leave the whole width of it to walk on)
      for (const t of [0, 0.5, 1]) wood.reset().translate(X0 + side, GANG - 0.3, ra + (rb - ra) * t).box(0.07, 1.2, 0.07, DARK, WOOD_A, 0.8);
      cloth.reset().translate(X0 + side, GANG + 0.82, (ra + rb) / 2).box(0.035, 0.035, ra - rb, [0.86, 0.76, 0.56], [1, 0.9, 0.7], 2);
      // (as high as the rope and no higher: it stops a walk, not a jump)
      fence.reset().quad([X0 + side, GANG - 0.4, ra], [X0 + side, GANG - 0.4, rb], [X0 + side, GANG + 0.9, rb], [X0 + side, GANG + 0.9, ra]);
    }

    // Carry the seaward line round the corner. A runner coming off
    // the shed's side walk can lean into this turn on the way back.
    const left = X0 - 1.78, right = X0 - 0.69, along = sq.z0 - 0.12;
    wood.reset().translate(left, GANG - 0.31, along).box(0.07, 1.21, 0.07, DARK, WOOD_A);
    cloth.reset().translate((left + right) / 2, GANG + 0.82, along)
      .box(right - left, 0.035, 0.035, [0.86, 0.76, 0.56], [1, 0.9, 0.7], 2);
    fence.reset().quad([left, GANG - 0.4, along], [right, GANG - 0.4, along], [right, GANG + 0.9, along], [left, GANG + 0.9, along]);

    /* ---- the raft: a deck of planks on oil drums, moored fore and aft ---- */
    const raft = (this.raft = { x: X0 - 0.6, z: shore - 11, hw: 3, hl: 4.5 });
    this.route.push([X0, gz1 - 0.5], [raft.x, raft.z]);
    wood.reset().translate(raft.x, RAFT - 0.22, raft.z).box(raft.hw * 2, 0.22, raft.hl * 2, WOOD_A, WOOD_B, 0.45);
    walk.reset().translate(raft.x, RAFT - 0.22, raft.z).box(raft.hw * 2, 0.22, raft.hl * 2);
    k.boards.push([raft.x, raft.z, 0, raft.hw + 0.1, raft.hl + 0.1, RAFT - 0.6, RAFT + 0.9]);
    // a kerb along each edge but the one the plane lies against
    wood.reset().translate(raft.x - raft.hw + 0.07, RAFT, raft.z).box(0.14, 0.1, raft.hl * 2, DARK, WOOD_A, 0.6);
    wood.reset().translate(raft.x, RAFT, raft.z - raft.hl + 0.07).box(raft.hw * 2, 0.1, 0.14, DARK, WOOD_A, 0.6);
    // the drums it floats on, lying across under it, half in the water
    for (const dz of [-3.5, -1.2, 1.2, 3.5]) {
      for (const dx of [-1.5, 1.5]) {
        metal.reset().translate(raft.x + dx - 1.25, SEA + 0.1, raft.z + dz).rotateZ(-Math.PI / 2).prism(0.3, 0.3, 2.5, 8, { color: [0.36, 0.44, 0.54], colorTop: [0.52, 0.62, 0.72], uRepeat: 2, vRepeat: 2, capTop: true, capBottom: true });
      }
    }
    // old tyres down the side the plane lies against, to keep its float off the planks
    for (const dz of [-2.6, 0.2, 3]) metal.reset().translate(raft.x + raft.hw + 0.06, RAFT - 0.34, raft.z + dz).rotateZ(-Math.PI / 2).prism(0.3, 0.3, 0.18, 8, { color: [0.16, 0.16, 0.18], colorTop: [0.24, 0.24, 0.27], capTop: true, capBottom: true });
    // cleats on that edge, and chains down to the moorings at the other two corners
    for (const dz of [-2, 1.6]) metal.reset().translate(raft.x + raft.hw - 0.16, RAFT, raft.z + dz).box(0.09, 0.1, 0.34, [0.75, 0.77, 0.86], [1, 1, 1.1], 2);
    for (const dz of [-raft.hl + 0.3, raft.hl - 0.3]) metal.reset().translate(raft.x - raft.hw - 0.05, SEA - 2.4, raft.z + dz).rotateZ(0.12).box(0.05, 2.9, 0.05, IRON);

    // fuel: three drums standing and one on its side, a hand pump in one of them and its hose coiled by it
    // (What stands on the raft gets in the way, and can be climbed on: the drums and the locker are handed
    // to the Solid as they are drawn, and the posts and the pole as posts. Nothing on it was solid before.)
    const fuel: RGB = [1.05, 0.34, 0.2];
    const fuelHi: RGB = [1.3, 0.46, 0.28];
    const [fx, fz] = [raft.x - raft.hw + 0.75, raft.z + raft.hl - 0.85];
    for (const [dx, dz] of [[0, 0], [0.68, 0.08], [0.2, -0.66]]) {
      for (const b of [metal, walk]) b.reset().translate(fx + dx, RAFT, fz + dz).prism(0.29, 0.29, 0.88, 8, { color: fuel, colorTop: fuelHi, uRepeat: 2, vRepeat: 1, capTop: true });
      for (const h of [0.28, 0.6]) metal.reset().translate(fx + dx, RAFT + h, fz + dz).prism(0.3, 0.3, 0.035, 8, { color: [0.7, 0.24, 0.16], colorTop: [0.9, 0.3, 0.2] });
    }
    for (const b of [metal, walk]) b.reset().translate(fx + 1.5, RAFT + 0.29, fz - 0.5).rotateY(0.5).rotateZ(-Math.PI / 2).translate(0, -0.44, 0).prism(0.29, 0.29, 0.88, 8, { color: [0.36, 0.44, 0.54], colorTop: [0.52, 0.62, 0.72], uRepeat: 2, capTop: true, capBottom: true });
    metal.reset().translate(fx, RAFT + 0.88, fz).prism(0.035, 0.035, 0.5, 5, { color: IRON, colorTop: [0.5, 0.5, 0.56] });
    metal.reset().translate(fx, RAFT + 1.34, fz).rotateZ(-1.1).prism(0.02, 0.02, 0.34, 4, { color: IRON });
    for (let i = 0; i < 3; i++) cloth.reset().translate(fx + 0.55, RAFT + 0.01 + i * 0.05, fz - 1.45).prism(0.3 - i * 0.045, 0.3 - i * 0.045, 0.05, 7, { color: [0.2, 0.2, 0.22], colorTop: [0.3, 0.3, 0.33], capTop: true });

    // a locker with a sloping lid along the landward kerb, and the book kept on it
    const [lx, lz] = [raft.x - raft.hw + 0.55, raft.z - 0.6];
    for (const b of [wood, walk]) b.reset().translate(lx, RAFT, lz).box(0.8, 0.66, 1.9, [0.5, 0.56, 0.6], [0.66, 0.74, 0.78], 1.2);
    for (const b of [wood, walk]) b.reset().translate(lx - 0.02, RAFT + 0.66, lz).rotateZ(0.12).box(0.9, 0.05, 2.0, [0.42, 0.48, 0.52], [0.58, 0.66, 0.7], 1.2);
    cloth.reset().translate(lx + 0.05, RAFT + 0.73, lz + 0.4).rotateZ(0.12).rotateY(0.3).box(0.26, 0.03, 0.34, [0.5, 0.22, 0.18], [0.66, 0.3, 0.24], 3);
    const book = new Vector3(lx + 0.05, RAFT + 0.82, lz + 0.4);
    k.thing('plane-log', 'Read the book', book, 0.32, () =>
      k.read('plane-log', [
        ['SHE WANTS TWO HUNDRED', 'PACES OF WATER TO GET OFF.', 'THE BAY HAS MORE THAN THAT.'],
        ['OUT PAST THE PIER, WITH', 'THE ARCH ON YOUR RIGHT.', 'COME BACK THE SAME WAY.'],
        ['THE TOWER HAS A QUAY', 'ON ITS NEAR SIDE. PUT HER', 'DOWN SHORT AND TAXI IN.'],
      ], book),
      3.2,
    );

    // the windsock, on a pole at the seaward corner, clear of the wing
    const [wx, wz] = [raft.x - raft.hw + 0.35, raft.z - raft.hl + 0.35];
    const poleTop = RAFT + 5.4;
    metal.reset().translate(wx, RAFT, wz).prism(0.06, 0.04, 5.4, 6, { color: [0.7, 0.72, 0.8], colorTop: [1, 1, 1.1], vRepeat: 4 });
    post(wx, wz, RAFT, poleTop);
    metal.reset().translate(wx, poleTop - 0.02, wz).prism(0.3, 0.3, 0.03, 8, { color: [0.8, 0.82, 0.9], colorTop: [1, 1, 1.1] });
    for (const [gx, gz] of [[-1, 0.4], [0.4, -1]]) metal.reset().translate(wx, RAFT, wz).rotateY(Math.atan2(gx, gz)).translate(0, 0, 1.0).rotateX(-0.36).box(0.02, 2.9, 0.02, IRON);
    const sockB = new Builder();
    // (built along its own +X: a mouth, four bands, and an open tail)
    for (let i = 0; i < 4; i++) {
      const c: RGB = i % 2 ? [1.25, 1.2, 1.1] : [1.3, 0.5, 0.24];
      sockB.reset().rotateZ(-Math.PI / 2).translate(0, i * 0.42, 0).prism(0.3 - i * 0.045, 0.3 - (i + 1) * 0.045, 0.42, 6, { color: c, colorTop: c, uRepeat: 2, vRepeat: 1 });
    }
    const clothMat = psxMaterial(k.engine.shared, { map: k.tex.canvas, vertexColors: true, twoSided: true });
    this.sock = new Mesh(sockB.build(), clothMat);
    this.sock.position.set(wx, poleTop, wz);
    this.sock.rotation.order = 'YZX';

    // a lantern on a post where the gangway comes aboard
    wood.reset().translate(X0 - 0.95, RAFT, raft.z + raft.hl - 0.3).box(0.1, 2.0, 0.1, DARK, WOOD_A, 0.8);
    lantern(X0 - 0.95, RAFT + 2.0, raft.z + raft.hl - 0.3, 1.2, 0.6, 130, 11, 1.3);
    post(X0 - 0.95, raft.z + raft.hl - 0.3, RAFT, RAFT + 2.2);

    /* ---- the plane, lying against the raft's seaward side ---- */
    // (her middle is two and a half metres off the raft's edge: near enough to step out onto it)
    const px = raft.x + raft.hw + 2.55;
    const pz = raft.z - 0.5;
    yield;
    this.plane = new Plane(k.engine, { parent: k.root, gear: 'floats', at: [px, SEA, pz], heading: HEADING, body: '#e9dfc6', trim: '#cf5a2e', label: 'Pilot' });
    // her lines, from the cleats to her near float (taken in when she is away)
    const rope = new Builder();
    for (const dz of [-2, 1.6]) {
      rope.reset().translate(raft.x + raft.hw - 0.16, RAFT + 0.1, raft.z + dz).rotateY(Math.PI / 2 - dz * 0.12).rotateX(0.42).box(0.03, 0.03, 0.95, [0.86, 0.76, 0.56], [1, 0.9, 0.7], 3);
    }
    this.lines = new Mesh(rope.build(), clothMat);

    /* ---- put together ---- */
    const shared = k.engine.shared;
    const add = (b: Builder, mat: ShaderMaterial) => {
      if (!b.triangles) return;
      const mesh = new Mesh(b.build(), mat);
      this.shown.push(mesh);
      if (b === wood || b === glass || b === metal) this.piles.push(mesh);
    };
    add(wood, psxMaterial(shared, { map: k.tex.wood, vertexColors: true, texFade: [120, 380] }));
    add(metal, psxMaterial(shared, { map: k.tex.metal, vertexColors: true, texFade: [120, 380] }));
    add(glass, psxMaterial(shared, { map: k.tex.white, lit: false, vertexColors: true }));
    add(cloth, clothMat);
    // (the cairns, and the cobbles: set in the path's bed, which is drawn a hair nearer than it lies, and these a hair nearer than that)
    add(rock, laid(psxMaterial(shared, { map: k.tex.rock, vertexColors: true, texFade: [120, 380] }), 2.5));
    this.shown.push(this.sock, this.lines);
    for (const m of this.shown) {
      (m as Mesh).frustumCulled = false;
      k.root.add(m);
    }
    // what can be stood on is collided with but never drawn, and so are the rope rails
    const ghost = new Mesh(walk.build());
    k.solid.add(ghost);
    ghost.geometry.dispose();
    const rails = new Mesh(fence.build());
    k.solid.add(rails, { floor: false });
    rails.geometry.dispose();
    yield;
    this.shed = new Shed(k);
  }

  /** Somebody stepped into the world, or back out of it. (Everything here is there either way: nothing
   *  is put in or taken out of the picture as somebody steps into it.) */
  explore(_on: boolean) {}

  /** Whether a spot is on the cobbles of the path along the shore. */
  cobbled(x: number, z: number) {
    return offWay(this.shore, x, z) < 0.75;
  }

  /** While somebody is walking about (or flying). */
  tick(dt: number, p: Player) {
    const e = this.k.engine;
    const r = this.k.rand;
    const time = e.time;
    // the sock stands out in the wind off the bay, nodding and swinging a little, and now and then fills
    this.gust += ((Math.sin(time * 0.31) > 0.6 ? 1 : 0.35) - this.gust) * Math.min(1, dt * 1.5);
    this.sock.rotation.y = -Math.PI / 2 + Math.sin(time * 0.7) * 0.22 + Math.sin(time * 1.9) * 0.07;
    this.sock.rotation.z = -0.55 + this.gust * 0.42 + Math.sin(time * 3.1) * 0.05;
    // her lines are only there while she is
    this.lines.visible = !this.plane.moved && !this.plane.occupied;
    const d = Math.hypot(p.x - this.raft.x, p.z - this.raft.z);
    if (d > 40 || dt <= 0) return;
    const a = e.audio;
    const near = 1 - d / 40;
    // the raft's drums knock together, and the float nudges the tyres
    if ((this.knock -= dt) < 0) {
      this.knock = 3 + r() * 6;
      const pan = Math.max(-0.7, Math.min(0.7, (this.raft.x - p.x) / 12));
      a.tone({ f: [150 + r() * 50, 105], dur: 0.14, type: 'triangle', gain: 0.1 * near, lp: 520, pan, send: 0.25 });
      a.noise({ dur: 0.09, gain: 0.05 * near, type: 'lowpass', f: [700, 240], pan });
      if (r() < 0.5) a.tone({ f: [128, 96], dur: 0.12, type: 'triangle', gain: 0.07 * near, lp: 460, at: 0.22 + r() * 0.2, pan, send: 0.25 });
    }
    // the sock cracks when a gust takes it
    if ((this.flap -= dt) < 0) {
      this.flap = 2.5 + r() * 5;
      for (const at of [0, 0.11 + r() * 0.08]) a.noise({ dur: 0.12, gain: 0.07 * near, type: 'lowpass', f: [640, 220], attack: 0.012, at, pan: -0.2 });
    }
  }
}
