// Somewhere to stand on something that moves: a boat's boards, an aeroplane's
// floats and wings. A level's Solid is worked out once, from triangles that
// stay where they are, so it cannot hold these. A Deck is a small Solid kept in
// the moving thing's own space: every question about it is taken into that
// space, asked there, and the answer brought back out, so it is right wherever
// the thing has got to and however it is lying. A Ground is a level's Solid and
// its decks asked as one, which is what a walker's feet ask. And whoever is
// stood on a deck is carried along by it (see Engine.afoot).
import { type BufferGeometry, Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import { type Footing, Solid } from './solid';
import type { Surface } from './surface';

export class Deck implements Footing {
  /** Its shape, in the thing's own space. (A post on it can be added with `solid.circle`.) */
  readonly solid = new Solid();
  private inv = new Matrix4();
  private p = new Vector3();
  /** where whoever it is carrying stands, in its own space and in the world, and which way it pointed when that was noted */
  private rider = new Vector3();
  private left = new Vector3();
  private turned = 0;
  /** how far from its origin any of it reaches, metres */
  private reach: number;

  /** `object` is the thing that moves; `shape` is what of it can be stood on and what gets in the way,
   *  as triangles in that object's own space (near-level ones are floor, steep ones walls: see solid.ts).
   *  `surface` is what feet sound like on it. */
  constructor(readonly object: Object3D, shape: BufferGeometry, readonly surface: Surface = 'wood') {
    this.solid.add(new Mesh(shape));
    shape.computeBoundingSphere();
    const ball = shape.boundingSphere;
    this.reach = (ball ? ball.center.length() + ball.radius : 10) + 1;
    this.refresh();
  }

  /** Look where it is now. Once a frame, after it has moved and before anything is asked of it. */
  refresh() {
    this.object.updateWorldMatrix(true, false);
    this.inv.copy(this.object.matrixWorld).invert();
  }

  private near(x: number, z: number) {
    const e = this.object.matrixWorld.elements;
    return Math.abs(x - e[12]) < this.reach && Math.abs(z - e[14]) < this.reach;
  }

  /** The highest of its floors at (x, z) that is not above maxY, in the world. -Infinity where it has none. */
  floor(x: number, z: number, maxY = Infinity): number {
    if (!this.near(x, z)) return -Infinity;
    const m = this.object.matrixWorld;
    const p = this.p.set(x, Number.isFinite(maxY) ? maxY : m.elements[13] + this.reach, z).applyMatrix4(this.inv);
    const f = this.solid.floor(p.x, p.z, p.y);
    return f > -1e8 ? p.setY(f).applyMatrix4(m).y : -Infinity;
  }

  /** Push a body out of its walls, as Solid.push does. */
  push(at: { x: number; z: number }, y: number, r: number, heights?: number[]): boolean {
    if (!this.near(at.x, at.z)) return false;
    const p = this.p.set(at.x, y, at.z).applyMatrix4(this.inv);
    const feet = p.y;
    if (!this.solid.push(p, feet, r, heights)) return false;
    p.setY(feet).applyMatrix4(this.object.matrixWorld);
    at.x = p.x;
    at.z = p.z;
    return true;
  }

  /** Somebody is stood on it, or in the air just over it: note where, in its own space. */
  hold(who: { x: number; y: number; z: number }) {
    this.left.set(who.x, who.y, who.z);
    this.rider.copy(this.left).applyMatrix4(this.inv);
    this.turned = this.heading();
  }

  /** It has moved since: put them where that leaves them, turned as far as it has turned. False, and
   *  nothing done, if they are no longer where they were left: something else has put them somewhere
   *  (a gate, a rope, a way back from a fall), and that is where they are. */
  carry(who: { x: number; y: number; z: number; yaw: number }): boolean {
    if (Math.abs(who.x - this.left.x) + Math.abs(who.y - this.left.y) + Math.abs(who.z - this.left.z) > 0.01) return false;
    const p = this.p.copy(this.rider).applyMatrix4(this.object.matrixWorld);
    who.x = p.x;
    who.y = p.y;
    who.z = p.z;
    const now = this.heading();
    // (a walker's yaw is in degrees and positive to the right, the other way round from a turn about Y)
    who.yaw -= (Math.atan2(Math.sin(now - this.turned), Math.cos(now - this.turned)) * 180) / Math.PI;
    this.turned = now;
    return true;
  }

  /** which way it points, as a turn about Y, radians */
  private heading() {
    const e = this.object.matrixWorld.elements;
    return Math.atan2(e[8], e[10]);
  }
}

/** The floor and the walls somebody on foot asks about: a level's own, and whatever decks are about. */
export class Ground implements Footing {
  solid: Solid | null = null;
  readonly decks: Deck[] = [];
  /** the deck that the floor last asked about belongs to, if it was a deck's */
  on: Deck | null = null;

  floor(x: number, z: number, maxY = Infinity): number {
    let best = this.solid ? this.solid.floor(x, z, maxY) : -Infinity;
    this.on = null;
    for (const d of this.decks) {
      const f = d.floor(x, z, maxY);
      if (f > best) {
        best = f;
        this.on = d;
      }
    }
    return best;
  }

  push(p: { x: number; z: number }, y: number, r: number, heights?: number[]): boolean {
    let hit = this.solid ? this.solid.push(p, y, r, heights) : false;
    for (const d of this.decks) if (d.push(p, y, r, heights)) hit = true;
    return hit;
  }
}
