// THE OVERLOOK, FAR FROM THE CAMP
// From the camp the beach, the headland and the islands are a few dark pixels,
// and that is all they are drawn as. Walked up to (or landed on from the boat)
// they have to hold up as well as the camp does. So each of them has a closer
// look that is only built when somebody comes near, and put away again when
// they leave: grass and stones on the ground, and whatever people left there.
// Nothing here is drawn, or even made, for the page's own view.
import { type Group, Mesh, type Object3D, type ShaderMaterial, type Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import { Detail } from '../../engine/detail';
import type { Engine } from '../../engine/engine';
import { type RGB, TAU, rng } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { lanternHead } from './dock';
import { CABIN, TRACK_TOP, TRACK_VALLEY, TRESTLE, cabinPoint } from './explore';
import { FOOTPATH, HAUL } from './harbour';
import { PATH, ROAD, ROPE_WAY, ROPE_WAY0, SEA, TOP_WAY, groundAt, heightAt } from './terrain';
import { laid, layWay, rounded, setStone } from './ways';

export interface AfieldCtx {
  engine: Engine;
  root: Group;
  tex: Textures;
  solid: Solid;
  fire: [number, number];
  arch: [number, number];
  tower: [number, number];
  /** the middle of the jetty at the tower's foot */
  quay: { x: number; z: number };
  pierEnd: { x: number; z: number; dx: number; dz: number };
  /** places to leave bare: [x, z, radius] */
  clear: [number, number, number][];
  /** the land's own boulders: where each is, and how big (grass does not grow up through them) */
  rocks: [number, number, number][];
  /** the path along the shore from the pier to the floatplane (dock.ts): no boulder is thrown down across it */
  shoreWay: [number, number][];
}

interface Scatter {
  x: number;
  z: number;
  radius: number;
  seed: number;
  tufts: number;
  stones: number;
  /** boulders big enough to climb on (these are solid) */
  boulders?: number;
  /** true where the ground is rock that is not part of the land itself (the islands): grass is sparse and dark */
  bare?: boolean;
  /** look for the ground no higher than this (under an arch, a tower, an eave) */
  under?: number;
}

const WOOD_A: RGB = [0.62, 0.56, 0.5];
const WOOD_B: RGB = [0.92, 0.85, 0.77];
const DARK: RGB = [0.42, 0.38, 0.36];

/** the line of the pickup's ramp, from a little way back from its head to its foot */
const RAMP: [number, number][] = [
  [TRESTLE.top[0] + (TRESTLE.top[0] - TRESTLE.foot[0]) * 0.05, TRESTLE.top[1] + (TRESTLE.top[1] - TRESTLE.foot[1]) * 0.05],
  TRESTLE.foot,
];

/** The path from the foot of the cabin's steps to the road: a few yards of cobbles (see yard()). It
 *  stops at the nearer of the pickup's two ruts, which is where the road's own bare earth begins. */
const DOOR_WAY: [number, number][] = (() => {
  const foot = cabinPoint(CABIN.w / 2 + 1.25, 0, (CABIN.door[0] + CABIN.door[1]) / 2);
  return [[foot.x, foot.z], [3.2, -184.95], [6.6, -185.5], [8.95, -186.1]];
})();

/** how far a point is from a line of points */
function off(line: [number, number][], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// The line of the landing stair and the few paces on into the gate.
function gateWay(x: number, z: number) {
  return z > -604 && z < -537 && Math.abs(x - (z < -578 ? 63 - (z + 578) * 0.32 : 63)) < 5.2;
}

export class Afield {
  private detail = new Detail();
  private mats: Record<string, ShaderMaterial>;

  constructor(private c: AfieldCtx) {
    const shared = c.engine.shared;
    this.mats = {
      tuft: psxMaterial(shared, { map: c.tex.tuft, vertexColors: true, cut: true, twoSided: true, wind: [0.07, 2.2, 1], windUv: true }),
      rock: psxMaterial(shared, { map: c.tex.rock, vertexColors: true }),
      wood: psxMaterial(shared, { map: c.tex.wood, vertexColors: true }),
      cloth: psxMaterial(shared, { map: c.tex.canvas, vertexColors: true, twoSided: true }),
      stone: psxMaterial(shared, { map: c.tex.stone, vertexColors: true }),
      metal: psxMaterial(shared, { map: c.tex.metal, vertexColors: true }),
      // (worn ground, laid on the land, and the cobbles set in it: drawn a hair nearer than they lie, see ways.ts)
      ground: laid(psxMaterial(shared, { map: c.tex.ground, vertexColors: true, twoSided: true, texFade: [70, 300] })),
      cobble: laid(psxMaterial(shared, { map: c.tex.rock, vertexColors: true }), 2.5),
      // (the lit part of a lantern, as bright as it is whatever the hour: see dock.ts)
      glass: psxMaterial(shared, { map: c.tex.white, lit: false, vertexColors: true }),
    };
    const pe = c.pierEnd;
    const cy = heightAt(CABIN.x, CABIN.z);
    // the cabin, its yard and the beach in front of it
    this.detail.add({ at: [CABIN.x, cy, CABIN.z - 6], within: 95, build: () => [...this.scatter({ x: CABIN.x, z: CABIN.z - 8, radius: 46, seed: 11, tufts: 230, stones: 46, boulders: 5 }), ...this.yard()] });
    // the foot of the pier and the shore east of it
    this.detail.add({ at: [pe.x - pe.dx * 34, SEA + 2, pe.z - pe.dz * 34], within: 85, build: () => [...this.scatter({ x: pe.x - pe.dx * 40 + 14, z: pe.z - pe.dz * 40 + 2, radius: 34, seed: 12, tufts: 110, stones: 40, boulders: 4 }), ...this.landing()] });
    // the standing stones and the wreck, west along the beach
    this.detail.add({ at: [-36, SEA + 3, -190], within: 85, build: () => this.scatter({ x: -38, z: -186, radius: 36, seed: 13, tufts: 150, stones: 44, boulders: 5 }) });
    // the trail down the valley, in three stretches
    PATH.slice(1, 6).forEach(([x, z], i) => {
      if (i % 2) return;
      this.detail.add({ at: [x, heightAt(x, z), z], within: 80, build: () => this.scatter({ x, z, radius: 34, seed: 20 + i, tufts: 190, stones: 22, boulders: 3 }) });
    });
    // the foot of the cliff stair
    this.detail.add({ at: [-14, heightAt(-14, -40), -40], within: 70, build: () => this.scatter({ x: -14, z: -44, radius: 26, seed: 31, tufts: 130, stones: 30, boulders: 4 }) });
    // where the pickup's ramp comes down
    const [fx, fz] = TRESTLE.foot;
    this.detail.add({ at: [fx, heightAt(fx, fz), fz - 8], within: 75, build: () => this.scatter({ x: fx, z: fz - 8, radius: 30, seed: 32, tufts: 150, stones: 20, boulders: 2 }) });
    // the meadow on the cliff top, along the pickup's track
    this.detail.add({ at: [40, 0, 6], within: 70, build: () => this.scatter({ x: 40, z: 8, radius: 30, seed: 33, tufts: 210, stones: 14 }) });
    // the far headland, round the cairn
    const hx = Math.sin((-33 * Math.PI) / 180) * 430;
    const hz = -Math.cos((-33 * Math.PI) / 180) * 430;
    this.detail.add({ at: [hx, SEA + 4, hz], within: 130, build: () => [...this.scatter({ x: hx, z: hz, radius: 52, seed: 41, tufts: 260, stones: 60, boulders: 7 }), ...this.watch(hx, hz)] });
    // the gate's island
    this.detail.add({ at: [c.arch[0], SEA + 8, c.arch[1]], within: 150, build: () => [...this.scatter({ x: c.arch[0], z: c.arch[1], radius: 58, seed: 51, tufts: 120, stones: 70, boulders: 9, bare: true, under: SEA + 18 }), ...this.ruin()] });
    // the rock the tower stands on, on the side the jetty is
    const nx = Math.cos((112.5 * Math.PI) / 180);
    const nz = Math.sin((112.5 * Math.PI) / 180);
    this.detail.add({ at: [c.tower[0] + nx * 70, SEA + 10, c.tower[1] + nz * 70], within: 190, build: () => [...this.scatter({ x: c.tower[0] + nx * 70, z: c.tower[1] + nz * 70, radius: 75, seed: 61, tufts: 110, stones: 90, boulders: 10, bare: true, under: SEA + 45 }), ...this.quay(nx, nz)] });
  }

  /** Call every frame while somebody is in the world, with where their eye is. */
  update(eye: Vector3) {
    this.detail.update(eye);
  }

  /** Somebody stepped back out to the page: put all of it away. */
  reset() {
    this.detail.reset();
  }

  dispose() {
    for (const m of Object.values(this.mats)) m.dispose();
  }

  private ground(x: number, z: number, under = 1e9) {
    return this.c.solid.floor(x, z, under);
  }

  private add(b: Builder, mat: ShaderMaterial, solid = false): Object3D[] {
    if (!b.triangles) return [];
    const mesh = new Mesh(b.build(), mat);
    mesh.frustumCulled = false;
    this.c.root.add(mesh);
    if (solid) this.c.solid.add(mesh);
    return [mesh];
  }

  /** Grass, stones and a few boulders over a round patch of ground, each standing on whatever is there. */
  private scatter(o: Scatter): Object3D[] {
    const c = this.c;
    const r = rng(7000 + o.seed * 101);
    const tuft = new Builder();
    const pebble = new Builder();
    const boulder = new Builder();
    // somewhere in the patch that is open ground: not water, not boards, not a wall of rock, not on a track
    const spot = (grass: boolean): [number, number, number] | null => {
      for (let tries = 0; tries < 6; tries++) {
        const a = r() * TAU;
        const d = Math.sqrt(r()) * o.radius;
        const x = o.x + Math.cos(a) * d;
        const z = o.z + Math.sin(a) * d;
        const y = this.ground(x, z, o.under);
        if (y < SEA + 0.25) continue;
        if (off(PATH, x, z) < 1.9 || off(ROAD, x, z) < 1.9 || off(ROPE_WAY0, x, z) < 1.3 || off(TOP_WAY, x, z) < 1.1 || off(TRACK_TOP, x, z) < 2.4 || off(TRACK_VALLEY, x, z) < 2.4 || off(RAMP, x, z) < TRESTLE.width / 2 + 0.7) continue;
        if (Math.hypot(x - c.fire[0], z - c.fire[1]) < 3.2 || c.clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) continue;
        // (not through the cabin's floor; and nothing grows or lies about inside the tower, or in its doorway)
        if (Math.hypot(x - CABIN.x, z - CABIN.z) < 5.4) continue;
        if (Math.hypot(x - c.tower[0], z - c.tower[1]) < 25.5) continue;
        if (z < -135 && z > -225 && x < -22 && (off(HAUL, x, z) < 3.35 || off(FOOTPATH, x, z) < 1.12 || (x > -51 && z < -192))) continue;
        if (o.bare) {
          const [tx, tz] = c.tower;
          const q = c.quay;
          if (off([[tx, tz], [q.x, q.z]], x, z) < 4.6 || gateWay(x, z)) continue;
        }
        const land = heightAt(x, z);
        if (!o.bare) {
          // on the land itself (not on a roof, a pier or a boulder)
          if (Math.abs(y - land) > 0.45) continue;
          const kind = groundAt(x, z, c.fire);
          if (kind === 'rock' || kind === 'water') continue;
          if (grass && kind === 'sand' && r() < 0.8) continue;
        } else if (Math.abs(this.ground(x + 0.8, z, o.under) - y) + Math.abs(this.ground(x, z + 0.8, o.under) - y) > 0.9) continue;
        return [x, y, z];
      }
      return null;
    };
    // (The grass is decided first and planted last: by then it is known where this patch's own boulders
    // have come down, and nothing is planted where it would grow up through one of them, or through one
    // of the land's own. The dice are thrown in the order they always were, so nothing else has moved.)
    const grass: { p: [number, number, number]; s: number; k: number; turn: number }[] = [];
    for (let i = 0; i < o.tufts; i++) {
      const p = spot(true);
      const s = 0.26 + r() * 0.34;
      const k = (o.bare ? 0.34 : 0.5) + r() * 0.4;
      const turn = r() * TAU;
      if (p) grass.push({ p, s, k, turn });
    }
    const rocks: [number, number, number][] = [];
    const stoneA: RGB = [0.78, 0.76, 0.8];
    const stoneB: RGB = [1.05, 1.03, 1.03];
    for (let i = 0; i < o.stones; i++) {
      const p = spot(false);
      const size = 0.07 + r() * r() * 0.3;
      const seed = Math.floor(r() * 1e6);
      const turn = r() * TAU;
      if (!p) continue;
      // (no loose stones among the cobbles of the cabin's path, or in the way to the rope as it runs now)
      if (off(DOOR_WAY, p[0], p[2]) < 0.9 + size || off(ROPE_WAY, p[0], p[2]) < 0.9 + size) continue;
      pebble.reset().translate(p[0], p[1] - size * 0.35, p[2]).rotateY(turn);
      pebble.blob(size, { seed, jitter: 0.3, detail: 0, squash: [1, 0.62, 1], color: stoneA, colorTop: stoneB, uvScale: 1.1 });
    }
    for (let i = 0; i < (o.boulders ?? 0); i++) {
      const p = spot(false);
      const size = 0.7 + r() * 1.2;
      const seed = Math.floor(r() * 1e6);
      const turn = r() * TAU;
      if (!p) continue;
      // (a boulder is a good deal wider than the spot it was thrown at: none overhangs a road or a path,
      // and none lies across the path from the cabin's door, as one did, or across the one along the shore)
      if (Math.min(off(ROAD, p[0], p[2]), off(ROPE_WAY, p[0], p[2]), off(ROPE_WAY0, p[0], p[2])) < size * 1.25 + 1.2 || Math.min(off(DOOR_WAY, p[0], p[2]), off(c.shoreWay, p[0], p[2])) < size * 1.25 + 0.9) continue;
      boulder.reset().translate(p[0], p[1] - size * 0.36, p[2]).rotateY(turn);
      boulder.blob(size, { seed, jitter: 0.28, detail: 1, squash: [1, 0.66, 1], color: stoneA, colorTop: stoneB, uvScale: 0.42 });
      rocks.push([p[0], p[2], size]);
    }
    for (const { p, s, k, turn } of grass) {
      if ([...rocks, ...c.rocks].some(([bx, bz, size]) => Math.hypot(p[0] - bx, p[2] - bz) < size * 1.25 + s * 0.6)) continue;
      // (nor up between the cobbles, or in the trodden line along the shore)
      if (off(DOOR_WAY, p[0], p[2]) < 0.85 + s * 0.5 || off(c.shoreWay, p[0], p[2]) < 0.75 + s * 0.5 || off(ROPE_WAY, p[0], p[2]) < 0.8 + s * 0.5) continue;
      tuft.reset().translate(p[0], p[1] - 0.03, p[2]).rotateY(turn);
      for (let j = 0; j < 2; j++) {
        tuft.rotateY(Math.PI / 2);
        tuft.quad([-s, 0, 0], [s, 0, 0], [s, s * 1.3, 0], [-s, s * 1.3, 0], [0, 0, 1, 1], [k, k, k * 0.9]);
      }
    }
    return [...this.add(tuft, this.mats.tuft), ...this.add(pebble, this.mats.rock), ...this.add(boulder, this.mats.rock, true)];
  }

  /** Round the cabin: a wood pile under the eaves, a chopping block with the axe left in it, a barrel
   *  for the rain, a bench against the wall, a net hung up to dry, and a cobbled path from the foot of
   *  the steps to the road. */
  private yard(): Object3D[] {
    const wood = new Builder();
    const cloth = new Builder();
    const metal = new Builder();
    const { w, d, floor } = CABIN;
    const roofline = heightAt(CABIN.x, CABIN.z) + 1.6;
    const base = (lx: number, lz: number) => {
      const p = cabinPoint(lx, 0, lz);
      // (under the eaves the ground is the ground, not the roof)
      p.y = this.ground(p.x, p.z, roofline);
      return p;
    };
    const at = (b: Builder, lx: number, lz: number, lift = 0) => {
      const p = base(lx, lz);
      return b.reset().translate(p.x, p.y + lift, p.z).rotateY(CABIN.yaw);
    };
    // split logs stacked against the north wall, under the eaves
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 9 - row; i++) {
        at(wood, -2.6 + i * 0.26 + row * 0.13, -d / 2 - 0.36, 0.1 + row * 0.2).rotateX(Math.PI / 2).rotateY(i * 1.7 + row).translate(0, -0.25, 0).prism(0.11, 0.1, 0.5, 5, { color: [0.62, 0.52, 0.44], colorTop: [0.98, 0.84, 0.66], capTop: true, capBottom: true });
      }
    }
    // the block, and the axe
    at(wood, 1.6, -d / 2 - 1.9, -0.1).prism(0.34, 0.31, 0.62, 8, { color: DARK, colorTop: [0.95, 0.84, 0.68], uRepeat: 2, capTop: true });
    at(wood, 1.6, -d / 2 - 1.9, 0.46).rotateZ(0.55).rotateY(0.5).box(0.035, 0.74, 0.045, [0.8, 0.68, 0.5]);
    at(metal, 1.66, -d / 2 - 1.9, 0.5).rotateY(0.5).box(0.05, 0.13, 0.2, [1.5, 1.5, 1.7]);
    for (let i = 0; i < 5; i++) at(wood, 1.1 + i * 0.3, -d / 2 - 2.5 + (i % 2) * 0.35, 0.03).rotateX(Math.PI / 2).rotateY(i * 2.1).translate(0, -0.2, 0).prism(0.09, 0.08, 0.4, 3, { color: [0.7, 0.58, 0.46], colorTop: [1, 0.86, 0.66], capTop: true, capBottom: true });
    // a rain barrel at the corner by the door, with hoops
    at(wood, w / 2 + 0.5, -d / 2 + 0.35, -0.08).prism(0.34, 0.38, 0.5, 8, { color: [0.5, 0.42, 0.36], colorTop: [0.7, 0.6, 0.5], uRepeat: 4, vRepeat: 1 });
    at(wood, w / 2 + 0.5, -d / 2 + 0.35, 0.42).prism(0.38, 0.33, 0.48, 8, { color: [0.7, 0.6, 0.5], colorTop: [0.56, 0.48, 0.4], uRepeat: 4, vRepeat: 1 });
    for (const h of [0.08, 0.42, 0.78]) at(metal, w / 2 + 0.5, -d / 2 + 0.35, h).prism(0.385, 0.385, 0.04, 8, { color: [0.7, 0.7, 0.8], colorTop: [0.9, 0.9, 1] });
    at(metal, w / 2 + 0.5, -d / 2 + 0.35, 0.86).prism(0.31, 0.31, 0.01, 8, { color: [0.3, 0.5, 0.7], colorTop: [0.3, 0.5, 0.7], capTop: true });
    // a bench under the window
    at(wood, 0.35, d / 2 + 0.42, 0.42).box(1.7, 0.06, 0.36, WOOD_A, WOOD_B, 1);
    for (const lx of [-0.4, 1.1]) at(wood, lx, d / 2 + 0.42, -0.1).box(0.08, 0.52, 0.32, DARK, WOOD_A, 1);
    // a net on two poles, west of the cabin
    for (const lz of [-1.4, 1.4]) at(wood, -w / 2 - 2.2, lz, -0.2).box(0.09, 2.3, 0.09, DARK, WOOD_A, 0.8);
    at(wood, -w / 2 - 2.2, 0, 1.98).box(0.06, 0.06, 2.9, WOOD_A, WOOD_B, 0.8);
    const net = base(-w / 2 - 2.2, 0);
    cloth.reset().translate(net.x, net.y, net.z).rotateY(CABIN.yaw + Math.PI / 2);
    cloth.quad([-1.35, 0.5, 0], [1.35, 0.5, 0], [1.35, 1.98, 0], [-1.35, 1.98, 0], [0, 0, 3, 1.6], [0.5, 0.56, 0.54], [0.5, 0.56, 0.54], [0.72, 0.78, 0.74], [0.72, 0.78, 0.74]);
    // A path from the foot of the steps to the road: cobbles set in a strip of trodden earth. (There were
    // duckboards here, flat boards on ground that is not flat, and every one of them cut into the turf.
    // A cobble lies on the ground corner by corner: see setStone.)
    const dirt = new Builder();
    const cobble = new Builder();
    const lie = (x: number, z: number) => this.ground(x, z, roofline);
    layWay(dirt, DOOR_WAY, { half: 0.62, ground: lie, fire: this.c.fire, seed: 4, fadeIn: 0.5, fadeOut: 1.6 });
    const r = rng(8111);
    const rows = rounded(DOOR_WAY, 0.36);
    rows.forEach(([x, z], i) => {
      const [ax, az] = rows[Math.max(0, i - 1)];
      const [bx, bz] = rows[Math.min(rows.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      // (three to a row and then two, so that no joint runs on from one row to the next; now and then one more at an edge)
      const places = i % 2 ? [-0.21, 0.21] : [-0.42, 0, 0.42];
      if (r() < 0.35) places.push((r() < 0.5 ? -1 : 1) * (i % 2 ? 0.63 : 0.84));
      for (const across of places) {
        const cx = x - ((bz - az) / l) * across + (r() - 0.5) * 0.07;
        const cz = z + ((bx - ax) / l) * across + (r() - 0.5) * 0.07;
        setStone(cobble, cx, cz, 0.155 + r() * 0.04, lie, r);
      }
    });
    void floor;
    return [...this.add(wood, this.mats.wood), ...this.add(cloth, this.mats.cloth), ...this.add(metal, this.mats.metal), ...this.add(dirt, this.mats.ground), ...this.add(cobble, this.mats.cobble)];
  }

  /** Where the pier meets the shore: crab pots, a coil of rope, an upturned dinghy, mooring posts. */
  private landing(): Object3D[] {
    const wood = new Builder();
    const cloth = new Builder();
    const pe = this.c.pierEnd;
    const head = Math.atan2(pe.dx, pe.dz);
    const sx = pe.x - pe.dx * 40;
    const sz = pe.z - pe.dz * 40;
    const put = (b: Builder, along: number, across: number, lift = 0) => {
      const x = sx + pe.dx * along + pe.dz * across;
      const z = sz + pe.dz * along - pe.dx * across;
      return b.reset().translate(x, this.ground(x, z) + lift, z).rotateY(head);
    };
    // What gets in the way here does so as a post does: something to walk round, and nothing to stand on.
    // (Handed to the Solid as it is drawn, it would be ground to whatever is scattered about this beach
    // afterwards, and where the grass and the stones came down would depend on which way somebody had come.)
    const block = (along: number, across: number, r: number, tall: number) => {
      const x = sx + pe.dx * along + pe.dz * across;
      const z = sz + pe.dz * along - pe.dx * across;
      const g = this.ground(x, z);
      this.c.solid.circle(x, z, r, g - 0.3, g + tall);
    };
    // pots, stacked two deep
    for (let i = 0; i < 5; i++) put(wood, -2.6 - (i % 3) * 0.75, 3.2 + Math.floor(i / 3) * 0.2, i > 2 ? 0.46 : 0).rotateY(i * 0.4).box(0.66, 0.44, 0.5, [0.55, 0.5, 0.42], [0.85, 0.78, 0.64], 2.2);
    for (let i = 0; i < 3; i++) block(-2.6 - i * 0.75, 3.25, 0.34, i < 2 ? 0.9 : 0.44);
    // An upturned dinghy, hauled up the beach beyond the pots, on the side of the pier away from the road,
    // and stowed in line with the pier on two baulks. (It lay in the middle of the road.) It is tipped
    // as the beach is, so that it sits on its baulks and they on the sand along their whole length.
    {
      const [along, across] = [-7.4, 4.4];
      const at = (da: number, dc: number) => this.ground(sx + pe.dx * (along + da) + pe.dz * (across + dc), sz + pe.dz * (along + da) - pe.dx * (across + dc));
      const fall = Math.atan2(at(-1, 0) - at(1, 0), 2);
      const lean = Math.atan2(at(0, 0.6) - at(0, -0.6), 1.2);
      const lie = (b: Builder) => put(b, along, across, 0.11).rotateX(fall).rotateZ(lean);
      lie(wood).scale(1, 1, 2.2).prism(0.74, 0.3, 0.5, 6, { color: [0.4, 0.46, 0.5], colorTop: [0.62, 0.7, 0.74], uRepeat: 3, capTop: true });
      for (const dz of [-0.95, 0.95]) lie(wood).translate(0, -0.15, dz).box(1.5, 0.16, 0.17, DARK, WOOD_A, 0.8);
      for (const da of [-0.95, 0, 0.95]) block(along + da, across, 0.56, 0.6);
    }
    // rope, coiled on the boards at the head of the pier
    for (let i = 0; i < 3; i++) {
      const x = sx + pe.dx * 1.6 + pe.dz * 1.1;
      const z = sz + pe.dz * 1.6 - pe.dx * 1.1;
      cloth.reset().translate(x, SEA + 1.5 + i * 0.05, z).prism(0.3 - i * 0.05, 0.3 - i * 0.05, 0.05, 7, { color: [0.86, 0.76, 0.56], colorTop: [1, 0.9, 0.7], capTop: true });
    }
    // a line of old posts walking out into the shallows beside it
    for (let i = 0; i < 6; i++) {
      const x = sx + pe.dx * (2 + i * 2.6) - pe.dz * 6.5;
      const z = sz + pe.dz * (2 + i * 2.6) + pe.dx * 6.5;
      wood.reset().translate(x, Math.min(this.ground(x, z), SEA) - 0.8, z).rotateZ(((i % 3) - 1) * 0.06).box(0.26, 2.2 - (i % 2) * 0.5, 0.26, DARK, WOOD_A, 0.6);
    }
    return [...this.add(wood, this.mats.wood), ...this.add(cloth, this.mats.cloth)];
  }

  /** By the cairn: whoever kept watch slept here. A ring of stones gone cold, a bedroll under a
   *  lean-to of driftwood, a crate. */
  private watch(hx: number, hz: number): Object3D[] {
    const wood = new Builder();
    const cloth = new Builder();
    const rock = new Builder();
    const r = rng(4141);
    const px = hx + 4.2;
    const pz = hz + 3.1;
    const py = this.ground(px, pz);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + r() * 0.3;
      rock.reset().translate(px + Math.cos(a) * 0.6, py + 0.02, pz + Math.sin(a) * 0.6).rotateY(r() * TAU).blob(0.15 + r() * 0.06, { seed: i + 400, jitter: 0.25, detail: 0, squash: [1, 0.75, 1], color: [0.55, 0.54, 0.6], colorTop: [0.8, 0.8, 0.84], uvScale: 1.5 });
    }
    for (let i = 0; i < 3; i++) wood.reset().translate(px, py + 0.04, pz).rotateY(i * 2.1 + 0.3).translate(0.2, 0, 0).rotateZ(1.3).prism(0.06, 0.05, 0.5, 5, { color: [0.2, 0.19, 0.2], colorTop: [0.34, 0.3, 0.3], capTop: true });
    // the lean-to: three poles against a ridge, and a sheet over them
    const lx = hx - 3.4;
    const lz = hz + 4.4;
    const ly = this.ground(lx, lz);
    for (const side of [-1.1, 1.1]) wood.reset().translate(lx + side, ly - 0.2, lz).box(0.09, 1.5, 0.09, DARK, WOOD_A, 0.8);
    wood.reset().translate(lx, ly + 1.24, lz).box(2.4, 0.08, 0.08, WOOD_A, WOOD_B, 0.8);
    for (const side of [-1, 0, 1]) wood.reset().translate(lx + side * 1.05, ly + 0.06, lz + 1.96).rotateX(-1.02).box(0.06, 2.3, 0.06, WOOD_A, WOOD_B, 0.8);
    cloth.reset().translate(lx, ly, lz).quad([-1.15, 1.3, 0.02], [1.15, 1.3, 0.02], [1.15, 0.12, 1.98], [-1.15, 0.12, 1.98], [0, 0, 2, 2], [0.8, 0.76, 0.7], [0.8, 0.76, 0.7], [0.56, 0.54, 0.5], [0.56, 0.54, 0.5]);
    cloth.reset().translate(lx + 0.1, ly + 0.01, lz + 0.9).rotateY(0.1).box(0.7, 0.1, 1.8, [0.34, 0.4, 0.46], [0.46, 0.54, 0.6], 1.2);
    wood.reset().translate(lx - 0.75, ly - 0.03, lz + 0.5).rotateY(0.3).box(0.5, 0.36, 0.4, [0.56, 0.5, 0.42], [0.84, 0.76, 0.62], 2);
    return [...this.add(wood, this.mats.wood), ...this.add(cloth, this.mats.cloth), ...this.add(rock, this.mats.rock)];
  }

  /** On the gate's island: what fell from the arch. Drums of column and squared blocks, half sunk. */
  private ruin(): Object3D[] {
    const stone = new Builder();
    const r = rng(5151);
    const [ax, az] = this.c.arch;
    const cA: RGB = [0.66, 0.64, 0.72];
    const cB: RGB = [0.98, 0.96, 1];
    for (let i = 0; i < 16; i++) {
      const a = r() * TAU;
      const d = 14 + r() * 34;
      const x = ax + Math.cos(a) * d;
      const z = az + Math.sin(a) * d * 0.7;
      const y = this.ground(x, z, SEA + 18);
      const turn = r() * TAU;
      const tip = (r() - 0.5) * 0.5;
      const size = 1.1 + r() * 2.2;
      const drum = r() < 0.4;
      if (y < SEA + 0.3 || gateWay(x, z)) continue;
      stone.reset().translate(x, y - size * 0.3, z).rotateY(turn).rotateZ(tip);
      if (drum) stone.rotateX(Math.PI / 2).translate(0, -size * 0.5, 0).prism(size * 0.55, size * 0.55, size, 8, { color: cA, colorTop: cB, uRepeat: 3, vRepeat: 1, capTop: true, capBottom: true });
      else stone.box(size * 1.3, size * 0.8, size, cA, cB, 0.35);
    }
    return this.add(stone, this.mats.stone, true);
  }

  /** At the tower's foot: iron rings let into the rock, a stack of crates under a sheet, a ladder
   *  lying where it was dropped, and bollards along the way up from the jetty to the door. */
  private quay(nx: number, nz: number): Object3D[] {
    const wood = new Builder();
    const metal = new Builder();
    const cloth = new Builder();
    const [tx, tz] = this.c.tower;
    const rock = (x: number, z: number) => this.c.solid.floor(x, z, SEA + 45);
    for (let i = 0; i < 9; i++) {
      const d = 26 + i * 6;
      for (const side of [-2.6, 2.6]) {
        const x = tx + nx * d + nz * side;
        const z = tz + nz * d - nx * side;
        const y = rock(x, z);
        if (y < SEA + 0.5) continue;
        metal.reset().translate(x, y - 0.1, z).prism(0.16, 0.13, 0.7, 6, { color: [0.6, 0.62, 0.7], colorTop: [0.9, 0.92, 1], capTop: true });
        metal.reset().translate(x, y + 0.5, z).prism(0.2, 0.2, 0.08, 6, { color: [0.75, 0.77, 0.86], colorTop: [1, 1, 1.1], capTop: true, capBottom: true });
      }
    }
    const cx = tx + nx * 31 + nz * 6;
    const cz = tz + nz * 31 - nx * 6;
    const cy = rock(cx, cz);
    for (let i = 0; i < 4; i++) wood.reset().translate(cx + (i % 2) * 1.05, cy - 0.05 + Math.floor(i / 2) * 0.82, cz + (i > 1 ? 0.2 : 0)).rotateY(0.2 * i).box(0.95, 0.8, 0.95, [0.56, 0.5, 0.42], [0.86, 0.78, 0.64], 1.4);
    cloth.reset().translate(cx + 0.5, cy + 1.62, cz + 0.1).rotateY(0.15).box(2.3, 0.05, 1.3, [0.46, 0.5, 0.5], [0.6, 0.64, 0.62], 1.2);
    const lx = tx + nx * 27 - nz * 5;
    const lz = tz + nz * 27 + nx * 5;
    const ly = rock(lx, lz);
    for (const side of [-0.22, 0.22]) wood.reset().translate(lx, ly + 0.06, lz).rotateY(0.9).translate(side, 0, 0).box(0.06, 0.06, 3.6, WOOD_A, WOOD_B, 0.8);
    for (let i = 0; i < 9; i++) wood.reset().translate(lx, ly + 0.07, lz).rotateY(0.9).translate(0, 0, -1.6 + i * 0.4).box(0.5, 0.04, 0.05, WOOD_A, WOOD_B, 0.8);
    // A stage of planks on drums beside the jetty, on the side away from the skiff, for a floatplane to
    // come alongside: a step down from the jetty, low enough for a wing to pass over, with a cleat and a lantern.
    const yaw = Math.atan2(nx, nz);
    const q = this.c.quay;
    const stage = new Builder();
    const at = (b: Builder, x: number, y: number, z: number) => b.reset().translate(q.x, y, q.z).rotateY(yaw).translate(x, 0, z);
    at(stage, -4.0, SEA + 0.4, 4.5).box(5.4, 0.22, 9, WOOD_A, WOOD_B, 0.45);
    // (a plank along its outer edge, just out of the water: the water is ankle-deep here, and somebody who
    // steps out of a plane into it wants a step up)
    at(stage, -6.95, SEA + 0.05, 4.5).box(0.55, 0.2, 9, DARK, WOOD_A, 0.6);
    at(stage, -4.0, SEA + 0.05, 9.25).box(5.4, 0.2, 0.55, DARK, WOOD_A, 0.6);
    at(stage, -1.5, SEA + 0.62, 4.5).box(0.4, 0.22, 2.2, WOOD_A, WOOD_B, 0.6);
    for (const dz of [1.2, 4.5, 7.8]) for (const dx of [-5.3, -2.7]) at(metal, dx - 1.25, SEA + 0.1, dz).rotateZ(-Math.PI / 2).prism(0.3, 0.3, 2.5, 8, { color: [0.36, 0.44, 0.54], colorTop: [0.52, 0.62, 0.72], uRepeat: 2, vRepeat: 2, capTop: true, capBottom: true });
    for (const dz of [2, 7]) at(metal, -6.5, SEA + 0.62, dz).box(0.09, 0.1, 0.34, [0.75, 0.77, 0.86], [1, 1, 1.1], 2);
    // (old tyres along the edge a float lies against)
    for (const dz of [1.5, 4.5, 7.5]) at(metal, -6.76, SEA + 0.28, dz).rotateZ(-Math.PI / 2).prism(0.3, 0.3, 0.18, 8, { color: [0.16, 0.16, 0.18], colorTop: [0.24, 0.24, 0.27], capTop: true, capBottom: true });
    at(wood, -1.9, SEA + 0.62, 2.2).box(0.1, 1.8, 0.1, DARK, WOOD_A, 0.8);
    // (its lantern: a cage and a cap, with the lit glass in the middle of them)
    const glass = new Builder();
    lanternHead((b) => at(b, -1.9, SEA + 2.42, 2.2), metal, glass);
    return [...this.add(wood, this.mats.wood), ...this.add(stage, this.mats.wood, true), ...this.add(metal, this.mats.metal), ...this.add(cloth, this.mats.cloth), ...this.add(glass, this.mats.glass)];
  }
}
