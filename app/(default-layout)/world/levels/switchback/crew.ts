// On the platform and just inside the rear door. Same joints and
// gestures as the plough driver, with a winter uniform and cap.
import { type Group, Vector3, Vector4 } from 'three';
import { mul, rgb, up } from '../../cast/body';
import { person } from '../../cast/human';
import type { Engine } from '../../engine/engine';
import { Figure, type Kit, type Look, type V3 } from '../../engine/figure';
import type { RGB } from '../../engine/math';

const gold: RGB = [1, 0.755, 0.332];
const chalk: RGB = [0.94, 0.904, 0.841];
const black: RGB = [0.062, 0.073, 0.088];

function uniform(kit: Kit, wool: RGB, officer: boolean) {
  const dark = mul(wool, 0.66), lit = mul(wool, 1.39);
  const weave = kit.atlas.uv('knit');
  const cap = kit.on('head', 'head').scale(1.1);
  cap.loft([
    up(0.183, 0.135, 0.147, black), up(0.203, 0.138, 0.154, dark),
    up(0.234, 0.142, 0.158, wool), up(0.26, 0.154, 0.181, lit, 0, -0.017),
    up(0.276, 0.154, 0.185, wool, 0, -0.016), up(0.284, 0.132, 0.152, dark),
  ], { sides: 12, uv: weave, start: 'flat', end: 'flat', warp: (_, _k, _a, p) => [p[0], p[1] - 0.085 * p[2], p[2]] });
  cap.loft([up(0.222, 0.145, 0.163, gold), up(0.23, 0.145, 0.163, gold)], { sides: 12 });
  const peak = kit.on('head', 'head').scale(1.1).translate(0, 0.206, -0.107).rotateX(-0.19);
  peak.loft([up(-0.004, 0.127, 0.092, black), up(0.007, 0.127, 0.092, mul(black, 1.55))],
    { sides: 12, start: 'flat', end: 'flat' });
  // Brass wings and an enamel centre. A second band for the station master.
  const badge = kit.on('head', 'head').scale(1.1);
  badge.translate(0, 0.245, -0.169).box(0.076, 0.01, 0.029, gold)
    .translate(0, -0.007, -0.016).rotateZ(Math.PI / 4).box(0.025, 0.024, 0.01, gold);
  if (officer) kit.on('head', 'head').scale(1.1).loft([up(0.236, 0.15, 0.171, gold), up(0.242, 0.15, 0.171, gold)], { sides: 12 });
  // A long coat with staggered brass buttons and a raised collar.
  const chest = kit.on('chest', 'top');
  chest.loft([
    up(-0.202, 0.226, 0.16, dark), up(-0.127, 0.21, 0.154, wool),
    up(0.057, 0.177, 0.128, wool), up(0.19, 0.19, 0.129, wool),
    up(0.247, 0.195, 0.113, lit), up(0.309, 0.099, 0.092, dark),
  ], { sides: 10, uv: weave, sq: 2.63, start: 'flat', end: 'flat' });
  for (const s of [-1, 1]) {
    const row = (x: number, y: number, z: number): V3 => [s * x, y, z];
    const a = row(0.062, 0.296, -0.094), b = row(0.115, 0.23, -0.126), c = row(0.016, 0.066, -0.135);
    chest.tri(a, s > 0 ? b : c, s > 0 ? c : b, lit);
    for (const [y, z] of [[-0.119, -0.154], [-0.039, -0.144], [0.041, -0.133], [0.116, -0.135]]) {
      chest.push().translate(0.047 * s, y, z).box(0.016, 0.017, 0.012, mul(gold, 0.77), gold).pop();
    }
    const cuff = kit.on(s > 0 ? 'foreL' : 'foreR', 'top');
    cuff.loft([up(-0.23, 0.055, 0.054, dark), up(-0.15, 0.063, 0.062, wool), up(-0.05, 0.061, 0.059, wool), up(0.015, 0.059, 0.059, wool)],
      { sides: 8, start: 'flat', end: 'flat', uv: weave });
    for (let i = 0; i < (officer ? 2 : 1); i++) {
      const y = -0.199 + i * 0.019;
      cuff.loft([up(y, 0.063, 0.062, gold), up(y + 0.007, 0.063, 0.062, mul(gold, 0.82))], { sides: 8 });
    }
  }
  chest.push().translate(-0.106, 0.148, -0.121).rotateY(0.262).box(0.074, 0.027, 0.014, gold)
    .translate(0, 0.005, -0.008).box(0.056, 0.016, 0.003, black).pop();
  const stripe: RGB = officer ? [0.276, 0.405, 0.455] : chalk;
  chest.loft([up(0.261, 0.119, 0.105, mul(stripe, 0.62)), up(0.29, 0.123, 0.115, stripe), up(0.334, 0.112, 0.11, stripe)],
    { sides: 10, start: 'flat', end: 'flat', uv: weave });
  chest.translate(0.018, 0.121, -0.125).rotateZ(-0.154).box(0.053, 0.175, 0.036, mul(stripe, 0.65), stripe, weave);
}

function worker(officer: boolean): Look {
  const coat = officer ? '#263447' : '#253759';
  const look = person({
    id: officer ? 'master' : 'guard', name: officer ? 'Station master' : 'Conductor',
    note: '', tucked: true, head: 1.1, sweep: officer ? -1 : 1,
    skin: officer ? '#d9a487' : '#e7be9a', blush: '#ca8878',
    hair: officer ? '#b6adb0' : '#281e1f', eye: '#231f21', lip: '#995347',
    shoe: '#181823', sole: '#262733', tab: '#62452f', sock: '#242632',
  }, { tee: coat, mark: coat, markShape: 'star', sleeve: 2, loose: 1.126, cargo: '#1a263c', belt: '#28222c', console: '#242635' });
  return { ...look, build(kit) {
    look.build(kit);
    uniform(kit, rgb(coat), officer);
  } };
}

export class Crew {
  private model?: Figure;
  private words = 0;
  private noticed = false;
  private here = new Vector3();
  private lamp = new Vector4();

  constructor(private e: Engine, private parent: Group, private foot: V3, private yaw: number, private officer: boolean) {}

  greet() {
    this.words = 2.3;
    this.model?.emote(this.officer ? 'think' : 'nod');
    this.model?.express(this.officer ? 'focus' : 'happy', 1.52);
  }

  update(dt: number, time: number, visible: boolean, nearby: boolean) {
    const eye = this.e.camera.position;
    const d = visible ? this.parent.localToWorld(this.here.set(...this.foot)).distanceTo(eye) : Infinity;
    if (d > 76) {
      if (this.model) this.model.object.visible = false;
      this.noticed = false;
      this.words = 0;
      return;
    }
    if (!this.model) {
      this.model = new Figure(this.e, worker(this.officer));
      const m = this.model.object;
      this.parent.add(m);
      m.position.set(...this.foot);
      m.rotation.y = this.yaw;
      m.scale.setScalar(this.officer ? 1.084 : 1.036);
      this.model.underLamp(this.lamp, this.officer ? new Vector3(1.04, 1.16, 1.32) : new Vector3(0.79, 0.697, 0.512));
      this.model.life = 0.73;
      this.model.settle();
    }
    const f = this.model;
    f.object.visible = true;
    const p = this.here;
    if (this.officer) this.lamp.set(p.x + 1.3, p.y + 3.43, p.z - 1.7, 7.2);
    else {
      // The vestibule globe, relative to the car floor.
      this.parent.localToWorld(p.set(this.foot[0] - 0.15, this.foot[1] + 2.16, 0));
      this.lamp.set(p.x, p.y, p.z, 4.15);
    }
    const looking = nearby && d < (this.noticed ? 5.42 : 3.64);
    if (looking && !this.noticed && this.words <= 0) f.emote('nod');
    this.noticed = looking;
    f.gaze = looking ? eye : null;
    this.words = Math.max(0, this.words - dt);
    f.speaking = this.words > 0;
    f.update(dt, time);
  }

  dispose() {
    this.model?.dispose();
  }
}
