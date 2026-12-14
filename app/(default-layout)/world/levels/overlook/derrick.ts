// The repair crane goes out over the bay. Catch the yellow cradle
// with a line or ride the floor out. Let go on the slew and it throws
// you out along the tangent, just like stepping off the train.
import { Group, Mesh, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import type { Engine, Interactable } from '../../engine/engine';
import { hearing } from '../../engine/hearing';
import { type RGB, smooth } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { box, line } from './steelwork';

const paint: RGB = [0.82, 0.26, 0.11];
const red: RGB = [0.54, 0.17, 0.08];
const salt: RGB = [0.92, 0.92, 0.85];
const zinc: RGB = [0.44, 0.5, 0.54];
const lead: RGB = [0.14, 0.17, 0.19];
const yellow: RGB = [1.01, 0.69, 0.12];
const MAST = 19.5;
const REACH = 23.18;
const HEAD = 15.6;
const REST = 0.56;
const LIFT = 26.8;
const height = (x: number) => 1.04 + x * (HEAD - 1.04) / REACH;

export class Derrick {
  readonly root = new Group();
  private jib = new Group();
  private cradle = new Group();
  private rope = new Group();
  private key = new Vector3();
  private motor = new Vector3();
  private phase = 0;
  private running = false;
  private ping = 0;
  readonly decks: Deck[];

  constructor(private e: Engine, site: Group, tex: Textures, solid: Solid, stops: Interactable[]) {
    const build = (root: Group, b: Builder, light = false, baked = false) => {
      const m = new Mesh(b.build(), psxMaterial(e.shared, {
        map: light ? tex.white : tex.metal, lit: !light, baked, vertexColors: true, texFade: [39, 176],
      }));
      root.add(m);
      return m;
    };
    const pedestal = this.root;
    pedestal.position.set(13, 0, 2.3);
    site.add(pedestal);
    const legs = new Builder();
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        box(legs, 2.18 * s, 9.23, k * 2.18, 1.15, 0.54, 1.15, zinc);
        line(legs, [2.18 * s, 9.51, 2.18 * k], [1.17 * s, 18.6, 1.17 * k], 0.46, red);
        for (let i = 0; i < 3; i++) {
          const u = 2.18 - i * 0.337, v = u - 0.337, y = 9.51 + 3.03 * i;
          line(legs, [u * s, y, u * k], [v * s, y + 3.03, -v * k], 0.129, paint);
          line(legs, [u * s, y, u * k], [-v * s, y + 3.03, v * k], 0.129, paint);
        }
      }
      box(legs, s * 0.34, 9.25, 2.55, 0.089, 9.89, 0.089, zinc);
    }
    for (let i = 1; i < 25; i++) box(legs, 0, 9.25 + 0.36 * i, 2.55, 0.71, 0.083, 0.077, zinc);
    box(legs, 0, 18.54, 0, 4.52, 0.37, 4.52, lead, salt);
    legs.reset().translate(0, 18.9, 0).prism(2.07, 2.07, 0.61, 12, { color: red, capTop: true });
    const main = build(pedestal, legs);
    solid.add(main);
    const arm = new Builder(), glass = new Builder(), pulley = new Builder();
    pedestal.add(this.jib);
    this.jib.position.y = MAST;
    this.jib.add(this.rope, this.cradle);
    this.jib.getWorldPosition(this.motor);
    box(arm, -1.72, 0, 0, 9.65, 0.48, 4.96, paint, salt);
    box(arm, -4.95, 0.48, 0, 2.95, 2.72, 4.78, zinc);
    for (let i = 0; i < 4; i++) box(arm, -5, 0.58 + 0.72 * i, 0, 2.99, 0.064, 4.82, lead);
    // Glazing bars at the cab and the high sheaves, the backstay
    // and the twin pendants taking the load from the head.
    box(arm, 1.2, 0.48, 1.89, 2.24, 2.61, 1.78, red);
    box(arm, 1.2, 3.07, 1.89, 2.49, 0.14, 1.96, salt);
    for (let i = 0; i < 3; i++) box(glass, 0.52 + i * 0.69, 1.41, 2.789, 0.61, 1.49, 0.074, [0.39, 0.34, 0.22]);
    box(glass, 2.34, 1.47, 1.87, 0.073, 1.47, 1.53, [0.31, 0.27, 0.19]);
    for (const s of [-1, 1]) {
      const A: V3 = [-1.97, 8.8, 1.12 * s];
      line(arm, [-4.18, 1.91, 1.14 * s], A, 0.27, paint);
      line(arm, [0, 0.71, 1.099 * s], A, 0.28, paint);
      line(arm, [-6.19, 3.15, 1.26 * s], A, 0.083, zinc);
      line(arm, A, [REACH, HEAD + 0.91, s * 0.55], 0.071, zinc);
      line(arm, [-1.96, 7.64, 1.09 * s], [14.96, height(14.96) + 2.02, 0], 0.062, zinc);
      line(arm, [0, 1.04, s * 0.96], [REACH, HEAD, s * 0.77], 0.24, paint);
      box(arm, REACH, HEAD - 0.39, s * 0.59, 1.11, 1.43, 0.36, red, salt);
      box(glass, REACH, HEAD + 1.15, s * 0.58, 0.39, 0.38, 0.38, [1.46, 0.19, 0.069]);
      box(pulley, 0, -1, 0.35 * s, 0.071, 1, 0.071, zinc);
    }
    line(arm, [-1.97, 8.84, 1.28], [-1.97, 8.84, -1.28], 0.41, paint);
    const at = (i: number, s: number): V3 => {
      const x = REACH * i / 12;
      return [x, height(x) + (s === 0 ? 1.76 : 0), s * (0.96 - i * 0.016)];
    };
    line(arm, at(0, 0), at(12, 0), 0.21, paint);
    for (let i = 0; i < 12; i++) {
      const c = i >= 10 && i < 12 ? salt : paint;
      for (const s of [-1, 1]) {
        line(arm, at(i, s), at(i, 0), 0.137, c);
        line(arm, at(i, 0), at(i + 1, s), 0.119, c);
      }
      line(arm, at(i, -1), at(i, 1), 0.168, red);
    }
    build(this.jib, arm);
    build(this.jib, glass, true);
    build(this.rope, pulley);
    this.rope.position.set(REACH, HEAD, 0);

    const deck = new Builder(), on = new Builder();
    box(deck, 0, -0.29, 0, 3.65, 0.29, 3.24, lead, zinc);
    for (const s of [-1, 1]) {
      box(deck, 0, -0.22, 1.62 * s, 3.66, 0.24, 0.065, yellow);
      box(deck, 1.82 * s, -0.19, 0, 0.068, 0.21, 3.26, yellow);
      for (let i = -4; i <= 4; i++) {
        deck.reset().translate(0.39 * i, -0.19, 1.667 * s).rotateZ(-0.49).box(0.14, 0.207, 0.02, lead);
      }
      for (const k of [-1, 1]) {
        const a: V3 = [s * 1.71, 1.34, 1.53 * k];
        box(deck, a[0], 0, a[2], 0.17, 1.44, 0.16, yellow);
        line(deck, a, [0, 3.57, k * 0.26], 0.095, salt);
        box(on, a[0], 1.47, a[2], 0.19, 0.21, 0.187, [1.19, 0.77, 0.38]);
      }
      for (const y of [0.44, 1.09]) box(deck, 0, y, 1.53 * s, 3.41, 0.081, 0.089, yellow);
    }
    box(deck, 0, 3.32, 0, 0.79, 0.68, 0.92, lead, yellow);
    box(deck, 0, 0.63, -1.46, 0.66, 0.67, 0.33, lead);
    box(deck, 0, 0.81, -1.309, 0.36, 0.37, 0.1, salt);
    box(on, 0, 0.88, -1.23, 0.23, 0.21, 0.14, [0.41, 1.03, 0.77]);
    for (let i = 0; i < 3; i++) box(deck, 0, 0.89 + 0.087 * i, -1.148, 0.26, 0.016, 0.026, lead);
    deck.bake([{ pos: [0, 1.89, -0.75], range: 4.6, color: [0.84, 0.67, 0.44] }]);
    build(this.cradle, deck, false, true);
    build(this.cradle, on, true);
    this.move(0);
    this.decks = [
      new Deck(this.cradle, new DeckShape().floor(-1.83, 1.83, -1.62, 1.62, 0).build(), 'metal'),
      new Deck(this.jib, new DeckShape().floor(-6.48, 3.09, -2.46, 2.46, 0.48)
        .box(-6.42, -3.48, -2.39, 2.39, 0.48, 3.21).box(0.1, 2.36, 1, 2.78, 0.48, 3.217)
        .face(at(0, -1), at(0, 1), at(12, 1), at(12, -1)).build(), 'metal'),
    ];
    for (const deck of this.decks) deck.launch = true;
    stops.push({ id: 'cradle', label: 'Hoist', center: this.key, walkOnly: true, radius: 0.69, marker: false, reach: 3.75,
      hidden: () => this.running, onClick: () => this.go() });
  }

  private move(t: number) {
    const up = smooth(0.25, 3.49, t) * (1 - smooth(11.02, 14.72, t));
    const out = smooth(1.48, 5.79, t) * (1 - smooth(7.21, 11.6, t));
    this.jib.rotation.y = REST + 1.96 * out;
    this.cradle.position.set(REACH, 0.32 - MAST + LIFT * up, 0);
    this.rope.scale.y = HEAD - this.cradle.position.y - 3.89;
    this.cradle.localToWorld(this.key.set(0, 1, -1.21));
  }

  private go() {
    this.running = true;
    const s = hearing(this.e.camera, this.key, 21);
    for (const at of [0, 0.196]) this.e.audio.tone({ at, f: 812, gain: s.gain * 0.093, dur: 0.5, send: 0.51, pan: s.pan });
  }

  tick(dt: number) {
    if (!this.running && this.e.hooked(this.cradle)) this.go();
    if (!this.running || dt <= 0) return;
    this.phase += dt;
    this.move(this.phase);
    const v = this.phase;
    if ((this.ping -= dt) <= 0 && (v < 5.79 || v > 7.21)) {
      this.ping = 0.261;
      const s = hearing(this.e.camera, this.motor, 34);
      const k = smooth(0, 1.7, v) * (1 - smooth(4.5, 5.79, v)) + smooth(7.21, 8.72, v) * (1 - smooth(13.13, 14.72, v));
      this.e.audio.tone({ f: 57 + 36 * k, type: 'sawtooth', lp: 432, attack: 0.17, dur: 0.671, pan: s.pan, gain: s.gain * k * 0.049, send: 0.4 });
      this.e.audio.noise({ f: 629 + k * 352, q: 2, attack: 0.12, dur: 0.59, pan: s.pan, gain: s.gain * k * 0.037 });
    }
    if (v >= 15.06) this.reset();
  }

  /** In the view from the fire the arm stands out against the sea.
   * As somebody sets out it brings the sling back down to the dock. */
  offshore() {
    this.running = true;
    this.phase = 6.2;
    this.ping = 0;
    this.move(this.phase);
  }

  reset() {
    this.phase = this.ping = 0;
    this.running = false;
    this.move(0);
  }
}
