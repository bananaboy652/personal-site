// A picture of the night sky, made here: nothing is downloaded.
//
// The world is drawn in a few hundred lines and fifteen bits of colour, and its
// sky was a scatter of points. This is the one thing in it that is painted
// finer: one large picture of the Milky Way, laid on the inside of the sky (see
// night.ts). It is drawn in the band's own coordinates, so the band runs dead
// level across the middle of the picture: `l` is the way round it (the picture's
// width is the whole way round) and `b` is how far off it, pole to pole.
//
// What is in it is what is there on a dark hill: a disc of light too crowded to
// tell apart, thicker and warmer toward the core, cooler along the arms; star
// clouds that mottle it; dust in ragged lanes down the middle of it (the great
// rift that splits the band toward the core, a few clouds that stand alone, and
// threads finer than either); edges that are nowhere straight; a fine grain of
// stars almost told apart; and, off the band, a few faint smudges that are
// other galaxies and clusters.
//
// And it has colour, as a long exposure of the real thing has: the core amber,
// the arms a cool white going to blue where the stars are young and to violet
// in some of the great clouds; rust along the edges of the dust; rose and
// magenta where gas is glowing, and here and there a small patch of sea-green.
// None of it is bright. The whole band is held well under the brightness of
// the moon (see tone): it is a glow with stars in it, not a lamp.
//
// The stars themselves are still points (crisp ones, of honest different
// brightnesses): scatter() places them by the same picture, thick where the band
// is bright and thin where the dust is, so that the dark lanes really are dark.
//
// This file stands alone (it takes nothing from the engine) so that the picture
// can be made and looked at outside the world while it is being worked on.

const TAU = Math.PI * 2;

/** whereabouts round the band the core is; and two other great star clouds, one each way from it */
export const CORE_L = 3.9;
/** (Both within a quarter-turn of the core: night.ts hangs the sky so that the core stands overhead for
 *  somebody lying on the tor, and what is further round than that is under the horizon.) */
const CLOUD_A = CORE_L + 0.95;
const CLOUD_B = CORE_L - 0.9;
/** how far off the band anything is painted, radians: beyond this the picture is black but for the smudges */
const BAND_REACH = 0.8;

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** an angle brought into -pi..pi */
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const bell = (d: number, w: number) => Math.exp(-(d * d) / (w * w));

function hash(x: number, y: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise, 0..1, that comes round again every `px` cells of x (so the picture has no seam). */
function noise(x: number, y: number, s: number, px: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
  const a = hash(x0, yi, s), b = hash(x1, yi, s), c = hash(x0, yi + 1, s), d = hash(x1, yi + 1, s);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Several octaves of it. `round` is where round the band (0..1), `off` how far off it (radians), `cells`
 *  how many cells go round the band at the coarsest octave, and `flat` how much finer it is across the
 *  band than along it. */
function fbm(round: number, off: number, s: number, cells: number, octaves: number, flat = 1) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(round * cells * f, (off / TAU) * cells * f * flat, s + i * 17, cells * f);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

/** Dark clouds that stand by themselves: [l, b, how big (radians), how black]. */
const COALSACKS: [number, number, number, number][] = [
  [CORE_L + 0.62, -0.035, 0.055, 0.95],
  [CORE_L - 0.48, 0.05, 0.04, 0.8],
  [CLOUD_A + 0.27, 0.02, 0.07, 0.9],
  [CLOUD_B - 0.2, -0.02, 0.05, 0.85],
  [CORE_L + 2.9, 0.01, 0.06, 0.7],
];
/** The colours gas glows in: rose (hydrogen), magenta (hydrogen, with starlight scattered blue in it), and
 *  the sea-green of oxygen. */
const GLOW: [number, number, number][] = [[1, 0.3, 0.44], [0.92, 0.26, 0.86], [0.18, 0.95, 0.68]];
/** Glowing gas: [l, b, how big, how bright, which colour]. Close in to the middle of the band, ragged, and
 *  none of it large: the biggest is three fingers at arm's length. */
const NEBULAE: [number, number, number, number, number][] = [
  [CORE_L + 0.2, -0.02, 0.03, 0.55, 0],
  [CORE_L - 0.33, 0.012, 0.022, 0.5, 0],
  [CORE_L + 0.5, 0.03, 0.045, 0.42, 1],
  [CORE_L - 0.62, -0.022, 0.04, 0.4, 1],
  [CORE_L + 0.085, 0.05, 0.018, 0.5, 1],
  [CLOUD_A + 0.1, -0.015, 0.04, 0.46, 0],
  [CLOUD_A - 0.2, 0.035, 0.03, 0.42, 1],
  [CLOUD_B - 0.1, 0.0, 0.04, 0.48, 0],
  [CLOUD_B + 0.16, -0.03, 0.03, 0.4, 1],
  [CORE_L - 0.15, -0.05, 0.022, 0.62, 2],
  [CORE_L + 0.76, -0.03, 0.026, 0.55, 2],
  [CORE_L + 0.36, 0.055, 0.02, 0.5, 2],
  [CLOUD_B + 0.05, 0.045, 0.022, 0.5, 2],
  [CORE_L + 3.14, 0.02, 0.026, 0.3, 0],
];
/** What is off the band: [l, b, long axis (radians), how round, tilt, how bright, tint]. Two ragged clouds
 *  that keep company with ours, a neighbouring galaxy seen at a slant, a ball of old stars, the haze round
 *  a knot of young ones (see CLUSTER), and two more that are seldom above the hill. They are placed for
 *  somebody lying on the tor with the core overhead: the clouds over their head, the galaxy on Will's side. */
const SMUDGES: [number, number, number, number, number, number, [number, number, number]][] = [
  [CORE_L - 0.05, 0.48, 0.07, 0.8, 0.3, 0.12, [0.78, 0.86, 1]],
  [CORE_L + 0.22, 0.6, 0.04, 0.7, 1.2, 0.11, [0.84, 0.86, 1]],
  [CORE_L + 0.3, -0.42, 0.055, 0.32, 0.7, 0.13, [1, 0.9, 0.78]],
  [CORE_L - 0.5, -0.3, 0.014, 1, 0, 0.2, [1, 0.94, 0.84]],
  [CORE_L + 0.2, 0.2, 0.024, 0.85, 0.4, 0.045, [0.62, 0.78, 1]],
  [CORE_L + 1.2, 0.35, 0.04, 0.3, -0.5, 0.11, [0.95, 0.9, 0.84]],
  [CORE_L - 1.1, -0.4, 0.02, 1, 0, 0.16, [1, 0.94, 0.86]],
];
/** A knot of young blue stars, off the band: [l, b, how wide (radians)]. Seen first as a smudge; looked
 *  at, six or seven stars and a dusting more. */
const CLUSTER: [number, number, number] = [CORE_L + 0.2, 0.2, 0.016];

/** How bright the band is drawn for how much light there is in it. It rises quickly and then hardly at
 *  all, so that the core is fuller than the arms without being many times as bright, and it never
 *  reaches half of white: the moon is the brightest thing in this sky, and stays so. */
const tone = (light: number) => 0.46 * (1 - Math.exp(-light / 1.05));

export interface SkyPicture {
  /** the picture: w * h RGBA bytes. Row 0 is the band's own south pole; the band lies along the middle row. */
  data: Uint8Array;
  w: number;
  h: number;
  /** how thick the stars stand at a place and how much dust is in front of them (both 0..1), at half the
   *  picture's size: scatter() goes by these */
  stars: Float32Array;
  dust: Float32Array;
}

/** Paint the picture. It is a lot of sums, so it is done a few rows at a time: each step yields how far
 *  it has got (0..1), and whoever is running it can stop for the frame whenever it likes. */
export function* paintSky(w = 2048, h = 1024): Generator<number, SkyPicture, void> {
  const fw = w >> 1, fh = h >> 1;
  // (red, green and blue, as they are painted at half size)
  const R = new Float32Array(fw * fh);
  const G = new Float32Array(fw * fh);
  const B = new Float32Array(fw * fh);
  const dust = new Float32Array(fw * fh);
  const stars = new Float32Array(fw * fh);
  const j0 = Math.max(0, Math.floor((0.5 - BAND_REACH / Math.PI) * fh)), j1 = Math.min(fh, Math.ceil((0.5 + BAND_REACH / Math.PI) * fh));

  // the band itself, at half size: none of it is finer than that
  for (let j = j0; j < j1; j++) {
    const b = ((j + 0.5) / fh - 0.5) * Math.PI;
    for (let i = 0; i < fw; i++) {
      const round = (i + 0.5) / fw;
      const l = round * TAU;
      const dl = wrap(l - CORE_L);
      const toward = 0.5 + 0.5 * Math.cos(dl);
      // how bright the disc is, this way round: brightest toward the core, with two other great clouds
      let along = 0.2 + 0.8 * Math.pow(toward, 1.7);
      along += 0.34 * bell(wrap(l - CLOUD_A), 0.36) + 0.26 * bell(wrap(l - CLOUD_B), 0.3);
      // the middle of it wanders, and it is thick here and thin there: its edges are nowhere straight
      const mid = 0.03 * Math.sin(2 * l + 0.6) + 0.018 * Math.sin(5 * l + 2.1) + (fbm(round, 0, 3, 14, 3) - 0.5) * 0.05;
      const bb = b - mid;
      const edge = fbm(round, b, 11, 12, 4, 1.6);
      const thick = (0.05 + 0.055 * toward) * (0.5 + 1.1 * edge);
      const disc = along / Math.cosh(bb / thick);
      // (a faint wide skirt, so that it does not end at a line)
      const skirt = 0.11 * along * Math.exp(-Math.abs(bb) / 0.22) * (0.4 + 1.2 * edge);
      // (the core: a wide warm swelling, and deep in it a small bright heart)
      const bulge = 1.2 * Math.exp(-(dl * dl) / (0.3 * 0.3) - (bb * bb) / (0.15 * 0.15)) + 0.55 * Math.exp(-(dl * dl) / (0.62 * 0.62) - (bb * bb) / (0.085 * 0.085)) + 0.5 * Math.exp(-(dl * dl) / (0.1 * 0.1) - (bb * bb) / (0.05 * 0.05));
      // star clouds: it is mottled, at every size
      const mottle = fbm(round, b, 23, 22, 5);
      const clouds = 0.35 + 1.35 * smooth(0.28, 0.78, mottle);
      // Dust. It is pulled about (the lanes are ragged, and fork), it lies close in to the middle of the
      // band, and it is thickest in the great rift, which runs to one side of the middle toward the core.
      const wx = fbm(round, b, 41, 9, 3) - 0.5, wy = fbm(round, b, 47, 9, 3) - 0.5;
      const veins = fbm(round + wx * 0.014, b + wy * 0.11, 53, 16, 5, 3.2);
      const wisps = fbm(round + wy * 0.01, b + wx * 0.08, 59, 44, 4, 2.2);
      const lane = smooth(0.46, 0.66, veins * 0.75 + wisps * 0.25);
      const riftAt = 0.018 + 0.04 * Math.sin(l * 1.0 + 0.4) + (wx + wy) * 0.05;
      const rift = bell(bb - riftAt, 0.03 + 0.035 * toward) * (0.5 + 0.5 * smooth(0.15, 0.6, toward + bell(wrap(l - CLOUD_A), 0.5)));
      const veil = bell(bb, 0.11) * 0.42;
      let d = lane * clamp(rift * 1.25 + veil);
      // (and threads of it, finer than the lanes: drawn along the edges of a finer noise, close in to the rift)
      const fine = fbm(round + wx * 0.02, b + wy * 0.06, 61, 90, 3, 2.4);
      const thread = smooth(0.8, 0.97, 1 - Math.abs(2 * fine - 1)) * bell(bb - riftAt * 0.6, 0.1);
      d = Math.max(d, thread * 0.6 * (0.3 + 0.7 * smooth(0.3, 0.6, veins)));
      for (const [cl, cb, cr, ck] of COALSACKS) {
        const x = wrap(l - cl) * Math.cos(b), y = b - cb;
        const r2 = (x * x + y * y) / (cr * cr);
        if (r2 < 6) d = Math.max(d, ck * Math.exp(-r2 * (0.7 + 0.9 * wisps)) * smooth(0.2, 0.5, veins + 0.25));
      }
      d = clamp(d);
      // Gas, glowing: each patch in its own colour, ragged, and thinned by whatever dust is in front of it.
      // And along the middle of the band, wherever the star clouds are thick, a faint magenta in among them.
      let er = 0, eg = 0, eb = 0;
      for (const [nl, nb, nr, nk, hue] of NEBULAE) {
        const x = wrap(l - nl) * Math.cos(b), y = b - nb;
        const r2 = (x * x + y * y) / (nr * nr);
        if (r2 >= 8) continue;
        const k = nk * Math.exp(-r2) * (0.3 + 1.1 * wisps) * (0.45 + 0.9 * smooth(0.3, 0.7, veins));
        er += k * GLOW[hue][0];
        eg += k * GLOW[hue][1];
        eb += k * GLOW[hue][2];
      }
      const flush = smooth(0.5, 0.78, fbm(round, b, 97, 20, 4, 1.8)) * bell(bb, 0.07) * along * 0.5;
      er += flush * 0.95;
      eg += flush * 0.2;
      eb += flush * 0.78;
      const o = j * fw + i;
      const light = disc * clouds + bulge * (0.75 + 0.5 * mottle) + skirt;
      stars[o] = clamp(light * 0.7);
      dust[o] = d;
      // Its colour. The arms are a cool white; some of the great clouds are violet; where the stars are young
      // (the brightest knots, away from the core) it is blue; toward the core it is amber; and along the edges
      // of the dust, where the light comes through thinned, it is rust.
      const warm = clamp(bulge * 0.85 + 0.3 * Math.pow(toward, 3));
      const violet = smooth(0.42, 0.66, fbm(round, b, 89, 9, 3, 1.3)) * (1 - warm);
      const young = smooth(0.6, 0.84, mottle) * (1 - 0.9 * toward * toward) * (1 - warm);
      const rust = d * (1 - d) * 4;
      // (each is mixed in over what is there, in this order: violet, blue, amber, rust)
      const kv = violet * 0.9, ky = young * 0.85, kr = rust * 0.7;
      let hr = 0.72 + (0.8 - 0.72) * kv, hg = 0.82 + (0.5 - 0.82) * kv, hb = 1;
      hr += (0.4 - hr) * ky;
      hg += (0.68 - hg) * ky;
      hr += (1 - hr) * warm;
      hg += (0.76 - hg) * warm;
      hb += (0.44 - hb) * warm;
      hr += (1 - hr) * kr;
      hg += (0.48 - hg) * kr;
      hb += (0.3 - hb) * kr;
      const v = tone(light * (1 - 0.88 * d));
      const thin = 0.55 * (1 - 0.6 * d);
      R[o] = v * hr + er * thin;
      G[o] = v * hg + eg * thin;
      B[o] = v * hb + eb * thin;
    }
    if ((j & 7) === 7) yield ((j - j0) / (j1 - j0)) * 0.7;
  }

  // the picture, at full size: the band blown up to it, and a grain laid over it
  const data = new Uint8Array(w * h * 4);
  for (let k = 3; k < data.length; k += 4) data[k] = 255;
  const y0 = j0 * 2 + 1, y1 = j1 * 2 - 1;
  for (let y = y0; y < y1; y++) {
    const fy = (y + 0.5) / 2 - 0.5;
    const ja = Math.floor(fy), ty = fy - ja;
    const ra = ja * fw, rb = Math.min(fh - 1, ja + 1) * fw;
    // (the band is let down gently to nothing at the top and bottom of what was painted)
    const fade = smooth(0, 14, y - y0) * smooth(0, 14, y1 - 1 - y);
    for (let x = 0; x < w; x++) {
      const fx = (x + 0.5) / 2 - 0.5;
      const ia = Math.floor(fx), tx = fx - ia;
      const i0 = (ia + fw) % fw, i1 = (ia + 1) % fw;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const at = (f: Float32Array) => f[ra + i0] * w00 + f[ra + i1] * w10 + f[rb + i0] * w01 + f[rb + i1] * w11;
      const r = at(R) * fade, g = at(G) * fade, b = at(B) * fade;
      if (r + g + b < 0.004) continue;
      // the grain: stars almost told apart. One place in a dozen has a brighter one in it (a little brighter:
      // it is still part of the glow, and the stars proper are scattered over it).
      const gr = hash(x, y, 71);
      const speck = gr > 0.92 ? 1.2 + 22 * (gr - 0.92) * hash(x, y, 73) : 0.8 + 0.42 * hash(x, y, 79);
      const o = (y * w + x) * 4;
      data[o] = Math.min(255, r * speck * 255);
      data[o + 1] = Math.min(255, g * speck * 255);
      data[o + 2] = Math.min(255, b * speck * 255);
    }
    if ((y & 31) === 31) yield 0.7 + ((y - y0) / (y1 - y0)) * 0.28;
  }

  // what is off the band
  for (const [sl, sb, long, ratio, tilt, bright, tint] of SMUDGES) {
    const cs = Math.cos(tilt), sn = Math.sin(tilt);
    const reach = long * 3.2;
    const ya = Math.max(0, Math.floor(((sb - reach) / Math.PI + 0.5) * h)), yb = Math.min(h - 1, Math.ceil(((sb + reach) / Math.PI + 0.5) * h));
    const span = Math.ceil(((reach / Math.max(0.2, Math.cos(sb))) / TAU) * w);
    const xc = Math.round((sl / TAU) * w);
    for (let y = ya; y <= yb; y++) {
      const b = ((y + 0.5) / h - 0.5) * Math.PI;
      for (let dx = -span; dx <= span; dx++) {
        const x = (((xc + dx) % w) + w) % w;
        const px = ((dx / w) * TAU + (xc / w) * TAU - sl) * Math.cos(b), py = b - sb;
        const u = (px * cs + py * sn) / long, v = (-px * sn + py * cs) / (long * ratio);
        const r2 = u * u + v * v;
        if (r2 > 9) continue;
        // a soft body, ragged at the edge, with a small brighter middle: faint, as they are (each is found
        // by looking a little to one side of it)
        const rag = 0.5 + 1.0 * noise(x / 7, y / 7, 97, 4096);
        const k = bright * (Math.exp(-r2 * 1.1) * rag + 0.7 * Math.exp(-r2 * 14)) * (0.8 + 0.4 * hash(x, y, 83));
        const o = (y * w + x) * 4;
        data[o] = Math.min(255, data[o] + k * tint[0] * 255);
        data[o + 1] = Math.min(255, data[o + 1] + k * tint[1] * 255);
        data[o + 2] = Math.min(255, data[o + 2] + k * tint[2] * 255);
      }
    }
  }
  yield 1;
  return { data, w, h, stars, dust };
}

/* ---- the stars ------------------------------------------------------------------ */

export interface StarField {
  /** how many there are */
  n: number;
  /** where each is, as a unit vector in the band's own frame: x toward l = 0, y toward l = 90 degrees, z its pole */
  dir: Float32Array;
  /** size in pixels, a number of its own (0..6.283), brightness */
  attr: Float32Array;
  /** How deep a night each needs before it shows, 0..1. They are in this order, the brightest first, so
   *  that a sky that is only half out need draw only the first of them (see `count`). */
  need: Float32Array;
}

/** A seeded dice (the same one the engine has), so that this file can stand alone. */
function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The faintest and brightest a star here can be, as an astronomer counts (bigger is fainter). */
const MAG_BRIGHT = 1.2;
const MAG_FAINT = 7.4;

/** Scatter the stars: `all` of them anywhere in the sky, and `band` more that go by the picture (thick
 *  where the Milky Way is bright, thin where its dust is). Every time the eye can reach a magnitude
 *  fainter there are about three times as many: so a very great many faint ones, and few bright. */
export function scatter(pic: SkyPicture, all = 22000, band = 34000, seed = 1917): StarField {
  const r = dice(seed);
  const KNOT = 27;
  const n = all + band + KNOT;
  const dir = new Float32Array(n * 3);
  const mag = new Float32Array(n);
  /** a star whose colour is not left to chance: its own number, or -1 */
  const own = new Float32Array(n).fill(-1);
  const drawMag = (lo: number, hi: number) => {
    const a = Math.pow(10, 0.45 * lo), b = Math.pow(10, 0.45 * hi);
    return Math.log10(a + r() * (b - a)) / 0.45;
  };
  for (let i = 0; i < all; i++) {
    const z = r() * 2 - 1;
    const a = r() * TAU;
    const k = Math.sqrt(1 - z * z);
    dir.set([Math.cos(a) * k, Math.sin(a) * k, z], i * 3);
    mag[i] = drawMag(MAG_BRIGHT, MAG_FAINT);
  }
  const fw = pic.w >> 1, fh = pic.h >> 1;
  for (let i = all; i < n; ) {
    // somewhere near the band; kept more often where the picture says the stars are thick and the dust thin
    const l = r() * TAU;
    const b = (r() + r() + r() - 1.5) * 0.52;
    const o = Math.min(fh - 1, Math.floor((b / Math.PI + 0.5) * fh)) * fw + Math.min(fw - 1, Math.floor((l / TAU) * fw));
    const clear = 1 - 0.94 * pic.dust[o];
    if (r() > (0.04 + pic.stars[o]) * clear * clear * Math.cos(b)) continue;
    const k = Math.cos(b);
    dir.set([Math.cos(l) * k, Math.sin(l) * k, Math.sin(b)], i * 3);
    mag[i] = drawMag(4.4, 8.2);
    i++;
  }
  // The knot (CLUSTER): seven bright enough to count, close together, and twenty more round them. All of
  // them blue-white: their numbers are picked for it (night.ts takes a star's colour from its number).
  // (They have a dice of their own, so that no other star in the sky moves for their being there.)
  const kr = dice(seed + 77);
  for (let i = all + band, q = 0; i < n; i++, q++) {
    const bright = q < 7;
    const far = CLUSTER[2] * (bright ? 0.3 + 0.7 * Math.sqrt(kr()) : 0.6 + 2.4 * kr());
    const a = kr() * TAU;
    const b = CLUSTER[1] + Math.sin(a) * far, l = CLUSTER[0] + (Math.cos(a) * far) / Math.cos(CLUSTER[1]);
    const k = Math.cos(b);
    dir.set([Math.cos(l) * k, Math.sin(l) * k, Math.sin(b)], i * 3);
    mag[i] = bright ? 2.9 + q * 0.28 + kr() * 0.2 : 5 + kr() * 2.3;
    own[i] = (Math.floor(kr() * 44) + 0.85) / 7.31;
  }
  // brightest first
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => mag[a] - mag[b]);
  const out: StarField = { n, dir: new Float32Array(n * 3), attr: new Float32Array(n * 3), need: new Float32Array(n) };
  order.forEach((from, to) => {
    const m = mag[from];
    out.dir.set(dir.subarray(from * 3, from * 3 + 3), to * 3);
    // (the eye does not see a hundred times the light as a hundred times as bright: the range is drawn in)
    out.attr.set([m < 2.3 ? 2 : 1, own[from] >= 0 ? own[from] : r() * TAU, 1.15 * Math.pow(10, -0.19 * (m - MAG_BRIGHT))], to * 3);
    out.need[to] = (m - MAG_BRIGHT) / (MAG_FAINT - MAG_BRIGHT);
  });
  return out;
}

/** How many of a field's stars a night `depth` deep can show (they are in order of need). */
export function count(field: StarField, depth: number) {
  let lo = 0, hi = field.n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (field.need[mid] <= depth) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
