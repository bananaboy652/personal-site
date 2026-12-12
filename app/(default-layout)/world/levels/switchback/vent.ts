// The summit's exhaust plant. The chimney serving this end of the tunnel
// blew its lid years ago. Warm air comes up through the grate in the verge.
import { Group, Mesh } from 'three';
import { pointLight } from '../../engine/atmos';
import { Builder, type V3 } from '../../engine/builder';
import { type RGB, TAU, clamp, rng } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import type { Ctx } from './afield';
import { bar } from './fieldkit';
import { Batch, type Mats } from './make';
import { N, at, nOf, shelfY, tOf } from './terrain';

const STEEL: RGB = [0.32, 0.42, 0.56];
const IRON: RGB = [0.13, 0.2, 0.27];
const OCHRE: RGB = [1.22, 0.71, 0.16];
const RED: RGB = [1, 0.26, 0.12];
const SNOW: RGB = [0.96, 1.04, 1.19];
const CYAN: RGB = [0.4, 1.36, 1.54];
const HEAT: RGB = [1.88, 1.07, 0.48];
const POLES = [46, 69, 90, 114, 136, 151];
const T = 96;
const VENT = 0.92;
const [X, Z] = at(T, VENT);
const Y = shelfY(T) + 0.13;
const YAW = Math.atan2(-N[0], -N[1]);

const pos = (t: number, n: number, up: number): V3 => {
  const [x, z] = at(t, n);
  return [x, shelfY(t) + up, z];
};
const put = (b: Builder, t: number, n: number, up: number) => b.reset().translate(...pos(t, n, up)).rotateY(YAW);

export class Vent {
  private root = new Group();
  private lamps: { id: number; color: RGB }[] = [];
  private fan: Mesh;
  private cool = 0;
  private steam = 0;
  private rand = rng(2918);

  constructor(private c: Ctx, mats: Mats) {
    c.root.add(this.root);
    const k = new Batch(mats);
    const m = k.on('panel'), w = k.on('wood'), s = k.on('snow'), l = k.on('glow');
    const lamp = (p: V3, size: number, color = HEAT, range = 0) => {
      this.lamps.push({ id: c.glows.add(...p, size, [0, 0, 0]), color });
      if (range) k.lights.push({ pos: p, color, range });
    };

    // The three wires from the lay-by. Snow arrows hang over the edge of
    // the carriageway; each has a lamp low enough to show in a blizzard.
    for (let i = 0; i < POLES.length; i++) {
      const t = POLES[i];
      if (i) {
        for (const b of [w, k.col]) put(b, t, 2.6, -1.5).prism(0.16, 0.105, 9.74, 6, { color: [0.52, 0.45, 0.41], vRepeat: 6 });
        for (const z of [-0.04, 0.46]) put(m, t, 2.6, z).prism(0.18, 0.18, 0.26, 7, { color: RED });
        for (const off of [-0.7, 0, 0.7]) {
          const p = POLES[i - 1];
          const pt = (u: number) => pos(p + (t - p) * u, 2.6 + off, 7.93 - 3.5 * u * (1 - u));
          for (let j = 0; j < 5; j++) bar(m, pt(j / 5), pt((j + 1) / 5), 0.033, IRON);
        }
      }
      put(m, t, 2.6, 7.58).box(0.12, 0.12, 2, STEEL);
      for (const off of [-0.7, 0, 0.7]) put(m, t, 2.6 + off, 7.7).prism(0.075, 0.06, 0.24, 6, { color: SNOW });
      put(m, t, 0.41, 5.93).box(0.13, 0.14, 4.64, STEEL);
      bar(m, pos(t, 2.6, 4.62), pos(t, 0.91, 5.96), 0.12, STEEL);
      for (let j = 0; j < 5; j++) put(m, t, -1.16, 4.14 + 0.36 * j).box(0.15, 0.36, 0.21, j % 2 ? SNOW : RED);
      for (const side of [-1, 1]) put(m, t, -1.16, 3.99).rotateX(0.65 * side).box(0.16, 0.7, 0.16, RED);
      put(m, t, -1.15, 6.08).box(0.51, 0.13, 1.23, IRON);
      put(l, t, -1.15, 5.93).box(0.41, 0.15, 1.04, i === 2 ? CYAN : HEAT);
      lamp(pos(t, -1.15, 5.82), 0.9, i === 2 ? CYAN : HEAT, 12);
    }

    // Tiebacks in the cutting and the concrete throat of the old blower.
    for (const center of [131, 96, 64]) {
      const half = center === T ? 12 : 8.5;
      for (const b of [k.on('conc'), k.col]) put(b, center, -8.48, -1.28).rotateZ(-0.028).box(half * 2, 5.68, 2.39, STEEL, SNOW, 0.26);
      put(s, center, -8.41, 4.36).rotateZ(-0.028).box(half * 2, 0.36, 2.49, SNOW);
      for (let d = -half + 0.41; d < half; d += 3.45) {
        put(m, center + d, -7.26, -0.52).box(0.24, 4.95, 0.21, IRON);
        for (const up of [0.5, 2.43, 3.7]) put(m, center + d, -7.13, up).box(0.54, 0.35, 0.19, STEEL);
      }
    }
    for (const b of [m, k.col]) put(b, T, -6.93, -0.29).box(7, 5.41, 1.42, IRON, STEEL);
    put(s, T, -6.92, 5.12).box(7.31, 0.31, 1.93, SNOW);
    put(m, T, -6.19, 0.5).box(6.28, 3.91, 0.13, IRON);
    for (const d of [-1.49, 1.49]) {
      put(l, T + d, -6.09, 2.58).rotateX(-Math.PI / 2).prism(1.28, 1.28, 0.06, 10, { color: [0.21, 0.64, 0.74], capBottom: true });
      for (let j = 0; j < 10; j++) put(m, T + d, -6.03, 2.58).rotateZ(j * TAU / 10).translate(1.32, -0.46, 0).box(0.19, 0.92, 0.15, OCHRE);
      for (let j = -3; j <= 3; j++) put(m, T + d, -5.97, 2.57 + j * 0.36).box(2.7, 0.16, 0.13, STEEL);
    }
    put(l, T, -6.1, 4.78).box(5.81, 0.15, 0.11, HEAT);
    lamp(pos(T, -5.89, 4.61), 1.24, HEAT, 10);
    // A pair of exhaust cowls emerging over the cutting; grab the
    // connecting walk or climb up from the snow on either side.
    for (const sign of [-1, 1]) {
      const t = T + sign * 2;
      for (const b of [m, k.col]) put(b, t, -8.24, 4.52).prism(0.72, 0.63, 5.74, 9, { color: IRON, colorTop: STEEL, capTop: true });
      for (const h of [6.36, 8.2, 9.9]) put(m, t, -8.24, h).prism(0.76, 0.76, 0.18, 9, { color: RED });
      put(m, t, -8.24, 10.26).prism(1.17, 0.54, 0.42, 9, { color: STEEL, capBottom: true });
      put(s, t, -8.24, 10.67).prism(0.7, 0.31, 0.16, 9, { color: SNOW, capTop: true });
      put(l, t, -8.24, 10.85).box(0.21, 0.24, 0.21, RED);
      lamp(pos(t, -8.24, 10.95), 0.65, RED);
    }
    for (const b of [m, k.col]) put(b, T, -6.8, 6.64).box(6.75, 0.25, 2.56, STEEL);
    for (const d of [-3, -1, 1, 3]) put(m, T + d, -5.63, 6.89).box(0.09, 1.15, 0.1, OCHRE);
    for (const up of [7.36, 7.98]) put(m, T, -5.63, up).box(6.3, 0.09, 0.1, OCHRE);

    // A chipped yellow rim round a recessed rotor. There is a steel grille over it.
    put(m, T, VENT, -0.68).prism(2.12, 2.12, 0.78, 14, { color: IRON, capTop: true });
    put(k.col, T, VENT, -0.68).prism(2.12, 2.12, 0.94, 14, { capTop: true });
    const fan = new Builder();
    for (let j = 0; j < 14; j++) put(m, T, VENT, 0.09).rotateY(j * TAU / 14).translate(2, 0, 0).box(0.23, 0.14, 0.98, j === 4 || j === 10 ? STEEL : OCHRE);
    for (let j = 0; j < 5; j++) fan.reset().rotateY(j * TAU / 5).translate(0.93, 0, 0).rotateY(0.28).box(1.46, 0.04, 0.4, [0.26, 0.77, 1.09]);
    put(m, T, VENT, 0.12).prism(0.42, 0.33, 0.13, 8, { color: IRON, colorTop: OCHRE, capTop: true });
    for (let j = -4; j <= 4; j++) put(m, T + j * 0.39, VENT, 0.22).box(0.061, 0.055, 2 * Math.sqrt(3.9 - (j * 0.39) ** 2), STEEL);
    this.fan = new Mesh(fan.build(), mats.glow);
    this.fan.position.set(X, Y, Z);
    lamp([X, Y + 0.52, Z], 1.04, [0.21, 0.72, 0.82], 7);
    this.root.add(this.fan);
    k.finish(this.root, c.ground);
  }

  tick(dt: number, pl: Player, vehicle: Vehicle | null) {
    this.cool -= dt;
    if (this.cool > 0) return;
    const p = vehicle ?? pl;
    if (Math.hypot(p.x - X, p.z - Z) > 1.84 || p.y < Y - 0.62 || p.y > Y + 1.41 || (!vehicle && pl.flying)) return;
    const side = clamp(tOf(p.x, p.z) - T, -1, 1);
    if (vehicle) vehicle.bounce(20, side * 1.9);
    else {
      pl.onGround = false;
      pl.vy = 24;
      pl.vx += N[0] * 5;
      pl.vz += N[1] * 5;
    }
    this.cool = 1.22;
    const a = this.c.engine.audio;
    a.noise({ type: 'lowpass', f: [1310, 134], dur: 0.28, gain: 0.18 });
    a.tone({ type: 'triangle', f: [104, 408], dur: 0.19, gain: 0.1, send: 0.45 });
    a.noise({ type: 'highpass', f: [640, 2710], dur: 0.51, gain: 0.065, send: 0.48 });
    for (let i = 0; i < 12; i++) this.puff(7.2);
  }

  private puff(speed: number) {
    const r = this.rand;
    this.c.puffs.spawn({ x: X + r() * 2.4 - 1.2, y: Y + 0.12, z: Z + r() * 2.4 - 1.2, vx: r() * 1.22, vy: speed * (0.83 + r()), vz: r() - 0.5, size: 0.54, grow: 2.7, life: 1.33, color: [0.65, 0.78, 0.98], alpha: 0.33, drag: 0.81, wander: 0.47 });
  }

  update(shown: boolean, dt: number) {
    const cam = this.c.engine.camera.position;
    const near = shown && Math.hypot(cam.x - X, cam.z - Z) < 196;
    if (!near && !this.root.visible) return;
    this.root.visible = near;
    const on = near ? 1 : 0;
    for (const l of this.lamps) this.c.glows.setColor(l.id, l.color[0] * on, l.color[1] * on, l.color[2] * on);
    if (!near) return;
    const t = tOf(cam.x, cam.z), n = nOf(cam.x, cam.z);
    if (t < 35 || t > 162 || Math.abs(n) > 28) return;
    const power = clamp((this.cool - 0.68) * 2);
    this.fan.rotation.y += dt * (2.1 + power * 6);
    if ((this.steam -= dt) < 0) {
      this.steam = 0.14;
      this.puff(3.2);
    }
    const t0 = POLES.reduce((closest, q) => Math.abs(q - t) < Math.abs(closest - t) ? q : closest);
    const u = this.c.engine.shared;
    pointLight(u, 0, ...pos(t0, -1.15, 5.74), 17, ...(t0 === 90 ? CYAN : HEAT));
    pointLight(u, 1, X, Y + 1.23, Z, 8.9, 0.2, 0.91 + power, 1.39 + power);
  }
}
