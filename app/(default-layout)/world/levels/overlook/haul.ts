import { Group, Vector3 } from 'three';
import type { Engine, Interactable, Walk } from '../../engine/engine';
import { play } from '../../engine/foley';
import { GlowBatch } from '../../engine/fx';
import { hearing } from '../../engine/hearing';
import { clamp, hash2 } from '../../engine/math';
import type { Textures } from '../../engine/textures';
import { INCLINE, RAIL, WAY, groundWorks, shore } from './incline';
import { TOWER } from './keep';
import { SEA } from './terrain';

const { w, top, foot, grade, drum, floor } = INCLINE;
const ratio = Math.hypot(grade, 1);

export class Haul {
  readonly root = new Group();
  private fit?: ReturnType<typeof groundWorks>;
  private knob = new Vector3();
  private points = new Vector3();
  private u = foot;
  private going = 0;
  private speed = 0;
  private wait = 0;
  private hum = 0;
  private expect = top;

  constructor(private e: Engine, private tex: Textures, stops: Interactable[]) {
    this.root.position.set(TOWER[0], SEA, TOWER[1]);
    this.root.rotation.y = WAY;
    this.root.visible = false;
    for (const z of [top, foot]) {
      stops.push({ id: z === top ? 'haul-high' : 'haul-low', label: 'Call the trolley',
        center: shore(TOWER, 5.412, RAIL(z) + floor + 1, z - 1.39),
        radius: 0.39, marker: false, walkOnly: true, reach: 3.7,
        hidden: () => !this.root.visible || this.going !== 0 || Math.abs(this.u - z) < 0.01, onClick: () => this.go(z) });
    }
    stops.push({ id: 'trolley', label: () => this.going ? 'Brake' : this.expect === top ? 'Wind up' : 'Lower away',
      center: this.knob, radius: 0.491, more: [{ center: this.points, radius: 0.86 }], nested: true, marker: false, reach: 3.8, walkOnly: true,
      hidden: () => !this.root.visible, onClick: () => {
        if (this.going) {
          this.going = 0;
          this.speed = 0;
          this.bell();
        } else this.go(this.expect);
      } });
  }

  private bell() {
    const sound = hearing(this.e.camera, this.knob, 28);
    play(this.e.audio, 'haul-bell', 1.284, m => {
      m.ring(0, 132, 0.066, 0.652, 0.287);
      m.noise(0, 673, 1.146, 0.099, 0.273);
      m.ring(0.044, 934, 0.237, 0.324);
      m.ring(0.044, 942, 0.379, 0.219);
      m.ring(0.044, 2166, 0.066, 0.137);
    }, 0.242 * sound.gain, sound.pan, 0.338, this.going ? 0.992 : 0.747);
  }

  private go(target: number) {
    this.going = Math.sign(target - this.u);
    this.expect = target;
    this.wait = 0.361;
    this.bell();
  }

  private move(dt: number) {
    if (!this.going || dt <= 0) return;
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    const left = Math.abs(this.expect - this.u);
    const goal = Math.min(6.785, 0.145 + Math.sqrt(2 * 3.3 * left));
    this.speed += clamp(goal - this.speed, -4.15 * dt, 2.685 * dt);
    const was = this.u;
    this.u += Math.min(left, dt * this.speed) * this.going;
    // Flanges passing the rail joints, and the drone of the motor,
    // which gets smaller on the way down.
    const audio = this.e.audio;
    if (audio.running) {
      const joint = (u: number) => Math.floor((u - 53.29) / (126.42 - 53.29) * 20);
      for (const axle of [-0.843, 0.843]) if (joint(was + axle) !== joint(this.u + axle)) {
        const s = hearing(this.e.camera, this.points, 12);
        const mark = Math.max(joint(was + axle), joint(this.u + axle));
        const gain = (axle > 0 ? 0.683 : 0.771) * (0.72 + 0.73 * hash2(mark, 3));
        const variant = mark % 3;
        play(audio, 'haul-axle-' + variant, 0.44, m => {
          m.ring(0, 137 + 18 * m.r(), 0.052, 0.561, 0.39);
          m.ring(0.017, 347 + m.r() * 67, 0.079, 0.237);
          m.noise(0.005, 665, 1.444, 0.076, 0.283);
          m.grit(0, 0.144, 11, 2064, 0.133);
          if (variant === 1) {
            m.ring(0.033, 1468, 0.044, 0.139);
            m.ring(0.061, 1676, 0.071, 0.088);
          }
        }, s.gain * gain * (0.051 + this.speed * 0.013), s.pan, 0.137, (axle > 0 ? 0.923 : 1.017) + hash2(mark, 5) * 0.135);
      }
      if ((this.hum -= dt) <= 0) {
        this.hum = 0.261;
        const s = hearing(this.e.camera, shore(TOWER, w, RAIL(drum), drum), 21);
        audio.tone({ f: 48 + this.speed * 9.1, type: 'sawtooth', gain: s.gain * 0.063, lp: 501,
          attack: 0.127, dur: 0.483, send: 0.267, pan: s.pan });
        const r = hearing(this.e.camera, this.points, 12);
        audio.noise({ dur: 0.564, attack: 0.186, type: 'bandpass', f: 347 + this.speed * 47,
          gain: r.gain * 0.007 * this.speed, q: 2.173, pan: r.pan });
      }
    }
    if (Math.abs(this.u - this.expect) < 0.001) {
      this.u = this.expect;
      this.going = this.speed = 0;
      this.expect = this.u === top ? foot : top;
      this.bell();
    }
  }

  update(dt: number, walk: Walk) {
    const p = this.e.player;
    const near = Math.hypot(p.x - TOWER[0], p.z - TOWER[1], p.y - SEA);
    const show = near < (this.root.visible ? 422 : 376);
    this.root.visible = show;
    if (!show && !this.going) return;
    if (!this.fit) {
      const bulbs = new GlowBatch(this.e.shared, 8);
      this.fit = groundWorks({ engine: this.e, solid: walk.solid, tex: this.tex, tower: TOWER }, this.root,
        (pos, size, color) => bulbs.add(pos.x, pos.y, pos.z, size, color));
      bulbs.commit();
      this.root.add(bulbs.mesh);
      walk.decks?.push(this.fit.deck);
    }
    this.move(dt);
    const { body, spool, axles, line } = this.fit;
    const y = RAIL(this.u) + floor;
    body.position.set(w, y, this.u);
    this.knob.set(0.301 + w, y + 0.795, this.u - 0.986).applyMatrix4(this.root.matrixWorld);
    this.points.set(w, y + 0.19, this.u).applyMatrix4(this.root.matrixWorld);
    spool.rotation.x = (this.u - top) * ratio / 0.606;
    for (const wheel of axles) wheel.rotation.x = -(this.u - top) * ratio / 0.154;
    line.scale.y = (this.u - drum - 1.109) * ratio;
  }

  reset() {
    this.going = this.wait = this.speed = this.hum = 0;
    this.root.visible = false;
    this.u = foot;
    this.expect = top;
  }
}
