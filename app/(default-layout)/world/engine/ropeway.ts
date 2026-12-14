// Ring from the landing to bring the carrier to you. A pull on the
// hanging cord starts it, another holds the brake. There is no seat or
// special player mode: staying aboard is up to the traveller.
import { Group, type Matrix3, type PerspectiveCamera, Vector3, type Vector4 } from 'three';
import { type Parts, assemble } from './approach';
import { RISE, RUN, SADDLES, Survey, Winding, floorAt } from './cable';
import type { Engine, Interactable, Landing, Walk } from './engine';
import { play } from './foley';
import { Link } from './through';
import type { Roofs } from './roofs';
import { GlowBatch } from './fx';
import { lerp, smooth } from './math';
import { CALL, CORD, cables, carrier, catwalk, enamel, finishes, terminal, walkway } from './tram';
import type { Textures } from './textures';

export function stationStart(survey: Survey, high: boolean): Landing {
  return {
    pos: survey.point(2.22, (high ? RISE : 0) + 0.052, (high ? RUN : 0) + 0.223),
    yaw: (Math.PI / 2 - survey.yaw) * 180 / Math.PI, pitch: -6,
  };
}

// The car, its ropes and the three towers exist on both sides of
// the pass. At the watershed only the hillside changes. Keep a rider
// in the car's coordinates, even if they are on its roof mid-jump.
const PASS = RUN / 2;
const MIST = 78;

/** A cut through the ridge. Fly the wire, walk the suspended deck,
 * or go down the gully under the car. */
export function span(l: Survey, high: boolean) {
  const centre = new Survey(...l.point(1.7, floorAt(PASS), PASS), l.dx, l.dz);
  return new Link('span', high ? 'overlook' : 'switchback', centre, high ? -1 : 1, 13.8, -22.5, 43);
}

export interface Crossing {
  u: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  du: number;
  dy: number;
  dz: number;
  line: Winding;
}

export class Ropeway {
  private root = new Group();
  private paint = enamel();
  private car!: ReturnType<typeof carrier>;
  private bells = new Vector3();
  private lights!: GlowBatch;
  private lamp!: number;
  private wheels!: Group[];
  private home!: number;
  private drum = 0;
  private wait = 0;
  private call: number | null = null;
  private brake = 0;
  private chime = 0;
  private sailing = false;
  private winding!: Winding;

  constructor(private e: Engine, parent: Group, tex: Textures, walk: Walk, things: Interactable[],
    private survey: Survey, high: boolean, land: (x: number, z: number) => number, parts?: Parts) {
    assemble(parts, this.layout(parent, tex, walk, things, high, land));
  }

  private *layout(parent: Group, tex: Textures, walk: Walk, things: Interactable[],
    high: boolean, land: (x: number, z: number) => number) {
    const { e, survey } = this;
    const line = this.root;
    const home = this.home = high ? RUN : 0;
    const w = this.winding = new Winding(home);
    const mats = finishes(e, tex, this.paint);
    line.position.set(survey.x, survey.y, survey.z);
    line.rotation.y = survey.yaw;
    parent.add(line);
    this.lights = new GlowBatch(e.shared, 26);
    this.lights.mesh.renderOrder = 21;
    parent.add(this.lights.mesh);

    const ground = (u: number, s: number) => {
      const [x, , z] = survey.point(u, 0, s);
      return land(x, z) - survey.y;
    };
    cables(e, line, mats, walk.solid, ground);
    yield;
    for (const [x, y, z] of yield* catwalk(line, mats, walk.solid, ground)) {
      this.lights.add(...survey.point(x, y, z), 1.48, [0.53, 0.26, 0.067]);
    }
    const surface = walk.surface;
    walk.surface = (x, z, y) => {
      const s = survey.along(x, z);
      if (s > 5 && s < RUN - 5 && Math.abs(survey.across(x, z) - 3.13) < 1.09
        && Math.abs(y - survey.y - walkway(s)) < 0.27) return 'metal';
      return surface?.(x, z, y) ?? 'dirt';
    };
    yield;
    this.wheels = [0, RUN].map((s) => {
      const h = s ? RISE : 0;
      const wheel = terminal(line, mats, walk.solid, ground, !!s);
      for (const z of [-1.65, 1.65]) this.lights.add(...survey.point(2.87, h + 2.69, s + z), 1.98, [0.18, 0.21, 0.19]);
      this.lights.add(...survey.point(CALL[0], h + 1.55, s + CALL[2]), 0.66, [0.69, 0.31, 0.07]);
      things.push({
        id: 'bell-' + s, center: new Vector3(...survey.point(CALL[0], h + CALL[1], s + CALL[2])),
        radius: 0.37, reach: 2.64, label: () => s !== home && w.s === s ? 'Cross the pass' : 'Ring the bell',
        walkOnly: true, marker: false, onClick: () => {
          if (this.chime > 0) return;
          this.bell();
          if (s !== home && w.s === s && !w.direction) this.cross();
          else if (s !== w.s && !this.onBoard()) {
            this.call = s;
            w.held = !!w.direction && (s - w.s) * w.direction < 0;
          }
        },
      });
      return wheel;
    });
    yield;
    walk.lift = this;
    this.car = carrier(line, finishes(e, tex, this.paint));
    this.lamp = this.lights.add(0, 0, 0, 0.99, [0.45, 0.32, 0.21]);
    this.place();
    (walk.decks ??= []).push(this.car.deck);
    things.push({
      id: 'cord', label: () => !w.direction ? 'Pull the cord' : w.held ? 'Release the brake' : 'Hold the brake',
      center: this.bells, radius: 0.51, reach: 3.36, walkOnly: true, marker: false,
      onClick: () => {
        if (this.chime > 0) return;
        this.bell();
        this.call = null;
        w.ring();
        this.shoe(w.held);
        this.brake = 0.66;
      },
    });
  }

  /** Express distance along the cable as a function of a pixel and
   * its depth. The post pass can then integrate through the bank of cloud
   * even when we are looking across it from one of the pylons. */
  mist(camera: PerspectiveCamera, ray: Vector4, drift: Matrix3) {
    const { x, y, z } = camera.position;
    const l = this.survey;
    const d = l.along(x, z) - PASS;
    const k = smooth(163, 26, Math.abs(d)) * smooth(86, 18, Math.abs(l.across(x, z))) *
      smooth(100, 46, Math.abs(y - l.y - floorAt(PASS)));
    if (k <= 0.001) return 0;
    camera.updateMatrixWorld();
    const a = camera.matrixWorld.elements;
    const proj = camera.projectionMatrix.elements;
    const axis = (i: number) => (a[i] * l.dx + a[i + 2] * l.dz) / MIST;
    ray.set(2 * axis(0) / proj[0], 2 * axis(4) / proj[5], -axis(8), d / MIST);
    const side = (i: number) => a[i] * l.dz - a[i + 2] * l.dx;
    drift.set(2 * side(0) / proj[0], 2 * side(4) / proj[5], -side(8),
      2 * a[1] / proj[0], 2 * a[5] / proj[5], -a[9],
      l.across(x, z) - this.e.time * 2.71, y - l.y, this.e.time * 0.212);
    return k;
  }

  passage(): Crossing | undefined {
    const l = this.survey, p = this.e.player, w = this.winding;
    if (!this.sailing || Math.abs(w.s - PASS) > 1 || !this.onBoard()) return;
    return {
      u: l.across(p.x, p.z), y: p.y - l.y, z: l.along(p.x, p.z),
      yaw: p.yaw + l.yaw * 180 / Math.PI, pitch: p.pitch,
      du: p.vx * l.dz - p.vz * l.dx, dy: p.vy, dz: p.vx * l.dx + p.vz * l.dz,
      line: Object.assign(new Winding(w.s), w),
    };
  }

  join(c: Crossing) {
    const l = this.survey, p = this.e.player;
    Object.assign(this.winding, c.line);
    this.place();
    p.eye = 1.62;
    [p.x, p.y, p.z] = l.point(c.u, c.y, c.z);
    p.yaw = c.yaw - l.yaw * 180 / Math.PI;
    p.pitch = c.pitch;
    p.vx = l.dz * c.du + l.dx * c.dz;
    p.vy = c.dy;
    p.vz = -l.dx * c.du + l.dz * c.dz;
    const { deck } = this.car;
    deck.refresh();
    deck.hold(p);
    return deck;
  }

  shelter(roofs: Roofs) {
    roofs.add([0, 1.068, 0], [2.15, 2.34, 2.85], 0, this.car.car);
    for (const s of [0, RUN]) {
      roofs.add(this.survey.point(3.31, (s ? RISE : 0) + 1.61, s), [4.34, 3.33, 11.1], this.survey.yaw);
    }
  }

  get crossing() { return this.sailing; }

  private cross() {
    if (this.sailing) return;
    this.sailing = true;
    this.e.onTravel?.(this.home === RUN ? 'overlook' : 'switchback', 'lift');
  }

  private bell() {
    this.chime = 0.57;
    this.clang(1, 0);
    this.clang(0.86, 0.197);
  }

  private clang(k: number, at: number) {
    play(this.e.audio, 'ropeway-bell', 1.94, (m) => {
      m.noise(0, 2660, 0.75, 0.041, 0.43);
      for (const [hz, gain, decay] of [[747, 0.47, 0.31], [751, 0.21, 0.4], [1324, 0.48, 0.32], [1967, 0.3, 0.17], [3310, 0.21, 0.12]])
        m.ring(0.003, hz, decay, gain);
    }, 0.116 * k, 0.21, 0.51, 0.978 + k * 0.024, at, 2);
  }

  private shoe(close: boolean) {
    play(this.e.audio, 'brake', 0.68, (m) => {
      m.noise(0.002, 924, 1.18, 0.25, 0.43, 0.43);
      m.ring(0.052, 1711, 0.085, 0.19, -13, 0.021);
      m.noise(0.133, 177, 0.89, 0.11, 0.72);
      m.ring(0.135, 87, 0.078, 0.62, 21);
      m.ring(0.137, 484, 0.133, 0.28);
      m.grit(0.17, 0.14, 7, 1755, 0.23);
    }, 0.152, -0.21, 0.24, close ? 0.83 : 1.04, 0.26, 3);
  }

  private place() {
    const { s } = this.winding;
    const y = floorAt(s);
    const slope = (floorAt(s + 0.7) - floorAt(s - 0.7)) / 1.4;
    this.car.car.position.set(0, y, s);
    this.car.bogie.rotation.x = -Math.atan(slope);
    this.bells.set(...this.survey.point(CORD[0], CORD[1] + y, CORD[2] + s));
    for (const wheel of this.wheels) wheel.rotation.y = -s / 0.98;
    this.lights.setPos(this.lamp, ...this.survey.point(0, y + 1.95, s));
    this.lights.commit();
  }

  private onBoard() {
    const e = this.e, p = e.player;
    const { s } = this.winding;
    const dy = p.y - floorAt(s) - this.survey.y;
    return !e.explore.vehicle && !p.flying && !e.free.on && Math.abs(this.survey.across(p.x, p.z)) < 1.16 &&
      Math.abs(this.survey.along(p.x, p.z) - s) < 1.59 && dy > -0.21 && dy < 4.2;
  }

  update(dt: number) {
    if (dt <= 0 || this.sailing) return;
    this.chime = Math.max(0, this.chime - dt);
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0 && this.onBoard()) this.cross();
    }
    const w = this.winding;
    // The eye level on the pass is a little higher. Ease between them
    // over the span, keeping the sill at the same height on the join.
    if (this.home) {
      const eye = this.e.level?.walk?.eye ?? 1.62;
      const p = this.e.player;
      const loc = this.survey.along(p.x, p.z);
      const near = smooth(33, 17, Math.abs(this.survey.across(p.x, p.z))) * smooth(74, 26, Math.abs(loc - PASS));
      const target = this.onBoard() ? lerp(1.62, eye, smooth(PASS + 6, RUN - 18, w.s)) : lerp(eye, 1.62, near);
      p.eye = lerp(p.eye, target, 1 - Math.exp(-dt * 6));
    }
    if (this.call !== null && w.v === 0) {
      w.held = false;
      w.direction = Math.sign(this.call - w.s);
      this.call = null;
    }
    if (this.brake > 0) {
      this.brake -= dt;
      return;
    }
    if (!w.direction) return;
    const was = w.s;
    const passenger = Math.abs(w.s - PASS) < 2 && this.onBoard();
    const arrived = w.step(dt);
    this.place();
    if ((was < PASS) !== (w.s < PASS) && (w.s - this.home) * w.direction > 0 && passenger) this.cross();
    const ear = this.e.camera.position;
    const k = smooth(62, 4, ear.distanceTo(this.bells));
    if (arrived) {
      if (k > 0.01) this.clang(k, 0.04);
      if (w.s !== this.home && this.onBoard()) this.wait = 0.46;
    }
    if (k <= 0.01 || w.v === 0) return;
    const a = this.e.audio;
    const speed = w.v / 10.5;
    this.drum -= dt;
    if (this.drum <= 0) {
      this.drum = 0.23;
      // The roughness follows the speed of the rope. Three overlapping
      // rolls cover the span without restarting an oscillator each frame.
      play(a, 'winding', 0.74, (m) => {
        m.noise(0.0, 145, 2.4, 0.73, 0.63, 0.39);
        m.noise(0.025, 380, 1.44, 0.6, 0.24, 0.41);
        m.ring(0.018, 108, 0.233, 0.54, 0.8, 0.17);
        m.ring(0.032, 685, 0.145, 0.105, 1, 0.1);
        m.grit(0.122, 0.426, 15, 2950, 0.079, 0.035);
      }, k * speed * 0.101, -0.105, 0.12, 0.71 + speed * 0.34, 0, 4);
    }
    for (let i = 1; i < SADDLES.length - 1; i++) {
      const at = SADDLES[i];
      if ((was < at) === (w.s < at)) continue;
      for (const dz of [0, 0.37, 1.11, 1.48]) {
        const t = dz / Math.max(1, w.v);
        play(a, 'saddle', 0.412, (m) => {
          m.ring(0, 94, 0.072, 0.76, 51);
          m.ring(0.011, 363, 0.047, 0.26);
          m.ring(0.021, 1129, 0.062, 0.23);
          m.noise(0, 312, 1.34, 0.084, 0.51);
          m.noise(0.002, 1883, 1.24, 0.034, 0.56);
        }, k * 0.121, -0.21, 0.34, 0.78 + 0.18 * speed, t);
      }
    }
  }

  show(on: boolean) {
    this.root.visible = this.lights.mesh.visible = on;
    if (!on) {
      Object.assign(this.winding, new Winding(this.home));
      this.call = null;
      this.sailing = false;
      this.brake = this.drum = this.wait = this.chime = 0;
      this.place();
    }
  }

  dispose() {
    this.paint.dispose();
  }
}
