// The night sky of the Relay: the part of it that is finer than the engine's own.
//
// The engine hangs up a dome and a scatter of stars for every world. This adds,
// for this one, a painted Milky Way (skytex.ts: one large picture, made here the
// first time it is wanted, a few rows a frame so that nothing stalls) and tens
// of thousands more stars, of honest different brightnesses and a few faint
// colours, thick where the band is bright and thin where its dust is.
//
// There are two amounts of it. On foot and from the page it is the ordinary
// sky of the hour: the brighter of the stars and the Milky Way faintly, enough
// to be a good sky and no more. Lie down beside Will and, within a couple of
// seconds, all of it comes out: every star, the band at its full brightness
// with its core and its dark lanes; and then the things that move. Now and
// then a satellite, which is a star like any other until you see that it is
// moving: high up, dead straight, perfectly steady, most of a minute crossing
// a good part of the sky, and gone into the earth's shadow part way over (once
// in a while one flares, slowly, as its panels catch the sun). Once in a long
// while an aircraft, very high, the only thing up there that blinks. And
// shooting stars, on no clock: thin, quick, mostly faint, each leaving a
// thread behind it for half a second.
//
// WHERE IT ALL IS. The sky is hung for the one place it is looked at from
// properly: flat on your back beside Will, feet to the mast, eyes straight up.
// The band comes up out of the north-east, a little right of the mast, goes
// over within a hand of the zenith and down into the south-west, so that it
// lies aslant across the whole of what is seen from there; and its core, the
// richest of it, is overhead. It stays there. The engine turns every world's
// stars about one slanted pole, fast enough to see, which took the band down
// to the horizon for half of every half hour; here they go along the band and
// back instead, more slowly, a hand either way (see HUNG and turn). Nobody
// can tell, and whenever somebody lies down the best of it is over them.
// (The engine's own stars are a scatter and a band of their own. Its scatter
// stays as it was made, right way up, so that it fills the sky from the page;
// its band is somewhere this world's is not, and is left out.)
//
// WHAT ELSE IS UP THERE, for somebody lying down (none of it shows on foot):
// the brightest stars have a little light round them and more of their colour;
// low down all round there is airglow, sea-green, and it goes right over in
// slow bands with a breath of violet between them; where the sun went down the zodiacal
// light stands up along its path, behind the mast; and the mast's own lamp,
// which is below the edge of the view, reddens the air above it when it
// comes round, just into the foot of the picture.
//
// Nothing twinkles as it would in a cartoon. Real stars are steady overhead and
// only shimmer low down, through a lot of air, and that is all these do. The
// stars the page already shows keep their places exactly; lying down, they are
// drawn here instead, steadily, while the engine's own copies of them fade out.
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DynamicDrawUsage, Float32BufferAttribute, Group, LineSegments, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, Mesh, Points, Quaternion, RGBAFormat, RepeatWrapping, type ShaderMaterial, UnsignedByteType, Vector3,
} from 'three';
import { TAU, clamp, lerp, rad, rng } from '../../engine/math';
import { type Uniforms, customMaterial } from '../../engine/shaders';
import type { Sky } from '../../engine/sky';
import { CORE_L, type SkyPicture, type StarField, count, paintSky, scatter } from './skytex';

/** the band's own frame: its pole, and two directions in its plane (the engine's sky has its faint band of stars in the same plane) */
const BAND = new Vector3(0.55, 0.45, 0.7).normalize();
const BAND_U = new Vector3().crossVectors(BAND, new Vector3(0, 1, 0)).normalize();
const BAND_V = new Vector3().crossVectors(BAND, BAND_U);

/** How the sky is hung (see the top of this file). Where the band comes up from the horizon, degrees east
 *  of north (it goes down opposite); how far off the zenith its highest point stands, degrees, toward the
 *  north-west (somebody lying down looks ten degrees short of straight up, toward their feet: the band
 *  goes between); and how far from that highest point toward the north-east the core rests, degrees. */
const FOOT = 35;
const LEAN = 5;
const CORE_AT = 6;
/** How far the sky goes along the band and back, radians either way; and how fast it is going at the
 *  middle of that, radians a second (the engine turns its skies half as fast again). */
const SWING = 0.2;
const RATE = 0.0023;
/** How it is hung: the turn that takes what is painted and scattered here (made in the band's own frame,
 *  above) to where it hangs with the sky at rest; and the band's pole as it hangs, which is what the whole
 *  sky then goes round, a little way and back. */
const HUNG = (() => {
  const foot = new Vector3(Math.sin(rad(FOOT)), 0, -Math.cos(rad(FOOT)));
  const out = new Vector3(Math.sin(rad(FOOT + 90)), 0, -Math.cos(rad(FOOT + 90)));
  // the band's pole, low in the south-east; its highest point; and the core, a little way down from that
  const pole = out.clone().multiplyScalar(Math.cos(rad(LEAN))).setY(Math.sin(rad(LEAN)));
  const top = new Vector3().crossVectors(pole, foot);
  const core = top.clone().multiplyScalar(Math.cos(rad(CORE_AT))).addScaledVector(foot, Math.sin(rad(CORE_AT)));
  const core0 = BAND_U.clone().multiplyScalar(Math.cos(CORE_L)).addScaledVector(BAND_V, Math.sin(CORE_L));
  const made = new Matrix4().makeBasis(core0, new Vector3().crossVectors(BAND, core0), BAND);
  const hung = new Matrix4().makeBasis(core, new Vector3().crossVectors(pole, core), pole);
  return { attitude: new Quaternion().setFromRotationMatrix(hung.multiply(made.transpose())), pole };
})();

/** how a star is drawn: where the sky is bright it goes out, low down it shimmers, and it has a faint colour of its own */
const STAR = /* glsl */ `
  float low = 1.0 - smoothstep(0.08, 0.5, d.y);
  float shimmer = 1.0 + low * 0.32 * sin(uTime * (2.3 + aStar.y * 4.0) + aStar.y * 60.0) * sin(uTime * (1.1 + aStar.y * 2.0) + aStar.y * 17.0);
  float lum = dot(skyColor(d), vec3(0.3, 0.5, 0.2));
  float vis = smoothstep(0.0, 0.17, d.y) * clamp(1.0 - lum * 2.4, 0.0, 1.0);
  float s = fract(aStar.y * 7.31);
  vec3 own = s < 0.6 ? vec3(0.87, 0.91, 1.0) : s < 0.8 ? vec3(1.0, 0.94, 0.82) : s < 0.9 ? vec3(0.74, 0.83, 1.0) : s < 0.97 ? vec3(1.0, 0.8, 0.58) : vec3(1.0, 0.64, 0.52);
  // (the brighter a star is, the more of its colour the eye can tell)
  own = mix(own, own * own, 0.75 * smoothstep(0.3, 0.9, aStar.z));`;

const STARS = /* glsl */ `
  attribute vec3 aStar;      // size in pixels, a number of its own, brightness
  attribute float aNeed;     // how deep a night it needs before it shows
  uniform float uDepth;
  uniform float uAmount;
  varying vec3 vCol;
  void main() {
    vec3 d = normalize(mat3(modelMatrix) * position);
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position = p.xyww;
    ${STAR}
    // (no star is brighter than white: past that it would only lose its colour)
    vCol = own * min(aStar.z, 1.0) * shimmer * vis * uAmount * smoothstep(aNeed - 0.07, aNeed + 0.05, uDepth);
    gl_PointSize = aStar.x;
  }`;

/** The light round a bright star: a few pixels of it, in the star's own colour, falling away from the
 *  middle. Only the brightest couple of hundred have any, and only for somebody lying down. */
const HALO = /* glsl */ `
  attribute vec3 aStar;
  uniform float uNight;
  varying vec3 vCol;
  void main() {
    vec3 d = normalize(mat3(modelMatrix) * position);
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position = p.xyww;
    ${STAR}
    vCol = own * (0.05 + 0.2 * smoothstep(0.5, 1.15, aStar.z)) * shimmer * vis * uNight;
    // (a star two pixels across has its light on an even number of them, so that it sits square)
    gl_PointSize = aStar.z > 0.92 ? 8.0 : aStar.x > 1.5 ? 6.0 : 5.0;
  }`;
const HALO_FRAG = /* glsl */ `
  varying vec3 vCol;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    gl_FragColor = vec4(vCol * max(exp(-dot(q, q) * 2.2) - 0.03, 0.0), 1.0);
  }`;

/** The air itself, for somebody lying down: a low dome of faint light that is not the stars'. Airglow
 *  (sea-green, strongest a hand above the horizon, and in slow bands that drift right over, with a breath of
 *  violet between them); the zodiacal light, standing up from where the sun went down along the path it goes by;
 *  and the mast's lamp on the air above it, when it comes round. */
const AIR = /* glsl */ `
  uniform float uNight;
  uniform vec3 uSun;
  uniform vec3 uPath;
  uniform vec4 uLamp;
  varying vec3 vCol;
  void main() {
    vec3 d = normalize(position);
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position = p.xyww;
    float e = max(d.y, 0.0);
    float up = smoothstep(0.0, 0.07, d.y);
    // airglow: a layer far overhead, seen thickest low down; and it is not even
    vec2 q = d.xz / (e + 0.3);
    float bands = 0.5 + 0.5 * sin(q.x * 2.6 + q.y * 1.5 + 0.8 * sin(q.y * 1.9 - uTime * 0.011) + uTime * 0.017);
    float low = exp(-pow((e - 0.17) / 0.15, 2.0));
    // (the bands go right over, fainter overhead; and between the green ones, a breath of violet)
    float over = mix(1.0, 0.5, smoothstep(0.3, 0.9, e));
    vec3 c = vec3(0.014, 0.046, 0.027) * low + (vec3(0.014, 0.056, 0.032) * bands * bands + vec3(0.036, 0.012, 0.054) * (1.0 - bands) * (1.0 - bands)) * over;
    // the zodiacal light: brightest near the sun, narrowing as it climbs
    float lat = dot(d, uPath);
    float along = acos(clamp(dot(normalize(d - uPath * lat), uSun), -1.0, 1.0));
    c += vec3(0.058, 0.053, 0.046) * exp(-along / 0.62) * exp(-pow(lat / max(0.25 - 0.07 * along, 0.1), 2.0));
    // the lamp
    c += vec3(0.1, 0.008, 0.005) * uLamp.w * pow(max(dot(d, uLamp.xyz), 0.0), 22.0);
    vCol = c * up * uNight;
  }`;

const OLD = /* glsl */ `
  attribute vec3 aStar;
  uniform float uNight;
  uniform float uStars;
  varying vec3 vCol;
  void main() {
    vec3 d = normalize(mat3(modelMatrix) * position);
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position = p.xyww;
    ${STAR}
    // (A star the page's view already shows: it keeps its place and its colour, and loses only its twinkle.
    // The brightest keep their colour too: none is let go past white, where it would lose it, and as the
    // night comes on it deepens a little.)
    vec3 hue = mix(vec3(0.74, 0.82, 1.0), vec3(1.0, 0.9, 0.74), s);
    hue = mix(hue, hue * hue, 0.6 * uNight * smoothstep(0.55, 1.0, aStar.z));
    vCol = hue * min(aStar.z * uStars * 0.74, 1.0) * shimmer * vis * uNight;
    gl_PointSize = aStar.x;
  }`;

/** (and the light round the brightest of those: see HALO) */
const OLD_HALO = /* glsl */ `
  attribute vec3 aStar;
  uniform float uNight;
  uniform float uStars;
  varying vec3 vCol;
  void main() {
    vec3 d = normalize(mat3(modelMatrix) * position);
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position = p.xyww;
    ${STAR}
    vec3 hue = mix(vec3(0.74, 0.82, 1.0), vec3(1.0, 0.9, 0.74), s);
    vCol = mix(hue, hue * hue, 0.6) * 0.3 * smoothstep(0.6, 1.1, aStar.z) * min(uStars, 1.0) * shimmer * vis * uNight;
    gl_PointSize = aStar.x > 1.5 ? 6.0 : 5.0;
  }`;

const MILKY = /* glsl */ `
  uniform float uShow;
  varying vec2 vUv;
  varying float vA;
  void main() {
    vec3 d = normalize(mat3(modelMatrix) * position);
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position = p.xyww;
    // (it thins away toward the horizon, and goes out against a bright sky, as the stars do)
    float lum = dot(skyColor(d), vec3(0.3, 0.5, 0.2));
    vA = uShow * smoothstep(0.02, 0.3, d.y) * clamp(1.0 - lum * 2.8, 0.0, 1.0);
    vUv = uv;
  }`;

const MOVING = /* glsl */ `
  attribute vec4 aCol;       // colour, and size in pixels
  varying vec3 vCol;
  void main() {
    vec3 d = normalize(position);
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position = p.xyww;
    // (things thin out toward the horizon, like everything else up there)
    vCol = aCol.rgb * smoothstep(0.03, 0.3, d.y);
    gl_PointSize = aCol.a;
  }`;

const PLAIN = /* glsl */ `
  varying vec3 vCol;
  void main() { gl_FragColor = vec4(vCol, 1.0); }`;

interface Passer {
  on: boolean;
  /** where it stands highest, and the way it is going there (level: that is what highest means) */
  top: Vector3;
  along: Vector3;
  /** how fast it crosses, radians a second, and how far along its path it is from its highest point */
  w: number;
  at: number;
  /** where along its path it passes into the earth's shadow */
  end: number;
  /** how bright, at its best; and where along its path it flares, if it does (99 if not) */
  b: number;
  flare: number;
  /** an aircraft: it blinks, and it is slow */
  plane: boolean;
  t: number;
}

interface Meteor {
  on: boolean;
  t: number;
  /** how long it burns, and how long what it leaves hangs there afterwards */
  life: number;
  train: number;
  from: Vector3;
  axis: Vector3;
  /** how far across the sky it goes, radians */
  len: number;
  b: number;
}

const PASSERS = 3;
const METEORS = 3;
const SEG = 6;
/** nothing that crosses the sky is ever lower than this: low over the grass a moving light is a firefly */
const FLOOR = Math.sin(rad(33));

export class Night {
  private group = new Group();
  private still = new Group();
  private starMat: ShaderMaterial;
  private oldMat: ShaderMaterial;
  private milkyMat: ShaderMaterial;
  private haloMat: ShaderMaterial;
  private oldHaloMat: ShaderMaterial;
  private airMat: ShaderMaterial;
  private stars: Points | null = null;
  private halos: Points | null = null;
  private field: StarField | null = null;
  private old: Points | null = null;
  private oldHalos: Points | null = null;
  private milky: Mesh | null = null;
  private texture: DataTexture | null = null;
  /** the picture being painted, until it is done; then the picture, until its stars are scattered */
  private painter: Generator<number, SkyPicture, void> | null = paintSky();
  private picture: SkyPicture | null = null;
  /** how far in what was painted has faded, once it is there, 0..1 */
  private ready = 0;
  private passers: Passer[] = Array.from({ length: PASSERS }, () => ({ on: false, top: new Vector3(0, 1, 0), along: new Vector3(1, 0, 0), w: 0, at: 0, end: 0, b: 0, flare: 99, plane: false, t: 0 }));
  private meteors: Meteor[] = Array.from({ length: METEORS }, () => ({ on: false, t: 0, life: 1, train: 0, from: new Vector3(), axis: new Vector3(), len: 0, b: 0 }));
  private pos = new Float32Array((PASSERS * 2 + METEORS) * 3);
  private col = new Float32Array((PASSERS * 2 + METEORS) * 4);
  private points: Points;
  private linePos = new Float32Array(METEORS * SEG * 2 * 3);
  private lineCol = new Float32Array(METEORS * SEG * 2 * 4);
  private lines: LineSegments;
  private r = rng(4242);
  private nextPasser = 5;
  private nextMeteor = 9;
  private k = 0;
  private hour = 0;
  private fire = false;
  private flareNext = false;
  private v = new Vector3();
  private w = new Vector3();
  /** the sky's own clock: seconds of its going along the band and back (see turn) */
  private clock = 0;
  /** how brightly the mast's lamp is burning just now, 0..1 (the level says) */
  beacon = 0;
  /** how many satellites and aircraft have gone over, and shooting stars, since it was made (for whoever is counting) */
  seen = { satellites: 0, aircraft: 0, meteors: 0 };

  /** `plain` is how many of the engine's own stars are its plain scatter (they come first): the rest are its
   *  band, which is not where this world's band is, and are not drawn. */
  constructor(shared: Uniforms, private sky: Sky, plain = 0) {
    this.starMat = customMaterial(shared, { uniforms: { uDepth: { value: 0 }, uAmount: { value: 0 } }, vertex: STARS, fragment: PLAIN, blend: 'add', depthWrite: false });
    this.haloMat = customMaterial(shared, { uniforms: { uNight: { value: 0 } }, vertex: HALO, fragment: HALO_FRAG, blend: 'add', depthWrite: false });
    this.oldHaloMat = customMaterial(shared, { uniforms: { uNight: { value: 0 }, uStars: { value: 1 } }, vertex: OLD_HALO, fragment: HALO_FRAG, blend: 'add', depthWrite: false });
    // (where the sun went down: under the horizon a little west of north; and the pole of the path it goes by, which leans)
    const sun = new Vector3(Math.sin(rad(-9)) * Math.cos(rad(-18)), Math.sin(rad(-18)), -Math.cos(rad(-9)) * Math.cos(rad(-18)));
    const east = new Vector3(Math.cos(rad(-9)), 0, Math.sin(rad(-9)));
    const rise = new Vector3(0, 1, 0).addScaledVector(sun, -sun.y).normalize();
    const path = new Vector3().crossVectors(sun, rise.multiplyScalar(Math.cos(rad(24))).addScaledVector(east, Math.sin(rad(24)))).normalize();
    this.airMat = customMaterial(shared, {
      uniforms: { uNight: { value: 0 }, uSun: { value: sun }, uPath: { value: path }, uLamp: { value: [0, 1, 0, 0] } },
      vertex: AIR, fragment: PLAIN, blend: 'add', depthWrite: false, twoSided: true,
    });
    this.oldMat = customMaterial(shared, { uniforms: { uNight: { value: 0 }, uStars: { value: 1 } }, vertex: OLD, fragment: PLAIN, blend: 'add', depthWrite: false });
    this.milkyMat = customMaterial(shared, {
      uniforms: { uShow: { value: 0 }, map: { value: null } },
      vertex: MILKY,
      fragment: /* glsl */ `
        uniform sampler2D map;
        varying vec2 vUv;
        varying float vA;
        void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb * vA, 1.0); }`,
      blend: 'add',
      twoSided: true,
      depthWrite: false,
    });

    // the stars the page's own sky has, where it has them: held steady here for somebody lying down
    const theirs = sky.celestial.children.find((c) => (c as Points).isPoints) as Points | undefined;
    if (theirs) {
      const og = new BufferGeometry();
      og.setAttribute('position', theirs.geometry.getAttribute('position'));
      og.setAttribute('aStar', theirs.geometry.getAttribute('aStar'));
      if (plain > 0) {
        theirs.geometry.setDrawRange(0, plain);
        og.setDrawRange(0, plain);
      }
      this.old = new Points(og, this.oldMat);
      this.old.frustumCulled = false;
      this.old.renderOrder = -89;
      this.old.visible = false;
      this.oldHalos = new Points(og, this.oldHaloMat);
      this.oldHalos.frustumCulled = false;
      this.oldHalos.renderOrder = -88;
      this.oldHalos.visible = false;
      // (these are the engine's stars again, where the engine has them)
      sky.celestial.add(this.old, this.oldHalos);
    }
    // (what is made here hangs its own way among them: see HUNG)
    this.group.quaternion.copy(HUNG.attitude);
    // (these turn with the stars)
    sky.celestial.add(this.group);

    // what moves: satellites, an aircraft, the heads of shooting stars (points), and their tails (lines)
    const moving = customMaterial(shared, { vertex: MOVING, fragment: PLAIN, blend: 'add', depthWrite: false });
    const pg = new BufferGeometry();
    pg.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    pg.setAttribute('aCol', new BufferAttribute(this.col, 4).setUsage(DynamicDrawUsage));
    for (let i = 1; i < this.pos.length; i += 3) this.pos[i] = 1;          // (straight up, until there is somewhere for them to be)
    this.points = new Points(pg, moving);
    this.points.frustumCulled = false;
    this.points.renderOrder = -87;
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(this.linePos, 3).setUsage(DynamicDrawUsage));
    lg.setAttribute('aCol', new BufferAttribute(this.lineCol, 4).setUsage(DynamicDrawUsage));
    for (let i = 1; i < this.linePos.length; i += 3) this.linePos[i] = 1;
    this.lines = new LineSegments(lg, moving);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = -87;
    // the air: a dome, cut finest low down where it has most to say
    const AROUND = 48, RINGS = 14;
    const ap: number[] = [];
    const ai: number[] = [];
    for (let j = 0; j <= RINGS; j++) {
      const el = Math.pow(j / RINGS, 1.35) * (Math.PI / 2);
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * TAU;
        ap.push(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
      }
    }
    for (let j = 0; j < RINGS; j++) {
      for (let i = 0; i < AROUND; i++) {
        const a = j * (AROUND + 1) + i;
        ai.push(a, a + 1, a + AROUND + 2, a, a + AROUND + 2, a + AROUND + 1);
      }
    }
    const ag = new BufferGeometry();
    ag.setAttribute('position', new Float32BufferAttribute(ap, 3));
    ag.setIndex(ai);
    const air = new Mesh(ag, this.airMat);
    air.frustumCulled = false;
    air.renderOrder = -94;
    this.still.add(air, this.points, this.lines);
    this.still.visible = false;
    sky.group.add(this.still);
    this.turn(0);
  }

  /** Where the mast's lamp is, as a direction from where somebody lies looking up. */
  setLamp(x: number, y: number, z: number) {
    const l = Math.hypot(x, y, z) || 1;
    const u = this.airMat.uniforms.uLamp.value as number[];
    u[0] = x / l;
    u[1] = y / l;
    u[2] = z / l;
  }

  /** The sky's own slow going: along the band and back (see the top of this file). `dt` is the sky's time,
   *  which all but stops for somebody lying down. Call it after the engine has turned its sky for the
   *  frame: this says where the stars are instead. */
  turn(dt: number) {
    this.clock += dt;
    this.sky.celestial.quaternion.setFromAxisAngle(HUNG.pole, SWING * Math.sin((this.clock * RATE) / SWING));
  }

  /** A direction in the band's own frame (see skytex.ts) as one in the sky's. */
  private toSky(x: number, y: number, z: number, out: Vector3) {
    return out.copy(BAND_U).multiplyScalar(x).addScaledVector(BAND_V, y).addScaledVector(BAND, z);
  }

  /** Carry on making the picture, for at most `ms` of this frame; then, a frame at a time, scatter the stars
   *  by it and hang both up. */
  private make(ms: number) {
    if (this.painter) {
      const until = performance.now() + ms;
      for (;;) {
        const step = this.painter.next();
        if (step.done) {
          this.picture = step.value;
          this.painter = null;
          break;
        }
        if (performance.now() >= until) break;
      }
      return;
    }
    const pic = this.picture;
    if (!pic) return;
    if (!this.field) {
      this.field = scatter(pic);
      return;
    }
    this.picture = null;
    const f = this.field;
    // the stars
    const dirs = new Float32Array(f.n * 3);
    for (let i = 0; i < f.n; i++) {
      this.toSky(f.dir[i * 3], f.dir[i * 3 + 1], f.dir[i * 3 + 2], this.v);
      dirs.set([this.v.x, this.v.y, this.v.z], i * 3);
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(dirs, 3));
    sg.setAttribute('aStar', new Float32BufferAttribute(f.attr, 3));
    sg.setAttribute('aNeed', new Float32BufferAttribute(f.need, 1));
    sg.setDrawRange(0, 0);
    this.stars = new Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -89;
    this.group.add(this.stars);
    // (and the light round the brightest of them: the same stars again, the first couple of hundred)
    const hg = new BufferGeometry();
    hg.setAttribute('position', sg.getAttribute('position'));
    hg.setAttribute('aStar', sg.getAttribute('aStar'));
    let bright = 0;
    while (bright < f.n && f.attr[bright * 3 + 2] > 0.5) bright++;
    hg.setDrawRange(0, bright);
    this.halos = new Points(hg, this.haloMat);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = -88;
    this.halos.visible = false;
    this.group.add(this.halos);
    // the picture, on the inside of a ball whose equator is the band
    const t = new DataTexture(pic.data, pic.w, pic.h, RGBAFormat, UnsignedByteType);
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.wrapS = RepeatWrapping;
    t.wrapT = ClampToEdgeWrapping;
    t.needsUpdate = true;
    this.texture = t;
    this.milkyMat.uniforms.map.value = t;
    const ROUND = 64, UP = 32;
    const mp: number[] = [];
    const mu: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= UP; j++) {
      const b = (j / UP - 0.5) * Math.PI;
      for (let i = 0; i <= ROUND; i++) {
        const l = (i / ROUND) * TAU;
        this.toSky(Math.cos(l) * Math.cos(b), Math.sin(l) * Math.cos(b), Math.sin(b), this.v);
        mp.push(this.v.x, this.v.y, this.v.z);
        mu.push(i / ROUND, j / UP);
      }
    }
    for (let j = 0; j < UP; j++) {
      for (let i = 0; i < ROUND; i++) {
        const a = j * (ROUND + 1) + i;
        idx.push(a, a + 1, a + ROUND + 2, a, a + ROUND + 2, a + ROUND + 1);
      }
    }
    const mg = new BufferGeometry();
    mg.setAttribute('position', new Float32BufferAttribute(mp, 3));
    mg.setAttribute('uv', new Float32BufferAttribute(mu, 2));
    mg.setIndex(idx);
    this.milky = new Mesh(mg, this.milkyMat);
    this.milky.frustumCulled = false;
    this.milky.renderOrder = -95;
    this.group.add(this.milky);
  }

  /** How far the night has come on for somebody lying down (0: the ordinary sky of the hour, 1: all of
   *  it), and how bright the hour's own stars are meant to be. */
  set(k: number, stars: number) {
    this.k = k;
    this.hour = stars;
    this.oldMat.uniforms.uNight.value = k;
    this.oldMat.uniforms.uStars.value = stars;
    if (this.old) this.old.visible = k > 0.002;
    this.oldHaloMat.uniforms.uNight.value = k;
    this.oldHaloMat.uniforms.uStars.value = stars;
    if (this.oldHalos) this.oldHalos.visible = k > 0.01;
    this.still.visible = k > 0.002;
    this.show();
  }

  /** Put out as much of what was painted as the hour (or lying down) calls for. */
  private show() {
    const { k, hour } = this;
    const fade = this.ready * this.ready * (3 - 2 * this.ready);
    // the ordinary sky: no stars, none of this; the blue hour, the brighter half of them; the small hours, most
    const depth = lerp(hour > 0.02 ? clamp(0.3 + 0.5 * hour, 0, 0.92) : 0, 1.12, k);
    this.starMat.uniforms.uDepth.value = depth;
    this.starMat.uniforms.uAmount.value = lerp(Math.min(1, hour) * 0.85, 1, k) * fade;
    // (the picture is painted quietly: on foot it is given half its strength at the best of the night)
    this.milkyMat.uniforms.uShow.value = lerp(0.5 * Math.min(1.3, hour), 1, k) * fade;
    this.haloMat.uniforms.uNight.value = k * fade;
    this.airMat.uniforms.uNight.value = k;
    if (this.halos) this.halos.visible = k > 0.01;
    if (this.stars && this.field) {
      this.stars.geometry.setDrawRange(0, depth > 0.01 ? count(this.field, depth + 0.07) : 0);
      this.stars.visible = depth > 0.01;
    }
    if (this.milky) this.milky.visible = this.milkyMat.uniforms.uShow.value > 0.004;
  }

  /** Every frame. `watching` is true while somebody is lying there looking up: only then do new things set
   *  out across the sky. `busy` is true while the picture can be given more of the frame (nobody will
   *  notice a long one). */
  update(dt: number, watching: boolean, busy = false, look?: Vector3) {
    (this.airMat.uniforms.uLamp.value as number[])[3] = this.beacon;
    if (this.painter || this.picture) this.make(busy || watching ? 14 : 5);
    else if (this.ready < 1 && dt > 0) {
      this.ready = Math.min(1, this.ready + dt / 1.6);
      this.show();
    }
    if (this.k <= 0.002 || dt <= 0) return;
    const r = this.r;
    const dark = this.k > 0.55;

    // satellites, and now and then an aircraft
    this.nextPasser -= dt;
    if (watching && dark && this.nextPasser <= 0) {
      const free = this.passers.find((p) => !p.on);
      const up = this.passers.filter((p) => p.on).length;
      if (free && up < 2) {
        const plane = r() < 0.09 && !this.passers.some((p) => p.on && p.plane);
        // Where it stands highest (never far from overhead), and the way it is going there. Its path is the
        // great circle through that: dead straight. It is followed for as long as it keeps above FLOOR.
        const a = r() * TAU;
        const el = rad(58 + r() * 30);
        free.top.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
        free.along.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(r() < 0.5 ? 1 : -1);
        const reach = Math.acos(FLOOR / free.top.y);
        const flare = this.flareNext || (!plane && r() < 0.14);
        this.flareNext = false;
        Object.assign(free, {
          on: true, plane, t: 0,
          w: plane ? rad(0.5 + r() * 0.15) : rad(1.15 + r() * 0.6),
          at: -reach * (0.72 + 0.28 * r()),
          // (rather more than half of them go into the earth's shadow before they are across)
          end: !plane && r() < 0.6 ? reach * (r() * 1.1 - 0.25) : reach,
          b: plane ? 0.5 : 0.5 + r() * r() * 0.45,
          flare: flare ? reach * (r() * 0.5 - 0.3) : 99,
        });
        if (plane) this.seen.aircraft++;
        else this.seen.satellites++;
      }
      // (one at a time; sometimes, a second while the first is still up)
      this.nextPasser = up === 0 ? (r() < 0.3 ? 9 + r() * 14 : 40 + r() * 40) : 45 + r() * 50;
    }
    this.passers.forEach((p, i) => {
      const o = i * 2;
      let b = 0;
      if (p.on) {
        p.t += dt;
        p.at += p.w * dt;
        // it comes up out of nothing over a few seconds, and goes into the shadow the same way
        const gone = clamp((p.at - p.end) / (p.w * 4.5));
        b = p.b * clamp(p.t / 3.5) * (1 - gone);
        // a flare: its panels catch the sun, slowly, and lose it again
        if (p.flare < 90) b *= 1 + 2.4 * Math.exp(-(((p.at - p.flare) / (p.w * 2.6)) ** 2));
        if (gone >= 1) p.on = false;
        this.v.copy(p.top).multiplyScalar(Math.cos(p.at)).addScaledVector(p.along, Math.sin(p.at));
      } else this.v.set(0, 1, 0);
      this.pos.set([this.v.x, this.v.y, this.v.z], o * 3);
      this.pos.set([this.v.x, this.v.y, this.v.z], (o + 1) * 3);
      if (p.plane) {
        // a steady red lamp, and a white one that flashes twice and waits
        const beat = p.t % 1.35;
        const flash = beat < 0.07 || (beat > 0.2 && beat < 0.27) ? 1 : 0;
        this.col.set([b * 0.5 * this.k, b * 0.1 * this.k, b * 0.08 * this.k, 1], o * 4);
        this.col.set([b * 1.5 * flash * this.k, b * 1.5 * flash * this.k, b * 1.5 * flash * this.k, 1], (o + 1) * 4);
      } else {
        // sunlight off metal: a star's white, a touch warm, and perfectly steady
        this.col.set([b * this.k, b * 0.98 * this.k, b * 0.93 * this.k, 1], o * 4);
        this.col.set([0, 0, 0, 1], (o + 1) * 4);
      }
    });

    // shooting stars
    this.nextMeteor -= dt;
    if (watching && dark && this.nextMeteor <= 0) {
      const m = this.meteors.find((x) => !x.on);
      if (m) {
        // anywhere in the sky, going any way; once in a long while a bright one, which leaves something hanging behind it
        const fire = this.fire || r() < 0.09;
        this.fire = false;
        const y = 0.22 + r() * 0.75;
        const a = r() * TAU;
        const h = Math.sqrt(1 - y * y);
        m.from.set(Math.cos(a) * h, y, Math.sin(a) * h);
        // (two in three of them start somewhere in the part of the sky that is being looked at: the rest
        // are for the corner of the eye)
        if (look && look.y > 0.3 && r() < 0.66) {
          m.from.set(look.x + (r() - 0.5) * 0.9, look.y + (r() - 0.5) * 0.7, look.z + (r() - 0.5) * 0.9);
          m.from.y = Math.max(m.from.y, 0.3);
          m.from.normalize();
        }
        this.w.set(r() - 0.5, r() - 0.5, r() - 0.5);
        m.axis.crossVectors(m.from, this.w).normalize();
        m.on = true;
        m.t = 0;
        m.life = fire ? 0.55 + r() * 0.35 : 0.16 + r() * 0.3;
        m.len = (fire ? 0.38 : 0.12) + r() * (fire ? 0.3 : 0.24);
        // (what it leaves behind: a thread, for half a second or so; a bright one's hangs there much longer)
        m.train = fire ? 1.3 + r() * 0.7 : 0.45 + r() * 0.45;
        m.b = fire ? 1.3 + r() * 0.5 : 0.22 + r() * r() * 0.6;
        this.seen.meteors++;
      }
      // (not on a clock: the wait for the next is anything from a few seconds to a couple of minutes)
      this.nextMeteor = 3 + -Math.log(1 - r() * 0.98) * 21;
    }
    this.meteors.forEach((m, i) => {
      const head = (PASSERS * 2 + i) * 4;
      const base = i * SEG * 2;
      if (!m.on) {
        this.col.set([0, 0, 0, 1], head);
        this.lineCol.fill(0, base * 4, (base + SEG * 2) * 4);
        return;
      }
      m.t += dt;
      const burning = m.t < m.life;
      if (m.t > m.life + m.train) m.on = false;
      const q = clamp(m.t / m.life);
      // how far it has got, and where what it leaves behind begins
      const front = m.len * q;
      const after = clamp((m.t - m.life) / m.train);
      const back = burning ? Math.max(0, front - m.len * 0.55) : front - m.len * 0.55 * (1 - after * 0.5);
      // brightest in the middle of its fall
      const glow = burning ? Math.sin(Math.min(1, q * 1.15) * Math.PI) ** 0.6 : 0;
      const hang = burning ? 1 : (1 - after) * (1 - after) * (m.b > 1 ? 0.5 : 0.8);
      const at = (ang: number, out: Vector3) => out.copy(m.from).applyAxisAngle(m.axis, ang);
      for (let s = 0; s < SEG; s++) {
        const a0 = back + ((front - back) * s) / SEG, a1 = back + ((front - back) * (s + 1)) / SEG;
        const [k0, k1] = [s / SEG, (s + 1) / SEG];
        at(a0, this.v);
        this.linePos.set([this.v.x, this.v.y, this.v.z], (base + s * 2) * 3);
        at(a1, this.v);
        this.linePos.set([this.v.x, this.v.y, this.v.z], (base + s * 2 + 1) * 3);
        // faint at the tail, bright at the head; what hangs behind afterwards is green-white, as it is
        const c = (k: number) => m.b * this.k * hang * (burning ? glow * k * k : 0.5 * Math.sin(k * Math.PI));
        const tint = burning ? [1, 0.97, 0.9] : [0.75, 1, 0.85];
        this.lineCol.set([c(k0) * tint[0], c(k0) * tint[1], c(k0) * tint[2], 1], (base + s * 2) * 4);
        this.lineCol.set([c(k1) * tint[0], c(k1) * tint[1], c(k1) * tint[2], 1], (base + s * 2 + 1) * 4);
      }
      at(front, this.v);
      this.pos.set([this.v.x, this.v.y, this.v.z], (PASSERS * 2 + i) * 3);
      const hb = m.b * glow * this.k;
      this.col.set([hb, hb * 0.97, hb * 0.9, m.b > 1 ? 2 : 1], head);
    });
    const pg = this.points.geometry;
    pg.attributes.position.needsUpdate = pg.attributes.aCol.needsUpdate = true;
    const lg = this.lines.geometry;
    lg.attributes.position.needsUpdate = lg.attributes.aCol.needsUpdate = true;
  }

  /** Bring the next satellite and the next shooting star on at once (for looking at them while building
   *  this); `fire` makes the shooting star a bright one, and the satellite one that flares. */
  hurry(fire = false) {
    this.nextPasser = 0;
    this.nextMeteor = 0;
    this.fire = fire;
    this.flareNext = fire;
  }

  /** Is all of it made and hung up? (For whoever is looking it over while building it.) */
  get made() {
    return !!this.milky && this.ready >= 1;
  }

  dispose() {
    this.texture?.dispose();
    this.painter = null;
  }
}
