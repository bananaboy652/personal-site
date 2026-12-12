// One soft ball. No teams, no points. Will starts a game of catch if
// somebody lingers, and bends the rules a little on the return.
import { CircleGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, type Ray, SphereGeometry, Vector3 } from 'three';
import type { Ground } from './deck';
import type { Engine, Interactable } from './engine';
import { TAU, clamp, hash2, rad } from './math';
import { psxMaterial } from './shaders';
import { makeTexture } from './textures';

const R = 0.24;
const G = 17;
const LOW = [0];

export class Moonball {
  private skin = makeTexture(32, 16, (x, y) => {
    const seam = Math.sin((x + 0.5) * TAU / 16) * 3.8 + 7.5;
    const k = Math.abs(y - seam);
    if (k < 0.62) return [0.35, 0.18, 0.12];
    if (k < 1.5) return [1, 0.98, 0.76];
    if (y > seam) return [1, 0.54, 0.15];
    const crater = Math.hypot(x - 22, y - 4) < 2.3 || Math.hypot(x - 18, y - 2) < 1.5;
    const t = 1 - hash2(x, y, 214) * 0.16 - (crater ? 0.23 : 0);
    return [t, t * 0.9, t * 0.67];
  });
  private ball: Mesh<SphereGeometry, ReturnType<typeof psxMaterial>>;
  private shade = new Mesh(new CircleGeometry(R, 9), new MeshBasicMaterial({ transparent: true, opacity: 0.52, color: 0x090812, depthWrite: false }));
  private v = new Vector3();
  private to = new Vector3();
  private mark = new Vector3();
  private touch: Interactable;
  private linger = 0;
  private tapped = 0;
  private sent = 0;
  private sound = 0;
  private flex = 0;
  private lost = 0;
  private rally = 0;

  constructor(private e: Engine) {
    const skin = new SphereGeometry(R, 12, 8);
    const fill = new Float32Array(skin.attributes.position.count * 3).fill(0.32);
    skin.setAttribute('light', new Float32BufferAttribute(fill, 3));
    this.ball = new Mesh(skin, psxMaterial(e.shared, { map: this.skin, baked: true }));
    this.shade.rotation.x = -Math.PI / 2;
    this.shade.renderOrder = 5;
    e.scene.add(this.ball, this.shade);
    this.touch = {
      id: 'moonball', label: 'Kick', center: this.ball.position, radius: 0.48, reach: 3, walkOnly: true, marker: false, nested: true,
      hidden: () => !this.ball.visible || e.down || e.carried || !!e.explore.vehicle,
      onClick: () => this.kick(true),
    };
    this.reset();
  }

  reset() {
    this.ball.visible = this.shade.visible = false;
    this.linger = this.sent = this.tapped = this.sound = this.flex = this.lost = this.rally = 0;
    this.v.set(0, 0, 0);
  }

  enter() {
    const things = this.e.level?.interactables;
    if (things && !things.includes(this.touch)) things.push(this.touch);
  }

  grab(ray: Ray, distance: number) {
    if (!this.ball.visible || ray.distanceSqToPoint(this.ball.position) > 0.31) return false;
    const d = this.ball.position.distanceTo(ray.origin);
    if (d > Math.min(distance + R, 52)) return false;
    this.tapped = 0.36;
    this.sent = 0.18;
    this.e.audio.motion('catch', 0.54);
    return true;
  }

  drop() {
    if (this.ball.position.distanceTo(this.e.camera.position) < 1.9) {
      this.v.multiplyScalar(0.08);
      this.v.y = 2.2;
      this.tapped = 0.21;
    }
  }

  get position() {
    return this.ball.visible ? this.ball.position : null;
  }

  private kick(deliberate: boolean) {
    const p = this.e.player;
    const b = this.ball.position, v = this.v;
    const speed = Math.hypot(p.vx, p.vz);
    const yaw = rad(p.yaw);
    const f = this.to.set(Math.sin(yaw), 0, -Math.cos(yaw));
    const will = this.e.people.will;
    // A soft tap toward his end is enough for a pass. A running kick is all yours.
    if (deliberate && speed < 3 && will && this.mark.subVectors(will.face, b).dot(f) > 0 && this.mark.length() < 16) {
      const t = 0.34 + this.mark.length() * 0.044;
      v.copy(this.mark).divideScalar(t);
      v.y += G * t / 2;
    } else {
      if (!deliberate && speed < 1 && (v.length() < 3 || this.rally > 2)) return;
      if (!deliberate && speed > 0.1) f.set(p.vx, 0, p.vz).normalize();
      v.copy(f).multiplyScalar((deliberate ? 12 : 5) + speed * 1.15);
      v.y = (deliberate ? 6.7 : 3.4) + speed * 0.36;
    }
    this.sent = 0.11;
    this.tapped = 0.3;
    this.thump(9);
  }

  private send(first: boolean) {
    const e = this.e, p = e.player, will = e.people.will!;
    const b = this.ball.position;
    if (first) {
      this.ball.visible = true;
      b.copy(will.face);
      const toward = this.to.set(p.x - b.x, 0, p.z - b.z).normalize();
      b.addScaledVector(toward, 0.64);
      b.y += 0.31;
      will.figure.emote('wave');
    } else {
      will.figure.emote('laugh');
      will.figure.express('happy', 1.5);
    }
    const dx = p.x - b.x, dz = p.z - b.z;
    const d = Math.hypot(dx, dz);
    const trick = !first && ++this.rally % 3 === 0;
    const t = (first ? 0.56 : trick ? 1.37 : 0.48) + Math.min(0.56, d * 0.045);
    this.v.set(dx / t + p.vx * 0.45, (p.y + 0.35 - b.y) / t + G * t / 2, dz / t + p.vz * 0.45);
    this.sent = t * 0.75;
    this.thump(first ? 4 : 10);
    if (trick) {
      will.figure.express('wink', 1);
      e.audio.chime(19, { gain: 0.073, decay: 1.6 });
    }
  }

  private thump(speed: number) {
    if (speed < 1.7 || this.sound > 0) return;
    const k = clamp(speed / 12);
    this.flex = 0.28 * k;
    const a = this.e.audio;
    const gain = k * clamp(1 - this.e.camera.position.distanceTo(this.ball.position) / 30);
    if (gain > 0.01) {
      a.tone({ f: [248 + 72 * k, 93], dur: 0.096, gain: 0.19 * gain, type: 'triangle', lp: 1300 });
      a.noise({ f: [1650, 420], dur: 0.072, gain: 0.095 * gain, send: 0.2 });
    }
    this.sound = 0.067;
  }

  update(dt: number, ground: Ground, pulling: boolean) {
    const e = this.e, p = e.player, will = e.people.will;
    if (!e.exploring || !will || dt <= 0) return;
    const b = this.ball.position, v = this.v;
    if (!this.ball.visible) {
      const nearby = this.mark.set(p.x, p.y + p.eye, p.z).distanceTo(will.face);
      if (nearby > 7 || nearby < 1.9 || !p.onGround || p.flying || e.talk.open || e.explore.vehicle || e.carried || e.down || e.inScope) {
        this.linger = 0;
        return;
      }
      this.linger += dt;
      if (this.linger < 3.5) return;
      this.send(true);
    }
    const far = b.distanceToSquared(e.camera.position) > 96 ** 2;
    this.lost = far ? this.lost + dt : 0;
    if (this.lost > 3 || b.y < -400 || (e.down && this.rally > 1)) {
      this.reset();
      return;
    }
    this.sent -= dt;
    this.tapped -= dt;
    this.sound -= dt;
    this.flex *= Math.exp(-dt * 13);
    if (pulling) {
      const d = this.to.subVectors(e.camera.position, b);
      d.y -= 0.71;
      v.lerp(d.multiplyScalar(Math.min(9, 38 / Math.max(0.001, d.length()))), 1 - Math.exp(-dt * 10));
      this.sent = 0.17;
    }
    const car = e.explore.vehicle;
    const water = e.level?.walk?.water ?? -Infinity;
    const count = Math.max(1, Math.ceil(v.length() * dt / R));
    let floor = -Infinity;
    for (let i = 0; i < count; i++) {
      const h = dt / count;
      v.y -= G * h;
      b.addScaledVector(v, h);
      const x = b.x, z = b.z;
      if (ground.push(b, b.y, R, LOW)) {
        const n = this.to.set(b.x - x, 0, b.z - z).normalize();
        const into = v.dot(n);
        if (into < 0) {
          this.thump(-into);
          v.addScaledVector(n, -1.79 * into);
        }
      }
      const land = ground.floor(b.x, b.z, b.y + R);
      const wet = land < water;
      floor = Math.max(land, water);
      if (b.y < floor + R) {
        b.y = floor + R;
        if (v.y < 0) {
          this.thump(-v.y);
          v.y = v.y > -1.35 ? 0 : -v.y * (wet ? 0.46 : 0.75);
          const drag = v.y === 0 ? Math.exp(-h * (wet ? 3 : 1.25)) : 0.93;
          v.x *= drag;
          v.z *= drag;
        }
      }
      if (!pulling && this.sent <= 0 && !e.talk.open && !e.down && !e.explore.vehicle && b.distanceToSquared(will.face) < 1.4 && b.distanceToSquared(e.camera.position) < 26 ** 2) this.send(false);
      if (this.tapped > 0 || e.down || e.carried || p.flying) continue;
      if (car) {
        if (Math.hypot(b.x - car.x, b.z - car.z) < car.o.half[1] + R && Math.abs(b.y - car.y) < 1.9 && Math.abs(car.speed) > 1.8) {
          v.set(car.vx * 1.5, 5 + Math.abs(car.speed) * 0.48, car.vz * 1.5);
          this.tapped = 0.31;
          this.thump(12);
        }
      } else if (Math.hypot(b.x - p.x, b.z - p.z) < R + p.radius + 0.05 && b.y > p.y - R && b.y < p.y + p.eye + R) {
        if (p.vy < -3 && p.y > b.y - R) {
          p.vy = Math.max(12, -p.vy * 0.91);
          p.onGround = false;
          e.audio.motion('spring');
        }
        this.kick(false);
      }
    }
    this.ball.rotation.x += v.z * dt / R;
    this.ball.rotation.z -= v.x * dt / R;
    this.ball.scale.set(1 + this.flex * 0.45, 1 - this.flex, 1 + this.flex * 0.45);
    const shade = clamp(1 - (b.y - floor) / 4);
    this.shade.visible = shade > 0 && !e.inScope;
    if (this.shade.visible) {
      this.shade.position.set(b.x, floor + 0.035, b.z);
      this.shade.material.opacity = shade * 0.68;
    }
  }

  dispose() {
    this.skin.dispose();
    for (const mesh of [this.ball, this.shade]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
