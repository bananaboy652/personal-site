// Footings and the placement of things on the upper garden terrace.
import { type RGB, TAU, lerp } from '../../engine/math';
import { type Batch, Frame, type V } from './make';
import { D, GARDEN_Y, at } from './terrain';
import { joinery, shadow } from './village';

export const FROST: RGB = [0.69, 0.78, 0.87];
export const WHITE: RGB = [1.1, 1.15, 1.22];
export const WET: RGB = [0.21, 0.25, 0.29];
export const STONE: RGB = [0.51, 0.56, 0.64];
const yaw = -Math.atan2(D[1], D[0]);

export const place = (t: number, n: number, turn = 0, y = GARDEN_Y) => {
  const [x, z] = at(t, n);
  return new Frame(x, y, z, yaw + turn);
};
export function snowRock(k: Batch, f: Frame, w: number, h: number, d: number, seed: number) {
  const { pos } = joinery(k, f);
  const lift = h * 0.29;
  const sq: V = [w, h - lift, d];
  pos('conc', 0, lift, 0).blob(1, { detail: 0, squash: sq, jitter: 0.23, seed, color: WET, colorTop: STONE });
  pos('snow', -0.03, h * 0.77, 0.065).blob(1, { detail: 0, squash: [w * 0.87, h * 0.32, d * 0.88], jitter: 0.18, seed, color: FROST, colorTop: WHITE });
  if (h > 0.56) f.at(k.col).translate(0, -0.1, 0).prism(w * 0.8, w * 0.53, h + 0.13, 6, { capTop: true });
  shadow(k, f, 0, 0.018, 0, w * 3, d * 3);
}

// Footing in the snow, flattened by a lot of winters.
export function stepping(k: Batch, path: [number, number][], r: () => number) {
  for (let i = 1; i < path.length; i++) {
    const [u, v] = path[i - 1];
    const [t, n] = path[i];
    const m = Math.max(1, Math.round(Math.hypot(t - u, n - v) / 0.98));
    for (let j = 0; j < m; j++) {
      // A slight left-right gait, with a larger stone every few paces.
      const q = (j + (r() - 0.5) * 0.28) / m;
      const offset = ((j + i) % 2 ? -1 : 1) * (0.08 + r() * 0.134);
      const x = lerp(u, t, q) + ((n - v) / m) * offset;
      const z = lerp(v, n, q) - ((t - u) / m) * offset;
      const near = Math.hypot(x * 0.111, (z - 83) * 0.158);
      const h = (near < 1.03 ? 0.31 : near < 1.29 ? 0.17 : 0.048) + 0.058 * r();
      const f = place(x, z, TAU * r());
      const w = 0.31 + 0.24 * r(), d = 0.3 + r() * 0.22;
      const edge: V[] = [];
      const sides = 5 + Math.floor(3 * r());
      for (let j = 0; j < sides; j++) {
        const a = (j + r() * 0.22) * TAU / sides;
        edge.push([w * Math.cos(a) * (0.89 + r() * 0.44), h - 0.043 * r(), d * Math.sin(a)]);
      }
      // A patch of snow up to the worn middle on the uphill edge.
      const slab = f.at(k.on('conc')), snow = f.at(k.on('snow'));
      const foot = f.at(k.col);
      for (let j = 0; j < sides; j++) {
        const a = edge[j], b = edge[(j + 1) % sides];
        const base = (p: V): V => [p[0] * 1.08, -0.13, p[2] * 1.06];
        slab.quad(base(a), a, b, base(b), [0, 0, 0.3, 0.21], WET, STONE, STONE, WET);
        for (const m of [slab, foot]) m.tri([0, h, 0], b, a, [0, 0], [1, 0], [1, 1], STONE, STONE, STONE);
        if (j > (near < 1 ? 0 : sides * 0.54)) continue;
        const cap = (p: V, scale: number): V => [p[0] * scale, h + 0.016, p[2] * scale];
        snow.quad(cap(a, 1.04), cap(b, 1.04), cap(b, 0.81), cap(a, 0.52), [0, 0, 0.32, 0.17], FROST, WHITE, WHITE, FROST);
      }
      shadow(k, f, 0, 0.019, 0, w * 3.41, d * 3.41);
    }
  }
}
