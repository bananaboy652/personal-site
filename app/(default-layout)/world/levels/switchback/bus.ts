// Nothing running a timetable out of sight. Sit at a shelter long
// enough to hear the bus coming and there really is one on the road.
// You can ride in it, ride on it or leave it to go past on its own.
import { type Group, Vector3 } from 'three';
import { spotLight } from '../../engine/atmos';
import type { Engine, Interactable } from '../../engine/engine';
import { clamp, smooth } from '../../engine/math';
import type { Roofs } from '../../engine/roofs';
import type { Afield } from './afield';
import { Coach } from './coach';
import { Diesel } from './airBrake';
import type { Ground } from './road';
import { type Run, service } from './service';

type Spot = { local: Vector3; world: Vector3 };
type State = 'off' | 'coming' | 'driving' | 'reverse' | 'boarding';

export class Bus {
  readonly coach: Coach;
  private trips: ReturnType<typeof service>;
  private line: Run;
  private state: State = 'off';
  private stops: Spot[] = [];
  private here = new Vector3();
  private light = new Vector3();
  private aim = new Vector3();
  private near = false;
  private motor: Diesel;
  private opening = false;
  private inside = false;
  private clock = 0;
  private top = false;
  private door = 0;
  private s = 0;
  private wheel = 0;
  private speed = 0;
  private called = false;
  private stop = false;

  constructor(private e: Engine, root: Group, road: Ground, field: Afield, roofs: Roofs, things: Interactable[]) {
    this.trips = service(field, road);
    this.line = this.trips.up;
    this.coach = new Coach(field.rail.mats);
    const { car, deck, door, bell } = this.coach;
    root.add(car);
    this.motor = new Diesel(e, car.position);
    car.visible = false;
    // Keep the bus's roof off the pass while the bus is garaged.
    car.position.y = -4096;
    roofs.add([0, 1.46, -0.02], [2.103, 2.699, 5.836], 0, car);
    e.level?.walk?.decks?.push(deck, door);
    const stow = (local: Vector3) => {
      const world = new Vector3();
      this.stops.push({ local, world });
      return world;
    };
    const seat = (id: string, x: number, z: number, yaw: number, range = 0.37) => {
      const center = stow(new Vector3(x, 1.18, z));
      const aisle = new Vector3(0, 0.584, Math.max(-1.676, z));
      things.push({
        id: 'local-' + id, label: 'Sit', center, radius: range, reach: 2.94,
        walkOnly: true, marker: false, hidden: () => !this.inside || e.down,
        onClick: () => e.sit([center.x, center.y - 0.084, center.z], yaw - car.rotation.y * 180 / Math.PI, -4, { deck, aisle }),
      });
    };
    for (const x of [-0.606, 0, 0.606]) seat('back-' + x, x, -2.419, 180);
    for (const z of [-1.291, -0.426, 0.439]) seat('front-' + z, -0.683, z, 180);
    for (const z of [-1.624, -0.823, 0.037]) seat('side-' + z, 0.711, z, -90, 0.445);
    // The cord and the push-button are wired in parallel.
    const cord = [];
    for (const x of [-0.482, 0.482]) {
      for (let z = -2.057; z < 0.69; z += 0.216) cord.push({ center: stow(new Vector3(x, 1.826, z)), radius: 0.123 });
    }
    things.push({
      id: 'bus-bell', label: 'Bell', center: stow(bell), radius: 0.192, reach: 3.38, more: cord,
      walkOnly: true, marker: false, hidden: () => !this.inside, onClick: () => this.ring(),
    });
  }

  wait(top: boolean) {
    if (!this.e.seated) return;
    if (this.state !== 'off' && this.coach.car.position.distanceTo(this.e.camera.position) < 305) {
      if (this.state === 'boarding') this.clock = Math.max(this.clock, 13);
      return;
    }
    this.reset();
    this.top = top;
    this.state = 'coming';
    this.clock = 4.8;
  }

  reset() {
    this.state = 'off';
    this.opening = false;
    this.motor.dispose();
    this.coach.car.visible = this.inside = this.near = false;
    this.coach.car.position.y = -4096;
    spotLight(this.e.shared, 1, this.light, this.aim, 19, 31, 0, 0, 0);
    this.door = this.clock = this.s = this.speed = 0;
    this.called = this.stop = false;
  }

  dispose() {
    this.motor.dispose();
  }

  private ring() {
    this.motor.ring();
    if (this.state === 'boarding') this.clock = Math.min(this.clock, 1.1);
    else if (this.state === 'driving') this.stop = true;
  }

  private stopAt(end: boolean) {
    this.state = 'boarding';
    this.speed = 0;
    this.clock = end ? 23 : 8;
    this.called = this.stop = false;
    if (this.inside) {
      this.clock = end ? 14 : 10;
      this.called = true;
    }
    if (end) {
      this.line = this.line === this.trips.down ? this.trips.up : this.trips.down;
      this.s = 0;
    }
  }

  update(dt: number) {
    if (this.state === 'off') return;
    const { car } = this.coach;
    const e = this.e;
    if (this.state === 'coming') {
      if (!e.seated) return this.reset();
      this.clock -= dt;
      if (this.clock > 0) return;
      this.line = this.top ? this.trips.up : this.trips.down;
      this.s = this.line.length - (this.top ? 42 : 141);
      this.speed = this.line.speed(this.s);
      this.state = 'driving';
      car.visible = true;
    }
    const p = e.explore.vehicle ?? e.player;
    const here = car.worldToLocal(this.here.set(p.x, p.y, p.z));
    const aboard = Math.abs(here.x) < 1.233 && Math.abs(here.z) < 3.147 && here.y > 0.2 && here.y < 4.86;
    const crossing = here.x > 0.447 && here.x < 1.648 && here.z > 1.48 && here.z < 2.88 && here.y < 2.116;
    this.near = Math.abs(here.x) < 24 && Math.abs(here.z) < 24 && Math.abs(here.y) < 17;
    this.inside = aboard && here.y < 1.97 && !e.explore.vehicle;
    let steering = 0;
    if (this.state === 'boarding') {
      if (aboard && !this.called) {
        this.called = true;
        this.clock = Math.min(this.clock, this.s === 0 ? 5.7 : 6.6);
      }
      this.clock -= dt;
      if (crossing) this.clock = Math.max(this.clock, 1.84);
      if (this.near && e.seated && !aboard) this.clock = Math.max(this.clock, 9);
      this.door = clamp(this.door + (this.clock > 0 ? dt : -dt) * 1.134);
      if (this.door <= 0 && this.clock <= 0) {
        this.state = 'driving';
        this.clock = 0;
      }
    } else if (this.state === 'reverse') {
      this.clock -= dt;
      if (this.clock <= 0) {
        this.line = this.trips.back;
        this.s = 0;
        this.state = 'driving';
      }
    } else {
      const dir = this.line.reverse ? -1 : 1;
      const ahead = here.z * dir;
      const inLane = !aboard && Math.abs(here.y) < 2.64 && Math.abs(here.x) < (e.explore.vehicle ? 1.918 : 1.36) && ahead > 0;
      const clear = inLane ? Math.sqrt(5.8 * Math.max(0, ahead - (e.explore.vehicle ? 5.6 : 4.25))) : 19;
      const want = this.stop ? 0 : Math.min(clear, this.line.speed(this.s));
      this.speed = clamp(want, this.speed - (this.stop || inLane ? 3.79 : 2.96) * dt, this.speed + 1.99 * dt);
      this.s = Math.min(this.line.length, this.s + dt * this.speed);
      this.wheel += this.speed * dir * dt;
      const pose = this.line.at(this.s);
      if (this.speed > 0.52 && dt > 0 && this.near) {
        const turn = pose.yaw - car.rotation.y;
        steering = clamp(Math.atan2(Math.sin(turn) * 3.26 * dir, dt * this.speed), -0.68, 0.68);
      }
      car.position.set(pose.x, pose.y, pose.z);
      car.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
      if (this.s >= this.line.length) {
        if (this.line === this.trips.up) {
          this.speed = 0;
          this.state = 'reverse';
          this.clock = 1.03;
        } else this.stopAt(true);
      } else if (this.stop && this.speed < 0.1) this.stopAt(false);
    }
    const opening = this.state === 'boarding' && this.clock > 0;
    if (opening !== this.opening) this.motor.air(this.opening = opening);
    this.motor.update(dt, this.speed, this.line.reverse || this.state === 'reverse', this.inside);
    this.coach.update(smooth(0, 1, this.door), this.wheel, this.line === this.trips.down, this.line.reverse || this.state === 'reverse', this.stop, steering);
    car.updateWorldMatrix(true, false);
    const nose = this.light.set(0, 0.726, 3.041).applyMatrix4(car.matrixWorld);
    const aim = this.aim.set(0, -0.081, 1).transformDirection(car.matrixWorld);
    spotLight(e.shared, 1, nose, aim, 21, 37, 3.21, 2.68, 1.94);
    if (this.near) for (const spot of this.stops) spot.world.copy(spot.local).applyMatrix4(car.matrixWorld);
  }
}
