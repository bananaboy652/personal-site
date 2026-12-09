// The pilot of the Switchback's ski plane: the one person on the airfield.
// An older man, weathered, with a grey moustache; a leather flying cap with
// the flaps down and his goggles pushed up on it, a sheepskin-collared jacket,
// a scarf the colour of his aeroplane, wool trousers into tall boots, mitts.
// He stands by his fire with his hands in his pockets.
//
// He is made from the same parts as everybody else (body.ts), so he stands,
// sits and looks about as they do. He is nobody's look to try on: he is not in
// the list of looks (looks.ts), only hung on a figure by the airfield.
import type { Atlas, FaceState, Kit, Look, V3 } from '../engine/figure';
import { type RGB, clamp, hash2 } from '../engine/math';
import { type Build, Z_LOFT, along, arms, legs, mix, mul, patches, rgb, seat, skeleton, spike, up } from './body';

const C = {
  skin: '#e2b08f', blush: '#d4826e', eye: '#2a2020', lip: '#9a5a50', grey: '#b9b6ae',
  leather: '#70482f', fleece: '#e9dfc6', knit: '#3a2c24', scarf: '#e0642f',
  wool: '#3e4239', boot: '#2b2320', cap: '#5c3d2a', glass: '#1e2b36', rim: '#b3a688',
};

// (the same lengths as the others, a little heavier in the shoulder)
const BUILD: Build = {
  waist: 0.13, chest: 0.31, shoulder: 0.19, shoulderY: 0.248, upper: 0.245, fore: 0.228,
  hip: 0.09, hipDrop: 0.05, thigh: 0.385, shin: 0.375, ankle: 0.085, paw: 1,
  tail: [], tailAt: [0, 0.03, 0.085], ear: [0.078, 0.228, 0.02],
};

const EYE: Record<string, string[]> = {
  neutral: ['....', '.g#.', '.##.', '....', '....'],
  happy: ['....', '.##.', '#..#', '....', '....'],
  focus: ['....', '####', '.##.', '....', '....'],
  surprised: ['.##.', '#g##', '.##.', '....', '....'],
  sleepy: ['....', '....', '####', '....', '....'],
  shut: ['....', '....', '####', '....', '....'],
};

/** His face: lined a little, eyes that have looked at a lot of weather, and a moustache over the mouth. */
function drawFace(atlas: Atlas, f: FaceState) {
  const skin = rgb(C.skin);
  const blush = rgb(C.blush);
  const dark = rgb(C.eye);
  const grey = rgb(C.grey);
  const lip = rgb(C.lip);
  const [w] = atlas.size('face');
  const cx = (w - 1) / 2;
  atlas.paint('face', (x, y) => {
    // (the cap's shade on his brow; cold in the cheeks and the nose)
    let c: RGB = y < 5 ? mul(skin, 0.86) : skin;
    const bx = (Math.abs(x - cx) - 7.5) / 2.8;
    const by = (y - 12) / 1.6;
    if (bx * bx + by * by < 1) c = mix(c, blush, 0.5);
    if (Math.abs(x - cx) < 1.6 && y >= 10 && y <= 12) c = mix(c, blush, 0.35);
    // a line or two at the corner of each eye
    if (y === 9 && (Math.abs(x - cx) === 9 || Math.abs(x - cx) === 10)) c = mul(c, 0.9);
    const fleck = hash2(x, y, 17) > 0.93 ? 0.97 : 1;
    return [c[0] * fleck, c[1] * fleck, c[2] * fleck, 1];
  });
  const key: Record<string, [number, number, number]> = { '#': [dark[0], dark[1], dark[2]], g: [0.96, 0.95, 0.92] };
  const rows = (name: string) => EYE[name] ?? EYE.neutral;
  const left = f.blink ? rows('shut') : rows(f.face === 'wink' ? 'happy' : f.face);
  const right = f.blink ? rows('shut') : rows(f.face === 'wink' ? 'neutral' : f.face);
  const top = 7 - Math.round(f.look[1]);
  const eye = (bits: string[], mid: number) => {
    const x0 = Math.round(mid - 1.5 + f.look[0]);
    bits.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) if (key[row[i]]) atlas.dot('face', x0 + i, top + r, key[row[i]]);
    });
  };
  eye(left, cx - 5);
  eye(right, cx + 5);
  // brows: grey, and heavy
  const lift = f.face === 'surprised' ? -1 : f.face === 'focus' ? 1 : 0;
  for (const s of [-1, 1]) for (let i = -2; i <= 1; i++) atlas.dot('face', Math.round(cx + s * (5.5 - i)), 6 + lift, [grey[0] * 0.9, grey[1] * 0.9, grey[2] * 0.9]);
  // the moustache: a grey bar that droops at its ends; the mouth shows under it when it opens
  const g: [number, number, number] = [grey[0], grey[1], grey[2]];
  for (let x = 11; x <= 20; x++) atlas.dot('face', x, 14, g);
  for (let x = 10; x <= 21; x++) atlas.dot('face', x, 15, x % 3 === 0 ? [g[0] * 0.86, g[1] * 0.86, g[2] * 0.86] : g);
  for (const x of [10, 21]) atlas.dot('face', x, 16, [g[0] * 0.86, g[1] * 0.86, g[2] * 0.86]);
  const m: [number, number, number] = [lip[0] * 0.7, lip[1] * 0.6, lip[2] * 0.6];
  if (f.mouth > 0 || f.face === 'surprised') {
    const wide = f.mouth === 2 ? 2 : 1;
    for (let y = 0; y < (f.mouth === 1 ? 1 : 2); y++) for (let x = 16 - wide; x <= 15 + wide; x++) atlas.dot('face', x, 16 + y, m);
  } else if (f.face === 'happy' || f.face === 'wink') {
    for (const [x, y] of [[12, 16], [13, 17], [14, 17], [15, 17], [16, 17], [17, 17], [18, 17], [19, 16]]) atlas.dot('face', x, y, [lip[0], lip[1], lip[2]]);
  } else for (let x = 14; x <= 17; x++) atlas.dot('face', x, 16, [lip[0], lip[1], lip[2]]);
  atlas.touch();
}

function build(kit: Kit) {
  const b = BUILD;
  skeleton(kit, b);
  const A = kit.atlas;
  patches(A);
  // (what a furred body keeps its coat in is sheepskin here: nubbly, cream)
  A.paint('fur', (x, y) => {
    const v = 0.88 + hash2(x >> 1, y >> 1, 3) * 0.14 + (hash2(x, y, 5) > 0.85 ? -0.07 : 0);
    return [v, v * 0.985, v * 0.95];
  });
  drawFace(A, { face: 'neutral', blink: false, mouth: 0, look: [0, 0] });
  const skin = rgb(C.skin);
  const leather = rgb(C.leather);
  const fleece = rgb(C.fleece);
  const knit = rgb(C.knit);
  const wool = rgb(C.wool);
  const boot = rgb(C.boot);
  const cloth = A.uv('cloth');
  const fleeceUv = A.uv('fur');
  const knitUv = A.uv('knit');

  /* wool trousers, into tall boots with a turn of sheepskin at the top */
  seat(kit, b, wool, 1.06, cloth, mul(boot, 1.1));
  legs(kit, b, { cloth: wool, bag: 1.06, clothUv: cloth, hem: 0.56, fur: boot });
  for (const s of ['L', 'R'] as const) {
    const sh = kit.on(`shin${s}`);
    const S = b.shin;
    sh.loft([up(-S * 0.42, 0.074, 0.078, fleece), up(-S * 0.5, 0.076, 0.08, fleece), up(-S * 0.52, 0.064, 0.068, boot), up(-S * 0.8, 0.058, 0.062, boot), up(-S - 0.012, 0.056, 0.06, mul(boot, 0.9))], { sides: 6, uv: fleeceUv, start: 'flat', end: 'round' });
    const f = kit.on(`foot${s}`);
    const y0 = -b.ankle;
    const [heel, toe, w] = [0.07, -0.21, 0.056];
    // the sole, and the boot over it: high at the ankle, round at the toe
    f.loft([along(heel + 0.004, w * 0.84, 0.015, mul(boot, 0.6), 0, y0 + 0.015), along(heel * 0.3, w * 1.02, 0.015, mul(boot, 0.7), 0, y0 + 0.015), along(toe * 0.6, w * 1.08, 0.015, mul(boot, 0.7), 0, y0 + 0.015), along(toe, w * 0.88, 0.014, mul(boot, 0.66), 0, y0 + 0.014)], { ...Z_LOFT, sides: 6, sq: 3, start: 'round', end: 'round', bulge: 0.012 });
    f.loft(
      [along(heel, w * 0.66, 0.034, boot, 0, y0 + 0.058), along(heel * 0.3, w * 0.86, 0.044, boot, 0, y0 + 0.068), along(-0.04, w * 0.92, 0.038, boot, 0, y0 + 0.062), along(toe * 0.6, w * 0.98, 0.03, mul(boot, 1.08), 0, y0 + 0.054), along(toe + 0.006, w * 0.78, 0.022, mul(boot, 1.12), 0, y0 + 0.046)],
      { ...Z_LOFT, sides: 6, sq: 2.4, start: 'round', end: 'round', bulge: 0.014 },
    );
    f.loft([up(y0 + 0.08, 0.05, 0.054, boot, 0, 0.01), up(0.03, 0.056, 0.06, boot)], { sides: 6 });
  }

  /* the jacket: leather, hip length, a knitted band at the hem, sheepskin at the collar */
  const c = kit.on('chest');
  const cw = b.shoulder;
  const ch = b.chest;
  c.loft(
    [
      up(-0.085, cw * 0.9, 0.112, mul(knit, 0.85)),
      up(-0.03, cw * 0.92, 0.116, knit),
      up(-0.028, cw * 0.98, 0.124, mul(leather, 0.9)),
      up(0.08, cw * 0.96, 0.122, leather),
      up(ch * 0.55, cw * 1.0, 0.12, leather),
      up(ch * 0.78, cw * 1.08, 0.112, mul(leather, 1.06)),
      up(ch * 0.92, cw * 0.8, 0.092, leather),
      up(ch * 0.99, 0.078, 0.072, mul(leather, 0.8)),
    ],
    { sides: 8, start: 'flat', end: 'flat', sq: 2.3 },
  );
  // (the zip, and a flap over each pocket)
  const front = -0.124;
  const zc: RGB = [0.62, 0.58, 0.5];
  c.quad([0.007, -0.03, front - 0.003], [-0.007, -0.03, front - 0.003], [-0.007, ch * 0.8, -0.115], [0.007, ch * 0.8, -0.115], zc, zc, zc, zc);
  for (const s of [-1, 1]) {
    const d = mul(leather, 0.72);
    c.quad([s * 0.105 + 0.04, 0.015, front - 0.004], [s * 0.105 - 0.04, 0.015, front - 0.004], [s * 0.105 - 0.04, 0.05, front - 0.004], [s * 0.105 + 0.04, 0.05, front - 0.004], d, d, d, d);
  }
  kit.points.pocket = [0.08, -0.03, front + 0.04];
  // the collar, turned up; his neck in it; the scarf between
  c.loft([up(ch * 0.84, 0.128, 0.112, fleece), up(ch * 0.98, 0.124, 0.108, fleece), up(ch * 1.12, 0.1, 0.092, mul(fleece, 0.94))], { sides: 8, uv: fleeceUv, start: 'flat', end: 'open', sq: 2.2 });
  c.loft([up(ch * 0.9, 0.082, 0.078, rgb(C.scarf)), up(ch * 1.1, 0.07, 0.066, mul(rgb(C.scarf), 0.9))], { sides: 6, uv: knitUv, end: 'flat' });
  c.loft([up(ch * 1.0, 0.05, 0.048, mul(skin, 0.86)), up(ch + 0.06, 0.047, 0.045, skin)], { sides: 6 });

  /* long sleeves to a knitted cuff, and mitts */
  arms(kit, b, { fur: knit, sleeve: 2, cloth: leather, loose: 1.16, thick: 0.044 });
  const mitt = mul(leather, 0.82);
  for (const s of ['L', 'R'] as const) {
    const h = kit.on(`hand${s}`);
    h.loft([up(0.016, 0.03, 0.036, knit), up(-0.036, 0.024, 0.046, mitt), up(-0.082, 0.022, 0.044, mitt)], { sides: 6, start: 'round', end: 'flat', sq: 2.6 });
    kit.on(`fing${s}`).loft([up(0.012, 0.022, 0.044, mitt), up(-0.04, 0.02, 0.042, mitt), up(-0.066, 0.015, 0.032, mul(mitt, 0.9))], { sides: 6, sq: 2.4, end: 'round', bulge: 0.008 });
    const t = kit.on(`thumb${s}`);
    t.push().rotateX(0.55);
    t.loft([up(0.016, 0.014, 0.015, mitt), up(-0.05, 0.012, 0.013, mul(mitt, 0.9))], { sides: 5, start: 'round', end: 'round', bulge: 0.007 });
    t.pop();
  }
  kit.measures.hand = 0.085;

  head(kit, skin);
  kit.measures.ear = 0;
}

/** His head: the same skull and face as anybody's, and over it a flying cap: leather, close to the
 *  head, a flap down over each ear lined with sheepskin, a strap hanging, goggles pushed up on the brow. */
function head(kit: Kit, skin: RGB) {
  const h = kit.on('head', 'head');
  const HS = 1.16;
  h.scale(HS);
  const A = kit.atlas;
  const cy = 0.142;
  const shade = mul(skin, 0.88);
  const cap = rgb(C.cap);
  const fleece = rgb(C.fleece);
  const fleeceUv = A.uv('fur');
  const jaw = (q: V3): V3 => [q[0] * (1 - 0.26 * clamp((cy - 0.035 - q[1]) / 0.09)), q[1], q[2]];
  h.loft(
    [along(-0.03, 0.106, 0.118, skin, 0, cy), along(0.02, 0.114, 0.126, skin, 0, cy + 0.004), along(0.07, 0.106, 0.118, shade, 0, cy + 0.006), along(0.104, 0.078, 0.088, shade, 0, cy + 0.004), along(0.124, 0.04, 0.045, shade, 0, cy)],
    { ...Z_LOFT, sides: 10, start: 'open', end: 'round', sq: 2.1, warp: (_i, _k, _a, q) => jaw(q) },
  );
  const spanU = 1.12;
  h.loft(
    [along(-0.03, 0.106, 0.118, undefined, 0, cy), along(-0.055, 0.1, 0.111, undefined, 0, cy - 0.002), along(-0.08, 0.086, 0.099, undefined, 0, cy - 0.006), along(-0.098, 0.062, 0.076, undefined, 0, cy - 0.01), along(-0.108, 0.036, 0.046, undefined, 0, cy - 0.012), along(-0.112, 0.008, 0.01, undefined, 0, cy - 0.012)],
    {
      ...Z_LOFT,
      sides: 10,
      uv: A.uv('face', 0.25),
      end: 'flat',
      sq: 2.1,
      warp: (_i, _k, _a, q) => jaw(q),
      map: (_i, _k, _a, q) => [clamp(0.5 + Math.atan2(q[0], -(q[2] - 0.045)) / (2 * spanU)), clamp((q[1] - 0.045) / 0.2)],
    },
  );
  spike(h, [0, cy - 0.012, -0.104], [0, -0.3, -1], 0.026, 0.018, mul(skin, 1.0), undefined, 0.85);
  // the cap: over the top and the back of the head, down to the brow in front
  const LINE: [number, number][] = [[-0.12, 0.062], [-0.09, 0.066], [-0.06, 0.05], [-0.02, -0.03], [0.03, -0.075], [0.1, -0.09], [0.17, -0.09]];
  const line = (z: number) => {
    for (let i = 0; i < LINE.length - 1; i++) if (z <= LINE[i + 1][0]) return cy + LINE[i][1] + ((LINE[i + 1][1] - LINE[i][1]) * clamp((z - LINE[i][0]) / (LINE[i + 1][0] - LINE[i][0])));
    return cy + LINE[LINE.length - 1][1];
  };
  h.loft(
    [along(-0.108, 0.072, 0.092, mul(cap, 1.12), 0, cy - 0.008), along(-0.088, 0.105, 0.119, mul(cap, 1.1), 0, cy - 0.006), along(-0.05, 0.122, 0.133, mul(cap, 1.05), 0, cy - 0.002), along(0.0, 0.134, 0.144, cap, 0, cy + 0.006), along(0.06, 0.132, 0.142, mul(cap, 0.92), 0, cy + 0.004), along(0.108, 0.102, 0.112, mul(cap, 0.84), 0, cy), along(0.14, 0.05, 0.056, mul(cap, 0.78), 0, cy - 0.004)],
    { ...Z_LOFT, sides: 10, start: 'flat', end: 'round', sq: 2.1, warp: (_i, _k, _a, q) => [q[0], Math.max(q[1], line(q[2])), q[2]] },
  );
  // a seam over the crown, front to back
  h.loft([along(-0.1, 0.012, 0.006, mul(cap, 0.7), 0, cy + 0.118), along(0.0, 0.012, 0.006, mul(cap, 0.7), 0, cy + 0.151), along(0.1, 0.012, 0.006, mul(cap, 0.66), 0, cy + 0.112)], { ...Z_LOFT, sides: 4, start: 'flat', end: 'flat' });
  // the flaps: down over each ear to below the jaw, sheepskin showing at their edges, a strap hanging from one
  for (const side of [-1, 1]) {
    h.loft([{ c: [side * 0.118, cy + 0.02, 0.012], rx: 0.016, ry: 0.058 }, { c: [side * 0.123, cy - 0.06, 0.008], rx: 0.016, ry: 0.052 }, { c: [side * 0.112, cy - 0.125, 0.002], rx: 0.014, ry: 0.034 }], { sides: 6, ax: [1, 0, 0], ay: [0, 0, 1], col: cap, start: 'flat', end: 'round', bulge: 0.012 });
    h.loft([{ c: [side * 0.112, cy + 0.0, -0.04], rx: 0.012, ry: 0.014 }, { c: [side * 0.115, cy - 0.11, -0.03], rx: 0.011, ry: 0.012 }], { sides: 5, ax: [1, 0, 0], ay: [0, 0, 1], col: fleece, uv: fleeceUv, start: 'round', end: 'round' });
  }
  h.loft([{ c: [-0.112, cy - 0.13, 0.0], rx: 0.006, ry: 0.012 }, { c: [-0.105, cy - 0.2, -0.012], rx: 0.005, ry: 0.01 }], { sides: 4, ax: [1, 0, 0], ay: [0, 0, 1], col: mul(cap, 0.7), end: 'flat' });
  // the goggles, pushed up: two round glasses in metal rims on the front of the cap, a strap round it
  const glass = rgb(C.glass);
  const rim = rgb(C.rim);
  for (const side of [-1, 1]) {
    const at: V3 = [side * 0.047, cy + 0.088, -0.106];
    h.loft([{ c: at, rx: 0.036, ry: 0.03, col: rim }, { c: [at[0], at[1] + 0.006, at[2] - 0.016], rx: 0.034, ry: 0.028, col: rim }, { c: [at[0], at[1] + 0.006, at[2] - 0.017], rx: 0.027, ry: 0.022, col: glass }], { sides: 8, ax: [1, 0, 0], ay: [0, 1, -0.35], end: 'flat' });
  }
  h.loft([along(-0.06, 0.124, 0.02, mul(rim, 0.5), 0, cy + 0.082), along(0.02, 0.137, 0.02, mul(rim, 0.45), 0, cy + 0.07), along(0.1, 0.11, 0.02, mul(rim, 0.4), 0, cy + 0.05)], { ...Z_LOFT, sides: 8, start: 'open', end: 'open', sq: 2.1 });
  kit.points.eye = [0, (cy + 0.008) * HS, -0.108 * HS];
  kit.points.crown = [0, (cy + 0.156) * HS, 0];
}

/** The pilot, as a look for a figure. (`role` is only a label here: see the top of this file.) */
export const PILOT: Look = {
  id: 'pilot',
  role: 'visitor',
  name: 'The pilot',
  note: 'The bush pilot of the Switchback: flying cap and goggles, a grey moustache, a sheepskin-collared leather jacket, a scarf the orange of his aeroplane, tall boots.',
  eyeHeight: 1.52,
  shine: 0.8,
  skin: C.skin,
  // (what is over his brow, for the small picture of him when he talks: his cap)
  hair: C.cap,
  palette: [['skin', C.skin], ['moustache', C.grey], ['cap', C.cap], ['jacket', C.leather], ['collar', C.fleece], ['scarf', C.scarf], ['trousers', C.wool], ['boots', C.boot]],
  build,
  face: (atlas, f) => drawFace(atlas, f),
};
