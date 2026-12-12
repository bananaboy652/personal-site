// A little film about the very same bay. It runs without an audience; get
// between the projector and the screen and the boat starts following you.
import { ClampToEdgeWrapping, DataTexture, NearestFilter } from 'three';
import type { Engine } from '../../engine/engine';
import { clamp, rng } from '../../engine/math';

const W = 128, H = 72;
const PAPER = 0xffebc0, FOAM = 0x9de3d5, NIGHT = 0x111931, SUN = 0xff9053;

export class Reel {
  private pixels = new Uint8Array(W * H * 4);
  private still = new Uint8Array(this.pixels.length);
  readonly texture = new DataTexture(this.pixels, W, H);
  private boat = 64;
  private x = 18;
  private y = 61;
  private vx = 19;
  private vy = -12;
  private frame = 0;
  private burst = 0;
  private round = 0;
  private soaring = false;
  private time = 0;

  constructor(private engine: Engine, private answer: () => void) {
    const t = this.texture;
    t.magFilter = t.minFilter = NearestFilter;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    const r = rng(511);
    const sky = [0x111b39, 0x222e58, 0x405285, 0x727aaa, 0xd08b99, 0xffb484, 0xffdc9a];
    for (let x = 0; x < W; x++) {
      const ridge = 21 + 5 * Math.sin(x * 0.11) + 2 * Math.sin(x * 0.29) + r() * 1.8;
      const hill = Math.max(14, 36 - Math.min(x, W - x) * 0.66) + Math.sin(x / 4) * 2 + r() * 2;
      for (let y = 0; y < H; y++) {
        const band = clamp(Math.floor((H - y + r() * 4) / 8.3), 0, 6);
        let colour = r() < 0.008 ? FOAM : sky[band];
        const d = Math.hypot(x - 88, y - 39);
        if (d < 11) colour = PAPER;
        if (y < ridge) colour = 0x525078;
        if (y < hill) colour = 0x272b4c;
        if (y < 17) colour = y % 4 === 0 ? 0x355270 : 0x1f3557;
        this.dot(x, y, colour);
      }
    }
    for (let i = 0; i < 44; i++) {
      const x = r() < 0.5 ? r() * 22 : W - r() * 24;
      const h = Math.floor(5 + r() * 19);
      for (let k = 0; k < h; k++) this.row(x, 16 + k, Math.floor((h - k) * 0.18), NIGHT);
    }
    // The distant broken ring and the little beacon on it.
    for (let i = 0; i < 33; i++) this.row(36, 17 + i, i < 6 ? 2 : 1, NIGHT);
    for (let i = 0; i < 35; i++) {
      const a = i * 0.16;
      this.dot(36 + Math.cos(a) * 9, 39 + Math.sin(a) * 2 + Math.cos(a) * 1.4, NIGHT);
    }
    this.still.set(this.pixels);
    this.paint();
  }

  private dot(x: number, y: number, c: number) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = (x + W * y) * 4;
    this.pixels[i] = c >> 16;
    this.pixels[i + 1] = (c >> 8) & 255;
    this.pixels[i + 2] = c & 255;
    this.pixels[i + 3] = 255;
  }

  private row(x: number, y: number, r: number, c: number) {
    for (let j = -r; j <= r; j++) this.dot(x + j, y, c);
  }

  private paint() {
    this.pixels.set(this.still);
    const t = this.time;
    for (let i = 0; i < 19; i++) this.row(88 + Math.sin(i * 13 + t * 2) * 6, i % 15 + 1, 1 + i % 5, i % 4 ? 0xd98a8c : PAPER);
    for (let j = 0; j < 24; j++) this.row((j * 31 + t * 6) % W, (j * 7) % 16, j % 3, 0x5997aa);
    const b = this.boat, h = 10 + Math.round(Math.sin(t * 4) * 0.6);
    for (let j = 0; j < 4; j++) this.row(b, h + j, 6 + j, j === 3 ? PAPER : j === 2 ? SUN : NIGHT);
    this.row(b - 1, h + 4, 3, NIGHT);
    this.row(b - 1, h + 5, 3, PAPER);
    this.row(b - 1, h + 6, 4, SUN);
    for (let i = 0; i < 7; i++) this.dot(b + 2, h + 7 + i, NIGHT);
    this.row(b + 4, h + 12, 2, SUN);
    this.row(b + 4, h + 11, 1, SUN);
    const lit = this.burst > 0;
    this.row(36, 50, 1, lit || t % 2 < 0.35 ? PAPER : SUN);
    if (lit) {
      const r = 38 * (1 - this.burst / 1.5);
      for (let i = 0; i < 32; i++) {
        const a = i * 2.4;
        this.row(36 + r * Math.sin(a), 50 + r * Math.cos(a) - r * r * 0.021, i % 2, i % 3 ? FOAM : PAPER);
      }
    } else {
      for (let i = 5; i > 0; i--) this.dot(this.x - i * this.vx * 0.041, this.y - i * this.vy * 0.041, FOAM);
      this.row(this.x, this.y, 3, PAPER);
      for (let dy = -3; dy <= 3; dy++) this.dot(this.x, this.y + dy, PAPER);
      this.row(this.x, this.y, 1, 0xffffff);
    }
    this.texture.needsUpdate = true;
  }

  update(dt: number) {
    const { player: p, audio } = this.engine;
    const here = p.z > 7 && p.z < 47 && Math.abs(p.x) < 15 && p.y < 12;
    this.time += dt;
    const target = here ? clamp(64 - p.x * 6.6, 9, 119) : 64 + 34 * Math.sin(this.time * 0.7);
    this.boat += (target - this.boat) * (1 - Math.exp(-dt * 14));
    if (this.burst > 0) {
      this.burst -= dt;
      if (this.burst <= 0) this.serve();
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.x < 3 || this.x > 125) this.vx = this.x < 3 ? Math.abs(this.vx) : -Math.abs(this.vx);
      if (this.y > 65) this.vy = -Math.abs(this.vy);
      if (this.y < 15 && this.vy < 0 && this.y > 11 && Math.abs(this.x - this.boat) < 11 && here) {
        this.vy = 32;
        this.vx = (36 - this.x) * 32 / (50 - this.y);
        this.soaring = true;
        audio.chime(14, { gain: 0.11, decay: 1.8 });
      }
      if (this.soaring && this.y >= 50) {
        this.burst = 1.5;
        this.answer();
      } else if (this.y < 0) this.serve();
    }
    this.frame -= dt;
    if (this.frame <= 0) {
      this.frame = 1 / 18;
      this.paint();
    }
  }

  private serve() {
    this.soaring = false;
    this.x = this.round++ % 2 === 0 ? 112 : 16;
    this.y = 57;
    this.vx = this.x < 64 ? 19 : -19;
    this.vy = -14 - (this.round % 3) * 2;
  }

  dispose() {
    this.texture.dispose();
  }
}
