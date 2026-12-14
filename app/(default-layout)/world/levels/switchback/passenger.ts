// The passenger in the back of the little white truck has asked for
// some warning before the wheels leave the ground.
import type { Engine } from '../../engine/engine';
import { play } from '../../engine/foley';
import { clamp, rad } from '../../engine/math';
import type { Vehicle } from '../../engine/vehicle';

export class Passenger {
  private warning = 0;
  private air = 0;
  private quiet = 0;
  private warned = false;
  private rolled = false;
  private spring = 0;
  private horns: number[] = [];
  private answer: number[] = [];
  private clock = 0;

  honk() {
    this.warning = 3.6;
    const last = this.horns[this.horns.length - 1] ?? -10;
    if (this.clock - last < 0.18) return;
    if (this.clock - last > 1.36) this.horns.length = 0;
    this.horns.push(this.clock);
    if (this.horns.length > 7) this.horns.shift();
    this.answer.length = 0;
  }

  update(dt: number, e: Engine, v: Vehicle) {
    const will = e.people.will;
    if (!will || dt <= 0) return;
    const fig = will.figure;
    if (fig.object.parent !== v.o.object) return;
    this.clock += dt;
    this.warning -= dt;
    this.quiet -= dt;
    const seat = fig.passenger;
    const ease = 1 - Math.exp(-dt * 8);
    const warn = v.occupied && this.warning > 0;
    const free = !e.talk.open && !e.carried;
    const rise = v.airborne && !v.over;
    if (rise) {
      if (this.air === 0) this.warned = warn;
      if (v.occupied && this.air < 0.24 && this.air + dt >= 0.24 && free) {
        fig.express(this.warned ? 'happy' : 'surprised', 1);
      }
      this.air += dt;
    } else {
      // Ignore the little skips on ruts and expansion joints.
      if (this.air > 0.42 && !v.over && this.quiet <= 0 && v.occupied && free) {
        will.remark(this.warned ? 'warned' : 'air');
        this.quiet = 41;
        this.warning = 0;
      }
      this.air = 0;
    }

    if (v.over && !this.rolled && v.occupied && free) {
      fig.express('surprised', 1.7);
      if (this.quiet <= 0) {
        will.remark('rolled');
        this.quiet = 48;
      }
    }
    this.rolled = v.over;

    // He tucks the screen in, sways on the bends and comes off the
    // quilt a little at the top of an arc. A landing rings the springs.
    if (v.landed > 1) this.spring -= Math.min(1.6, v.landed * 0.115);
    const target = !rise ? 0 : Math.min(1, this.air * 3.6) * (this.warned ? 0.046 : 0.123);
    const n = Math.ceil(dt * 90);
    for (let i = 0; i < n; i++) {
      this.spring += ((target - seat.lift) * 139 - 12 * this.spring) * dt / n;
      seat.lift = clamp(seat.lift + this.spring * dt / n, -0.027, 0.149);
    }
    seat.hold += (Number(warn || v.over || this.air > 0.27) - seat.hold) * ease;
    const side = v.vx * Math.cos(rad(v.heading)) + v.vz * Math.sin(rad(v.heading));
    seat.sway += (clamp(v.steer * Math.min(1, Math.abs(v.speed) / 12) * 0.139 - side * 0.022, -0.2, 0.2) - seat.sway) * ease;

    // Sound the horn in a rhythm and he'll pick it out, one note
    // for each press, on his little machine. This works from the page.
    const notes = this.horns;
    if (notes.length && this.clock - notes[notes.length - 1] >= 0.973) {
      if (free && (notes.length > 1 || warn)) {
        if (notes.length === 1) fig.emote('nod');
        const start = notes[0];
        for (const beat of notes) this.answer.push(beat - start + this.clock);
      }
      notes.length = 0;
    }
    while (this.answer.length && this.clock >= this.answer[0]) {
      this.answer.shift();
      if (!free) continue;
      const near = 1 - clamp((e.camera.position.distanceTo(will.face) - 9) / 24);
      if (!near) continue;
      if (!this.answer.length) fig.express('happy', 1.12);
      const note = [1, 0.75, 1.125, 0.84, 1, 0.667, 1.5][this.answer.length];
      play(e.audio, 'cartridge', 0.251, (f) => {
        f.noise(0, 715, 1, 0.057, 0.061);
        f.ring(0.003, 231, 0.038, 0.163, 0.063);
        for (const j of [1, 3, 5]) {
          f.ring(0.016, 617 * j, 0.024, 0.194 / j);
          f.ring(0.069, 823 * j, 0.051, 0.19 / j);
        }
      }, 0.117 * near, 0.21, 0.186, note, 0, 1);
    }
  }
}
