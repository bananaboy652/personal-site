// What the visitor leaves behind. The pads are the three toes and the sole
// of the visitor's bare paw. Everything, even the air, stands in the scene.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial, Vector3, type Vector4 } from 'three';
import type { Engine, Walk } from './engine';
import { type RGB, TAU, clamp, hash2, rad, rng, smooth } from './math';
import { type Surface, SURFACES } from './surface';
import { makeTexture } from './textures';
import type { Vehicle } from './vehicle';

const PRINT = 0, RING = 2, SCUFF = 8, DUST = 9, LEAF = 10, GRAIN = 11, WIND = 12, GLINT = 13, SPARK = 14, DROP = 15;
const MARKS = 36, MOTES = 56;
const TINT: Record<Surface, RGB> = {
  grass: [0.84, 0.86, 0.36], dirt: [0.85, 0.63, 0.42], sand: [1, 0.82, 0.58], gravel: [0.78, 0.74, 0.69],
  rock: [0.67, 0.63, 0.61], concrete: [0.79, 0.77, 0.74], road: [0.68, 0.67, 0.7],
  wood: [0.85, 0.61, 0.31], metal: [0.62, 0.76, 0.86],
  water: [0.63, 0.89, 1], ice: [0.68, 0.91, 1], snow: [0.95, 0.98, 1],
};
const SOOT: RGB = [0.055, 0.05, 0.08];
const STRAW: RGB = [0.98, 0.63, 0.21];
const AIR: RGB = [0.75, 0.87, 0.98];
const BRASS: RGB = [1, 0.76, 0.38];
const SILVER: RGB = [0.7, 1, 1];

function pad(x: number, y: number) {
  const heel = (x / 11) ** 2 + ((y + 4) / 7.5) ** 2 - Math.abs(x) * 0.02;
  const toe = ((Math.abs(x) - 9.5) / 3.6) ** 2 + ((y - 7.5) / 4.1) ** 2;
  return Math.min(heel, toe, (x / 3.8) ** 2 + ((y - 10) / 4.4) ** 2);
}

// Two 32-texel impressions, the rest sixteen each. A little ridge of the
// original colour catches the light on the edge of the pressed snow.
function atlas() {
  return makeTexture(64, 64, (i, j) => {
    const n = hash2(i, j, 83);
    if (j < 32) {
      const x = (i % 32) - 15.5, y = j - 15.5;
      if (i < 32) {
        const d = pad(x, y) + (n - 0.5) * 0.14;
        const rim = pad(x + 0.6, y + 1.35) < 1;
        const c = d > 1 ? 1 : rim ? 0.11 + n * 0.13 : 0.035;
        return [c, c, c, d < 1 ? 1 : rim ? 0.52 : 0];
      }
      const r = Math.hypot(x, y);
      const a = Math.max(1 - Math.abs(r - 14), 0.48 - Math.abs(r - 9));
      return [1, 1, 1, a * (0.5 + 0.5 * Math.cos(x * 0.56 + y * 0.21))];
    }
    const tile = (i >> 4) + (j >> 4) * 4;
    const x = ((i % 16) - 7.5) / 8, y = ((j % 16) - 7.5) / 8;
    const d = Math.hypot(x, y);
    if (tile === SCUFF) return [1, 1, 1, (1 - x * x - y * y * 0.64) * (0.3 + hash2(i, 1)) * (0.6 + n)];
    if (tile === DUST) return [1, 1, 1, Math.round(6 * (1 - d) * (0.65 + 0.55 * n)) / 6];
    if (tile === LEAF) {
      const c = x > y * 0.24 ? 0.62 : 1;
      return [c, c, c, Math.abs(x - y * 0.24) + Math.abs(y) * 0.85 < 0.82 ? 1 : 0];
    }
    if (tile === WIND) return [1, 1, 1, (1 - Math.abs(x)) * (1 - Math.abs(y)) * (1 - y * 0.65)];
    if (tile === GLINT) return [1, 1, 1, (1 - d) * (Math.min(Math.abs(x), Math.abs(y)) < 0.1 ? 1.6 : 0.36)];
    if (tile === DROP) return [1, 1, 1, (x * (1.6 + 0.54 * y)) ** 2 + y * y < 0.82 ? 1 : 0];
    return [1, 1, 1, d < 0.88 ? 1 : 0];
  }, false);
}

/** One draw, from the prints up to the last fleck of grit. */
class Batch {
  private readonly pos = new BufferAttribute(new Float32Array((MARKS + MOTES) * 12), 3).setUsage(DynamicDrawUsage);
  private readonly uv = new BufferAttribute(new Float32Array((MARKS + MOTES) * 8), 2).setUsage(DynamicDrawUsage);
  private readonly col = new BufferAttribute(new Uint8Array((MARKS + MOTES) * 16), 4, true).setUsage(DynamicDrawUsage);
  readonly mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
    map: atlas(), vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false,
  }));
  private readonly attributes = [this.pos, this.uv, this.col];
  private count = 0;

  constructor() {
    const g = this.mesh.geometry;
    const index = [];
    for (let i = 0; i < (MARKS + MOTES) * 4; i += 4) index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    g.setIndex(index);
    g.setDrawRange(0, 0);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    g.setAttribute('color', this.col);
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 17;
  }

  quad(tile: number, p: Vector3, r: Vector3, f: Vector3, c: RGB, a: number, light?: Vector3) {
    const i = this.count++ * 4;
    const u = (tile % 4) / 4, v = (tile >> 2) / 4, s = tile < SCUFF ? 0.5 : 0.25;
    const red = c[0] * (light?.x ?? 1), green = c[1] * (light?.y ?? 1), blue = c[2] * (light?.z ?? 1);
    for (let j = 0; j < 4; j++) {
      const h = j === 0 || j === 3 ? -1 : 1, k = j < 2 ? -1 : 1;
      this.pos.setXYZ(i + j, p.x + h * r.x + k * f.x, p.y + h * r.y + k * f.y, p.z + h * r.z + k * f.z);
      this.uv.setXY(i + j, u + (h > 0 ? s : 0), v + (k > 0 ? s : 0));
      this.col.setXYZW(i + j, red, green, blue, a);
    }
  }

  commit() {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.setDrawRange(0, this.count * 6);
    if (!this.count) return;
    for (const attr of this.attributes) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.count * 4 * attr.itemSize);
      attr.needsUpdate = true;
    }
    this.count = 0;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}

export class Wake {
  private readonly batch = new Batch();
  private readonly rand = rng(451);
  private readonly marks = Array.from({ length: MARKS }, () => ({
    at: new Vector3(), right: new Vector3(), ahead: new Vector3(), tile: 0, age: 0, life: 0, tint: SOOT, alpha: 0,
  }));
  private readonly motes = Array.from({ length: MOTES }, () => ({
    at: new Vector3(), velocity: new Vector3(), tile: 0, age: 0, life: 0, tint: AIR, alpha: 0, size: 0, angle: 0, spin: 0, gravity: 0,
  }));
  private readonly last = new Vector3();
  private readonly anchor = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly forward = new Vector3();
  private readonly across = new Vector3();
  private readonly along = new Vector3();
  private readonly light = new Vector3();
  private previousX = 0;
  private previousZ = 0;
  private grounded = false;
  private hooked = false;
  private kick = 0;
  private foot = 1;
  private damp = 0;
  private turn = 0;
  private skid = 0;
  private wind = 0;
  private mark = 0;
  private mote = 0;
  private live = false;
  private linger = 0;

  constructor(private e: Engine) {
    e.scene.add(this.batch.mesh);
  }

  reset() {
    for (const m of this.marks) m.life = 0;
    for (const m of this.motes) m.life = 0;
    this.linger = this.mark = this.mote = this.kick = this.turn = this.skid = this.damp = this.wind = 0;
    this.previousX = this.previousZ = 0;
    this.live = this.hooked = this.grounded = false;
    this.foot = 1;
    this.batch.commit();
  }

  dispose() {
    this.batch.dispose();
  }

  update(dt: number) {
    const e = this.e, p = e.player, walk = e.level?.walk;
    if (!e.exploring || !walk || !e.settings.motion || p.flying || e.carried || e.down || e.free.on || e.inScope) {
      if (this.live) this.reset();
      return;
    }
    if (dt <= 0) return;
    const matrix = e.camera.matrixWorld;
    this.right.setFromMatrixColumn(matrix, 0);
    this.up.setFromMatrixColumn(matrix, 1);
    this.forward.setFromMatrixColumn(matrix, 2).negate();
    const v = e.explore.vehicle;
    if (v) {
      this.grounded = this.hooked = false;
      this.kick = this.wind = this.damp = 0;
      this.wheels(dt, v, walk);
    } else {
      // A catch gives a smaller kick than a dash.
      const dash = e.tow.kick > 3 && e.tow.kick > this.kick;
      this.kick = e.tow.kick;
      this.feet(dt, walk, dash);
      this.line(dt, dash);
      this.grounded = p.onGround;
      this.last.set(p.x, p.y, p.z);
      this.previousX = p.vx;
      this.previousZ = p.vz;
    }
    this.live = true;
    if (this.linger > 0) {
      this.draw(dt, walk);
      this.linger -= dt;
    } else if (this.batch.mesh.visible) this.batch.commit();
  }

  // Only an impression needs to know the slope. Take the lie of both axes
  // once, at contact, and don't bridge a kerb or hang a mark over an edge.
  private trace(w: Walk, tile: number, x: number, y: number, z: number, yaw: number, width: number, length: number, life: number, tint: RGB, alpha: number) {
    // Hopping on the spot refreshes the same two prints.
    if (tile === PRINT) {
      for (const m of this.marks) {
        if (m.tile !== PRINT || m.age >= m.life || Math.abs(m.at.y - y) > 0.1) continue;
        if ((m.at.x - x) ** 2 + (m.at.z - z) ** 2 < 0.008) {
          m.age = 0;
          this.linger = Math.max(this.linger, m.life);
          return;
        }
      }
    }
    const rx = width * Math.cos(yaw), rz = width * Math.sin(yaw);
    const fx = length * Math.sin(yaw), fz = -length * Math.cos(yaw);
    let ry = 0, fy = 0;
    if (tile !== RING) {
      const side = w.solid.floor(x + rx, z + rz, y + width);
      const other = w.solid.floor(x - rx, z - rz, y + width);
      const toe = w.solid.floor(x + fx, z + fz, y + length);
      const heel = w.solid.floor(x - fx, z - fz, y + length);
      if (Math.abs(side + other - 2 * y) > 0.065 || Math.abs(toe + heel - 2 * y) > 0.065) return;
      ry = (side - other) / 2;
      fy = (toe - heel) / 2;
    }
    const m = this.marks[this.mark];
    this.mark = (this.mark + 1) % MARKS;
    m.at.set(x, y + 0.014, z);
    m.right.set(rx, ry, rz);
    m.ahead.set(fx, fy, fz);
    m.tile = tile;
    m.age = 0;
    m.life = life;
    this.linger = Math.max(this.linger, life);
    m.tint = tint;
    m.alpha = alpha;
  }

  private feet(dt: number, w: Walk, dash: boolean) {
    const p = this.e.player;
    this.turn -= dt;
    this.damp = p.swimming ? 2 : Math.max(0, this.damp - dt);
    // Swimming and the boat's wash already disturb the sea. Here it is
    // ankle-deep water, and a few damp paw prints after climbing out.
    if (p.swimming || !this.live) return;
    const speed = Math.hypot(p.vx, p.vz);
    const old = Math.hypot(this.previousX, this.previousZ);
    const lift = this.grounded && !p.onGround && p.vy > 1.5 && this.turn <= 0;
    const brake = old * old - p.vx * this.previousX - p.vz * this.previousZ;
    const cut = Math.abs(p.vx * this.previousZ - p.vz * this.previousX);
    const pivot = this.grounded && p.onGround && old > 5 && this.turn <= 0 && Math.max(brake, cut) > old * dt * 26;
    // With jump held the visitor may already be going up again.
    const push = !p.landed && (lift || (dash && this.grounded));
    if (!p.landed && !push && !pivot && !(p.footfall && speed > 0.5)) return;
    const x = push ? this.last.x : p.x, y = push ? this.last.y : p.y, z = push ? this.last.z : p.z;
    const floor = w.solid.floor(x, z, y + 0.24);
    if (floor < y - (p.landed ? 0.81 : 0.3)) return;
    const surface = w.surface?.(x, z, floor) ?? 'dirt';
    const wet = w.water !== undefined && floor < w.water + 0.65 && floor < this.tide(w, x, z) - 0.025;
    const s = wet ? 'water' : surface === 'water' ? 'sand' : surface;
    const force = p.landed ? 0.32 + 0.68 * smooth(4, 23, p.landed) : dash ? 0.76 : pivot ? 0.47 : lift ? 0.36 : speed > 6 ? 0.22 : 0.12;
    if (pivot || p.landed) this.turn = pivot ? 0.24 : 0.11;
    if (wet) this.damp = 2;
    const soft = SURFACES[s].loose || wet || s === 'grass';
    if (!soft && force < 0.3 && !this.damp) return;
    const yaw = rad(p.yaw);
    const pair = !!p.landed && !wet;
    if (!pair) this.foot *= -1;
    for (let i = 0; i < (pair ? 2 : 1); i++) {
      const side = pair ? (i ? 1 : -1) : this.foot;
      // As in Figure.stand, the body sits back from the eye and the right paw leads.
      const planted = speed < 1 && !wet;
      const off = side * (planted ? 0.14 : pair ? 0.128 : 0.099);
      const lead = planted ? -0.132 + side * 0.066 : -0.072 + (pair ? side * 0.038 : 0);
      const px = x + Math.cos(yaw) * off + Math.sin(yaw) * lead;
      const pz = z + Math.sin(yaw) * off - Math.cos(yaw) * lead;
      const py = wet ? this.tide(w, px, pz) : w.solid.floor(px, pz, floor + 0.23);
      if (py < floor - 0.25) continue;
      if (wet) {
        const r = 0.35 + force * 0.45;
        this.trace(w, RING, px, py, pz, yaw, r, r, 0.7, AIR, 0.54);
      } else if (s === 'snow' || s === 'sand' || this.damp || (s === 'dirt' && force > 0.24)) {
        const snow = s === 'snow';
        this.trace(w, PRINT, px, py, pz, yaw + side * 0.12, 0.102, 0.144, snow ? 5.5 : s === 'sand' ? 3.8 : 1.6,
          snow || s === 'sand' ? TINT[s] : SOOT, snow ? 0.45 : 0.32 + this.damp * 0.12);
      } else if (force > 0.32 && s !== 'wood' && s !== 'metal') {
        this.trace(w, SCUFF, px, py, pz, speed > 1 ? Math.atan2(p.vx, -p.vz) : yaw, 0.12, 0.16 + force * 0.22, 1.1, SOOT, 0.38);
      }
      if (!soft && force < 0.3) continue;
      const carry = push ? -0.12 : pivot ? 0.34 : p.landed ? 0.6 : -0.08;
      const count = Math.ceil((s === 'grass' ? 8 : soft ? 13 : 7) * force / (pair ? 2 : 1));
      this.scatter(s, px, py, pz, force, count, (pivot ? this.previousX : p.vx) * carry, (pivot ? this.previousZ : p.vz) * carry);
    }
  }

  private tide(w: Walk, x: number, z: number) {
    const boats = w.vehicles;
    if (boats) for (const boat of boats) if (boat.o.swell) return boat.o.swell(x, z);
    return w.water ?? 0;
  }

  private wheels(dt: number, v: Vehicle, w: Walk) {
    // The truck already lays tracks and throws its own snow.
    if (v.o.kind !== 'car' || v.over || v.airborne || v.surface === 'snow') return;
    const speed = Math.hypot(v.vx, v.vz);
    const slide = clamp((v.slip - 0.85) / 1.3 + v.spin / 8) * smooth(1.5, 6, speed + v.spin);
    const loose = SURFACES[v.surface].loose || v.surface === 'grass';
    const fall = smooth(2, 11, v.landed);
    const amount = Math.max(slide, fall, loose ? smooth(6, 19, speed) * 0.31 : 0);
    this.skid -= dt;
    if (amount < 0.04 || (this.skid > 0 && !fall)) return;
    this.skid = 0.14 - 0.08 * amount;
    const yaw = rad(v.heading), cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (let i = fall ? 0 : 2; i < 4; i++) {
      if (!v.wheels[i].grounded) continue;
      const side = (i % 2 ? 1 : -1) * v.o.track, end = i < 2 ? v.o.axles[0] : -v.o.axles[1];
      const x = v.x + cos * side * Math.cos(v.roll) + sin * end * Math.cos(v.pitch);
      const z = v.z + sin * side * Math.cos(v.roll) - cos * end * Math.cos(v.pitch);
      const y = v.y + Math.sin(v.pitch) * end + Math.sin(v.roll) * side + v.wheels[i].travel;
      const floor = w.solid.floor(x, z, y + 0.3);
      if (floor < y - 0.35) continue;
      if (slide > 0.17 && speed > 1 && v.surface !== 'water') {
        const len = clamp(speed * this.skid * 0.8, 0.22, 0.84);
        this.trace(w, SCUFF, x, floor, z, Math.atan2(v.vx, -v.vz), 0.14, len, 1.65, SOOT, 0.22 + 0.35 * slide);
      }
      const fling = Math.min(6, v.spin * 0.4 + 1.3);
      const at = v.surface === 'water' ? this.tide(w, x, z) : floor;
      this.scatter(v.surface, x, at, z, amount * 0.8, Math.ceil(1 + amount * 3),
        v.vx * 0.15 - sin * fling + cos * side, v.vz * 0.15 + cos * fling + sin * side);
    }
  }

  private bit(tile: number, x: number, y: number, z: number, size: number, tint: RGB, alpha: number, life: number) {
    const b = this.motes[this.mote];
    this.mote = (this.mote + 1) % MOTES;
    b.at.set(x, y, z);
    b.tile = tile;
    b.tint = tint;
    b.alpha = alpha;
    b.size = size;
    b.age = b.gravity = b.spin = b.angle = 0;
    b.life = life;
    this.linger = Math.max(this.linger, life);
    return b;
  }

  private scatter(s: Surface, x: number, y: number, z: number, force: number, count: number, vx: number, vz: number) {
    const r = this.rand;
    const spray = s === 'water' || s === 'ice', grass = s === 'grass', snow = s === 'snow';
    const tint = TINT[s], start = r() * TAU;
    for (let i = 0; i < count; i++) {
      const angle = start + TAU * (i + r() * 0.45) / count, dx = Math.cos(angle), dz = Math.sin(angle);
      const out = (0.42 + force * 5) * (0.45 + r() * 0.8);
      const mist = !spray && (!grass || count > 2) && s !== 'wood' && s !== 'metal' && i % 3 === 0;
      const leaf = grass && !mist;
      const tile = mist ? DUST : leaf ? LEAF : s === 'water' ? DROP : GRAIN;
      const life = mist ? 0.36 + r() * 0.3 : 0.17 + force * 0.26 + r() * 0.17;
      const size = (mist ? 0.095 : leaf ? 0.043 : 0.019) * (0.6 + r() * 0.55 + force * 0.6);
      const alpha = mist ? (snow ? 0.58 : 0.36) : 0.55 + r() * 0.37;
      const colour = grass && mist ? TINT.dirt : leaf && r() < 0.4 ? STRAW : tint;
      const b = this.bit(tile, x + dx * 0.07, y + 0.055, z + dz * 0.07, size, colour, alpha, life);
      const rise = (0.5 + force * (spray ? 5.8 : 4.8)) * (0.48 + r() * 0.75);
      b.velocity.set(dx * out + vx, rise, dz * out + vz);
      if (mist) b.velocity.multiplyScalar(0.31);
      b.gravity = b.velocity.y * 2 / life;
      b.angle = spray ? dx * 0.3 : angle;
      b.spin = spray ? dx * 1.5 : leaf ? (r() - 0.5) * 24 : r() * 4;
    }
  }

  private line(dt: number, dash: boolean) {
    const { camera, player: p, tow, fall } = this.e;
    const hit = tow.anchor;
    const r = this.rand;
    if (hit) this.anchor.copy(hit);
    if (!!hit !== this.hooked) {
      const dir = this.along.subVectors(camera.position, this.anchor);
      const scale = clamp(dir.length() / 17, 0.13, 3);
      // Along the line, just clear of the surface. Worn paths can be
      // drawn a hand's breadth above the ground that took the hook.
      const clearance = Math.min(0.42, 0.055 * dir.length() + 0.04);
      dir.normalize();
      for (let i = 0; i < (hit ? 6 : 3); i++) {
        const size = (i ? 0.048 : 0.29) * scale * (hit ? 1 : 0.62);
        const b = this.bit(i ? SPARK : GLINT, this.anchor.x, this.anchor.y, this.anchor.z, size,
          hit && i % 2 === 0 ? SILVER : BRASS, 0.96, i ? 0.16 + r() * 0.17 : 0.145);
        b.at.addScaledVector(dir, clearance);
        b.velocity.copy(dir).multiplyScalar(i ? (hit ? 0.95 : 3.1) * scale : 0);
        if (i) {
          const a = (i + r() * 0.6) * 2.4;
          b.velocity.addScaledVector(this.right, Math.cos(a) * 1.55 * scale).addScaledVector(this.up, Math.sin(a) * 1.55 * scale);
          b.velocity.y += 0.5 * scale;
          b.gravity = 5 * scale;
          b.angle = a - Math.PI / 2;
        }
      }
      this.hooked = !!hit;
    }
    // A few threads left standing in the air to rush past. On the way
    // down the fall's own, much longer streaks take over.
    const k = dash ? 1 : smooth(12, 34, Math.hypot(p.vx, p.vz));
    if (!k || fall.rush || p.swimming) {
      this.wind = 0;
      return;
    }
    this.wind = Math.min(8, this.wind + (dash ? 5 : 0) + dt * k * 24);
    while (this.wind >= 1) {
      this.wind--;
      const d = 3 + r() * 4;
      const reach = d * Math.tan(rad(camera.fov * 0.5));
      const b = this.bit(WIND, camera.position.x, camera.position.y, camera.position.z, d * (0.13 + r() * 0.15), AIR, 0.16 + 0.22 * k, 0.21);
      b.at.addScaledVector(this.forward, d).addScaledVector(this.right, (r() < 0.5 ? 1 : -1) * reach * camera.aspect * (0.51 + r() * 0.4))
        .addScaledVector(this.up, reach * (r() - 0.5) * 1.65);
      b.velocity.set(p.vx, p.vy, p.vz).normalize();
    }
  }

  private draw(dt: number, w: Walk) {
    const { camera, shared: u } = this.e;
    const light = this.light.copy(u.uAmbient.value).add(u.uHemi.value).addScaledVector(u.uSunCol.value, Math.max(0, u.uSunDir.value.y))
      .addScaledVector(u.uFillCol.value, 0.75).addScalar(0.16);
    const lamps: Vector4[] = u.uPointPos.value;
    for (let i = 0; i < lamps.length; i++) {
      const a = lamps[i], p = this.e.player;
      const k = clamp(1 - Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) / a.w);
      if (k) light.addScaledVector(u.uPointCol.value[i], k * k);
    }
    light.clampScalar(0, 1);
    const right = this.across, up = this.along;
    for (const m of this.marks) {
      if (m.age >= m.life) continue;
      const t = m.age / m.life;
      m.age += dt;
      if (m.at.distanceToSquared(camera.position) > 625) continue;
      right.copy(m.right);
      up.copy(m.ahead);
      if (m.tile === RING) {
        m.at.y = this.tide(w, m.at.x, m.at.z) + 0.02;
        const grow = 0.22 + 0.78 * (2 - t) * t;
        right.multiplyScalar(grow);
        up.multiplyScalar(grow);
      }
      this.batch.quad(m.tile, m.at, right, up, m.tint, m.alpha * smooth(1, m.tile === RING ? 0 : 0.32, t), light);
    }
    for (const b of this.motes) {
      if (b.age >= b.life) continue;
      const t = b.age / b.life;
      b.age += dt;
      const a = b.angle + b.spin * b.age;
      let alpha = b.alpha * smooth(1, 0.23, t);
      if (b.tile === WIND) {
        up.copy(b.velocity).multiplyScalar(b.size);
        right.subVectors(camera.position, b.at).crossVectors(up, right).setLength(b.size * 0.02);
        alpha *= 1 - this.e.fall.rush;
      } else {
        const leaf = b.tile === LEAF;
        const sz = b.size * (b.tile === DUST ? 1 + 2.6 * t : b.tile === GLINT ? 1 - t : 1 - 0.45 * t);
        const width = leaf ? 0.24 + 0.48 * Math.abs(Math.sin(a)) : b.tile === GRAIN || b.tile === SPARK ? 0.61 : 1;
        right.copy(this.right).multiplyScalar(Math.cos(a)).addScaledVector(this.up, Math.sin(a)).multiplyScalar(sz * width);
        up.copy(this.up).multiplyScalar(Math.cos(a)).addScaledVector(this.right, -Math.sin(a)).multiplyScalar(sz);
        if (b.tile === DUST) alpha *= 1 - t;
      }
      const lit = b.tile !== WIND && b.tile !== GLINT && b.tile !== SPARK;
      this.batch.quad(b.tile, b.at, right, up, b.tint, alpha, lit ? light : undefined);
      if (b.tile !== WIND) {
        b.at.addScaledVector(b.velocity, dt);
        b.at.y -= b.gravity * dt * dt * 0.5;
        b.velocity.y -= b.gravity * dt;
      }
    }
    this.batch.commit();
  }
}
