// The snow galleries. The road runs through them; the plough goes up the
// side to clear the roof. Its tyre marks carry right on over the edge.
import { pointLight } from '../../engine/atmos';
import type { Builder } from '../../engine/builder';
import type { Detail } from '../../engine/detail';
import { type RGB, clamp } from '../../engine/math';
import { bar } from './fieldkit';
import { Batch, Frame } from './make';
import { type P3, nearest, ribbon } from './road';
import type { WaysideCtx } from './wayside';

const STEEL: RGB = [0.29, 0.35, 0.44];
const CONCRETE: RGB = [0.79, 0.79, 0.85];
const WHITE: RGB = [1.12, 1.09, 0.99];
const SNOW: RGB = [0.97, 1.03, 1.18];
const LAMP: RGB = [1.86, 0.95, 0.36];
const TOP = 6.1;

export class Gallery {
  private frame: Frame;
  private length: number;
  private grade: number;
  private lamps: number[] = [];
  private litBays: P3[] = [];
  private on = false;

  constructor(private c: WaysideCtx, detail: Detail, a: P3, b: P3, private side: number) {
    const dx = b.x - a.x, dz = b.z - a.z;
    this.frame = new Frame(a.x, a.y, a.z, Math.atan2(-dx, -dz));
    this.length = Math.hypot(dx, dz);
    this.grade = (b.y - a.y) / this.length;
    detail.add({
      at: [(a.x + b.x) / 2, a.y, (a.z + b.z) / 2],
      within: 470,
      build: () => this.build(),
      onShow: (shown) => {
        this.on = shown;
        for (const id of this.lamps) c.glows.setColor(id, shown ? 0.72 : 0, shown ? 0.4 : 0, shown ? 0.2 : 0);
      },
    });
  }

  /** Keep the reflector poles and the distance posts out of the ramp. */
  clear(x: number, z: number) {
    const [l, back] = this.frame.local(x, z);
    return l * this.side <= 0 || back < -this.length - 2 || back > 32;
  }

  private build() {
    const { mats, root, ground, glows } = this.c;
    const k = new Batch(mats);
    const iron = k.on('panel'), wall = k.on('conc'), snow = k.on('snow'), light = k.on('glow');
    const { frame, length, grade, side } = this;
    const bays = Math.round(length / 5.2);
    const turn = Math.atan(grade);
    const paint: RGB = side > 0 ? [0.24, 0.68, 0.67] : [1, 0.34, 0.16];
    // Local x is to the right of someone going down; s is along the road and follows its fall.
    const put = (b: Builder, x: number, s: number, h: number) => frame.at(b).translate(x, h + grade * s, -s);
    const slab = (b: Builder, y: number, height: number, color: RGB) =>
      put(b, side * 1.83, length / 2, y).rotateX(turn).box(15.12, height, Math.hypot(length, length * grade), color, color, 0.24);
    slab(wall, 5.36, 0.46, CONCRETE);
    slab(snow, 5.82, 0.28, SNOW);
    slab(k.col, 5.36, 0.74, CONCRETE);

    for (let i = 0; i <= bays; i++) {
      const s = i * length / bays;
      put(iron, 1.83 * side, s, 4.94).box(14.38, 0.46, 0.52, STEEL);
      for (const x of [-4.94 * side, 8.53 * side]) {
        put(wall, x, s, -4).box(0.64, 9.15, 0.74, CONCRETE, CONCRETE, 0.32);
        put(k.col, x, s, -4).box(0.64, 9.15, 0.74);
        put(iron, x, s, 0.18).box(0.7, 1.06, 0.78, paint);
        put(iron, x, s, 1.24).box(0.7, 0.23, 0.78, WHITE);
        put(iron, x, s, 3.48).rotateZ(Math.sign(x) * 0.76).box(0.29, 2.18, 0.38, STEEL);
        if (i === 0 || i === bays) {
          put(light, x, s, 4.18).box(0.67, 0.21, 0.81, LAMP);
          const p = frame.pt(x, 4.31 + grade * s, -s + (i ? -0.54 : 0.54));
          this.lamps.push(glows.add(p.x, p.y, p.z, 0.88, [0, 0, 0]));
          k.light(p, LAMP, 8);
        }
      }
      // The uphill side has louvres; the downhill side is open to the view.
      if (i < bays) {
        const d = length / bays;
        for (let j = 0; j < 5; j++) put(iron, 8.73 * side, s + d / 2, 0.34 + j * 0.91).rotateX(turn).rotateZ(side * 0.18).box(0.15, 0.71, d, j === 3 ? paint : STEEL);
      }
      if (i % 2 === 0 || i === bays) {
        put(light, 0, s, 4.84).box(2.74, 0.1, 0.32, LAMP);
        const p = frame.pt(0, 4.61 + grade * s, -s);
        this.litBays.push(p);
        this.lamps.push(glows.add(p.x, p.y, p.z, 1.22, [0, 0, 0]));
        k.light(p, LAMP, 11);
      }
    }
    // A drift has plugged the lowest slats, heaping higher at each buttress.
    for (let i = 0; i < bays; i++) {
      const s = (i + 0.43) * length / bays;
      const height = 0.79 + 0.55 * Math.sin(i * 1.94);
      for (const b of [snow, k.col]) put(b, 9.7 * side, s, -1.7).blob(3.4, { seed: 138 + i, squash: [1, height, 1.35], jitter: 0.12, color: [0.57, 0.65, 0.8], colorTop: SNOW, uvScale: 0.23 });
    }
    const v = (p: P3): [number, number, number] => [p.x, p.y, p.z];
    for (const s of [0, length]) {
      put(iron, 1.83 * side, s, 5.39).box(15.17, 0.4, 0.26, paint);
      for (let j = 0; j < 11; j++) {
        const h = 0.26 + 0.48 * ((j * 7) % 11) / 10;
        put(snow, side * (-5.4 + j * 0.33), s + (s ? 0.14 : -0.14), 5.95 - h).prism(0, 0.13, h, 4, { color: [0.54, 0.75, 0.97], colorTop: SNOW });
      }
    }

    // Damp patches of lamplight on the bare road. Follow the actual grade between the legs.
    const sheltered: P3[] = [];
    for (let i = 0; i <= bays * 2; i++) {
      const p = frame.pt(0, 0, -i * length / (bays * 2));
      p.y = nearest(this.c.road, p.x, p.z).y + 0.035;
      sheltered.push(p);
    }
    ribbon(k.on('road'), sheltered, 7.56, [0.27, 0.29, 0.37]);

    // A single, broad flight of timbers on piles. Its inner edge begins on the carriageway.
    const up = [[-31, 2, 0.025], [-25, 3.76, 0.44], [-17, 5.6, 2], [-8, 6.44, 4.65], [0, 6.64, TOP]];
    const way = up.map(([s, x, h]) => {
      const p = frame.pt(x * side, grade * s + h, -s);
      if (s < 0) p.y = nearest(this.c.road, p.x, p.z).y + h;
      return p;
    });
    const offset = (p: P3, x: number, h: number) => {
      const q = frame.pt(x, h, 0);
      return { x: p.x + q.x - frame.x, y: p.y + h, z: p.z + q.z - frame.z };
    };
    ribbon(snow, way, 4.44, [0.8, 0.87, 1]);
    ribbon(k.col, way, 4.44, WHITE);
    for (const shift of [-1, 1]) {
      const edge = way.map((p) => offset(p, shift * 2.09, -0.17));
      for (let i = 0; i < edge.length - 1; i++) {
        const a = edge[i], b = edge[i + 1];
        bar(iron, v(a), v(b), 0.37, paint);
        if (i < 2) continue;
        for (const g of [wall, k.col]) g.reset().translate(a.x, a.y - 10, a.z).box(0.38, 10, 0.38, CONCRETE);
        iron.reset().translate(a.x, a.y, a.z).box(0.11, 0.76, 0.11, STEEL);
        light.reset().translate(a.x, a.y + 0.76, a.z).box(0.12, 0.22, 0.12, LAMP);
        k.light({ x: a.x, y: a.y + 1, z: a.z }, LAMP, 5);
      }
      const wheel = [...way, frame.pt(6.64 * side, TOP + grade * length, -length)].map((p) => offset(p, shift * 0.68, 0.038));
      ribbon(k.on('mark'), wheel, 0.24, [0.47, 0.53, 0.69]);
    }
    return k.finish(root, ground);
  }

  /** A pool of amber under each set of rafters, falling across the truck as it passes. */
  update() {
    if (!this.on) return;
    const e = this.c.engine;
    const p = e.camera.position;
    const [x, z] = this.frame.local(p.x, p.z);
    if (Math.abs(x) > 19 || z > 16 || z < -this.length - 16) return;
    const step = this.length / (this.litBays.length - 1);
    const span = clamp(Math.floor(-z / step), 0, this.litBays.length - 2);
    for (let i = 0; i < 2; i++) {
      const lamp = this.litBays[span + i];
      pointLight(e.shared, i, lamp.x, lamp.y, lamp.z, 10, 1.49, 0.76, 0.37);
    }
  }
}
