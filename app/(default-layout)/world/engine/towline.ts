// A reel, not a zip wire. The line can pull but never push; the rest of a
// swing belongs to the walker, including the instant they let go.
import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, Ray, Vector3 } from 'three';
import type { Deck, Ground } from './deck';
import { Spool } from './spool';
import type { Engine } from './engine';
import { clamp, rad } from './math';

const REACH = 76;
const LINKS = 28;

export class Towline {
  private spool?: Spool;
  private readonly ray = new Ray();
  private readonly end = new Vector3();
  private readonly knot = new Vector3();
  private readonly dir = new Vector3();
  private readonly start = new Vector3();
  private readonly points = new Float32BufferAttribute(new Float32Array((LINKS + 1) * 3), 3);
  private readonly cord = new Line(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true }));
  private deck: Deck | null = null;
  private length = 0;
  private age = 0;
  private flight = 0;
  private hit = false;
  private held = false;
  pulling = false;
  private recharged = true;
  private cool = 0;
  private tug = 0;
  kick = 0;
  bank = 0;

  constructor(private e: Engine) {
    const colours = [];
    for (let i = 0; i <= LINKS; i++) {
      if (i >= LINKS - 2) colours.push(0.6, 1, 1);
      else if (i % 4 === 0) colours.push(0.36, 0.21, 0.16);
      else colours.push(1, 0.75, 0.37);
    }
    this.cord.geometry.setAttribute('position', this.points);
    this.cord.geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    this.cord.frustumCulled = this.cord.visible = false;
    e.scene.add(this.cord);
  }

  get latched() {
    return this.cord.visible && this.hit && this.age >= this.flight;
  }

  get anchor() {
    return this.latched ? this.end : null;
  }

  clear() {
    this.spool?.clear();
    this.pulling = this.held = this.cord.visible = this.hit = false;
    this.deck = null;
    this.kick = this.bank = this.cool = this.tug = 0;
    this.recharged = true;
    this.e.controls.reel = this.e.controls.dash = false;
  }

  private cast(ground: Ground) {
    const e = this.e;
    const ray = this.ray;
    this.tug = 0;
    this.spool ??= new Spool(e);
    ray.origin.copy(e.camera.position);
    e.camera.getWorldDirection(ray.direction);
    let d = ground.solid?.cast(ray, REACH) ?? REACH;
    this.deck = null;
    for (const deck of ground.decks) {
      const t = deck.cast(ray, d);
      if (t < d) {
        d = t;
        this.deck = deck;
      }
    }
    this.pulling = e.ball.grab(ray, d);
    if (this.pulling) {
      this.end.copy(e.ball.position!);
      this.cord.visible = this.hit = true;
      this.age = this.flight = 0;
      this.length = this.end.distanceTo(ray.origin);
      this.deck = null;
      return;
    }
    const will = e.people.will;
    if (will && ray.distanceSqToPoint(will.face) < 0.26 && ray.origin.distanceTo(will.face) < Math.min(20, d + 0.5)) {
      will.tug();
      return;
    }
    this.hit = d < REACH && d > 1.4;
    this.length = this.hit ? d : Math.min(d, 14);
    this.flight = 0.035 + this.length / 320;
    this.age = 0;
    ray.at(this.length, this.end);
    if (this.deck) this.deck.object.worldToLocal(this.knot.copy(this.end));
    this.cord.visible = true;
    e.audio.motion('cast');
  }

  private dash() {
    const { player: p, controls: c, audio } = this.e;
    const yaw = rad(p.yaw) + Math.atan2(c.r, c.f);
    const x = Math.sin(yaw), z = -Math.cos(yaw);
    // Keep speed through a well-timed turn. Sideways input also pumps a swing.
    const speed = Math.hypot(p.vx, p.vz);
    const gain = Math.max(22, speed + 4) - (p.vx * x + p.vz * z);
    p.vx += x * gain;
    p.vz += z * gain;
    const k = Math.min(1, Math.max(22, speed + 8) / Math.hypot(p.vx, p.vz));
    p.vx *= k;
    p.vz *= k;
    p.vy = Math.max(p.vy, p.onGround ? 4.8 : 1.8);
    p.onGround = p.swimming = false;
    this.recharged = false;
    this.cool = 0.38;
    this.kick = 6;
    this.bank = c.r * 3.4;
    audio.motion('dash');
  }

  update(dt: number, ground: Ground) {
    const { player: p, controls: c, audio } = this.e;
    this.kick *= Math.exp(-dt * 8);
    this.bank *= Math.exp(-dt * 9);
    this.cool -= dt;
    if (p.onGround || p.swimming) this.recharged = true;
    if (c.dash && this.cool <= 0 && this.recharged) this.dash();
    c.dash = false;
    if (c.reel && !this.held) this.cast(ground);
    this.held = !!c.reel;
    if (!this.cord.visible) return;
    if (this.pulling && this.held && this.e.ball.position && this.e.ball.position.distanceTo(this.e.camera.position) > 1.2) {
      this.end.copy(this.e.ball.position);
      return;
    }
    if (!this.held || this.pulling || (this.deck && !this.deck.shown)) {
      if (this.pulling) this.e.ball.drop();
      this.pulling = false;
      if (this.latched) audio.motion('release', this.tug);
      this.cord.visible = false;
      this.deck = null;
      return;
    }
    if (this.deck) this.end.copy(this.knot).applyMatrix4(this.deck.object.matrixWorld);
    const wasOut = this.latched;
    this.age += dt;
    if (this.age < this.flight) return;
    if (!this.hit) {
      this.cord.visible = false;
      audio.motion('miss');
      return;
    }
    this.start.set(p.x, p.y + p.eye * 0.8, p.z);
    const d = this.start.distanceTo(this.end);
    if (d < 1.52 || d > REACH * 1.55) {
      this.cord.visible = false;
      audio.motion('release', this.tug);
      return;
    }
    const n = this.dir.subVectors(this.end, this.start).divideScalar(d);
    if (!wasOut) {
      this.recharged = true;
      this.kick = 2.6;
      audio.motion('catch', clamp(d / 40));
      if (p.onGround || p.swimming) {
        p.vy = Math.max(6, n.y * 11);
        p.onGround = p.swimming = false;
      }
    }
    // Reel quickly at first. Feathering back pays out line for a long pendulum.
    this.length = clamp(this.length - dt * (c.f < -0.2 ? -6 : c.f > 0 ? 23 : 12), 1.6, REACH);
    const inward = p.vx * n.x + p.vy * n.y + p.vz * n.z;
    const stretch = d - this.length;
    const pull = clamp(stretch * 53 - inward * 6 + (c.f < -0.2 ? 0 : 58), 0, 185);
    this.tug = pull / 185;
    const impulse = pull * dt;
    p.vx += n.x * impulse;
    p.vy += n.y * impulse;
    p.vz += n.z * impulse;
    if (p.vy > 0) p.onGround = false;
    const swing = 25 * dt * c.r;
    p.vx += Math.cos(rad(p.yaw)) * swing;
    p.vz += Math.sin(rad(p.yaw)) * swing;
  }

  draw(dt: number) {
    if (!this.spool) return;
    const flight = this.flight === 0 ? 1 : clamp(this.age / this.flight);
    const a = this.spool.update(this.e.camera, dt, this.cord.visible, this.cord.visible ? this.length * flight : 0, this.tug);
    if (!this.cord.visible) return;
    const b = this.dir.lerpVectors(a, this.end, flight);
    const slack = Math.max(0, this.length - a.distanceTo(b)) * flight;
    for (let i = 0; i <= LINKS; i++) {
      const t = i / LINKS;
      const bow = (1 - t) * t;
      const wave = Math.sin(22 * t - this.age * 28) * Math.exp(-this.age * 13);
      this.points.setXYZ(i, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + bow * (wave - 0.1 - Math.min(slack, 7)), a.z + (b.z - a.z) * t);
    }
    this.points.needsUpdate = true;
  }

  dispose() {
    this.spool?.dispose();
    this.cord.removeFromParent();
    this.cord.geometry.dispose();
    this.cord.material.dispose();
  }
}
