// They are fixtures of the landscape. Nothing here may turn, follow the
// camera, or take a step, not even when it's behind you.
import { InstancedMesh, Matrix4 } from 'three';
import { type BakedLight, Builder } from '../../engine/builder';
import { type RGB, TAU, clamp, hash2, smooth } from '../../engine/math';
import { type Kit, RED_LAMP, type Sense } from './lowkit';

const CELL = 62, SPAN = 3;
const LIMIT = (2 * SPAN + 1) ** 2;
const NECK = 2.13;
const LAMP = [0.12, 0.118];

interface Watcher {
  x: number;
  y: number;
  z: number;
  yaw: number;
  glow: number;
}

export class Staff {
  private coats: InstancedMesh;
  private lenses: InstancedMesh;
  private figs: Watcher[] = [];
  private cell = '';
  private quiet = 24 + Math.random() * 32;
  private steps = 0;
  private gap = 0;
  private side = 0;

  constructor(private kit: Kit) {
    const c: RGB = [0.3, 0.31, 0.36], lo: RGB = [0.22, 0.23, 0.27], dark: RGB = [0.14, 0.14, 0.16];
    // (its own lamp is the only light there is on it: the collar, the shoulders and the breast of the coat catch it)
    const shine = (y: number): BakedLight[] => [{ pos: [0, y, 0.22], color: [3.0, 0.24, 0.16], range: 1.7 }];
    // the coat: its skirt, the chest, the slope of the shoulders, a collar turned up; narrower front to back than across
    const b = new Builder();
    b.push().translate(0, 0.1, 0).scale(1, 1, 0.68).prism(0.31, 0.2, 1.25, 8, { color: lo, colorTop: c, twist: 0.5 }).pop();
    b.push().translate(0, 1.35, 0).scale(1, 1, 0.62).prism(0.2, 0.26, 0.62, 8, { color: c, twist: 0.5 }).pop();
    b.push().translate(0, 1.97, 0).scale(1, 1, 0.62).prism(0.26, 0.1, 0.1, 8, { color: c, capTop: true, twist: 0.5 }).pop();
    b.push().translate(0, 2.03, 0).prism(0.1, 0.115, 0.12, 8, { color: c, twist: 0.5 }).pop();
    // sleeves hanging straight, a little clear of it; boots
    for (const sx of [-1, 1]) b.push().translate(sx * 0.3, 1.02, 0).rotateZ(sx * 0.04).prism(0.062, 0.085, 0.95, 6, { color: lo, colorTop: c }).pop();
    for (const sx of [-1, 1]) b.push().translate(sx * 0.09, 0, 0.05).box(0.11, 0.12, 0.26, dark).pop();

    // the head, with no face on it: a peaked cap, and the fitting a lamp sits in
    const h = b.reset().translate(0, NECK, 0);
    h.push().scale(1, 1, 0.95).prism(0.1, 0.105, 0.24, 8, { color: c, twist: 0.5 }).pop();
    h.push().translate(0, 0.22, 0).prism(0.125, 0.13, 0.075, 8, { color: dark, capTop: true, capBottom: true, twist: 0.5 }).pop();
    h.push().translate(0, 0.222, 0.15).box(0.2, 0.014, 0.12, dark).pop();
    h.push().translate(0, LAMP[0], 0.092).rotateX(Math.PI / 2).prism(0.075, 0.075, 0.018, 8, { color: dark, capTop: true }).pop();

    const l = new Builder();
    l.translate(0, NECK + LAMP[0], 0.111).rotateX(Math.PI / 2).prism(0.055, 0.055, 0.006, 8, { color: [1, 0.1, 0.07], capTop: true });

    this.coats = new InstancedMesh(b.bake(shine(NECK + LAMP[0])).build(), kit.mats.paint, LIMIT);
    this.lenses = new InstancedMesh(l.build(), kit.mats.glow, LIMIT);
    for (const m of [this.coats, this.lenses]) {
      m.count = 0;
      m.frustumCulled = false;
      kit.c.root.add(m);
    }
  }

  private populate(i: number, j: number, clear: (x: number, z: number) => boolean) {
    this.clear();
    this.cell = i + ':' + j;
    const matrix = new Matrix4();
    for (let a = i - SPAN; a <= i + SPAN; a++) for (let b = j - SPAN; b <= j + SPAN; b++) {
      if (hash2(a, b, 247) < 0.26) continue;
      const x = (a + 0.2 + 0.6 * hash2(a, b, 344)) * CELL;
      const z = (b + 0.2 + 0.6 * hash2(a, b, 349)) * CELL;
      if (!clear(x, z)) continue;
      const y = this.kit.ground(x, z), yaw = hash2(a, b, 781) * TAU;
      matrix.makeRotationY(yaw).setPosition(x, y - 0.05, z);
      this.coats.setMatrixAt(this.figs.length, matrix);
      this.lenses.setMatrixAt(this.figs.length, matrix);
      const glow = this.kit.glows.take(x + 0.2 * Math.sin(yaw), y + NECK + 0.07, z + 0.2 * Math.cos(yaw), 0.56);
      this.figs.push({ x, y, z, yaw, glow });
    }
    for (const m of [this.coats, this.lenses]) {
      m.count = this.figs.length;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  update(dt: number, s: Sense, clear: (x: number, z: number) => boolean) {
    if (s.under < 0.85) {
      if (this.cell) this.clear();
      this.steps = 0;
      return;
    }
    const i = Math.floor(s.who.x / CELL), j = Math.floor(s.who.z / CELL);
    if (this.cell !== i + ':' + j) this.populate(i, j, clear);
    let seen = false, nearest = Infinity;
    for (const f of this.figs) {
      const dx = s.eye.x - f.x, dz = s.eye.z - f.z;
      const d = Math.hypot(dx, dz, s.eye.y - f.y - 1.3);
      const facing = (Math.sin(f.yaw) * dx + Math.cos(f.yaw) * dz) / Math.max(d, 0.01);
      const k = smooth(147, 48, d) * smooth(0, 0.65, facing);
      this.kit.glows.color(f.glow, RED_LAMP[0] * k, RED_LAMP[1] * k, RED_LAMP[2] * k);
      if (d > 120) continue;
      nearest = Math.min(nearest, d);
      if (s.seen(f.x, f.y + 1.3, f.z, 1.5)) seen = true;
    }
    const e = this.kit.c.engine;
    if (seen || nearest > 108 || e.carried || e.explore.vehicle || !e.audio.running || !e.player.onGround || e.talk.open || e.hud.menu) {
      this.steps = 0;
      return;
    }
    // Check the view before each footfall, not just the first. The last
    // sound is dry and close enough to be mistaken for your own boot.
    if (this.steps === 0) {
      this.quiet -= dt;
      if (this.quiet > 0) return;
      this.side = Math.random() < 0.5 ? -1 : 1;
      this.quiet = 45 + Math.random() * 63;
      if (Math.random() < 0.27) {
        e.audio.noise({ dur: 0.37, f: [2700, 790], type: 'bandpass', q: 1.6, gain: 0.048, attack: 0.12, pan: 0.67 * this.side, send: 0.22 });
        return;
      }
      this.steps = 3;
      this.gap = 0;
    }
    this.gap -= dt;
    if (this.gap > 0) return;
    const k = 3 - this.steps;
    this.steps--;
    const pan = this.side * (0.54 - k * 0.14);
    const gain = [0.036, 0.067, 0.127][k];
    const send = clamp(0.6 - 0.26 * k);
    e.audio.noise({ f: [320, 95], dur: 0.14, type: 'lowpass', gain, attack: 0.011, pan, send });
    e.audio.noise({ f: [1350, 470], dur: 0.19, type: 'bandpass', q: 0.85, gain: gain * 0.6, pan, send, at: 0.043 });
    this.gap = 0.5 + Math.random() * 0.23;
  }

  reset() {
    this.clear();
    this.steps = 0;
    this.quiet = 24 + Math.random() * 32;
  }

  private clear() {
    for (const f of this.figs) this.kit.glows.drop(f.glow);
    this.figs.length = this.coats.count = this.lenses.count = 0;
    this.cell = '';
  }

  dispose() {
    this.clear();
    for (const m of [this.coats, this.lenses]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.dispose();
    }
  }
}
