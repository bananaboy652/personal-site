// The cab as you see it from the right-hand seat. The two needles
// follow the gearbox and road wheels. The tuner has its own backlight.
import {
  Color, Group, Mesh, MeshBasicMaterial, NearestFilter, PerspectiveCamera, PlaneGeometry,
  type Scene, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { Builder } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import { type RGB, clamp } from '../../engine/math';
import type { Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { SPAN, lettering, tuner } from '../../engine/dials';
import { TRUCK, type Truck } from './props';

const CHAR: RGB = [0.095, 0.096, 0.124];
const FOAM: RGB = [0.176, 0.183, 0.21];
const TRIM: RGB = [0.32, 0.34, 0.39];
const FACE: RGB = [0.045, 0.055, 0.059];
const PALE: RGB = [0.71, 0.73, 0.66];
const RED: RGB = [0.66, 0.16, 0.09];
const OCHRE: RGB = [1.08, 0.55, 0.15];
const GAUGES = [[-0.059, 0.061, 7], [0.075, 0.046, 8]];

const panel = (b: Builder) => b.reset().translate(-0.33, 1.252, 1.346).rotateX(0.415).rotateY(Math.PI);

// Rubbed plastic, the comb of slots under the windscreen, the tape deck,
// a thumb-operated hazard switch and two levers on the column.
function dash(b: Builder) {
  const p = (x: number, y: number, z: number) => panel(b).translate(x, y, z);
  const a = (x: number, y: number, z: number) => b.reset().translate(x, y, z);
  p(0, -0.082, -0.082).box(0.358, 0.154, 0.158, CHAR, FOAM);
  p(0, -0.073, -0.004).box(0.34, 0.139, 0.011, FACE);
  p(0, 0.068, -0.052).box(0.357, 0.014, 0.153, CHAR, TRIM);
  for (const s of [-1, 1]) p(s * 0.17, -0.066, 0).box(0.011, 0.145, 0.04, CHAR, FOAM);
  for (const s of [-1, 1]) {
    p(s * 0.171, -0.11, 0.146).rotateZ(-s * 0.27).box(0.156, 0.016, 0.015, CHAR);
    p(s * 0.23, -0.098, 0.146).rotateZ(-s * 0.27).box(0.071, 0.031, 0.026, CHAR, FOAM);
    p(s * 0.253, -0.09, 0.147).rotateZ(-s * 0.27).box(0.005, 0.029, 0.03, TRIM);
    a(s * 0.567, 1.178, 1.494).box(0.132, 0.016, 0.127, CHAR);
    for (let j = -3; j <= 3; j++) a(s * 0.567, 1.193, 1.494 + j * 0.015).box(0.129, 0.005, 0.006, FOAM, TRIM);
    a(s * 0.304, 1.18, 1.581).box(0.361, 0.006, 0.039, CHAR);
    for (let j = -4; j <= 4; j++) a(s * 0.304 + j * 0.039, 1.186, 1.581).box(0.007, 0.003, 0.03, TRIM);
    // Weatherstripping on the inside of the A pillars.
    a(s * 0.613, 1.135, 1.58).rotateX(-0.436).rotateZ(s * 0.097).box(0.022, 0.697, 0.032, CHAR);
  }
  a(0.363, 0.932, 1.372).box(0.472, 0.218, 0.051, CHAR, FOAM);
  a(0.363, 1.074, 1.334).box(0.157, 0.033, 0.041, CHAR);
  a(0.367, 1.112, 1.324).box(0.076, 0.009, 0.039, TRIM);
  p(-0.328, -0.17, -0.072).box(0.255, 0.182, 0.166, CHAR, FOAM);
  p(-0.33, -0.114, 0.016).box(0.24, 0.116, 0.024, CHAR, TRIM);
  p(-0.336, -0.11, 0.028).box(0.202, 0.098, 0.019, FACE);
  p(-0.329, -0.081, 0.037).box(0.127, 0.008, 0.006, TRIM);
  for (let j = 0; j < 6; j++) p(-0.395 + j * 0.026, -0.062, 0.039).box(0.021, 0.012, 0.01, FOAM, TRIM);
  for (const x of [-0.41, -0.255]) {
    p(x, -0.029, 0.024).rotateX(Math.PI / 2).prism(0.018, 0.015, 0.027, 9, { color: CHAR, capTop: true, colorTop: TRIM });
    p(x, -0.022, 0.051).box(0.003, 0.007, 0.003, PALE);
  }
  p(-0.184, -0.053, 0.035).box(0.022, 0.035, 0.021, RED);
  p(-0.184, -0.038, 0.046).box(0.011, 0.007, 0.002, PALE);
}

/** Inside the truck only. The vents and knobs are drawn on the same
 *  pass as the fascia. The gauge plate, needles and wheel are kept apart
 *  so the two hands, the spoke and the needles can turn independently. */
export class Dash {
  private texture = lettering(GAUGES.map(g => g[2]), 20);
  private wheel = new Group();
  private hands: Mesh[] = [];
  private channels: Mesh[] = [];
  private glass: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private target = new WebGLRenderTarget(192, 60, {
    minFilter: NearestFilter, magFilter: NearestFilter, stencilBuffer: false,
  });
  private rear = new PerspectiveCamera(17.4, 3.2, 0.07, 48);
  private projected = new Vector3();
  private due = 0;

  constructor(private e: Engine, private truck: Truck) {
    const gauges = new Builder();
    const surface = new Builder();
    dash(surface);
    const flat = psxMaterial(e.shared, { map: truck.cabin.uniforms.map.value, vertexColors: true, lit: false });
    const bits = new Mesh(surface.build(), truck.cabin);
    const wheel = new Builder().helm(0.17, [0.12, 0.123, 0.146]);
    wheel.reset().box(0.092, 0.024, 0.041, CHAR, TRIM);
    wheel.reset().translate(0, -0.06, 0.002).box(0.05, 0.089, 0.046, CHAR, FOAM);
    wheel.reset().translate(0, -0.174, -0.004).box(0.012, 0.033, 0.033, [0.84, 0.45, 0.21]);
    this.wheel.position.set(...TRUCK.wheel);
    this.wheel.rotation.x = -0.5 - Math.PI / 2;
    this.wheel.add(new Mesh(wheel.build(), truck.cabin));
    truck.inside.add(this.wheel, bits);
    GAUGES.forEach(([x, r], i) => {
      panel(gauges).quad([x - r, -r, 0.006], [x + r, -r, 0.006], [x + r, r, 0.006], [x - r, r, 0.006],
        [i * 0.5, 0, i * 0.5 + 0.5, 1]);
      const tip = new Builder();
      tip.translate(0, -0.011, 0).box(0.0037, r * 0.91, 0.002, OCHRE, [1.53, 0.38, 0.12]);
      tip.reset().translate(0, -0.003, 0).box(0.007, 0.006, 0.004, TRIM);
      const needle = new Mesh(tip.build(), flat);
      const pivot = new Group();
      pivot.position.set(-0.33 - x, 1.252, 1.334);
      pivot.rotation.set(0.415, Math.PI, 0);
      pivot.add(needle);
      truck.inside.add(pivot);
      this.hands.push(needle);
    });
    truck.inside.add(new Mesh(gauges.build(), psxMaterial(e.shared, { map: this.texture, lit: false })));
    for (const channel of ['886', '962']) {
      const b = new Builder();
      tuner(panel(b).translate(-0.354, -0.03, 0.04), channel);
      const mesh = new Mesh(b.build(), flat);
      this.channels.push(mesh);
      truck.inside.add(mesh);
    }
    const shape = new PlaneGeometry(0.2, 0.057);
    const uv = shape.getAttribute('uv');
    for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i));
    this.glass = new Mesh(shape, new MeshBasicMaterial({ map: this.target.texture, color: new Color(0.88, 0.935, 1.01) }));
    this.glass.position.set(0, 1.65, 1.39);
    this.glass.rotation.set(-0.432, Math.PI, 0);
    truck.inside.add(this.glass);
    truck.inside.add(this.rear);
    this.rear.position.set(0, 1.642, 1.366);
    this.rear.rotation.x = -0.138;
    e.mirrors.add(this);
  }

  tick(dt: number, v: Vehicle) {
    this.wheel.rotation.z += (-v.steer - this.wheel.rotation.z) * (1 - Math.exp(-8 * dt));
    this.hands[0].rotation.z = SPAN * (1 - 2 * clamp(Math.abs(v.speed) * 3.6 / 140));
    this.hands[1].rotation.z = SPAN * (1 - 2 * clamp(v.revs / 8000));
    const s = this.e.audio.enabled && this.e.audio.inCar ? this.e.audio.station : 0;
    this.channels[0].visible = s === 1;
    this.channels[1].visible = s === 2;
  }

  render(r: WebGLRenderer, scene: Scene, eye: PerspectiveCamera, now: number) {
    if (!this.truck.inside.visible || !this.e.explore.seat || this.e.free.on || now < this.due) return;
    const p = this.glass.getWorldPosition(this.projected).project(eye);
    if (p.z > 1 || Math.abs(p.y) > 1.21 || Math.abs(p.x) > 1.31) return;
    // Only a few pixels are left for the road through the cab's
    // little back window. Keep the first two lengths of headlight.
    const fps = this.e.stats.fps;
    this.due = now + 1 / (fps && fps < 34 ? 8 : 18);
    const sh = this.e.shared;
    const px = sh.uPx.value;
    const { x, y } = sh.uSnap.value;
    const before = r.getRenderTarget();
    this.glass.visible = false;
    try {
      this.rear.updateWorldMatrix(true, false);
      sh.uPx.value = 60 / (2 * Math.tan(this.rear.fov * Math.PI / 360));
      sh.uSnap.value.set(192, 60);
      r.setRenderTarget(this.target);
      r.render(scene, this.rear);
    } finally {
      r.setRenderTarget(before);
      sh.uPx.value = px;
      sh.uSnap.value.set(x, y);
      this.glass.visible = true;
    }
  }

  dispose() {
    this.e.mirrors.delete(this);
    this.target.dispose();
    this.texture.dispose();
  }
}
