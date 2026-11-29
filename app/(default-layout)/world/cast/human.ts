// The site's owner as a person: the same build as his sona (cast/will.ts) in
// the same clothes (cast/outfit.ts), with a head of brown hair that falls
// across his forehead to one side, a plain friendly face, and trainers where
// the paws were. He sits, lounges and lies wherever the sona does: the joints
// are the same ones, less a tail.
import type { Atlas, FaceState, Kit, Look, Rect, V3 } from '../engine/figure';
import { type RGB, clamp, hash2, lerp } from '../engine/math';
import { type Build, Z_LOFT, along, arms, bareArms, handheld, mix, mul, patches, playScreen, rgb, skeleton, spike, torso, up } from './body';
import { OUTFIT, type Outfit, cargos, paintOutfit, shirt, sleeves } from './outfit';

export interface Person {
  id: string;
  name: string;
  note: string;
  skin: string;
  blush: string;
  hair: string;
  eye: string;
  lip: string;
  /** trainers: the upper, the sole and toe cap, a tab of colour at the heel; and the sock above them */
  shoe: string;
  sole: string;
  tab: string;
  sock: string;
  /** how big the head is against the body */
  head: number;
  /** which way the fringe is swept: -1 to his left, 1 to his right */
  sweep: number;
}

// (the sona's lengths, so that every seat he has been given fits; a little broader across the shoulders)
const BUILD: Build = {
  waist: 0.13,
  chest: 0.31,
  shoulder: 0.178,
  shoulderY: 0.248,
  upper: 0.245,
  fore: 0.228,
  hip: 0.086,
  hipDrop: 0.05,
  thigh: 0.385,
  shin: 0.375,
  ankle: 0.085,
  paw: 1,
  tail: [],
  tailAt: [0, 0.03, 0.085],
  ear: [0.078, 0.228, 0.02],
};

/* ---- the face -------------------------------------------------------------------- */

// one eye, as rows of texels: # the dark of it, g a glint. Dots, as he draws himself.
const EYE: Record<string, string[]> = {
  neutral: ['....', '.g#.', '.##.', '.##.', '....'],
  happy: ['....', '.##.', '#..#', '....', '....'],
  focus: ['....', '####', '.##.', '.##.', '....'],
  surprised: ['.##.', '#g##', '####', '.##.', '....'],
  sleepy: ['....', '....', '####', '.##.', '....'],
  shut: ['....', '....', '####', '....', '....'],
};

/** Draw the face: skin, a little colour in the cheeks, dot eyes under short brows, a mouth. */
function drawFace(atlas: Atlas, p: Person, f: FaceState) {
  const skin = rgb(p.skin);
  const blush = rgb(p.blush);
  const dark = rgb(p.eye);
  const hair = rgb(p.hair);
  const lip = rgb(p.lip);
  const [w] = atlas.size('face');
  const cx = (w - 1) / 2;
  atlas.paint('face', (x, y) => {
    // the shade of his hair on his brow, colour in the cheeks
    let c: RGB = y < 4 ? mul(skin, 0.9) : y < 6 ? mul(skin, 0.95) : skin;
    const bx = (Math.abs(x - cx) - 7.5) / 2.6;
    const by = (y - 12) / 1.5;
    const b = bx * bx + by * by;
    if (b < 1) c = mix(c, blush, b < 0.45 ? 0.55 : 0.3);
    const fleck = hash2(x, y, 13) > 0.93 ? 0.975 : 1;
    return [c[0] * fleck, c[1] * fleck, c[2] * fleck, 1];
  });
  const key: Record<string, [number, number, number]> = { '#': [dark[0], dark[1], dark[2]], g: [0.98, 0.97, 0.94] };
  const rows = (name: string) => EYE[name] ?? EYE.neutral;
  const left = f.blink ? rows('shut') : rows(f.face === 'wink' ? 'happy' : f.face);
  const right = f.blink ? rows('shut') : rows(f.face === 'wink' ? 'neutral' : f.face);
  // (the whole eye goes the way he is looking)
  const top = 7 - Math.round(f.look[1]);
  const eye = (bits: string[], mid: number) => {
    const x0 = Math.round(mid - 1.5 + f.look[0]);
    bits.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) if (key[row[i]]) atlas.dot('face', x0 + i, top + r, key[row[i]]);
    });
  };
  eye(left, cx - 5);
  eye(right, cx + 5);
  // brows: a short dash of his hair's colour over each eye; up in surprise, down in thought or when he is drowsy
  const brow: [number, number, number] = [hair[0] * 0.8, hair[1] * 0.8, hair[2] * 0.8];
  const lift = f.face === 'surprised' ? -1 : f.face === 'focus' || f.face === 'sleepy' ? 1 : 0;
  for (const s of [-1, 1]) {
    for (let i = -1; i <= 1; i++) atlas.dot('face', Math.round(cx + s * (5.5 - i)), 6 + lift, brow);
  }
  // the mouth: a line with its corners turned up; open when he speaks or is startled; a grin when he is pleased
  const m: [number, number, number] = [lip[0] * 0.72, lip[1] * 0.6, lip[2] * 0.6];
  const pink: [number, number, number] = [0.86, 0.46, 0.47];
  const glad = f.face === 'happy' || f.face === 'wink';
  const put = (x: number, y: number, c: [number, number, number]) => atlas.dot('face', x, y, c);
  if (f.mouth > 0 || f.face === 'surprised') {
    const wide = f.mouth === 2 ? 2 : 1;
    const tall = f.mouth === 1 ? 1 : 2;
    for (let y = 0; y < tall; y++) for (let x = 16 - wide; x <= 15 + wide; x++) put(x, 15 + y, m);
    if (f.mouth === 2) for (let x = 15; x <= 16; x++) put(x, 16, pink);
  } else if (glad) {
    for (let x = 13; x <= 18; x++) put(x, 15, m);
    for (let x = 14; x <= 17; x++) put(x, 16, pink);
    put(12, 14, m);
    put(19, 14, m);
  } else {
    for (const [x, y] of [[13, 15], [14, 16], [15, 16], [16, 16], [17, 16], [18, 15]]) put(x, y, [lip[0], lip[1], lip[2]]);
  }
  atlas.touch();
}

/* ---- the body ---------------------------------------------------------------------- */

function build(kit: Kit, p: Person, o: Outfit) {
  const b = BUILD;
  skeleton(kit, b);
  const A = kit.atlas;
  patches(A);
  paintOutfit(A, o);
  const skin = rgb(p.skin);
  const shade = mul(skin, 0.88);
  const hair = rgb(p.hair);
  // (he has no coat: the patch a furred body keeps its fur in is strands of hair here, running the way a lock does)
  A.paint('fur', (x, y) => {
    const v = 0.86 + hash2(x, 0, 3) * 0.2 + (hash2(x, y, 5) > 0.9 ? -0.08 : 0);
    return [v, v * 0.985, v * 0.97];
  });
  drawFace(A, p, { face: 'neutral', blink: false, mouth: 0, look: [0, 0] });
  playScreen(A, 0);
  const strands = A.uv('fur');

  /* his cargos, and trainers under them */
  cargos(kit, b, rgb(p.sock), undefined, o);
  shoes(kit, b, p);

  /* his T-shirt, and a neck out of it */
  shirt(kit, b, o);
  const c = kit.on('chest');
  const ch = b.chest;
  c.loft([up(ch * 0.9, 0.05, 0.048, shade), up(ch + 0.05, 0.047, 0.045, skin)], { sides: 6 });

  /* bare arms from the sleeves, and hands */
  arms(kit, b, { fur: skin, ...sleeves(kit, o), thick: 0.041, bare: true });
  hands(kit, b, skin);
  // (and what is under the shirt, for when it is off: he gets in the bath)
  torso(kit, b, { skin });
  bareArms(kit, b, { fur: skin, ...sleeves(kit), thick: 0.041, bare: true });

  head(kit, p, { skin, shade, hair, strands });

  /* what he plays on */
  handheld(kit, rgb(o.console), rgb(p.tab));
  // (no ears to duck under a roof with)
  kit.measures.ear = 0;
}

/** Both hands: a palm, four fingers and a thumb. The joints are a paw's: the fingers bend as one. A hand
 *  hangs with its palm toward the body; the thumb is on its front edge. */
function hands(kit: Kit, b: Build, skin: RGB) {
  const dark = mul(skin, 0.9);
  const thick = 0.015;
  const wide = 0.043;
  const long = 0.082 * b.paw;
  for (const s of ['L', 'R'] as const) {
    const h = kit.on(`hand${s}`);
    h.loft([up(0.014, thick * 0.8, wide * 0.6, skin), up(-long * 0.45, thick, wide, skin), up(-long, thick * 0.92, wide * 0.96, dark)], { sides: 6, start: 'round', end: 'flat', sq: 2.6 });
    // four fingers side by side, the first (nearest the thumb) to the little one
    const f = kit.on(`fing${s}`);
    const fw = (wide * 2) / 4;
    [0.92, 1, 0.94, 0.76].forEach((len, i) => {
      const L = 0.07 * len;
      f.push().translate(0, 0, -wide + fw * (i + 0.5));
      f.loft([up(0.012, thick * 0.8, fw * 0.46, skin), up(-L * 0.55, thick * 0.74, fw * 0.44, skin), up(-L, thick * 0.6, fw * 0.38, dark)], { sides: 4, twist: 0.5, sq: 2.2, end: 'round', bulge: 0.006 });
      f.pop();
    });
    const t = kit.on(`thumb${s}`);
    t.push().rotateX(0.55);
    t.loft([up(0.016, thick * 0.85, 0.0125, skin), up(-0.05, thick * 0.7, 0.0105, dark)], { sides: 5, start: 'round', end: 'round', bulge: 0.007 });
    t.pop();
  }
  kit.measures.hand = 0.085 * b.paw;
  // (how far the face of the palm stands off the middle of the hand: what it holds lies against that)
  kit.measures.palm = thick;
}

/** Both feet, in trainers: a pale sole and toe cap, a dark upper with pale laces, a tab of colour at the
 *  heel, a sock up into the trouser leg. A foot runs forward (-Z) from its ankle; the sole is `ankle`
 *  below the joint. */
function shoes(kit: Kit, b: Build, p: Person) {
  const upper = rgb(p.shoe);
  const sole = rgb(p.sole);
  const tab = rgb(p.tab);
  const sock = rgb(p.sock);
  const y0 = -b.ankle;
  const heel = 0.068;
  const toe = -0.2;
  const w = 0.052;
  for (const s of ['L', 'R'] as const) {
    const f = kit.on(`foot${s}`);
    // the sole: a slab, a little wider than the shoe
    f.loft(
      [along(heel + 0.004, w * 0.82, 0.013, mul(sole, 0.88), 0, y0 + 0.013), along(heel * 0.3, w * 1.0, 0.013, sole, 0, y0 + 0.013), along(toe * 0.6, w * 1.07, 0.013, sole, 0, y0 + 0.013), along(toe, w * 0.84, 0.012, mul(sole, 0.95), 0, y0 + 0.012)],
      { ...Z_LOFT, sides: 6, sq: 3, start: 'round', end: 'round', bulge: 0.012 },
    );
    // the upper: high round the ankle, low over the toes; its heel and its toe cap are the other colours
    f.loft(
      [
        along(heel, w * 0.62, 0.03, tab, 0, y0 + 0.052),
        along(heel * 0.62, w * 0.74, 0.037, tab, 0, y0 + 0.059),
        along(heel * 0.62, w * 0.74, 0.037, upper, 0, y0 + 0.059),
        along(heel * 0.2, w * 0.84, 0.04, upper, 0, y0 + 0.062),
        along(-0.04, w * 0.88, 0.033, upper, 0, y0 + 0.055),
        along(toe * 0.58, w * 0.95, 0.024, upper, 0, y0 + 0.046),
        along(toe * 0.58, w * 0.95, 0.024, sole, 0, y0 + 0.046),
        along(toe * 0.84, w * 0.9, 0.019, sole, 0, y0 + 0.041),
        along(toe + 0.008, w * 0.72, 0.015, mul(sole, 0.94), 0, y0 + 0.037),
      ],
      { ...Z_LOFT, sides: 6, sq: 2.4, start: 'round', end: 'round', bulge: 0.012 },
    );
    // laces: a pale strip down the instep
    const lace = mul(sole, 0.97);
    f.quad([0.02, y0 + 0.0935, -0.012], [-0.02, y0 + 0.0935, -0.012], [-0.023, y0 + 0.0725, toe * 0.56], [0.023, y0 + 0.0725, toe * 0.56], lace, lace, lace, lace);
    // the sock
    f.loft([up(y0 + 0.078, 0.037, 0.041, sock, 0, 0.012), up(0.03, 0.04, 0.043, sock)], { sides: 5 });
  }
}

/** The head: a rounded skull that narrows to a chin, a face wrapped round the front of it, ears, and
 *  hair: a cap of it over the top and back, cut along a hairline, and locks of it that fall across the
 *  brow to one side. */
function head(kit: Kit, p: Person, c: { skin: RGB; shade: RGB; hair: RGB; strands: Rect }) {
  const h = kit.on('head', 'head');
  const HS = p.head;
  h.scale(HS);
  const A = kit.atlas;
  const cy = 0.142;
  const { skin, shade, hair } = c;
  // below the cheekbones the head narrows to a chin
  const jaw = (q: V3): V3 => [q[0] * (1 - 0.3 * clamp((cy - 0.035 - q[1]) / 0.09)), q[1], q[2]];
  // the skull (most of it is under his hair)
  h.loft(
    [along(-0.03, 0.106, 0.118, skin, 0, cy), along(0.02, 0.114, 0.126, skin, 0, cy + 0.004), along(0.07, 0.106, 0.118, shade, 0, cy + 0.006), along(0.104, 0.078, 0.088, shade, 0, cy + 0.004), along(0.124, 0.04, 0.045, shade, 0, cy)],
    { ...Z_LOFT, sides: 10, start: 'open', end: 'round', sq: 2.1, warp: (_i, _k, _a, q) => jaw(q) },
  );
  // the face: one picture wrapped round the front of the head. (Its first ring is the skull's first, corner
  // for corner, so the two meet without a step or a crack; it ends in a ring too small to see, so the
  // picture is not pulled to a point.)
  const spanU = 1.12;
  h.loft(
    [
      along(-0.03, 0.106, 0.118, undefined, 0, cy),
      along(-0.055, 0.1, 0.111, undefined, 0, cy - 0.002),
      along(-0.08, 0.086, 0.099, undefined, 0, cy - 0.006),
      along(-0.098, 0.062, 0.076, undefined, 0, cy - 0.01),
      along(-0.108, 0.036, 0.046, undefined, 0, cy - 0.012),
      along(-0.112, 0.008, 0.01, undefined, 0, cy - 0.012),
    ],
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
  // the nose: a small wedge
  spike(h, [0, cy - 0.012, -0.104], [0, -0.3, -1], 0.024, 0.016, mul(skin, 1.03), undefined, 0.85);
  // ears: low at each side, their tops under his hair
  for (const side of [-1, 1]) {
    h.loft([{ c: [side * 0.1, cy - 0.022, 0.02], rx: 0.02, ry: 0.027 }, { c: [side * 0.128, cy - 0.019, 0.03], rx: 0.015, ry: 0.022 }], { ax: [0, 0, 1], ay: [0, 1, 0], sides: 5, end: 'flat', col: mul(skin, 0.96) });
  }

  // his hair. How low it comes at each depth, front to back: a band of fringe over the brow, down past the
  // temples, over the tops of the ears, low on the nape. Over the brow it hangs lower on the side it is
  // swept to.
  const s = p.sweep;
  const LINE: [number, number][] = [[-0.11, 0.05], [-0.086, 0.06], [-0.06, 0.056], [-0.025, 0.03], [0.02, 0.006], [0.055, -0.055], [0.1, -0.085], [0.16, -0.085]];
  const line = (z: number, x: number) => {
    const tilt = -s * x * 0.2 * clamp((-0.04 - z) / 0.04);
    for (let i = 0; i < LINE.length - 1; i++) if (z <= LINE[i + 1][0]) return cy + tilt + lerp(LINE[i][1], LINE[i + 1][1], clamp((z - LINE[i][0]) / (LINE[i + 1][0] - LINE[i][0])));
    return cy + LINE[LINE.length - 1][1];
  };
  h.loft(
    [
      along(-0.104, 0.07, 0.09, mul(hair, 1.1), 0, cy - 0.008),
      along(-0.086, 0.102, 0.116, mul(hair, 1.08), 0, cy - 0.006),
      along(-0.05, 0.119, 0.13, mul(hair, 1.04), 0, cy - 0.002),
      along(0.0, 0.131, 0.142, hair, 0, cy + 0.006),
      along(0.06, 0.129, 0.14, mul(hair, 0.94), 0, cy + 0.004),
      along(0.108, 0.1, 0.11, mul(hair, 0.86), 0, cy),
      along(0.14, 0.05, 0.056, mul(hair, 0.8), 0, cy - 0.004),
    ],
    { ...Z_LOFT, sides: 10, uv: c.strands, start: 'flat', end: 'round', sq: 2.1, warp: (_i, _k, _a, q) => [q[0], Math.max(q[1], line(q[2], q[0])), q[2]] },
  );
  // locks: a spike of hair from a place toward a way (`full` gives it a belly)
  const lock = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, wide: number, k = 1, full = true) => spike(h, [s * x, cy + y, z], [s * dx, dy, dz], len, wide, mul(hair, k), c.strands, 0.5, full);
  // the fringe: from the far side of the crown it falls forward and across the brow, and flicks out past the temple
  lock(-0.05, 0.098, -0.076, 0.86, -0.42, -0.2, 0.15, 0.058, 1.1);
  lock(-0.088, 0.08, -0.064, 0.42, -0.74, -0.5, 0.066, 0.04, 0.98);
  lock(0.036, 0.108, -0.07, 0.9, -0.32, -0.12, 0.095, 0.046, 1.04);
  lock(0.0, 0.112, -0.082, 0.3, -0.5, -0.8, 0.06, 0.04, 1.14);
  // one strand that stands up by itself and bends over, as it does in his own drawing of himself
  h.loft(
    [{ c: [-s * 0.012, cy + 0.14, -0.012], rx: 0.0075, ry: 0.0055 }, { c: [-s * 0.026, cy + 0.19, -0.018], rx: 0.006, ry: 0.0045 }, { c: [-s * 0.06, cy + 0.212, -0.022], rx: 0, ry: 0 }],
    { sides: 4, ax: [0, 0, 1], ay: [0.95, s * 0.3, 0], col: mul(hair, 1.08), uv: c.strands },
  );
  // a flick at the back of the crown, away from the fringe (one: a pair of them reads as horns)
  lock(-0.03, 0.112, 0.1, -0.5, 0.22, 0.82, 0.058, 0.036, 0.92, false);
  // a lock before each ear, and the ends of it on the nape
  for (const side of [-1, 1]) {
    spike(h, [side * 0.119, cy + 0.014, -0.014], [side * 0.1, -1, -0.12], 0.062, 0.028, mul(hair, 0.98), c.strands, 0.5);
    spike(h, [side * 0.058, cy - 0.062, 0.1], [side * 0.3, -0.92, 0.25], 0.05, 0.04, mul(hair, 0.82), c.strands, 0.5, true);
  }
  spike(h, [0, cy - 0.074, 0.112], [0, -0.95, 0.3], 0.05, 0.04, mul(hair, 0.78), c.strands, 0.5, true);
  kit.points.eye = [0, (cy + 0.008) * HS, -0.108 * HS];
  kit.points.crown = [0, (cy + 0.15) * HS, 0];
}

/* ---- him ----------------------------------------------------------------------------- */

const H: Person = {
  id: 'will-h',
  name: 'H · Human',
  note: 'Him as a person, in the same clothes: brown hair that falls across his brow to one side, with one strand that will not lie down; dot eyes, a little colour in the cheeks; dark trainers with pale soles and a purple tab at the heel.',
  skin: '#f0c5a6', blush: '#e89a8c', hair: '#6c3a31', eye: '#2a1c1d', lip: '#b0605a',
  shoe: '#272a36', sole: '#e9e5dc', tab: '#9b6ee2', sock: '#1f2633',
  head: 1.2,
  sweep: -1,
};

const look = (p: Person, o: Outfit = OUTFIT): Look => ({
  id: p.id,
  role: 'will',
  name: p.name,
  note: p.note,
  eyeHeight: 1.52,
  // (a pale face catches the light of his screen readily: far less of it than a visor of dark glass wants)
  shine: 0.8,
  skin: p.skin,
  hair: p.hair,
  palette: [['skin', p.skin], ['hair', p.hair], ['eyes', p.eye], ['trainers', p.shoe], ['soles', p.sole], ['heel tab', p.tab], ['tee', o.tee], ['mark', o.mark], ['cargos', o.cargo]],
  build: (kit) => build(kit, p, o),
  face: (atlas, f) => drawFace(atlas, p, f),
  screen: playScreen,
});

export const HUMAN: Look[] = [look(H)];

/** Somebody else: the same build with other colouring and other clothes (outfit.ts says what an outfit
 *  is). The people who live and work in a world are made with this; they are nobody's look to choose,
 *  so they are not in cast/looks.ts. */
export const person = (p: Person, outfit: Outfit): Look => look(p, outfit);
