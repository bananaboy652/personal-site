// The line catches the point the player was looking at, including a point
// on a moving mesh. Raycast only on the press. Momentum owns the pull,
// so letting go or running out of line never zeroes the player's speed.
import {
  BufferAttribute, BufferGeometry, type Camera, ClampToEdgeWrapping, type DataTexture, DoubleSide, DynamicDrawUsage, type Intersection,
  type Material, Mesh, MeshBasicMaterial, type Object3D, Raycaster, type Scene, type ShaderMaterial, Vector3,
} from 'three';
import type { AudioEngine } from './audio';
import { cast } from './visibility';
import { clamp, rad } from './math';
import { REACH } from './momentum';
import type { Controls, Player } from './player';

const STEPS = 27;
const INK = [0.069, 0.097, 0.119];
const STRIPE = [0.72, 0.77, 0.74];
const COPPER = [1.29, 0.59, 0.25];

function solid(m: Material) {
  const u = (m as ShaderMaterial).uniforms;
  return m.visible && m.depthWrite && !m.transparent && !u?.uWaterDeep && !u?.uRipple && !u?.uRing;
}

export class Line {
  private pos = new BufferAttribute(new Float32Array((STEPS + 1) * 3 * 3), 3).setUsage(DynamicDrawUsage);
  readonly object: Mesh<BufferGeometry, MeshBasicMaterial>;
  private ray = new Raycaster();
  private hits: Intersection[] = [];
  private which: Object3D | null = null;
  private local = new Vector3();
  private point = new Vector3();
  private origin = new Vector3();
  private across = new Vector3();
  private delta = new Vector3();
  private direction = new Vector3();
  private holding = false;
  private pulling = false;
  private out = 0;
  private fireTime = 0;
  private retract = 0;
  private tooth = 0;
  private roll = 0;

  constructor() {
    const b = new BufferGeometry();
    const col: number[] = [], indices: number[] = [];
    for (let i = 0; i <= STEPS; i++) {
      const stripe = i >= STEPS - 2 || i % 8 === 3 || i === 2;
      col.push(...INK, ...INK, ...(stripe ? COPPER : STRIPE));
      if (!i) continue;
      for (const o of [0, 1]) {
        const j = (i - 1) * 3 + o;
        indices.push(j, j + 1, j + 3, j + 3, j + 1, j + 4);
      }
    }
    b.setIndex(indices);
    b.setAttribute('position', this.pos);
    b.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    const m = this.object = new Mesh(b, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
    m.visible = false;
    m.frustumCulled = false;
    m.name = 'Grapple line';
  }

  private aim(p: Player, scene: Scene) {
    const yaw = rad(p.yaw), pitch = rad(p.pitch);
    const dir = this.direction.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const eye = this.origin.set(p.x, p.y + p.eye - p.bob, p.z);
    const ray = this.ray;
    ray.set(eye, dir);
    ray.near = 0.49;
    ray.far = REACH;
    const hits = this.hits;
    hits.length = 0;
    scene.updateMatrixWorld();
    scene.traverseVisible((o) => {
      if (o === this.object || !(o instanceof Mesh) || !o.layers.test(ray.layers) || o.userData.noHook) return;
      const m = o.material;
      if (Array.isArray(m) ? !m.some(solid) : !solid(m)) return;
      cast(o, ray, hits);
    });
    let best: Intersection | undefined;
    for (const h of hits) {
      if (best && h.distance >= best.distance) continue;
      const m = (h.object as Mesh).material;
      const mat = Array.isArray(m) ? m[h.face?.materialIndex ?? 0] : m;
      if (!solid(mat)) continue;
      const shader = mat as ShaderMaterial;
      if (h.uv && shader.defines?.CUTOUT !== undefined) {
        // A gap between branches is a gap the cord can pass through.
        const map: DataTexture = shader.uniforms.map.value;
        const { data, width, height } = map.image;
        const uv = shader.uniforms.uUv.value;
        const time = shader.uniforms.uTime.value;
        const pixel = (s: number, n: number, wrap: number) =>
          Math.min(n - 1, Math.floor(n * (wrap === ClampToEdgeWrapping ? clamp(s) : s - Math.floor(s))));
        const x = pixel(h.uv.x * uv.x + time * uv.z, width, map.wrapS);
        const y = pixel(h.uv.y * uv.y + time * uv.w, height, map.wrapT);
        if (data && data[4 * (y * width + x) + 3] < 128) continue;
      }
      const hole = shader.uniforms?.uHole?.value;
      if (hole) {
        const v = this.delta.copy(h.point).applyMatrix4(hole);
        if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 1) continue;
      }
      best = h;
    }
    hits.length = 0;
    if (best && best.distance >= 1.7) {
      this.which = best.object;
      this.point.copy(best.point);
      this.which.worldToLocal(this.local.copy(this.point));
      this.fireTime = 0.046 + best.distance / 620;
      return true;
    }
    // Just a dry flick when there isn't anything solid behind the sight.
    this.which = null;
    this.point.copy(eye).addScaledVector(dir, Math.min(9, best?.distance ?? 9));
    this.fireTime = 0.054;
    return false;
  }

  /** What caught it, including the moving pieces of a whole model. */
  heldBy(root: Object3D) {
    return this.pulling && this.onObject(root);
  }

  private onObject(root: Object3D) {
    for (let part = this.which; part; part = part.parent) if (part === root) return true;
    return false;
  }

  /** Move the pin itself, for the hand that takes it. */
  shift(point: Vector3) {
    this.which?.worldToLocal(this.local.copy(point));
  }

  /** Carry both ends through a half turn in space. This includes the
   *  brief cast and recoil before and after the rope has tension. */
  turn(p: Player, about: (x: number, z: number) => [number, number]) {
    if (!this.which && !this.retract) return;
    [this.point.x, this.point.z] = about(this.point.x, this.point.z);
    this.shift(this.point);
    if (!p.motion.attached) return;
    const pin = p.motion.pin;
    [pin.x, pin.z] = about(pin.x, pin.z);
    pin.vx = -pin.vx;
    pin.vz = -pin.vz;
  }

  /** A train and its rider change origins together. Only the world
   * position of a point on the coach changes. When the land itself
   * loops round, shift the point on its surface too. */
  translate(p: Player, train: Object3D | null, dx: number, dy: number, dz: number) {
    if (!this.which && !this.retract) return;
    if (train && this.which && !this.onObject(train)) {
      this.which = null;
      this.retract = this.out = 0;
      this.object.visible = this.pulling = false;
      p.motion.release();
      return;
    }
    this.point.x += dx;
    this.point.y += dy;
    this.point.z += dz;
    if (!train) this.shift(this.point);
    if (!p.motion.attached) return;
    const pin = p.motion.pin;
    pin.x += dx;
    pin.y += dy;
    pin.z += dz;
  }

  /** Fixed steel shared by two places is built in the same local
   * coordinates. Keep the point in the steel, even during the cast. */
  rejoin(p: Player, scene?: Scene) {
    const name = this.which?.name;
    const next = name?.startsWith('crossing/') && scene?.getObjectByName(name);
    if (!next) {
      this.which = null;
      this.retract = this.out = 0;
      this.object.visible = this.pulling = false;
      p.motion.release();
      return;
    }
    this.which = next;
    next.localToWorld(this.point.copy(this.local));
    if (p.motion.attached) {
      const { x, y, z } = this.point;
      Object.assign(p.motion.pin, { x, y, z, vx: 0, vy: 0, vz: 0 });
    }
  }

  private letGo(p: Player, a: AudioEngine) {
    if (this.pulling) {
      const v = Math.hypot(p.vx, p.vy, p.vz);
      a.noise({ dur: 0.072, gain: 0.042, f: [2200, 610], q: 1.51, pan: 0.27 });
      a.tone({ f: [740 + Math.min(v * 9, 510), 452], dur: 0.061, gain: 0.038, type: 'triangle', pan: 0.29, send: 0.22 });
    }
    this.retract = this.out;
    this.out = 0;
    this.pulling = false;
    this.which = null;
    p.motion.release();
  }

  clear(p: Player) {
    this.object.visible = this.holding = this.pulling = false;
    this.which = null;
    this.retract = this.out = this.tooth = this.roll = 0;
    p.motion.reset();
  }

  before(p: Player, c: Controls, dt: number, s: Scene, a: AudioEngine) {
    if (!dt) return;
    const held = !!c.hook;
    if (held && !this.holding) {
      const caught = this.aim(p, s);
      this.retract = this.out = 0;
      this.tooth = 0;
      a.tone({ f: [183, 83], dur: 0.073, type: 'triangle', gain: 0.126, pan: 0.22 });
      a.noise({ f: [490, 3100], q: 0.74, gain: 0.068, dur: 0.115, pan: 0.23, send: 0.29 });
      for (const [at, f] of [[0, 410], [0.023, 766], [0.039, 1030]])
        a.tone({ f, dur: 0.026, at, type: 'square', gain: 0.022, lp: 2100, pan: 0.2 });
      if (!caught) a.noise({ dur: 0.11, at: 0.05, gain: 0.039, f: [1600, 212], q: 3, pan: 0.32 });
    }
    if (held && this.which) {
      let parent: Object3D | null = this.which;
      while (parent && parent.visible && parent !== s) parent = parent.parent;
      this.which.localToWorld(this.point.copy(this.local));
      this.out = Math.min(1, this.out + dt / this.fireTime);
      if (parent !== s) this.letGo(p, a);
      else if (this.pulling) {
        p.motion.move(this.point.x, this.point.y, this.point.z, dt);
      } else if (this.out === 1) {
        p.motion.catch(p, this.point.x, this.point.y, this.point.z);
        this.pulling = true;
        a.noise({ dur: 0.041, f: 2940, q: 1.54, gain: 0.099, send: 0.72 });
        a.tone({ f: [241, 134], dur: 0.122, gain: 0.12, type: 'triangle', send: 0.64 });
        a.tone({ f: [1467, 1280], at: 0.007, dur: 0.072, type: 'square', lp: 2021, gain: 0.021, send: 0.38 });
      }
    } else if (held && !this.holding) this.retract = 1;
    else if (!held && this.holding && this.out) this.letGo(p, a);
    this.holding = held;
    this.retract = Math.max(0, this.retract - dt * 8.3);
  }

  after(p: Player, dt: number, a: AudioEngine) {
    if (this.pulling && !p.motion.attached) this.letGo(p, a);
    if (p.motion.vaulted) {
      a.noise({ dur: 0.139, gain: 0.103, f: [636, 147], q: 0.74, pan: -0.08 });
      a.tone({ f: [169, 81], dur: 0.091, gain: 0.139, type: 'triangle', pan: -0.04 });
      a.tone({ f: [456, 834], dur: 0.078, gain: 0.029, at: 0.016, type: 'square', lp: 1280, send: 0.25 });
    }
    if (p.motion.dashed) {
      const pan = clamp(p.motion.tilt * 0.21, -0.62, 0.62);
      // A tiny correction to a fast glide should sound smaller than
      // turning back into the wind or taking off from a standstill.
      const k = p.flight.mode ? 0.13 + 0.87 * clamp(p.motion.impulse / 17) : 1;
      a.tone({ f: [162, 48], dur: 0.169, gain: 0.152 * k, type: 'triangle', attack: 0.003, send: 0.23 });
      a.noise({ f: [237, 2190], q: 0.92, dur: 0.14, gain: 0.123 * k, attack: 0.018, pan, send: 0.19 });
      a.noise({ f: [2240, 156], q: 0.41, at: 0.05, dur: 0.226, gain: 0.073 * k, pan: -pan * 0.7 });
      for (const [at, f] of [[0, 369.99], [0.034, 554.37]]) {
        a.tone({ f, dur: 0.046, type: 'square', at, lp: 1470, gain: 0.022 * k, pan, send: 0.17 });
      }
    }
    if (p.motion.attached && p.motion.taut > 0.55) {
      const fast = clamp(Math.hypot(p.vx, p.vy, p.vz) / 34);
      this.roll += dt * (4.4 + fast * 13.9);
      if (this.roll > 1) {
        this.roll %= 1;
        this.tooth++;
        a.noise({ dur: 0.028, gain: 0.017 + 0.016 * fast, f: 1290 + (this.tooth % 4) * 79, q: 2.94, pan: 0.37 });
      }
    }
  }

  draw(cam: Camera, p: Player) {
    const k = Math.max(this.out, this.retract);
    this.object.visible = k > 0;
    if (!k) return;
    // Put the line just through the lower edge, even on a phone or
    // when the field of view widens during a long fall.
    const projection = cam.projectionMatrix.elements;
    const a = this.origin.set(0.35 / projection[0], -0.59 / projection[5], -0.52)
      .applyQuaternion(cam.quaternion).add(cam.position);
    // Some carriers (the train in particular) move in the level update,
    // between the physics step and this frame. Draw to their new position.
    if (this.which) this.which.localToWorld(this.point.copy(this.local));
    const d = this.delta.copy(this.point).sub(a);
    const right = this.across.copy(d).cross(this.direction.copy(a).sub(cam.position));
    if (right.lengthSq() < 0.0001) right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    right.normalize();
    const dist = d.length();
    const sag = Math.min(dist * 0.061, 1.3) * (1.08 - p.motion.taut);
    for (let i = 0; i <= STEPS; i++) {
      const t = (i / STEPS) * k;
      const x = a.x + d.x * t, z = a.z + d.z * t;
      const y = a.y + d.y * t - sag * t * (1 - t) * 4;
      const w = (0.012 + 0.00114 * t * dist) * (i === STEPS - 1 ? 2.16 : 1);
      for (let j = 0; j < 3; j++) {
        const u = (j - 1) * w;
        this.pos.setXYZ(i * 3 + j, x + right.x * u, y + right.y * u, z + right.z * u);
      }
    }
    this.pos.needsUpdate = true;
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
