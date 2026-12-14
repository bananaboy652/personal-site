// The world's interface, drawn inside the world's own frame: prompts over
// things you can act on, small markers that show where those things are, a
// place-name card, short messages, and a menu. It is all the pixel font on
// dark boxes, rendered at the frame's resolution before the final pass, so it
// is dithered and scaled up with everything else. Nothing here is a web page.
import { BufferAttribute, BufferGeometry, Camera, DynamicDrawUsage, Mesh, Scene, type ShaderMaterial, Vector3 } from 'three';
import type { Engine, Interactable } from './engine';
import type { Plane } from './plane';
import { CELL, COLS, G, ROWS, advance, cellXY, fontAtlas, glyphSize, shift } from './font';
import { hudMaterial } from './shaders';
import { dial } from './tracks';

export type RGBA = [number, number, number, number];

export const INK: RGBA = [0.93, 0.92, 0.9, 1];
export const MUTED: RGBA = [0.6, 0.6, 0.67, 1];
export const EMBER: RGBA = [0.92, 0.48, 0.25, 1];
export const PANEL: RGBA = [0.03, 0.03, 0.05, 0.86];
export const EDGE: RGBA = [0.8, 0.79, 0.84, 0.5];
const SHADOW: RGBA = [0, 0, 0, 0.7];

export interface MenuItem {
  label: string;
  /** shown at the right of the row */
  hint?: string;
  disabled?: boolean;
  pick: () => void;
}
export interface Menu {
  title: string;
  items: MenuItem[];
  footer?: string;
  onClose?: () => void;
}

const MAX = 1800;
const AW = COLS * CELL;
const AH = ROWS * CELL;

/** what the touch buttons say */
const TOUCH: Record<string, string> = { back: 'Back', full: 'Full screen', note: 'Note', out: 'Get out', view: 'View', horn: 'Horn', radio: 'Radio' };

export type TouchSpot = 'back' | 'full' | 'note' | 'out' | 'view' | 'horn' | 'radio' | 'jump' | 'hook' | 'dash' | 'wing' | 'chute' | 'stick' | 'throttle';
interface Rect { x: number; y: number; w: number; h: number }

export class Hud {
  readonly scene = new Scene();
  readonly camera = new Camera();
  /** frame size in its own pixels */
  w = 320;
  h = 240;
  /** frame pixels per font pixel */
  unit = 1;
  /** CSS pixels per frame pixel */
  texel = 2;
  /** The thumb stick, for the runtime to write and this to draw: where its base is (frame pixels; null
   *  while it rests at home), how far it is pushed (-1..1 each way) and whether a thumb is on it. */
  stick = { held: false, at: null as { x: number; y: number } | null, dx: 0, dy: 0 };
  /** the jump (or brake) button is down */
  jumpHeld = false;
  /** flying by thumb: a thumb is on the throttle lever; and it has pulled the lever back past shut, onto the brakes */
  leverHeld = false;
  leverBrake = false;
  /** the part of the frame the page leaves clear, as fractions of it */
  safe = { x0: 0.5, y0: 0.06, x1: 0.97, y1: 0.95 };
  /** centred layouts (a phone held upright) instead of right-aligned ones */
  centred = false;
  time = 0;
  menu: Menu | null = null;
  /** the browser can fill the screen: offer it to somebody walking about by touch */
  canFull = false;
  /** notes can be left from inside the world here (notes.ts): a button for thumbs, and N among the keys */
  canNote = false;
  /** the pointer is over one of this layer's own buttons or menu rows */
  hot = false;

  private pos = new Float32Array(MAX * 12);
  private uv = new Float32Array(MAX * 8);
  private col = new Float32Array(MAX * 16);
  private n = 0;
  private mesh: Mesh;
  private material: ShaderMaterial;
  private offerTop = Infinity;
  private toasts: { text: string; t: number; life: number }[] = [];
  private card: { title: string; sub: string; t: number; life: number } | null = null;
  private sel = -1;
  private rows: { x: number; y: number; w: number; h: number }[] = [];
  private box = { x: 0, y: 0, w: 0, h: 0 };
  private menuT = 0;
  private hovered: Interactable | null = null;
  private hoverT = 0;
  private restT = 0;
  private px = -1;
  private py = -1;
  private tmp = new Vector3();
  private at = { x: 0, y: 0 };

  constructor(private engine: Engine) {
    const index = new Uint16Array(MAX * 6);
    for (let i = 0; i < MAX; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('uv', new BufferAttribute(this.uv, 2).setUsage(DynamicDrawUsage));
    g.setAttribute('aCol', new BufferAttribute(this.col, 4).setUsage(DynamicDrawUsage));
    g.setIndex(new BufferAttribute(index, 1));
    this.material = hudMaterial(fontAtlas());
    this.mesh = new Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  /** `texel` is the size of one frame pixel in CSS pixels. */
  resize(w: number, h: number, texel: number) {
    this.w = w;
    this.h = h;
    this.texel = texel;
    this.unit = Math.max(1, Math.round(1.9 / texel));
    this.material.uniforms.uRes.value.set(w, h);
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.material.uniforms.map.value as { dispose(): void }).dispose();
    this.material.dispose();
  }

  /* ---- drawing ---- */

  private quad(x: number, y: number, w: number, h: number, u0: number, v0: number, u1: number, v1: number, c: RGBA) {
    if (this.n >= MAX) return;
    const i = this.n++;
    this.pos.set([x, y, 0, x + w, y, 0, x + w, y + h, 0, x, y + h, 0], i * 12);
    this.uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8);
    for (let k = 0; k < 4; k++) this.col.set(c, i * 16 + k * 4);
  }

  rect(x: number, y: number, w: number, h: number, c: RGBA) {
    const [cx, cy] = cellXY(G.block);
    const u = (cx + 4) / AW;
    const v = (cy + 4) / AH;
    this.quad(Math.round(x), Math.round(y), Math.round(w), Math.round(h), u, v, u, v, c);
  }

  measure(str: string, scale = 1) {
    let x = 0;
    for (const ch of str.toUpperCase()) x += advance(ch);
    return (x - 1) * scale * this.unit;
  }

  /** Draw a line of text with its top-left at x, y. Returns its width. */
  text(str: string, x: number, y: number, c: RGBA = INK, scale = 1, shadow = true): number {
    const s = scale * this.unit;
    const draw = (ox: number, oy: number, colour: RGBA) => {
      let cx = Math.round(x) + ox;
      for (const ch of str.toUpperCase()) {
        if (ch !== ' ') {
          const [gx, gy] = cellXY(ch);
          const [gw, gh] = glyphSize(ch);
          this.quad(cx - shift(ch) * s, Math.round(y) + oy, gw * s, gh * s, gx / AW, gy / AH, (gx + gw) / AW, (gy + gh) / AH, colour);
        }
        cx += advance(ch) * s;
      }
    };
    if (shadow) draw(s, s, [SHADOW[0], SHADOW[1], SHADOW[2], SHADOW[3] * c[3]]);
    draw(0, 0, c);
    return this.measure(str, scale);
  }

  /** A dark panel with a thin light edge and its corners nipped off. */
  panel(x: number, y: number, w: number, h: number, alpha = 1) {
    const u = this.unit;
    [x, y, w, h] = [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
    const bg: RGBA = [PANEL[0], PANEL[1], PANEL[2], PANEL[3] * alpha];
    const edge: RGBA = [EDGE[0], EDGE[1], EDGE[2], EDGE[3] * alpha];
    this.rect(x + u, y + u, w - 2 * u, h - 2 * u, bg);
    this.rect(x + u, y, w - 2 * u, u, edge);
    this.rect(x + u, y + h - u, w - 2 * u, u, edge);
    this.rect(x, y + u, u, h - 2 * u, edge);
    this.rect(x + w - u, y + u, u, h - 2 * u, edge);
  }

  /** Words set square in the middle of the frame, a third of the way down it: a black box with a white
   *  edge, and type two sizes up from everything else the frame says (where the frame is wide enough
   *  to take it). Plain and loud. It is drawn for one frame: whoever has something to shout calls this
   *  every frame until it has been said. `more` is a second line under the first, a size bigger still
   *  and in a colour of its own; with `kick` it is a size bigger again, for the frame it lands on. */
  shout(words: string, more?: { words: string; color: RGBA; kick?: boolean }) {
    const u = this.unit;
    const big = this.measure(words, 2) + 28 * u < this.w ? 2 : 1;
    const size = big + 1 + (more?.kick ? 1 : 0);
    const wa = this.measure(words, big);
    const wb = more ? this.measure(more.words, size) : 0;
    const pad = 8 * u;
    const bw = Math.max(wa, wb) + pad * 2;
    const ha = 7 * big * u;
    const gap = 7 * u;
    const hb = more ? 7 * (big + 1) * u + gap : 0;
    const bh = ha + hb + pad * 2;
    const cx = Math.round(this.w / 2);
    const x = Math.round(cx - bw / 2);
    const y = Math.round(this.h * 0.3 - bh / 2);
    this.rect(x - u, y - u, bw + 2 * u, bh + 2 * u, [INK[0], INK[1], INK[2], 1]);
    this.rect(x, y, bw, bh, [0, 0, 0, 0.92]);
    this.text(words, Math.round(cx - wa / 2), y + pad, INK, big, false);
    if (more) this.text(more.words, Math.round(cx - wb / 2), y + pad + ha + gap - (size - big - 1) * 3 * u, more.color, size, false);
  }

  /** Where a point in the world lands on the frame. False if it is behind you. */
  place(world: Vector3, out: { x: number; y: number }) {
    return this.engine.project(world, out);
  }

  /* ---- things that stay up for a while ---- */

  clearToasts() {
    this.toasts.length = 0;
  }

  toast(text: string, seconds = 3.4) {
    this.toasts.push({ text, t: 0, life: seconds });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  /** Place-name title cards are disabled so map names stay off the page view. */
  title(_title: string, _sub = '', _seconds = 6.5) {
    this.card = null;
  }

  /** The place's name is up at the moment (anything else that wants the same patch of frame can wait for it). */
  get titled() {
    return !!this.card;
  }

  open(menu: Menu) {
    this.menu = menu;
    this.sel = menu.items.findIndex((i) => !i.disabled);
    this.menuT = 0;
    this.engine.audio.ui('open');
  }

  close() {
    if (!this.menu) return;
    const m = this.menu;
    this.menu = null;
    this.engine.audio.ui('close');
    m.onClose?.();
  }

  /** Kept so older levels still compile. There used to be small markers over
   *  everything that could be used; they are gone (people find things). */
  nudge(_seconds = 0) {}

  /* ---- input, in frame pixels ---- */

  /** A length given in CSS pixels, in frame pixels: for things a finger has to find. */
  css(n: number) {
    return Math.round(n / this.texel);
  }

  pointer(x: number, y: number) {
    this.px = x;
    this.py = y;
    this.hot = !!this.menu;
    if (!this.menu) return false;
    const hit = this.rows.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    if (hit >= 0 && hit !== this.sel && !this.menu.items[hit].disabled) {
      this.sel = hit;
      this.engine.audio.ui('hover');
    }
    return true;
  }

  /** Returns true if the interface took the click. */
  click(x: number, y: number): boolean {
    const menu = this.menu;
    if (!menu) return false;
    if (this.menuT < 0.15) return true;
    this.pointer(x, y);
    const b = this.box;
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) {
      this.close();
      return true;
    }
    const hit = this.rows.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    if (hit >= 0) this.pick(hit);
    return true;
  }

  key(key: string): boolean {
    const menu = this.menu;
    if (!menu) return false;
    const step = (d: number) => {
      const n = menu.items.length;
      for (let i = 1; i <= n; i++) {
        const k = (((this.sel + d * i) % n) + n) % n;
        if (!menu.items[k].disabled) {
          this.sel = k;
          this.engine.audio.ui('hover');
          return;
        }
      }
    };
    if (key === 'Escape') this.close();
    else if (key === 'ArrowDown' || key === 's') step(1);
    else if (key === 'ArrowUp' || key === 'w') step(-1);
    else if (key === 'Enter' || key === ' ') this.pick(this.sel);
    else return false;
    return true;
  }

  private pick(i: number) {
    const item = this.menu?.items[i];
    if (!item) return;
    if (item.disabled) {
      this.engine.audio.ui('deny');
      return;
    }
    this.engine.audio.ui('pick');
    const was = this.menu;
    item.pick();
    if (this.menu === was) {
      // the choice did not open another menu, so this one is finished with
      this.menu = null;
      was?.onClose?.();
    }
  }

  /* ---- each frame ---- */

  draw(dt: number) {
    this.n = 0;
    this.time += dt;
    const u = this.unit;
    const level = this.engine.level;
    const walking = this.engine.exploring;
    if (level) {
      level.hud?.(this);
      this.engine.people.hud(this);
      if (walking) this.drawWalking(dt);
      else this.drawPrompt(dt);
    }
    this.drawCard(dt);
    this.drawToasts(dt);
    if (this.menu) this.drawMenu(dt, this.menu);
    else this.rows.length = 0;
    this.engine.talk.draw(this);
    void u;
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n * 6);
    g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = g.attributes.aCol.needsUpdate = true;
  }

  private anchorOf(it: Interactable, out: { x: number; y: number }) {
    const cam = this.engine.camera;
    if (it.anchor) this.tmp.copy(it.anchor);
    else if (it.center) this.tmp.copy(it.center).setY(it.center.y + (it.radius ?? 0) * 0.8);
    else if (it.dir) this.tmp.copy(it.dir).multiplyScalar(1000).add(cam.position);
    else return false;
    return this.engine.project(this.tmp, out);
  }

  /** Type for things a finger has to hit: doubled where the frame's pixels are small (a phone). */
  private get thumb() {
    return this.engine.touch && this.unit * this.texel < 1.9 ? 2 : 1;
  }

  /** On foot: a dot to aim with, what the thing in front of you does, and
   *  for the first few seconds, which keys do what. */
  private drawWalking(dt: number) {
    this.offerTop = Infinity;
    const u = this.unit;
    const e = this.engine;
    const ex = e.explore;
    const cx = Math.round(this.w / 2);
    const cy = Math.round(this.h / 2);
    // (in the middle of a conversation there is nothing to aim at and nothing to be told)
    const talking = e.talk.open;
    const hover = this.menu || talking ? null : e.hovered;
    if (hover !== this.hovered) {
      this.hovered = hover;
      this.hoverT = 0;
    }
    // Selection is immediate. Let the dot change colour first, then
    // sound the little note if the eye actually comes to rest here.
    // The moon and the beacon can sit dead ahead on a long glide.
    // Keep them usable without ringing and putting type over the gap.
    const dwell = hover?.dir && e.player.flight.mode === 'wing' ? Infinity : 0.093;
    if (hover && this.hoverT < dwell && this.hoverT + dt >= dwell && !hover.quiet?.()) e.audio.ui('hover');
    this.hoverT += dt;
    if (!this.menu && !talking && !e.resting && !(ex.vehicle && !ex.seat)) {
      const c: RGBA = hover ? [EMBER[0], EMBER[1], EMBER[2], 1] : [INK[0], INK[1], INK[2], 0.7];
      this.rect(cx - u, cy - u, 2 * u, 2 * u, c);
      const motion = e.player.motion;
      if (!ex.vehicle && motion.recovery) {
        const len = Math.ceil((1 - motion.ready) * 5) * u;
        this.rect(cx - 3 * u - len, cy, len, u, EMBER);
        this.rect(cx + 3 * u, cy, len, u, EMBER);
      }
    }
    let hintTop = this.safe.y1 * this.h;
    if (ex.hint > 0 && !this.menu && !talking && !(e.touch && this.toasts.length)) {
      const a = Math.ceil(Math.min(1, ex.hint / 0.8) * 4) / 4;
      const flying = ex.vehicle?.o.kind === 'plane';
      // (a boat has no handbrake, and is not driven)
      const sailing = ex.vehicle?.o.kind === 'boat';
      const hints = e.touch
        ? flying
          ? ['Lever for throttle', 'Pull back to climb']
          : sailing
            ? ['Stick to sail and steer']
          : ex.vehicle
            ? ['Stick to drive', 'Pull back to brake']
            : ['Drag to look', 'Tap to use', 'Hook + Chute']
        : flying
          ? ['W S throttle    A D roll', 'Space pull up    Shift push down', 'V view    E get out    / keys']
          : sailing
            ? ['W S sail    A D steer', 'V view    E get out    / keys']
          : ex.vehicle
            ? ['W S drive    A D steer    Space brake', 'R radio   H horn   V view   E get out   / keys']
            : ['WASD move    Shift run    Space jump    E use', 'Q dash    Hold R to grapple    / keys', 'Hook then C to launch    X wingsuit'];
      if (ex.help && !e.touch) {
        if (flying) hints.push('Roll then pull to turn', 'Hold S to brake    H horn');
        else if (!ex.vehicle) hints.push('Right click also grapples', 'W reel in    S pay out', 'C parachute    Hook low for lift', 'Look to dive    S to flare', 'Tap the same key to fold');
        hints.push(`M sound    F screen    ${this.canNote ? 'N note    ' : ''}Esc back`);
      }
      const lines: string[] = [];
      const available = this.w * (this.safe.x1 - this.safe.x0) - 24 * u;
      for (const row of hints) {
        if (this.measure(row) <= available) {
          lines.push(row);
          continue;
        }
        let current = '';
        for (const part of row.split(/ {3,}/)) {
          for (const word of this.measure(part) > available ? part.split(' ') : [part]) {
            const gap = word === part ? '    ' : ' ';
            const next = current ? current + gap + word : word;
            if (current && this.measure(next) > available) {
              lines.push(current);
              current = word;
            } else current = next;
          }
        }
        if (current) lines.push(current);
      }
      const bw = Math.max(...lines.map((l) => this.measure(l))) + 16 * u;
      const bh = (lines.length * 10 + 7) * u;
      const x = Math.round(cx - bw / 2);
      // (thumbs have the foot of the screen: there the lines go up under the buttons at the top)
      const dash = flying ? 77 : ex.vehicle && !sailing ? 56 : 0;
      const lift = dash && x < this.safe.x0 * this.w + (dash + 12) * u ? 20 : 0;
      const y = e.touch ? Math.round(this.safe.y0 * this.h + this.css(64) + (this.thumbRows - 1) * this.css(40)) : Math.round(this.safe.y1 * this.h - bh - (12 + lift) * u);
      if (!e.touch) hintTop = y;
      this.panel(x, y, bw, bh, a);
      lines.forEach((l, i) => this.text(l, Math.round(cx - this.measure(l) / 2), y + (4 + i * 10) * u, [INK[0], INK[1], INK[2], a], 1, false));
    }
    if (hover && !(ex.help && ex.hint > 0) && this.hoverT >= dwell && !hover.quiet?.()) {
      this.offer(typeof hover.label === 'function' ? hover.label() : hover.label, hintTop);
    }
    this.restT = e.down ? this.restT + dt : 0;
    if (e.down && !talking && !e.touch && this.restT > 1.5 && this.restT < 9) {
      const a = Math.ceil(Math.min(1, (this.restT - 1.5) / 0.6, (9 - this.restT) / 0.8) * 4) / 4;
      const line = e.downUse ? 'E talk    W A S D get up' : 'W A S D get up';
      this.text(line, Math.round(cx - this.measure(line) / 2), Math.round(this.safe.y1 * this.h - 16 * u), [MUTED[0], MUTED[1], MUTED[2], a]);
    }
    this.tuner = Math.max(0, this.tuner - dt);
    if (ex.vehicle?.o.kind === 'car' && !this.menu) this.drawDash(ex.vehicle);
    else if (ex.vehicle?.o.kind === 'plane' && !this.menu) this.drawFlight(ex.vehicle as Plane);
    if (e.touch) this.drawThumbs();
    else this.spots = {};
  }

  /** Break a caption on spaces, keeping short engraved labels intact. */
  private wrap(label: string, available: number) {
    if (this.measure(label) <= available) return [label];
    const lines: string[] = [];
    let line = '';
    for (const word of label.split(/ +/)) {
      const next = line ? line + ' ' + word : word;
      if (line && this.measure(next) > available) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  /** Keep faces and instruments clear. On a wide phone the label fits
   * between the thumbs. On a narrow one, set it above them. */
  private offer(label: string, bottom: number) {
    const u = this.unit;
    const e = this.engine;
    const cx = Math.round(this.w / 2), cy = Math.round(this.h / 2);
    const key = e.touch ? 'Tap' : 'E';
    const kw = this.measure(key);
    let left = this.safe.x0 * this.w, right = this.safe.x1 * this.w;
    if (e.touch && !e.down && this.w > this.h) {
      for (const spot of [this.spots.stick, this.spots.chute, this.spots.wing]) {
        if (spot) left = Math.max(left, spot.x + spot.w + this.css(9));
      }
      for (const spot of [this.spots.hook, this.spots.dash, this.spots.jump]) {
        if (spot) right = Math.min(right, spot.x - this.css(9));
      }
    }
    const available = Math.max(57 * u, right - left - kw - 26 * u);
    const lines = this.wrap(label, available);
    const bw = kw + Math.max(...lines.map(s => this.measure(s))) + 20 * u;
    const x = Math.round(Math.max(left, Math.min(cx - bw / 2, right - bw)));
    const bh = (lines.length * 10 + 3) * u;
    if (e.touch && !e.down) {
      for (const spot of [this.spots.hook, this.spots.dash, this.spots.chute, this.spots.wing, this.spots.stick, this.spots.jump]) {
        if (!spot || x >= spot.x + spot.w || x + bw <= spot.x) continue;
        bottom = Math.min(bottom, spot.y - this.css(9));
      }
    }
    const ex = e.explore;
    const target = cy + Math.round(this.h * (ex.vehicle && !ex.seat ? 0.26 : 0.195));
    const limit = Math.floor(bottom - bh - 4 * u);
    const y = limit < cy + 10 * u ? cy - 18 * u - bh : Math.min(target, limit);
    this.offerTop = y;
    this.panel(x, y, bw, bh);
    this.text(key, x + 5 * u, y + 3 * u, EMBER, 1, false);
    lines.forEach((line, i) => this.text(line, x + 11 * u + kw, y + (3 + 10 * i) * u, INK, 1, false));
  }

  /** For whoever is driving: the gear, the speed and a row of lamps for the revs. As little as will do. */
  tuner = 0;

  private drawDash(v: { gear: number; rpm: number; vx: number; vz: number }) {
    const u = this.unit;
    const s = this.safe;
    const kmh = Math.round(Math.hypot(v.vx, v.vz) * 3.6);
    const gear = v.gear < 0 ? 'R' : `${v.gear}`;
    const speed = `${kmh}`;
    const LAMPS = 8;
    const bw = 56 * u;
    const bh = 19 * u;
    // bottom left of the clear part; with thumbs on the screen, between the stick and the button
    const x = this.engine.touch ? Math.round(this.w / 2 - bw / 2) : Math.round(s.x0 * this.w + 8 * u);
    const y = Math.round(s.y1 * this.h - bh - (this.engine.touch ? this.css(3) : 8 * u));
    this.panel(x, y, bw, bh, 0.8);
    if (this.tuner > 0 && !this.engine.touch) {
      const { audio } = this.engine;
      const ch = audio.enabled ? audio.station : 0;
      const text = ch ? 'FM ' + dial[ch] : 'Radio';
      const cue = ch || this.tuner > 0.95 ? 'R' : 'Off';
      this.panel(x, y - 15 * u, bw, 13 * u, 0.8);
      this.text(text, x + 4 * u, y - 12 * u, INK, 1, false);
      this.text(cue, x + bw - 4 * u - this.measure(cue), y - 12 * u, EMBER, 1, false);
    }
    this.text(gear, x + 5 * u, y + 4 * u, EMBER, 1, false);
    this.text(speed, x + bw - 31 * u - this.measure(speed), y + 4 * u, INK, 1, false);
    this.text('KM/H', x + bw - 28 * u, y + 4 * u, [MUTED[0], MUTED[1], MUTED[2], 0.9], 1, false);
    const lit = Math.round(Math.max(0, Math.min(1, v.rpm)) * LAMPS);
    for (let i = 0; i < LAMPS; i++) {
      const on = i < lit;
      const hot = i >= LAMPS - 2;
      const c: RGBA = on ? (hot ? [0.95, 0.3, 0.2, 1] : [EMBER[0], EMBER[1], EMBER[2], 1]) : [EDGE[0], EDGE[1], EDGE[2], 0.22];
      this.rect(x + 5 * u + i * 4 * u, y + 13 * u, 3 * u, 2 * u, c);
    }
  }

  /** For whoever is flying: how fast, how high, where the throttle is, and a word when the wing is about to let go. */
  private drawFlight(v: Plane) {
    const u = this.unit;
    const s = this.safe;
    const speed = `${Math.round(v.airspeed * 3.6)}`;
    const high = `${Math.max(0, Math.round(v.height))}`;
    const LAMPS = 8;
    const bw = 77 * u;
    const bh = 19 * u;
    // bottom left of the clear part; with thumbs on the screen, between the stick and the lever
    const x = this.engine.touch ? Math.round(this.w / 2 - bw / 2) : Math.round(s.x0 * this.w + 8 * u);
    const y = Math.round(s.y1 * this.h - bh - (this.engine.touch ? this.css(3) : 8 * u));
    const dim: RGBA = [MUTED[0], MUTED[1], MUTED[2], 0.9];
    this.panel(x, y, bw, bh, 0.8);
    this.text(speed, x + 19 * u - this.measure(speed), y + 4 * u, INK, 1, false);
    this.text('KM/H', x + 22 * u, y + 4 * u, dim, 1, false);
    this.text(high, x + bw - 11 * u - this.measure(high), y + 4 * u, INK, 1, false);
    this.text('M', x + bw - 8 * u, y + 4 * u, dim, 1, false);
    const lit = Math.round(Math.max(0, Math.min(1, v.power)) * LAMPS);
    for (let i = 0; i < LAMPS; i++) {
      const c: RGBA = i < lit ? [EMBER[0], EMBER[1], EMBER[2], 1] : [EDGE[0], EDGE[1], EDGE[2], 0.22];
      this.rect(x + 5 * u + i * 4 * u, y + 13 * u, 3 * u, 2 * u, c);
    }
    // the wing about to let go; or stuck fast, and what to do about it
    const word = v.stuck ? (this.engine.touch ? 'HORN' : 'H: HOME') : v.stall > 0.35 ? 'STALL' : '';
    if (word && Math.floor(this.time * 5) % 2 === 0) this.text(word, x + bw - 5 * u - this.measure(word), y + 11 * u, [0.95, 0.3, 0.2, 1], 1, false);
  }

  /* ---- for thumbs ---- */

  private spots: Partial<Record<TouchSpot, Rect>> = {};
  /** where the stick rests, and how far its top travels (frame pixels) */
  private home = { x: 0, y: 0, r: 1 };
  private jumpAt = { x: 0, y: 0, r: 1 };
  /** how many rows of buttons the thumbs have along the top just now */
  private thumbRows = 1;
  private leverAt = { x: 0, open: 0, shut: 1, r: 1 };

  /** A filled circle, as a stack of bars. */
  private disc(cx: number, cy: number, r: number, c: RGBA) {
    const rows = Math.max(5, Math.min(16, Math.round(r / this.unit)));
    const step = (2 * r) / rows;
    for (let i = 0; i < rows; i++) {
      const y = -r + (i + 0.5) * step;
      const half = Math.sqrt(Math.max(0, r * r - y * y));
      this.rect(cx - half, cy - r + i * step, half * 2, Math.ceil(step), c);
    }
  }

  /** What a walker's thumbs need: a stick to move with, a button to jump (or
   *  brake), and along the top the things keys would do. All of it is sized
   *  in real millimetres of screen, not in the frame's pixels. */
  private drawThumbs() {
    const u = this.unit;
    const e = this.engine;
    const s = this.safe;
    const driving = !!e.explore.vehicle;
    const k = this.thumb;
    const top = Math.round(s.y0 * this.h + 2 * u);
    // (the words along the top stay small; it is the boxes that are made big enough for a finger)
    const bh = Math.max(15 * u, this.css(38));
    const spots: Partial<Record<TouchSpot, Rect>> = {};
    const left = Math.round(s.x0 * this.w + 2 * u);
    const right = Math.round(s.x1 * this.w - 2 * u);
    const compact = right - left < 338 * u;
    const gap = (compact ? 3 : 5) * u;
    const start = [left], end = [right];
    const button = (name: TouchSpot, fromRight: boolean, word = TOUCH[name]) => {
      const w = Math.max(this.measure(word) + (compact ? 9 : 16) * u, this.css(52));
      let row = 0;
      while (row < start.length && end[row] - start[row] < w) row++;
      if (row === start.length) {
        start.push(left);
        end.push(right);
      }
      const r = { x: fromRight ? end[row] - w : start[row], y: top + row * (bh + gap), w, h: bh };
      if (fromRight) end[row] -= w + gap;
      else start[row] += w + gap;
      spots[name] = r;
      const ch = e.audio.station;
      const tuned = name === 'radio' && this.tuner > 0 && e.audio.enabled;
      const face = tuned ? dial[ch] : word;
      this.panel(r.x, r.y, w, bh, 0.78);
      this.text(face, Math.round(r.x + (w - this.measure(face)) / 2), Math.round(r.y + (bh - 7 * u) / 2), tuned ? EMBER : INK, 1, false);
    };
    button('back', false);
    const v = e.explore.vehicle;
    if (e.down) button('out', true, 'Get up');
    else if (v) button('out', true, v.o.kind === 'plane' && v.airborne ? 'Jump out' : 'Get out');
    if (this.canFull) button('full', false, compact ? 'Full' : TOUCH.full);
    if (this.canNote) button('note', false);
    if (v && !e.down) {
      button('view', true);
      button('horn', true);
      if (v.o.kind === 'car') button('radio', true);
    }
    this.thumbRows = start.length;
    if (e.down) {
      this.spots = spots;
      return;
    }

    // (in a conversation the thumbs have nothing to steer, and the foot of the screen is the talk's)
    if (e.talk.open) {
      this.spots = spots;
      return;
    }

    // the stick: a dish with a knob in it, bottom left
    // On a narrow phone, keep a strip below both thumbs for the dials.
    const reserve = compact && (v?.o.kind === 'plane' || v?.o.kind === 'car') ? 18 * u : 0;
    const foot = s.y1 * this.h - reserve;
    const R = Math.min(this.css(54), Math.round(this.w * 0.13));
    this.home = { x: Math.round(s.x0 * this.w + this.css(26) + R), y: Math.round(foot - this.css(34) - R), r: R };
    const st = this.stick;
    const bx = st.at?.x ?? this.home.x;
    const by = st.at?.y ?? this.home.y;
    spots.stick = { x: this.home.x - R * 1.35, y: this.home.y - R * 1.35, w: R * 2.7, h: R * 2.7 };
    this.disc(bx, by, R + u, [EDGE[0], EDGE[1], EDGE[2], st.held ? 0.5 : 0.3]);
    this.disc(bx, by, R - u, [PANEL[0], PANEL[1], PANEL[2], 0.62]);
    const kr = Math.round(R * 0.44);
    const kx = bx + st.dx * (R - kr * 0.5);
    const ky = by + st.dy * (R - kr * 0.5);
    this.disc(kx, ky, kr + u, [0, 0, 0, 0.45]);
    this.disc(kx, ky, kr, st.held ? [EMBER[0], EMBER[1], EMBER[2], 0.95] : [INK[0], INK[1], INK[2], 0.55]);

    // flying, the right thumb has a lever in place of the button: the throttle, which stays where it is left
    if (e.explore.vehicle?.o.kind === 'plane') {
      const plane = e.explore.vehicle as Plane;
      const half = this.css(24);
      const lx = Math.round(s.x1 * this.w - this.css(30) - half);
      const shut = Math.round(foot - this.css(78));
      const open = shut - this.css(112);
      const bottom = shut + this.css(46);
      this.leverAt = { x: lx, open, shut, r: half };
      spots.throttle = { x: lx - half - this.css(8), y: open - half, w: (half + this.css(8)) * 2, h: bottom - open + half * 2 };
      // the slot it runs in, a notch where it is shut, and below the notch the brakes
      this.panel(lx - half, open - half, half * 2, bottom - open + half, 0.62);
      this.rect(lx - u, open, 2 * u, shut - open, [EDGE[0], EDGE[1], EDGE[2], 0.35]);
      const notch = shut + Math.round(half * 0.95);
      this.rect(lx - half + 3 * u, notch, half * 2 - 6 * u, u, [EDGE[0], EDGE[1], EDGE[2], 0.45]);
      const bw2 = this.measure('BRAKE');
      if (!this.leverBrake) this.text('BRAKE', Math.round(lx - bw2 / 2), notch + 3 * u, [MUTED[0], MUTED[1], MUTED[2], 0.8], 1, false);
      const ky = this.leverBrake ? notch + Math.round(half * 0.75) : Math.round(shut - (shut - open) * Math.max(0, Math.min(1, plane.power)));
      const kr = Math.round(half * 0.78);
      this.disc(lx, ky, kr + u, [0, 0, 0, 0.45]);
      this.disc(lx, ky, kr, this.leverHeld ? [EMBER[0], EMBER[1], EMBER[2], 0.95] : [INK[0], INK[1], INK[2], 0.6]);
      this.spots = spots;
      return;
    }

    // the button: bottom right
    const word = driving ? 'Brake' : e.player.flying ? 'Up' : 'Jump';
    const r = driving ? Math.max(this.css(38), Math.round(this.measure(word, k) / 2 + 6 * u)) : this.css(38);
    const size = Math.min(k, 1.77 * r / this.measure(word));
    const j = { x: Math.round(s.x1 * this.w - this.css(26) - r), y: Math.round(foot - this.css(48) - r), r };
    this.jumpAt = j;
    spots.jump = { x: j.x - r, y: j.y - r, w: r * 2, h: r * 2 };
    this.disc(j.x, j.y, r + u, [EDGE[0], EDGE[1], EDGE[2], 0.42]);
    this.disc(j.x, j.y, r - u, this.jumpHeld ? [EMBER[0], EMBER[1], EMBER[2], 0.95] : [PANEL[0], PANEL[1], PANEL[2], 0.7]);
    const ink: RGBA = this.jumpHeld ? [0.06, 0.05, 0.05, 1] : [INK[0], INK[1], INK[2], 0.9];
    this.text(word, Math.round(j.x - this.measure(word, size) / 2), Math.round(j.y - 3.5 * size * u), ink, size, false);
    if (!driving && !e.down && !e.player.flying) {
      // The same thumb can steer the view while holding on. Leave room
      // between the running stick and the buttons on a narrow phone.
      const pad = Math.min(this.css(32), Math.max(this.css(26), this.measure('Chute') / 2 + 2 * u));
      const button = (id: 'hook' | 'dash' | 'wing' | 'chute', label: string, x: number, y: number, active: boolean) => {
        const r = pad;
        spots[id] = { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
        this.disc(x, y, r + u, [EDGE[0], EDGE[1], EDGE[2], 0.42]);
        this.disc(x, y, r - u, active ? [EMBER[0], EMBER[1], EMBER[2], 0.91] : [PANEL[0], PANEL[1], PANEL[2], 0.61]);
        const font = Math.min(1, 1.84 * r / this.measure(label));
        this.text(label, Math.round(x - this.measure(label, font) / 2), Math.round(y - 3.5 * u * font), active ? [0.06, 0.05, 0.05, 1] : INK, font, false);
      };
      const gap = r + pad + this.css(8);
      button('hook', 'Hook', j.x, j.y - gap, !!e.controls.hook);
      const high = right - left < this.css(412);
      button('dash', 'Dash', j.x - gap, j.y - (high ? 0 : this.css(24)), e.player.motion.recovery > 0);
      // The left thumb can open either rig while the right holds the
      // hook and aims it. Neither steals the continuous jump surface.
      const row = Math.min(j.y - gap, this.home.y - Math.round(R * 1.35) - pad - this.css(7));
      const x = left + this.css(18) + pad;
      const mode = e.player.flight.mode;
      button('chute', 'Chute', x, row, mode === 'chute');
      button('wing', 'Wing', x + pad * 2 + this.css(9), row, mode === 'wing');
    }
    this.spots = spots;
  }

  /** Which of the thumb controls, if any, is at this spot of the frame. */
  touchSpot(x: number, y: number): TouchSpot | null {
    const g = this.css(10);
    // A hit on a button always wins over a neighbour's padding.
    for (const pad of [0, g]) {
      for (const name of ['back', 'full', 'note', 'out', 'view', 'horn', 'radio'] as const) {
        const r = this.spots[name];
        if (r && x >= r.x - pad && x < r.x + r.w + pad && y >= r.y - pad && y < r.y + r.h + pad) return name;
      }
    }
    const lv = this.spots.throttle;
    if (lv && x >= lv.x && x < lv.x + lv.w && y >= lv.y && y < lv.y + lv.h) return 'throttle';
    const j = this.jumpAt;
    if (this.spots.jump && Math.hypot(x - j.x, y - j.y) < j.r + g) return 'jump';
    for (const name of ['dash', 'hook', 'chute', 'wing'] as const) {
      const r = this.spots[name];
      if (r && Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2) < r.w / 2 + g) return name;
    }
    const st = this.spots.stick;
    if (st && x >= st.x && x < st.x + st.w && y >= st.y && y < st.y + st.h) return 'stick';
    return null;
  }

  /** Where the stick rests and how far it travels, in frame pixels. */
  get stickHome() {
    return this.home;
  }

  /** The throttle lever's track, in frame pixels: across the frame, the height at which it is wide
   *  open, the height at which it is shut (below that is the brakes), and half its width. */
  get lever() {
    return this.leverAt;
  }

  /** From the page's own view nothing is labelled: a thing that can be pressed says so with the small
   *  sound it makes as the pointer comes onto it, and by what it does when it is pressed. (A label over
   *  it got in the way of the picture and of whatever was being said. Somebody who has stepped in gets
   *  their prompts: see drawWalking.) */
  private drawPrompt(dt: number) {
    const e = this.engine;
    const hover = this.menu ? null : e.hovered;
    if (hover !== this.hovered) {
      this.hovered = hover;
      this.hoverT = 0;
      if (hover) e.audio.ui('hover');
    }
    this.hoverT += dt;
  }

  private drawCard(dt: number) {
    const c = this.card;
    if (!c) return;
    c.t += dt;
    if (c.t > c.life) {
      this.card = null;
      return;
    }
    const u = this.unit;
    const out = Math.max(0, Math.min(1, (c.life - c.t) / 0.9));
    const a = Math.ceil(out * 4) / 4;
    const shown = Math.floor(c.t * 20);
    const title = c.title.slice(0, shown);
    const big = this.w > 300 * u ? 2 : 1;
    const full = this.measure(c.title, big);
    const s = this.safe;
    const right = s.x1 * this.w - 8 * u;
    const x = this.centred ? Math.round(((s.x0 + s.x1) / 2) * this.w - full / 2) : Math.round(right - full);
    // The card goes at the foot of the clear part. (Somebody on foot with their thumbs on the screen
    // has the foot of it in use: then it goes up under the buttons at the top.)
    const thumbs = this.engine.exploring && this.engine.touch;
    const y = thumbs ? Math.round(s.y0 * this.h + this.css(64)) : Math.round(s.y1 * this.h - (big * 7 + 22) * u);
    this.text(title, x, y, [INK[0], INK[1], INK[2], a], big);
    const ruleT = Math.max(0, Math.min(1, (c.t - c.title.length / 20) / 0.5));
    if (ruleT > 0) this.rect(x, y + (big * 7 + 4) * u, Math.round(full * ruleT), u, [EMBER[0], EMBER[1], EMBER[2], a]);
    const subAt = c.title.length / 20 + 0.45;
    if (c.sub && c.t > subAt) {
      const sub = c.sub.slice(0, Math.floor((c.t - subAt) * 26));
      const sw = this.measure(c.sub);
      this.text(sub, this.centred ? Math.round(x + full / 2 - sw / 2) : Math.round(x + full - sw), y + (big * 7 + 9) * u, [MUTED[0], MUTED[1], MUTED[2], a]);
    }
  }

  private drawToasts(dt: number) {
    if (!this.toasts.length) return;
    const u = this.unit, s = this.safe;
    const cx = (s.x0 + s.x1) * this.w / 2;
    const span = (s.x1 - s.x0) * this.w;
    const thumbs = this.engine.exploring && this.engine.touch;
    let y = Math.round(s.y0 * this.h + 6 * u);
    // The top buttons may have wrapped onto a second row.
    if (thumbs) {
      for (const key of ['back', 'full', 'out', 'note', 'view', 'radio', 'horn'] as const) {
        const spot = this.spots[key];
        if (spot) y = Math.max(y, spot.y + spot.h + 5 * u);
      }
    }
    this.toasts = this.toasts.filter((t) => (t.t += dt) < t.life);
    // Prefer the most recent line when the others would cover the sight.
    const bottom = Math.min((s.y0 + s.y1) * this.h / 2, thumbs ? this.offerTop : Infinity) - 6 * u;
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i];
      const a = Math.ceil(Math.min(1, t.t / 0.12, (t.life - t.t) / 0.6) * 4) / 4;
      const lines = this.wrap(t.text, Math.max(60 * u, span - 20 * u));
      const bw = Math.max(...lines.map(line => this.measure(line))) + 14 * u;
      const bh = (3 + 10 * lines.length) * u;
      if (i < this.toasts.length - 1 && y + bh > bottom) break;
      const x = Math.round(Math.max(3 * u, Math.min(this.w - bw - 3 * u, cx - bw / 2)));
      this.panel(x, y, bw, bh, a);
      lines.forEach((line, j) => this.text(line, x + 7 * u, y + (3 + 10 * j) * u, [INK[0], INK[1], INK[2], a], 1, false));
      y += bh + 2 * u;
    }
  }

  private drawMenu(dt: number, menu: Menu) {
    const u = this.unit;
    this.menuT += dt;
    const rowH = this.engine.touch ? Math.max(12 * u, this.css(34)) : 12 * u;
    const rowPad = Math.round((rowH - 12 * u) / 2);
    const pad = 8 * u;
    let inner = this.measure(menu.title);
    for (const it of menu.items) inner = Math.max(inner, this.measure(it.label) + 10 * u + (it.hint ? this.measure(it.hint) + 12 * u : 0));
    if (menu.footer) inner = Math.max(inner, this.measure(menu.footer));
    const bw = Math.min(this.w - 6 * u, inner + pad * 2);
    const bh = pad + 9 * u + 6 * u + menu.items.length * rowH + (menu.footer ? 14 * u : 2 * u) + pad - 2 * u;
    const s = this.safe;
    const x = Math.round(Math.max(3 * u, Math.min(this.w - bw - 3 * u, ((s.x0 + s.x1) / 2) * this.w - bw / 2)));
    const y = Math.round(Math.max(3 * u, Math.min(this.h - bh - 3 * u, ((s.y0 + s.y1) / 2) * this.h - bh / 2)));
    // it opens in two steps, like a window in an old menu
    const open = this.menuT < 0.05 ? 0.4 : this.menuT < 0.1 ? 0.8 : 1;
    const oh = Math.round(bh * open);
    this.box = { x, y, w: bw, h: bh };
    this.panel(x, y + Math.round((bh - oh) / 2), bw, oh);
    this.rows.length = 0;
    if (open < 1) return;
    this.text(menu.title, x + pad, y + pad, EMBER, 1, false);
    this.rect(x + pad, y + pad + 10 * u, bw - pad * 2, u, [EDGE[0], EDGE[1], EDGE[2], 0.3]);
    let ry = y + pad + 15 * u;
    menu.items.forEach((it, i) => {
      const on = i === this.sel && !it.disabled;
      this.rows.push({ x: x + 2 * u, y: ry - 2 * u, w: bw - 4 * u, h: rowH });
      if (on) {
        this.rect(x + 3 * u, ry - 2 * u, bw - 6 * u, rowH - u, [EMBER[0], EMBER[1], EMBER[2], 0.92]);
        this.text(G.arrow, x + pad - 2 * u, ry + u + rowPad, [0.06, 0.05, 0.05, 1], 1, false);
      }
      const ink: RGBA = on ? [0.06, 0.05, 0.05, 1] : it.disabled ? [MUTED[0], MUTED[1], MUTED[2], 0.7] : INK;
      this.text(it.label, x + pad + 8 * u, ry + u + rowPad, ink, 1, false);
      if (it.hint) this.text(it.hint, x + bw - pad - this.measure(it.hint), ry + u + rowPad, on ? ink : MUTED, 1, false);
      ry += rowH;
    });
    if (menu.footer) this.text(menu.footer, x + pad, ry + 4 * u, MUTED, 1, false);
  }
}

export function isHidden(it: Interactable) {
  return typeof it.hidden === 'function' ? it.hidden() : !!it.hidden;
}
