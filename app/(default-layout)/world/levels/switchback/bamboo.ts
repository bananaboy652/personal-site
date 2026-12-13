// A sōzu on the pond. Its inlet swings round on the upright. In one
// position the trickle falls straight through to the water. In the other
// it catches the end of the pivoting tube, until the water outweighs
// the heel. Empty, the heel drops back onto a stone.
import { Group, type ShaderMaterial, Vector3 } from 'three';
import type { Interactable } from '../../engine/engine';
import { type RGB, clamp, smooth } from '../../engine/math';
import { ripple } from '../../engine/shaders';
import type { Ctx } from './afield';
import { Batch, type Frame, type Mats } from './make';
import { joinery, shadow } from './village';

const CANE: RGB = [0.98, 0.91, 0.56];
const OLD: RGB = [0.68, 0.68, 0.41];
const LIP: RGB = [1.02, 0.93, 0.71];
const DARK: RGB = [0.26, 0.25, 0.2];
const REST = 0.51;
const PIVOT = 0.91;
const FLOW = 1.9;
const ARM = 1.43;
const ROOT = -0.81;
const OUT = 0.56;

export class Bamboo {
  readonly turn: Interactable;
  private root = new Group();
  private tube = new Group();
  private feed = new Group();
  private jet = new Group();
  private water = 0;
  private angle = REST;
  private speed = 0;
  private bearing = -OUT;
  private target = -OUT;
  private drip = 0;
  private empty = false;
  private strike = 0;

  constructor(private c: Ctx, private f: Frame, k: Batch, mats: Mats, private pool: ShaderMaterial) {
    const { pos, box } = joinery(k, f);
    this.root.position.set(f.x, f.y, f.z);
    this.root.rotation.y = f.yaw;
    c.root.add(this.root);
    this.root.add(this.tube, this.feed);
    this.tube.position.y = PIVOT;
    this.feed.position.set(ROOT, FLOW, 0);
    this.feed.add(this.jet);
    this.jet.position.x = ARM;
    pos('wood', ROOT, -0.09, 0).prism(0.076, 0.066, 2.16, 9, { color: OLD, colorTop: CANE, capTop: true });
    for (let j = 0; j < 6; j++) pos('wood', ROOT, 0.2 + j * 0.33, 0).prism(0.083, 0.081, 0.028, 9, { color: OLD });
    for (const s of [-1, 1]) {
      pos('wood', 0, -0.06, s * 0.179).prism(0.064, 0.058, 1.16, 8, { color: OLD, colorTop: CANE, capTop: true });
      for (const y of [0.24, 0.55, 0.86, 0.94]) pos('wood', 0, y, s * 0.179).prism(0.074, 0.07, 0.035, 8, { color: y < 0.6 ? CANE : DARK });
    }
    box('wood', 0, PIVOT - 0.016, 0, 0.043, 0.032, 0.59, DARK);
    k.light(f.pt(0.62, 1.84, 0.99), [0.37, 0.43, 0.49], 3.36);
    f.at(k.fence).box(0.26, 1.09, 0.45);
    f.at(k.fence).translate(ROOT, 0, 0).box(0.12, 2.1, 0.12);
    pos('conc', -0.51, 0.24, 0).blob(0.34, { detail: 1, squash: [1.08, 0.87, 0.92], seed: 52, jitter: 0.096, color: [0.23, 0.27, 0.28], colorTop: [0.48, 0.48, 0.51] });
    shadow(k, f, -0.4, 0.05, 0, 2.9, 1.47);

    const pipe = (parent: Group, left: number, right: number, w: number) => {
      const batch = new Batch(mats);
      const tube = (x: number, r: number, len: number, color: RGB, cap = false) =>
        batch.on('panel').reset().translate(x, 0, 0).rotateZ(-Math.PI / 2)
          .prism(r, r, len, 10, { color, capBottom: cap, capTop: cap });
      tube(left, w, right - left, CANE, true);
      for (let x = left + 0.073; x < right - 0.08; x += 0.33)
        tube(x, w * 1.094, 0.022, OLD, true);
      tube(right - 0.021, w * 1.04, 0.031, LIP, true);
      tube(right + 0.01, w * 0.84, 0.003, DARK, true);
      batch.light({ x: 1.2, y: 1.37, z: 0.86 }, [0.47, 0.51, 0.58], 3.7);
      batch.finish(parent);
    };
    pipe(this.feed, -0.1, ARM, 0.054);
    pipe(this.tube, -0.58, 0.71, 0.113);
    const flow = new Batch(mats);
    flow.on('glow').translate(0, -1, 0).prism(0.007, 0.015, 1, 5, { color: [0.14, 0.22, 0.32], colorTop: [0.47, 0.58, 0.68] });
    flow.finish(this.jet);
    const p = f.pt(0.03, FLOW, 0);
    this.turn = {
      id: 'spout', label: 'Turn spout', center: new Vector3(p.x, p.y, p.z),
      radius: 0.86, marker: false, walkOnly: true, reach: 3.1,
      onClick: () => {
        this.target = this.target === 0 ? -OUT : 0;
        const a = c.engine.audio;
        a.noise({ dur: 0.21, f: [1050, 670], gain: 0.039, q: 1.9 });
        a.tone({ f: [262, 189], dur: 0.114, type: 'triangle', gain: 0.048, send: 0.2 });
      },
    };
    this.update(0, 0);
  }

  private drop(time: number, gain: number, pan: number) {
    const a = this.c.engine.audio;
    const p = this.f.pt(0.98, 0.21, 0);
    ripple(this.pool, time, p.x, p.z, 0.86);
    for (let i = 0; i < 7; i++) {
      const t = i * 2.4;
      this.c.puffs.spawn({ ...p, vx: 0.36 + 0.54 * Math.cos(t), vz: 0.51 * Math.sin(t), vy: 0.43 + i * 0.2, life: 0.41, size: 0.042, alpha: 0.6, gravity: 8.9, color: [0.51, 0.68, 0.76] });
    }
    a.noise({ dur: 0.29, gain: gain * 0.047, f: [1154, 545], q: 0.93, attack: 0.046, send: 0.31, pan });
    for (let i = 0; i < 5; i++) {
      const f = 285 + (i * 161) % 478;
      a.tone({ f: [f, f * 1.72], dur: 0.051, gain: gain * 0.021, at: i * 0.043, send: 0.37, pan });
    }
  }

  update(dt: number, time: number) {
    const { engine: e } = this.c;
    const pos = this.root.position;
    const far = pos.distanceTo(e.camera.position);
    this.root.visible = far < 48;
    if (!this.root.visible) return;
    const gain = 1 - smooth(1.5, 25, far);
    const right = e.camera.matrixWorld.elements;
    const pan = clamp(((pos.x - e.camera.position.x) * right[0] + (pos.z - e.camera.position.z) * right[2]) / (far + 1), -1, 1);
    this.bearing += (this.target - this.bearing) * (1 - Math.exp(-dt * 11));
    this.feed.rotation.y = this.bearing;
    const catches = Math.abs(this.bearing) < 0.057 && this.angle > 0.14;
    this.jet.scale.y = FLOW - (catches ? PIVOT + 0.71 * Math.sin(this.angle) : 0.186);
    if (catches) this.water = Math.min(1.43, this.water + dt * 0.176);
    if (!catches && time > this.drip && far < 15) {
      const p = this.f.pt(ROOT + ARM * Math.cos(this.bearing), 0.19, -ARM * Math.sin(this.bearing));
      ripple(this.pool, time, p.x, p.z, 0.164);
      e.audio.tone({ f: [592, 861 + Math.sin(time * 13) * 135], dur: 0.047, gain: gain * 0.011, send: 0.42, pan });
      this.drip = time + 0.72 + 0.24 * Math.cos(time * 7);
    }
    // Torque changes sign at a full scoop. The stream stops falling
    // into the mouth a little before it reaches the horizontal.
    this.speed += (14.6 * (1 - this.water) * Math.cos(this.angle) - 0.41 * this.speed) * dt;
    this.angle += this.speed * dt;
    if (this.angle < -0.47 && !this.empty) {
      this.drop(time, gain, pan);
      this.empty = true;
    }
    if (this.empty) this.water = Math.max(0, this.water - 5.3 * dt);
    if (this.angle < -0.74) {
      this.speed = 0;
      this.angle = -0.74;
    }
    if (this.angle >= REST) {
      if (this.speed > 1.5 && time > this.strike && gain > 0) {
        this.strike = time + 0.28;
        const a = e.audio;
        a.noise({ f: 3180, dur: 0.022, gain: gain * 0.09, pan, send: 0.57 });
        for (const [f, g, dur] of [[538, 0.109, 0.134], [974, 0.059, 0.057], [1978, 0.023, 0.037], [291, 0.043, 0.094]])
          a.tone({ f: [f, f * 0.972], dur, gain: g * gain, attack: 0.001, send: 0.94, pan });
      }
      this.empty = false;
      this.angle = REST;
      this.speed = this.speed > 1.34 ? -this.speed * 0.14 : 0;
    }
    this.tube.rotation.z = this.angle;
    this.jet.scale.x = 1 + 0.17 * Math.sin(time * 28);
  }
}
