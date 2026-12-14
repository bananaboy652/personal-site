// A gas ring by the door, a whistling kettle and the last clean mug.
// The flame and the whistle follow the state of the kettle. You can
// make tea with the sound muted, or with all four circuits open.
import { Mesh, Vector3, type Group, type ShaderMaterial, type Texture } from 'three';
import { Builder } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import { play } from '../../engine/foley';
import { Particles } from '../../engine/fx';
import { hearing } from '../../engine/hearing';
import { type RGB, smooth } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { type Builders, DARK, GALV, INSIDE, ROOM, STEEL, WHITE, run } from './station';

const [X, , Z] = INSIDE.kettle;
const Y = ROOM.y + 0.82;
const cup = new Vector3(X, Y + 0.103, Z - 0.265);
const pivot = new Vector3(0, 0.11, -0.143);
const lip = new Vector3(0, 0.208, -0.218);
const ready = 14;
const blue: RGB = [0.16, 0.27, 0.4], soot: RGB = [0.12, 0.119, 0.127];
const silver: RGB = [1.04, 1.08, 1.1];

function enamelPot() {
  const p = new Builder();
  const at = (h: number) => p.reset().translate(0, h, 0);
  at(0).prism(0.106, 0.13, 0.025, 14, { color: DARK, colorTop: GALV, capBottom: true });
  at(0.025).prism(0.13, 0.119, 0.098, 14, { color: blue, colorTop: [0.26, 0.38, 0.51] });
  at(0.123).prism(0.119, 0.081, 0.039, 14, { color: blue, colorTop: STEEL, capTop: true });
  at(0.162).prism(0.086, 0.086, 0.008, 14, { color: silver, capTop: true });
  at(0.17).prism(0.08, 0.052, 0.016, 14, { color: blue, capTop: true });
  at(0.181).prism(0.017, 0.024, 0.023, 9, { color: soot, capTop: true });
  for (const side of [-1, 1]) {
    const x = side * 0.12;
    at(0.11).translate(x, 0, 0).rotateZ(-side * Math.PI / 2).prism(0.019, 0.019, 0.017, 8, { color: STEEL, capTop: true });
    run(p, [[x, 0.117, 0], [x, 0.24, 0], [x * 0.61, 0.287, 0]], 0.014, GALV);
  }
  at(0.285).translate(-0.079, 0, 0).rotateZ(-Math.PI / 2).prism(0.016, 0.016, 0.158, 8, { color: soot, capTop: true, capBottom: true });
  at(0.072).translate(0, 0, -0.084).rotateX(-0.78).prism(0.048, 0.019, 0.184, 9, { color: GALV, colorTop: silver });
  p.reset().translate(...lip.toArray()).rotateX(-0.78).translate(0, -0.021, 0)
    .prism(0.023, 0.022, 0.022, 9, { color: silver, colorTop: soot, capTop: true });
  // Lugs on the pot turn on the two pins. Leave the middle clear
  // for the spout and the rolled edge of the mug below it.
  for (const side of [-1, 1]) {
    const edge = 0.112 * side;
    run(p, [[edge, 0.104, -0.021], [edge, pivot.y, pivot.z], [0.167 * side, pivot.y, pivot.z]], 0.017, STEEL);
  }
  return p;
}

export class Kettle {
  heat = -1;
  pouring = -1;
  full = false;
  private cool = 0;
  private remainder = 0;
  private lastTap = -Infinity;
  private pot!: Mesh;
  private fire!: Mesh;
  private tea!: Mesh;
  private water!: Mesh;
  private steam!: Particles;
  private end = new Vector3();
  private toe = new Vector3();

  get label() {
    return this.full ? 'Have a cup' : this.heat < 0 ? 'Put the kettle on' : this.heat >= ready ? 'Make tea' : 'Turn off';
  }

  quiet(now: number) { return this.pouring >= 0 || now - this.lastTap < 2.5; }

  reset() {
    this.heat = this.pouring = -1;
    this.full = false;
    this.cool = this.remainder = 0;
    this.lastTap = -Infinity;
    if (!this.pot) return;
    this.pot.position.set(X, Y + 0.104, Z);
    this.pot.rotation.x = 0;
    this.fire.visible = this.tea.visible = this.water.visible = false;
    this.steam.update(2, 0);
    this.steam.points.visible = false;
  }

  build(e: Engine, b: Builders, group: Group, paint: ShaderMaterial, white: Texture) {
    const at = (u: number, h: number, d: number) => b.paint.reset().translate(X + u, Y + h, Z + d);
    // Burner and trivets on a pressed steel stove with a butane cartridge at the back.
    at(0, 0, 0.063).box(0.339, 0.068, 0.457, [0.47, 0.19, 0.14], [0.69, 0.26, 0.16]);
    at(0, 0.067, 0.223).box(0.33, 0.019, 0.128, [0.55, 0.22, 0.13]);
    for (let i = 0; i < 5; i++) at(-0.11 + 0.024 * i, 0.086, 0.225).box(0.012, 0.002, 0.07, soot);
    at(0.17, 0.036, 0.223).rotateZ(-Math.PI / 2).prism(0.027, 0.027, 0.031, 8, { color: DARK, capTop: true });
    at(0, 0.067, 0).prism(0.141, 0.14, 0.009, 14, { color: DARK, capTop: true });
    at(0, 0.076, 0).prism(0.057, 0.059, 0.009, 14, { color: soot, capTop: true });
    const jets = new Builder();
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      if (!(i % 4)) at(0, 0.075, 0).rotateY(a).translate(0, 0, 0.106).box(0.012, 0.029, 0.086, DARK);
      jets.reset().rotateY(a).translate(0, 0, 0.081).rotateX(0.8).prism(0.009, 0.003, 0.027, 6, { color: [0.33, 0.54, 1.18], colorTop: [0.4, 1, 1.5] });
    }
    // The stove is a tight fit. Tip the kettle in its cradle.
    for (const side of [-1, 1]) {
      const x = side * 0.16;
      for (const dz of [-0.009, 0.119]) {
        run(b.paint, [[X + x, Y + 0.061, Z + pivot.z + dz], [X + x, Y + 0.104 + pivot.y, Z + pivot.z]], 0.017, GALV);
      }
      at(x, 0.104 + pivot.y, pivot.z).rotateZ(-side * Math.PI / 2).prism(0.023, 0.021, 0.021, 7, { color: STEEL, colorTop: DARK, capTop: true });
    }
    // Cup, dark rolled lip, open handle. The tea rises as it fills.
    const mug = (h: number) => b.paint.reset().translate(cup.x, Y + h, cup.z);
    mug(0).prism(0.051, 0.057, 0.103, 12, { color: WHITE, colorTop: silver });
    mug(0.102).prism(0.058, 0.056, 0.007, 12, { color: blue });
    mug(0.108).prism(0.057, 0.05, 0.001, 12, { color: blue });
    mug(0.109).scale(1, -1, 1).prism(0.05, 0.045, 0.098, 12, { color: [0.63, 0.67, 0.68], colorTop: [0.21, 0.25, 0.29], capTop: true });
    mug(0.037).prism(0.054, 0.054, 0.01, 12, { color: blue });
    run(b.paint, [[cup.x + 0.05, Y + 0.087, cup.z], [cup.x + 0.099, Y + 0.087, cup.z],
      [cup.x + 0.102, Y + 0.049, cup.z], [cup.x + 0.047, Y + 0.018, cup.z]], 0.013, silver);

    this.pot = new Mesh(enamelPot().build(), paint);
    this.fire = new Mesh(jets.build(), psxMaterial(e.shared, { map: white, lit: false, vertexColors: true }));
    this.fire.position.set(X, Y + 0.082, Z);
    this.tea = new Mesh(new Builder().prism(0.05, 0.05, 0.002, 12, { color: [0.47, 0.22, 0.088], capTop: true }).build(), paint);
    this.tea.position.copy(cup);
    this.tea.position.y -= 0.012;
    this.water = new Mesh(new Builder().prism(0.006, 0.009, 1, 5, { color: STEEL, colorTop: silver }).build(),
      psxMaterial(e.shared, { map: white, vertexColors: true, blend: 'alpha', alpha: 0.65 }));
    this.water.position.copy(cup);
    this.steam = new Particles(e.shared, 64, 'alpha', 156, 0);
    group.add(this.pot, this.fire, this.tea, this.water, this.steam.points);
    this.reset();
  }

  use(e: Engine, now: number) {
    if (!this.pot || this.pouring >= 0 || now - this.lastTap < 0.25) return;
    this.lastTap = now;
    const a = e.audio, { pan } = hearing(e.camera, cup, 3);
    if (this.full) {
      this.full = false;
      this.cool = 0;
      play(a, 'cup', 0.91, m => {
        m.noise(0, 865, 1.9, 0.26, 0.091, 0.77);
        m.noise(0.183, 496, 0.9, 0.14, 0.12);
        m.ring(0.52, 389, 0.029, 0.21);
        m.ring(0.523, 2136, 0.047, 0.13);
        m.ring(0.522, 3562, 0.086, 0.044);
      }, 0.31, pan);
      e.hud.toast('Tea. The milk is off, but still.', 4.5);
      return;
    }
    play(a, 'butane', 0.45, m => {
      m.noise(0, 618, 2.4, 0.058, 0.24);
      m.noise(0.067, 3761, 1.65, 0.016, 0.27);
      m.ring(0.068, 720, 0.022, 0.22);
      m.noise(0.082, 203, 0.6, 0.33, 0.23, 0.13);
    }, this.heat < 0 ? 0.33 : 0.21, pan);
    if (this.heat >= ready) {
      this.pouring = 0;
      play(a, 'pour', 2.7, m => {
        m.ring(0.08, 2066, 0.082, 0.072);
        m.ring(0.105, 669, 0.078, 0.12);
        m.noise(0.56, 2310, 0.64, 1.5, 0.038, 0.46);
        for (let i = 0; i < 99; i++) {
          const t = i / 100, f = (488 + 298 * t) * (0.73 + m.r() * 0.86);
          const at = 0.548 + t * 1.44;
          m.ring(at, f, 0.007, (0.031 + m.r() * 0.083) * Math.sin(t * Math.PI), -0.24);
          m.noise(at, f * 2.1, 1.5, 0.059, 0.03, 0.21);
        }
        m.ring(2.1, 1689, 0.031, 0.1, -0.39);
        m.ring(2.419, 138, 0.037, 0.218);
        m.noise(2.42, 1260, 1.8, 0.069, 0.18);
        m.ring(2.44, 2863, 0.052, 0.073);
      }, 0.33, pan);
    }
    this.heat = this.heat < 0 ? 0 : -1;
  }

  update(e: Engine, dt: number, t: number, inside: boolean) {
    if (!this.pot || !e.exploring) return;
    if (this.heat >= 0) {
      const before = this.heat;
      this.heat += dt;
      if (Math.floor(this.heat * 2) !== Math.floor(before * 2)) {
        const { gain, pan } = hearing(e.camera, cup, 3.1);
        const near = gain * (inside ? 1 : 0.29);
        const k = smooth(3, ready, this.heat);
        if (near > 0.009) {
          play(e.audio, 'simmer', 2.92, m => {
            m.noise(0, 1010, 0.66, 2.91, 0.092, 0.42);
            m.noise(0, 3420, 0.77, 2.8, 0.057, 0.61);
            for (let i = 0; i < 15; i++) {
              const at = 0.23 + m.r() * 2.43;
              m.ring(at, 419 + m.r() * 1014, 0.013, m.r() * 0.056, -0.5);
            }
          }, (0.032 + 0.052 * k) * near, pan, 0.09, 0.63 + k * 0.74);
          if (this.heat >= ready && Math.floor(this.heat * 2) % 6 === 4) {
            e.audio.tone({ f: [1308, 1915], dur: 1.18, type: 'sine', gain: 0.052 * near, vib: [9, 18], attack: 0.27, pan, send: 0.39 });
            e.audio.tone({ f: [1850, 2030], dur: 0.91, type: 'sine', gain: 0.019 * near, attack: 0.35, pan, send: 0.21 });
          }
        }
      }
      if (this.heat >= 40) this.heat = -1;
    }
    this.fire.visible = this.heat >= 0;
    if (this.fire.visible) this.fire.scale.y = 1 + 0.113 * Math.sin(t * 43);
    if (this.pouring >= 0) {
      this.pouring += dt;
      const s = this.pouring;
      const tilt = smooth(0.079, 0.636, s) * smooth(2.43, 1.931, s);
      this.pot.rotation.x = -tilt * (0.71 + smooth(0.66, 2, s) * 0.26);
      this.toe.copy(pivot).applyQuaternion(this.pot.quaternion);
      this.pot.position.set(X, Y + 0.104, Z).add(pivot).sub(this.toe);
      this.end.copy(lip).applyQuaternion(this.pot.quaternion);
      this.water.visible = s >= 0.556 && s < 1.963;
      const w = smooth(0.553, 0.735, s) * smooth(1.976, 1.86, s);
      this.end.add(this.pot.position).sub(cup);
      this.water.scale.set(w, this.end.length(), w);
      this.water.rotation.x = Math.atan2(this.end.z, this.end.y);
      this.tea.position.y = Y + 0.015 + smooth(0.59, 1.935, s) * 0.076;
      if (s > 2.47) {
        this.pouring = -1;
        this.full = true;
        this.cool = 50;
      }
    }
    this.tea.visible = this.full || this.pouring >= 0;
    this.cool = Math.max(0, this.cool - dt);
    const hot = smooth(8, ready, this.heat);
    const k = hot || smooth(0, 38, this.cool) * 0.36;
    if (k > 0 && inside) {
      this.remainder += dt * 39 * k;
      while (this.remainder >= 1) {
        this.remainder--;
        this.steam.spawn({
          x: (hot ? X : cup.x) + 0.019 * Math.sin(t * 12), y: hot ? Y + 0.348 : cup.y + 0.024, z: hot ? Z - 0.222 : cup.z,
          vx: 0.036 * Math.cos(6 * t), vy: 0.18 + k * 0.23, vz: -hot * 0.062, life: 1.26, size: 0.045,
          grow: 3.7, drag: 0.49, wander: 0.27, color: [0.97, 0.97, 0.94], alpha: 0.19,
        });
      }
    }
    if (k || this.steam.alive) this.steam.update(dt, t);
    this.steam.points.visible = !!this.steam.alive && inside;
  }
}
