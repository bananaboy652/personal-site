// At the back of the keeper's hall, two short goods lifts. Doors at
// both ends. The car is the same size in all three worlds, even if the
// tower is not. The landscape changes over while both shutters are down.
import { Group, Mesh, type Object3D, type Texture } from 'three';
import { type V3 } from './builder';
import { Deck, DeckShape } from './deck';
import type { Engine, Landing } from './engine';
import { clamp, rad, smooth } from './math';
import { furnishings, motor, rollers } from './shaft';

export type LandingName = 'moor' | 'icefield';
export interface Transfer { across: number; along: number; yaw: number; pitch: number }
export interface Bay {
  via: LandingName;
  to: 'overlook' | 'relay' | 'switchback';
  // The centre of the threshold. Local +z looks out into the open.
  at: V3;
  angle: number;
  arrive?(): void;
}

const HEIGHT = 2.448;
const DEPTH = 3.04;
type Phase = 'empty' | 'closing' | 'away' | 'arrived';

export class ServiceLift {
  private root = new Group();
  private gate = new Group();
  private shutters?: Mesh;
  private tell?: Mesh;
  private phase: Phase = 'empty';
  private open = 0;
  private moving = 0;
  private wait = 0;
  private body: Deck;
  private guard: Deck;
  private sin: number;
  private cos: number;

  constructor(private e: Engine, parent: Object3D, private white: Texture, readonly bay: Bay) {
    this.sin = Math.sin(bay.angle);
    this.cos = Math.cos(bay.angle);
    this.root.position.set(...bay.at);
    this.root.rotation.y = bay.angle;
    this.root.visible = false;
    parent.add(this.root);
    this.root.add(this.gate);
    const hull = new DeckShape()
      .floor(-1.64, 1.64, -3.26, 0.46, 0.024)
      .floor(-1.77, 1.77, -3.37, 0.58, 3.423)
      .box(-1.64, 1.64, -3.26, -DEPTH + 0.245, -0.2, 3.4, false);
    for (const side of [-1, 1]) {
      hull.box(1.219 * side, 1.64 * side, -DEPTH, 0.16, -0.21, 3.4, false)
        .box(0.984 * side, 1.224 * side, -0.187, 0.16, -0.1, 3.39, false);
    }
    this.body = new Deck(this.root, hull.build(), 'metal');
    this.guard = new Deck(this.gate, new DeckShape().wall(-1.23, 0, 1.23, 0, 0, HEIGHT).build(), 'metal');
  }

  private build() {
    if (this.shutters) return;
    const { front, tell } = furnishings(this.e, this.root, this.white, this.bay);
    this.gate.add(front);
    this.shutters = front;
    this.tell = tell;
  }

  /** Return the pose in the space of the car, looking into the hill.
   * Keep the centreline fixed when the other end becomes the front. */
  passage(): Transfer | undefined {
    if (this.phase !== 'away') return;
    const p = this.e.player, [x, , z] = this.bay.at;
    return {
      across: (p.x - x) * this.cos - (p.z - z) * this.sin,
      along: (p.x - x) * this.sin + (p.z - z) * this.cos,
      yaw: rad(p.yaw) + this.bay.angle, pitch: p.pitch,
    };
  }

  landing(from?: Transfer): Landing {
    const [x, y, z] = this.bay.at;
    const w = clamp(-(from?.across ?? 0), -0.89, 0.89);
    const u = clamp(-DEPTH - (from?.along ?? -1.55), -2.69, -0.385);
    const yaw = (Math.PI + (from?.yaw ?? 0) - this.bay.angle) / rad(1);
    return { pos: [x + this.cos * w + this.sin * u, y + 0.032, z + this.cos * u - this.sin * w],
      yaw: yaw - 360 * Math.round(yaw / 360), pitch: from?.pitch ?? 0 };
  }

  receive() {
    this.build();
    this.root.visible = true;
    this.phase = 'arrived';
    this.wait = 0.461;
    this.bay.arrive?.();
    motor(this.e.audio, true);
  }

  reset() {
    this.phase = 'empty';
    this.open = this.moving = this.wait = 0;
    this.root.visible = false;
    this.pose();
  }

  private pose() {
    const t = smooth(0, 1, this.open);
    this.gate.position.y = t * HEIGHT;
    this.gate.visible = t < 1;
    if (!this.shutters || !this.tell) return;
    // The uppermost slat runs into the roller box out of sight.
    const rows = Math.ceil(18 * (1 - t));
    const geometry = this.shutters.geometry;
    geometry.setDrawRange(0, rows * geometry.attributes.position.count / 18);
    this.tell.visible = this.phase === 'closing' || this.phase === 'away' || this.wait > 0;
  }

  get boarding() {
    return this.phase === 'closing' || this.phase === 'away' || (this.phase === 'empty' && this.open > 0);
  }

  tick(dt: number, decks: Deck[]) {
    const e = this.e, p = e.player;
    const [x, y, z] = this.bay.at;
    const dx = p.x - x, dz = p.z - z, dy = p.y - y;
    const dist = dx * dx + dz * dz + dy * dy;
    if (dist > 410 * 410) {
      if (this.root.visible) this.reset();
      return;
    }
    this.build();
    this.root.visible = true;
    this.body.refresh();
    decks.push(this.body);
    const w = Math.abs(dx * this.cos - dz * this.sin), u = dx * this.sin + dz * this.cos;
    const onFoot = !e.explore.vehicle && !p.flying && dy > -0.72 && dy < 2.472;
    const inside = onFoot && w < 1.21 && u < -0.844 && u > -DEPTH;
    const close = onFoot && w < 2.55 && u > -DEPTH && u < 4.64;
    let want = close;
    // Walk back out before the shutter closes, and the car stays put.
    if (this.phase === 'closing' && !inside) {
      this.phase = 'empty';
      this.wait = 0;
    }
    if (this.phase === 'empty') {
      this.wait = inside && this.open === 1 && dy < 0.262 ? this.wait + dt : 0;
      if (this.wait > 0.645) this.phase = 'closing';
    } else if (this.phase === 'arrived') {
      this.wait = Math.max(0, this.wait - dt);
      want = this.wait === 0;
      if (this.open === 1 && (u > 0.45 || !close)) {
        this.phase = 'empty';
        this.wait = 0;
      }
    } else want = false;
    if (this.phase === 'closing' && !this.open && dt > 0 && e.onTravel) {
      this.phase = 'away';
      motor(e.audio, false);
      e.onTravel(this.bay.to, this.bay.via);
    }
    const goal = Number(want);
    if (dt > 0 && this.open !== goal) {
      const dir = want ? 1 : -1;
      const before = this.open;
      this.open = clamp(before + dir * dt / 1.052);
      if (this.moving !== dir) rollers(e.audio, want);
      this.moving = this.open === goal ? 0 : dir;
    }
    this.pose();
    if (this.gate.visible) {
      this.guard.refresh();
      decks.push(this.guard);
    }
  }
}

// First flat of the octagonal wall to the left of south. Measure to
// its face at the local ground height, including the taper of the shaft.
// The tower in the snow stands a long way down in its own hill.
export function outerBay(via: LandingName, [x, z]: [number, number], k: number, base: number, y: number): Bay {
  const a = -Math.PI / 8, radius = Math.cos(a) * (22 * k - (y - base) * 13.5 / 420);
  const d = radius + 3.01;
  return { via, to: 'overlook', at: [x + Math.sin(a) * d, y, z + Math.cos(a) * d], angle: a };
}
