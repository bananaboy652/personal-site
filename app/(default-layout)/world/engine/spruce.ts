// Paint a branch once, first the shadowed needles, then hanging shoots,
// then the snow resting on the upper shoots. Use it folded round real
// branches close up. Farther off, the same branches make three views
// of the whole tree on a little sheet of their own.
import { type DataTexture, NearestMipmapLinearFilter } from 'three';
import { Builder, type V3 } from './builder';
import { type RGB, TAU, hex, lerp, rng } from './math';
import { makeTexture } from './textures';

const SW = 96;
const SH = 72;
const WIDTH = 124;
const HEIGHT = 216;
const COUNT = 3;

class Sheet {
  data: Uint8Array;
  constructor(public width: number, public height: number) {
    this.data = new Uint8Array(width * height * 4);
  }
  dot(x: number, y: number, c: RGB, k: number) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return;
    const i = (x + y * this.width) * 4;
    for (let j = 0; j < 3; j++) this.data[i + j] = 255 * Math.min(1, c[j] * k);
    this.data[i + 3] = 255;
  }
  texture() {
    const bytes = this.data;
    const t = makeTexture(this.width, this.height, (x, y) => {
      const i = (x + y * this.width) * 4;
      return [bytes[i] / 255, bytes[i + 1] / 255, bytes[i + 2] / 255, bytes[i + 3] / 255];
    }, false);
    t.generateMipmaps = true;
    t.minFilter = NearestMipmapLinearFilter;
    return t;
  }
}

function branch(frost: boolean) {
  const r = rng(8597);
  const page = new Sheet(SW, SH);
  const dark = hex('#142826'), middle = hex('#234036'), light = hex('#4b725a');
  const blue = hex('#8393b6'), silver = hex('#e9efff');
  const spine = (x: number) => 47 + 5 * Math.sin(x * 0.059) - x * 0.134;
  const stroke = (x: number, y: number, a: number, b: number, color: RGB, k: number) => {
    const n = Math.ceil(Math.max(Math.abs(a - x), Math.abs(b - y)) * 1.21);
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0;
      page.dot(lerp(x, a, t), lerp(y, b, t), color, k * (0.84 + t * 0.23));
    }
  };
  // Layer the trailing branchlets from back to front. Fewer and
  // shorter at the growing tip. Leave light between them below.
  for (let layer = 0; layer < 3; layer++) {
    for (let j = 1; j < 22; j++) {
      const u = j / 22;
      if (j % 7 === 6 && layer === 1) continue;
      const x = 1 + 90 * u + r() * 3;
      const y = spine(x) + (r() - 0.48) * 9;
      const k = Math.sin(u * Math.PI) ** 0.66;
      const end = Math.min(94, x + (6 + r() * 9) * k + 1.8);
      const length = 2 + k * (11 + r() * 19) * [1, 0.75, 0.42][layer];
      const lightness = 0.58 + r() * 0.54;
      for (let i = 0; i < 34; i++) {
        const t = i / 34;
        const X = lerp(x, end, t) + Math.sin(t * Math.PI) * 1.6;
        const Y = y - t * length;
        const l = 1.2 + (1 - t) * (r() * 5.5 + 4);
        const c = layer === 0 || i % 5 === 1 ? dark : i % 3 ? middle : light;
        stroke(X, Y, X + (r() - 0.31) * l, Y - (0.16 + 0.74 * r()) * l, c, lightness + t * 0.24);
      }
      stroke(x, y, end, y - length, middle, lightness);
    }
  }
  for (let i = 0; i < 91; i++) {
    const y = spine(i);
    const x = i + 1;
    for (let z = -4; z <= 4; z++) page.dot(x, y + z, z > 1 ? middle : dark, 0.83 + r() * 0.32);
    stroke(x, y, x + 1 + 5 * r(), y + 4 + 9 * r(), i % 3 ? middle : light, 1);
  }
  if (frost) {
    // Each laden tip has a separate, rounded upper edge, bluish
    // underside and a little snow caught farther down the branch.
    for (let i = 0; i < 26; i++) {
      if (i === 7 || i === 16) continue;
      const x = i * 3.53 + r() * 2;
      const y = spine(x) + r() * 7 - (i % 3 ? 0 : 7);
      const pad = (0.49 + r() * 0.72) * (1 - 0.45 * (i / 26) ** 4);
      const rx = pad * 8.5, ry = pad * (4.6 + 6 * r());
      for (let j = -ry; j < ry; j++) {
        const w = rx * Math.sqrt(1 - (j / ry) ** 2);
        for (let dx = -w; dx <= w; dx++) {
          const c = j / ry < -0.35 + r() * 0.28 ? blue : silver;
          page.dot(x + dx, y + j - 0.2 * dx, c, 0.8 + 0.12 * j / ry + 0.13 * r());
        }
      }
    }
  }
  return page;
}

// Whorls are about a year's growth apart. The needles begin high up
// the older stems, the leader stands clear of the top few whorls.
function branches(seed: number, put: (turn: number, y: number, span: number, dip: number, k: number) => void) {
  const r = rng(seed);
  let a = 1.7;
  const low = 0.227 + 0.116 * r();
  for (let j = 0; j < 13; j++) {
    const u = j / 12, h = lerp(low, 0.978, u);
    a += 1.84 + r() * 0.82;
    const span = (1 - 0.9 * u ** 1.47) * (0.177 + 0.068 * r());
    const n = j < 2 ? 4 : j < 9 ? 5 : 3;
    for (let m = 0; m < n; m++) {
      const turn = a + TAU * (m + 0.338 * r()) / n;
      const y = h + (r() - 0.48) * 0.046;
      put(turn, y, span * (0.735 + 0.394 * r()), 0.22 + r() * 0.246 - 0.37 * u * u, 0.65 + r() * 0.43);
    }
  }
}

function silhouette(piece: Sheet, seed: number, variant: number, sky: Sheet) {
  const middle = WIDTH * (0.5 + variant);
  const bark = hex('#3b3433');
  const r = rng(seed);
  for (let y = 0; y < HEIGHT; y++) {
    const width = (1 - y / HEIGHT) * 3 + 0.45;
    for (let x = -width; x <= width; x++) sky.dot(middle + x, y, bark, 0.5 + 0.5 * r());
  }
  const arms: number[][] = [];
  branches(seed, (a, y, s, dip, k) => arms.push([a, y, s, dip, k]));
  arms.sort(([a], [b]) => Math.cos(a) - Math.cos(b));
  for (const [a, y, s, dip, k] of arms) {
    const dx = Math.sin(a);
    const end = Math.max(0.27, Math.abs(dx));
    const wide = Math.floor(end * s * HEIGHT);
    const tall = Math.floor(s * HEIGHT * 0.75);
    for (let i = 0; i <= wide; i++) {
      const u = i / wide;
      for (let j = 0; j <= tall; j++) {
        const x = Math.round(u * (SW - 1)), v = j / tall;
        const src = (Math.round(v * (SH - 1)) * SW + x) * 4;
        const d = piece.data;
        if (!d[src + 3]) continue;
        const sy = (y - u * dip * s) * HEIGHT + j - 0.652 * tall;
        sky.dot(middle + Math.sign(dx) * i, sy, [d[src] / 255, d[src + 1] / 255, d[src + 2] / 255], k * (0.94 + 0.13 * Math.cos(a)));
      }
    }
  }
}

export function charts(winter: boolean) {
  const spray = branch(winter);
  const sheet = new Sheet(WIDTH * COUNT, HEIGHT);
  for (let i = 0; i < COUNT; i++) silhouette(spray, 514 + i * 79, i, sheet);
  return { twig: spray.texture(), tree: sheet.texture() };
}

export type Charts = { twig: DataTexture; tree: DataTexture };

/** Three cut profiles, joined along the trunk. The bottom of each
 * face bows out so that a crown still reads from an aircraft. */
export function skyline() {
  const b = new Builder();
  const w = WIDTH / (HEIGHT * 2);
  for (let i = 0; i < COUNT; i++) {
    const u = i / COUNT, v = (i + 1) / COUNT;
    b.reset().rotateY(Math.PI * i / COUNT);
    const dark: RGB = [0.71, 0.76, 0.84], top: RGB = [1.42, 1.49, 1.54];
    for (const s of [-1, 1]) {
      const uv: [number, number, number, number] = s === 1 ? [(u + v) / 2, 0, v, 1] : [u, 0, (u + v) / 2, 1];
      const foot: V3 = [w * s, 0, 0.193];
      const tip: V3 = [w * s, 1, -0.232];
      const a: V3 = [0, 0, 0], z: V3 = [0, 1, 0];
      if (s === 1) b.quad(a, foot, tip, z, uv, dark, dark, top, top);
      else b.quad(foot, a, z, tip, uv, dark, dark, top, top);
    }
  }
  return b.build();
}

/** A little way off the tree resolves into hanging limbs round a
 * tapered trunk. Each limb is a tent, snow on either side of its ridge. */
export function spruce(seed = 514) {
  const b = new Builder();
  const trunk = new Builder();
  const r = rng(seed + 144);
  const bark: RGB = [0.85, 0.82, 0.78];
  trunk.prism(0.022, 0.012, 0.29, 7, { color: [0.51, 0.56, 0.61], colorTop: bark, uRepeat: 2, vRepeat: 3 });
  trunk.reset().translate(0, 0.29, 0).prism(0.012, 0.001, 0.71, 6, { color: bark, vRepeat: 7 });
  for (let j = 0; j < 8; j++) {
    trunk.reset().translate(0, 0.082 + r() * 0.218, 0).rotateY(r() * TAU).rotateZ(-1.53 - r() * 0.91)
      .prism(0.005, 0.0024, 0.028 + 0.064 * r(), 3, { color: bark });
  }
  branches(seed, (turn, y, length, dip, k) => {
    b.reset().translate(0, y, 0).rotateY(turn);
    const hi: RGB = [k * 1.17, k * 1.18, k * 1.19], low: RGB = [0.61, 0.63, 0.67];
    for (const side of [-1, 1]) {
      const pt = (u: number, v: number): V3 => [u * length, length * ((v - 0.652) * 0.75 - dip * u), (1 - v) * side * length * (0.41 + u * 0.35)];
      const [a, z] = side === 1 ? [0, 1] : [1, 0];
      b.quad(pt(a, 0), pt(z, 0), pt(z, 1), pt(a, 1), [a, 0, z, 1], low, low, hi, hi);
    }
  });
  return { trunk: trunk.build(), limbs: b.build() };
}
