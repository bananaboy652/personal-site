// THE OVERLOOK'S FLOATPLANE
// Round the point from the pier, under the cliff to the east of the camp where
// the camp's own view cannot see (the spur the camp stands on is in the way,
// on every shape of window), there is a raft moored off the shore with a small
// floatplane tied alongside, its nose to the open bay. The way to it is along
// the shore from the pier: a trodden line in the sand that leaves the road at
// the pier's steps, with stakes with lanterns on them and a cairn here and
// there to say it is a way; then, where the beach gives out at the point, a
// boardwalk on piles round the foot of the cliff; then a gangway out to the
// raft.
//
// The aeroplane itself is the engine's (engine/plane.ts): this is where it is
// kept. Nothing here is drawn except while somebody is in the world.
import { Mesh, type Object3D, type ShaderMaterial, Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { type RGB, TAU, rng } from '../../engine/math';
import { Plane } from '../../engine/plane';
import type { Player } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { SEA, brinkZ, heightAt } from './terrain';
import { layWay, setStone } from './ways';

/** What the dock needs of the level round it (explore.ts gives it its own helpers). */
export interface DockKit {
  engine: Engine;
  root: Object3D;
  tex: Textures;
  solid: Solid;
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

export class Dock {
  readonly plane: Plane;
  /** where the raft is: its middle, and half its width and length */
  readonly raft: { x: number; z: number; hw: number; hl: number };
  /** the way to it on foot, from where the path leaves the road at the pier's steps to the middle of the raft: [x, z] points (handy for checking it can be walked) */
  readonly route: [number, number][] = [];
  private shown: Object3D[] = [];
  private sock: Mesh;
  private lines: Mesh;
  private knock = 4;
  private flap = 3;
  private gust = 0;

  constructor(private k: DockKit) {
    const wood = new Builder();
    const walk = new Builder();          // what can be stood on, or gets in the way (never drawn)
    const fence = new Builder();         // what gets in the way but is not stood on (never drawn)
    const metal = new Builder();
    const cloth = new Builder();
    const rock = new Builder();
    const worn = new Builder();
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
    /** a lantern on the head of a post: a lit body under a cap */
    const lantern = (x: number, y: number, z: number) => {
      metal.reset().translate(x, y, z).prism(0.1, 0.12, 0.22, 5, { color: [1.2, 0.8, 0.4], colorTop: [1.5, 1.05, 0.55], capTop: true, capBottom: true });
      metal.reset().translate(x, y + 0.22, z).prism(0.16, 0.02, 0.09, 5, { color: IRON, capBottom: true });
    };

    /* ---- the boardwalk round the foot of the cliff, from the point to the raft ---- */
    // It stands in the water on piles, its near edge clear of the beach all the way. Its line starts as a
    // rough one drawn by hand along the water's edge; each point of that is then carried straight out to
    // sea (the sea is on the left hand, going this way) until it is CLEAR beyond where the land comes up
    // out of the water.
    const CLEAR = 0.75;
    const HALF = 0.625;
    const guide: [number, number][] = [[66.6, -54.4], [67.6, -52], [67.2, -49.6], [68.2, -47.5], [70.4, -46], [73.2, -46.4], [76, -45], [78.8, -44.6], [81.6, -44.3], [84.2, -44.1]];
    const out = guide.map(([gx, gz], i): { at: [number, number]; n: [number, number] } => {
      const [ax, az] = guide[Math.max(0, i - 1)];
      const [bx, bz] = guide[Math.min(guide.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, bz - az);
      const n: [number, number] = [(bz - az) / l, -(bx - ax) / l];
      let t = -2.5;
      while (t < 6 && land(gx + n[0] * t, gz + n[1] * t) > SEA + 0.1) t += 0.1;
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
    // (and where it comes to the square of deck that the gangway leaves from: straight in at its side)
    const way: [number, number][] = [head, ...out.map((o) => o.at)];
    const squareZ = Math.max(shore - 2.95 + HALF + 0.05, Math.min(way[way.length - 1][1], shore - 1.0));
    way.push([X0 - 1.6, squareZ]);
    for (let i = 0; i < way.length - 1; i++) {
      const [ax, az] = way[i];
      const [bx, bz] = way[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(bx - ax, bz - az);
      const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2];
      wood.reset().translate(mx, WALK - 0.1, mz).rotateY(yaw).box(HALF * 2, 0.1, len + 0.35, WOOD_A, WOOD_B, 0.5);
      walk.reset().translate(mx, WALK - 0.1, mz).rotateY(yaw).box(HALF * 2, 0.1, len + 0.35);
      k.boards.push([mx, mz, yaw, 0.75, len / 2 + 0.3, WALK - 0.6, WALK + 0.7]);
      // a pair of piles under each joint, and a bearer across them
      for (const side of [-0.52, 0.52]) {
        const px = bx + Math.cos(yaw) * side;
        const pz = bz - Math.sin(yaw) * side;
        const foot = sea(px, pz);
        wood.reset().translate(px, foot, pz).box(0.16, WALK - 0.1 - foot, 0.16, DARK, WOOD_A, 0.6);
      }
      wood.reset().translate(bx, WALK - 0.22, bz).rotateY(yaw).box(1.4, 0.12, 0.14, DARK, WOOD_A, 0.6);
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
      lantern(lx, ly + 1.9, lz);
      k.lamp(new Vector3(lx, ly + 2.0, lz), LAMP, 0.5, 90, 8);
      post(lx, lz, ly - 0.3, ly + 2.2);
    }

    /* ---- the way along the shore to it, from the road at the pier's steps ---- */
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
    // A foot's width of it is worn, no more, and not all the way: it is a way that a few people know, not a
    // road. It gives out at each cairn, where there are stones underfoot instead, and takes up again beyond.
    const CAIRNS = [-189, -161, -126, -94, -66];
    [path[0][1], ...CAIRNS].forEach((from, i) => {
      const to = i < CAIRNS.length ? CAIRNS[i] : path[path.length - 1][1];
      const [z0, z1] = [i ? from + 1.3 : from, i < CAIRNS.length ? to - 1.3 : to];
      const piece: [number, number][] = [[pathX(z0), z0], ...path.filter((p) => p[1] > z0 + 0.5 && p[1] < z1 - 0.5), [pathX(z1), z1]];
      layWay(worn, piece, { half: 0.3, margin: 0.22, wear: 0.5, ground: land, fire: k.fire, seed: 7 + i, fadeIn: i ? 1.2 : 2.5, fadeOut: 1.2 });
    });
    /** A place beside the path at a given z, so far off it: on its seaward side, unless that is wet there. */
    const beside = (z: number, off: number) => (land(pathX(z) + off, z) > SEA + 0.3 ? pathX(z) + off : pathX(z) - off);
    // lantern stakes down the seaward side of it, each in sight of the next
    for (const sx of [21, 29, 37, 45, 53]) {
      const z = waterline(sx) + 2.2;
      // (where they always were, but for those the path would otherwise brush past)
      const x = sx > pathX(z) + 1 && land(sx, z) > SEA + 0.3 ? sx : beside(z, 1);
      const y = land(x, z);
      wood.reset().translate(x, y - 0.3, z).rotateZ((sx % 3 - 1) * 0.04).box(0.09, 1.75, 0.09, DARK, WOOD_A, 0.8);
      metal.reset().translate(x, y + 1.42, z).prism(0.09, 0.11, 0.2, 5, { color: [1.2, 0.8, 0.4], colorTop: [1.5, 1.05, 0.55], capTop: true, capBottom: true });
      metal.reset().translate(x, y + 1.62, z).prism(0.14, 0.02, 0.08, 5, { color: IRON, capBottom: true });
      k.lamp(new Vector3(x, y + 1.5, z), LAMP, 0.42, 75, 6);
      post(x, z, y - 0.3, y + 1.45, 0.07);
    }
    // Between the lanterns, a cairn at the path's side every so often, and by each cairn a few flat
    // stones trodden into the path itself: enough to say that somebody keeps this way, and comes by it.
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
      for (let i = -2; i <= 2; i++) {
        const sz = z + i * 0.62 + (r() - 0.5) * 0.1;
        setStone(rock, pathX(sz) + (r() - 0.5) * 0.16, sz, 0.2 + r() * 0.06, land, r);
      }
    }
    // a signpost where the path leaves the road
    {
      const sx = k.pierFoot.x + 4.2;
      const sz = k.pierFoot.z + 2.6;
      const sy = land(sx, sz);
      wood.reset().translate(sx, sy - 0.2, sz).box(0.12, 2.1, 0.12, DARK, WOOD_A, 0.7);
      wood.reset().translate(sx, sy + 1.45, sz).rotateY(1.25).translate(0.42, 0, 0).box(0.95, 0.24, 0.05, WOOD_A, WOOD_B, 1.5);
      // (a little aeroplane cut out of tin, nailed to the board)
      metal.reset().translate(sx, sy + 1.78, sz).rotateY(1.25).translate(0.42, 0, 0).box(0.34, 0.035, 0.03, [1.3, 1.25, 1.1]);
      metal.reset().translate(sx, sy + 1.76, sz).rotateY(1.25).translate(0.46, 0, 0).box(0.06, 0.075, 0.26, [1.3, 1.25, 1.1]);
      k.thing('plane-sign', 'Read the sign', new Vector3(sx, sy + 1.5, sz), 0.55, () =>
        k.read('plane-sign', [['THE PLANE IS KEPT ROUND', 'THE POINT, UNDER THE CLIFF.', 'EAST ALONG THE SHORE:', 'FOLLOW THE LAMPS.']], new Vector3(sx, sy, sz)),
      );
      post(sx, sz, sy - 0.2, sy + 1.9);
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
      fence.reset().quad([X0 + side, GANG - 0.4, ra], [X0 + side, GANG - 0.4, rb], [X0 + side, GANG + 1.4, rb], [X0 + side, GANG + 1.4, ra]);
    }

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
    lantern(X0 - 0.95, RAFT + 2.0, raft.z + raft.hl - 0.3);
    post(X0 - 0.95, raft.z + raft.hl - 0.3, RAFT, RAFT + 2.2);
    k.lamp(new Vector3(X0 - 0.95, RAFT + 2.1, raft.z + raft.hl - 0.3), LAMP, 0.6, 130, 11, undefined, 1.3);

    /* ---- the plane, lying against the raft's seaward side ---- */
    // (her middle is two and a half metres off the raft's edge: near enough to step out onto it)
    const px = raft.x + raft.hw + 2.55;
    const pz = raft.z - 0.5;
    this.plane = new Plane(k.engine, { parent: k.root, gear: 'floats', at: [px, SEA, pz], heading: HEADING, body: '#e9dfc6', trim: '#cf5a2e', label: 'Pilot', range: 3200 });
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
    };
    add(wood, psxMaterial(shared, { map: k.tex.wood, vertexColors: true, texFade: [120, 380] }));
    add(metal, psxMaterial(shared, { map: k.tex.metal, vertexColors: true, texFade: [120, 380] }));
    add(cloth, clothMat);
    add(rock, psxMaterial(shared, { map: k.tex.rock, vertexColors: true, texFade: [120, 380] }));
    // (the worn line of the path, laid on the land: see ways.ts)
    add(worn, psxMaterial(shared, { map: k.tex.ground, vertexColors: true, twoSided: true, texFade: [70, 300] }));
    this.shown.push(this.sock, this.lines);
    for (const m of this.shown) {
      (m as Mesh).frustumCulled = false;
      m.visible = false;
      k.root.add(m);
    }
    // what can be stood on is collided with but never drawn, and so are the rope rails
    const ghost = new Mesh(walk.build());
    k.solid.add(ghost);
    ghost.geometry.dispose();
    const rails = new Mesh(fence.build());
    k.solid.add(rails, { floor: false });
    rails.geometry.dispose();
    // (the plane is not there for the page's view either: it could not be seen from it anyway)
    this.plane.o.object.visible = false;
  }

  /** Somebody stepped into the world (everything here is shown), or back out of it. */
  explore(on: boolean) {
    for (const m of this.shown) m.visible = on;
    this.plane.o.object.visible = on;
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
