// Runs the world on a page: starts the engine, brings up the world that
// belongs to the page being shown, plays its opening, and turns mouse, touch,
// keys and scrolling into things the engine understands. It also looks after
// stepping into the world to walk about (pointer lock, full screen, thumbs).
// It knows nothing about React; World.tsx is a thin shell round it (and so is
// the little test page the levels are built with).
import { DEFAULTS, Engine, type IntroKind, type Level, type Passage, type Settings, stageShare } from './engine/engine';
import { clamp } from './engine/math';
import { store } from './engine/store';
import { Notes } from './notes';
import type { TouchSpot } from './engine/hud';
import { WORLDS, type WorldDef, worldForPath, worldOf } from './engine/worlds';

// Anything the page itself owns. The scene only reacts to the gaps between.
const UI = 'a, button, input, textarea, select, label, iframe, img, video, nav, footer, h1, h2, h3, h4, p, li, svg, [class*="glassFrame"], [class*="resinKey"], [data-world-ui]';
export const overUi = (target: EventTarget | null) => !(target instanceof Element) || target.closest(UI) !== null;

// Each page has its own framing of whichever world is up.
const SHOTS: Record<string, string> = { '/': 'home', '/games': 'games', '/media': 'media' };

export interface Options {
  debug: boolean;
  world: string | null;
  mood: string | null;
  intro: IntroKind | null;
  /** a camera position for the debug fly-about: x, y, z, yaw, pitch, fov */
  cam: number[] | null;
  /** step straight into the world (for testing) */
  walk: boolean;
  settings: Partial<Settings>;
}

/** Options can be set from the address bar, e.g. ?world=relay&lines=360, so a
 *  look can be shared as a link. */
export function readOptions(): Options {
  const q = new URLSearchParams(window.location.search);
  const num = (key: string) => (q.has(key) && q.get(key) !== '' && !Number.isNaN(Number(q.get(key))) ? Number(q.get(key)) : undefined);
  const settings: Partial<Settings> = {};
  const [lines, snap, warp, dither] = [num('lines'), num('snap'), num('warp'), num('dither')];
  if (lines) settings.lines = Math.min(720, Math.max(120, lines));
  if (snap !== undefined) settings.snap = snap;
  if (warp !== undefined) settings.affine = warp;
  if (dither !== undefined) settings.dither = dither;
  const intro = q.get('intro');
  const cam = q.get('cam')?.split(',').map(Number);
  return {
    debug: q.has('debug'),
    world: q.get('world'),
    mood: q.get('mood'),
    intro: intro === 'full' || intro === 'quick' || intro === 'none' ? intro : null,
    cam: cam && cam.length === 6 && cam.every((n) => Number.isFinite(n)) ? cam : null,
    walk: q.has('walk'),
    settings,
  };
}

/** degrees of turn per pixel of mouse travel */
const LOOK = 0.11;

export class Runtime {
  readonly engine: Engine;
  /** notes left from inside the world, where the page allows them (notes.ts) */
  readonly notes: Notes;
  level: Level | null = null;
  world = 'overlook';
  /** the first frame has been drawn */
  live = false;
  lost = false;
  /** between worlds */
  travelling = false;
  private passage?: { id: string; via: Passage };
  /** the page is out of the way: looking through a telescope */
  scope = false;
  /** somebody is walking about in the world */
  exploring = false;
  onFailure: ((reason: unknown) => void) | null = null;
  /** something the shell should re-read has changed */
  onChange: (() => void) | null = null;
  onDebugKey: (() => void) | null = null;
  /** go to another page of the site (the shell does it with the router) */
  onNavigate: ((path: string) => void) | null = null;

  private disposed = false;
  private framing = 0;
  private drag = false;
  private locked = false;
  private wanted: string | null = null;
  /** the click that stepped into the world is still being handed round: it is not also a click on the world */
  private stepping = false;
  /** What somebody walking about had when they began a note: the mouse held, the screen filled. */
  private before = { mouse: false, screen: false };
  /** What the note cost them of that. A browser lets go of the mouse when another window comes to the
   *  front (whatever is typing the note for them, say), and of both at Escape. Only a key press or a
   *  click can take them back, so the very next one does (retake). */
  private owed = { mouse: false, screen: false };
  /** when the browser last let go in the middle of a note; when taking back was last tried; and the
   *  earliest it is worth trying again (a browser refuses the mouse for a moment after Escape) */
  private letGo = -1e9;
  private retook = -1e9;
  private notBefore = 0;
  /** Escape has been asked of the browser for as long as the screen is filled (keys) */
  private escape = false;
  private touches = new Map<number, { role: 'move' | 'look' | 'jump' | 'hook' | 'dash' | 'deploy' | 'button' | 'lever'; spot: TouchSpot | null; x0: number; y0: number; x: number; y: number; t0: number; far: number }>();
  /** reads the phone's notch and home-bar margins (see insets()) */
  private probe: HTMLElement | null = null;
  private timers: number[] = [];
  private undo: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, host: HTMLElement, private options: Options) {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.engine = new Engine(canvas, host, { ...options.settings, motion: !still });
    const e = this.engine;
    e.onFirstFrame = () => {
      this.live = !this.lost;
      this.onChange?.();
    };
    e.onCursor = (pointing) => {
      document.documentElement.style.cursor = pointing ? 'pointer' : '';
    };
    e.onScope = (on) => {
      this.scope = on;
      this.onChange?.();
    };
    e.onExplore = (on) => {
      this.exploring = on;
      this.onChange?.();
    };
    e.onTravel = (id, via) => this.go(id, via);
    e.audio.onChange = () => this.onChange?.();
    // A remembered choice. The browser may wait for the first click.
    e.audio.wanted = store.sound;
    e.audio.station = store.station;
    e.onSound = () => this.onChange?.();
    // (the frame can change size without the window doing so: a page that was laid out before it was shown)
    e.onResize = () => {
      if (!this.framing) this.framing = requestAnimationFrame(this.frame);
    };
    e.hud.canFull = document.fullscreenEnabled;
    // a phone is a finger from the start, before anything has been touched: its buttons are drawn to suit
    e.touch = window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches;
    this.notes = new Notes(e);
    this.notes.onChange = () => this.onChange?.();
    this.notes.onClosed = (by) => {
      this.owed = { mouse: this.before.mouse && !document.pointerLockElement, screen: this.before.screen && !document.fullscreenElement };
      // (a browser that has just let go of the mouse at Escape refuses to give it back for a moment)
      if (by === 'Escape' && performance.now() - this.letGo < 1300) this.notBefore = this.letGo + 1300;
      // (kept or dropped by a key: this is still that key press, and may take back what the note cost)
      this.retake();
    };
    this.listen();
  }

  /* ---- worlds ---- */

  /** Load the world this page belongs to and play its opening. */
  async start(pathname: string) {
    const e = this.engine;
    e.shotName = SHOTS[pathname] ?? 'home';
    e.people.route(pathname);
    const o = this.options;
    const def = worldOf(o.world ?? worldForPath(pathname)?.id);
    // The opening plays every time the page is opened. It is left out only with motion turned off, or when
    // the address asks for a view of its own: a camera, to start on foot, or (see mount) another time of day.
    const kind: IntroKind = !e.settings.motion ? 'none' : o.intro ?? (o.cam || o.walk ? 'none' : 'full');
    const mod = await def.load();
    if (this.disposed) return;
    this.mount(def, mod, kind, o.intro ? undefined : o.mood ?? undefined);
    // Sound is asked for as soon as there is a world to hear, and not only at the first click: there are
    // times a browser allows it straight away (audio.ready), and it cannot say so until it is asked.
    e.audio.ready();
    if (o.mood && this.level?.mood !== o.mood) this.level?.setMood?.(o.mood, 0);
    if (o.cam) {
      e.setFree(true);
      const [x, y, z, yaw, pitch, fov] = o.cam;
      Object.assign(e.free, { x, y, z, yaw, pitch, fov });
    }
    if (o.walk) this.enterExplore();
    e.start();
    // A navigation can beat even the first level's import.
    if (pathname !== window.location.pathname) this.setRoute(window.location.pathname);
  }

  /** `mood` is one the address asked for: the opening ends in the mood the world rests in, so if another
   *  of its moods was asked for, the opening is left out and the world simply shows that one. */
  private mount(def: WorldDef, mod: Awaited<ReturnType<WorldDef['load']>>, kind: IntroKind, mood?: string, through = false) {
    const level = this.engine.arrive(def.id, mod);
    this.level = level;
    this.world = def.id;
    this.engine.setLevel(level, undefined, through);
    this.frame();
    if (mood && mood !== level.mood && level.moods?.some(([name]) => name === mood)) kind = 'none';
    level.intro(kind);
    if (kind === 'none') this.engine.setFade(0);
    this.onScroll();
    this.onChange?.();
  }

  /** The gate was used. Worlds belong to pages, so going to a world means
   *  going to its page; the page change then brings the world up. */
  go(id: string, via?: Passage) {
    const def = WORLDS.find((w) => w.id === id);
    if (!def) return;
    if (this.travelling && via) return;
    this.passage = via ? { id, via } : undefined;
    // A crossing already has the destination module on approach.
    // Keep moving without waiting for the portfolio below to load.
    if (via && this.level?.walk?.links?.some(l => l.via === via)) {
      void this.travel(def.id);
      if (this.onNavigate && def.path !== window.location.pathname) this.onNavigate(def.path);
    } else if (this.onNavigate && def.path !== window.location.pathname) this.onNavigate(def.path);
    else void this.travel(def.id);
  }

  /** Dissolve to another world. */
  async travel(id: string) {
    const def = WORLDS.find((w) => w.id === id);
    if (!def) return;
    if (this.travelling) {
      this.wanted = def.id;                       // asked again mid-journey: go there next
      return;
    }
    if (def.id === this.world) return;
    const via = this.passage?.id === id ? this.passage.via : undefined;
    this.passage = undefined;
    this.travelling = true;
    this.engine.passing = !!via && !!this.level?.walk?.links?.some(l => l.via === via && l.to === id);
    this.onChange?.();
    try {
      await this.cross(def, via);
    } catch (reason) {
      if (!this.onFailure) throw reason;
      this.onFailure(reason);
      return;
    } finally {
      this.engine.passing = false;
      this.travelling = false;
      if (!this.disposed) this.onChange?.();
    }
    const next = this.wanted;
    this.wanted = null;
    if (!this.disposed && next && next !== this.world) void this.travel(next);
  }

  private async cross(def: WorldDef, via?: Passage) {
    const e = this.engine;
    // The view through the windows changes in cloud. Keep the old scene
    // until the other hillside is in memory, with no fade or gate sound.
    const mod = await def.load();
    if (this.disposed) return;
    const walking = e.exploring;
    const from = walking ? this.level?.walk?.links?.find(l => l.via === via && l.to === def.id) : undefined;
    const crossing = walking && via === 'lift' ? this.level?.walk?.lift?.passage() : undefined;
    const car = walking && via ? this.level?.walk?.services?.find(l => l.bay.via === via) : undefined;
    if (!crossing && !from) {
      e.passing = false;
      if (!car) e.audio.ui('travel');
      await e.fadeTo(1, this.lost ? 0 : car ? 0.361 : 0.9);
      if (this.disposed) return;
    }
    const transit = car?.passage();
    this.level = null;
    e.releaseLevel(!!(crossing || (from && from.via !== 'sky')));
    // Escape during the fade has already handed the mouse and screen
    // back to the page. Do not put the visitor back on foot unasked.
    const again = walking && this.exploring;
    const kind: IntroKind = !e.settings.motion ? 'none' : again ? 'quick' : 'full';
    this.mount(def, mod, crossing || from ? 'none' : kind, undefined, !!from);
    if (!from && !crossing && !car) e.audio.ui('arrive');
    if (again && this.exploring && !this.lost) e.enterExplore(via, crossing, transit, from);
  }

  /** Play the current world's opening again, from the top. */
  replay() {
    this.level?.intro(this.engine.settings.motion ? 'full' : 'none');
  }

  /** The page changed: bring up that page's world, or its view of this one. */
  setRoute(pathname: string) {
    const e = this.engine;
    const def = worldForPath(pathname);
    e.shotName = SHOTS[pathname] ?? 'home';
    // (on a project's page, whoever sits in the world behind it has something to say about it)
    e.people.route(pathname);
    if (def && (this.travelling || (def.id !== this.world && this.level))) void this.travel(def.id);
    else e.goTo(e.shotName);
    this.later(() => this.frame(), 300);
  }

  /** Sound on or off: the page's own button, the M key, the debug menu. (The radio in the scene does the same.) */
  setSound(on: boolean) {
    // Sound that was wanted all along, and that the browser was holding back, has just been let out
    // by this very click or key press. That is what pressing a sound button in the silence is for: it
    // is not also a wish to switch the sound off.
    if (!on && this.engine.audio.wanted && this.engine.audio.justWoken) return;
    this.engine.setSound(on);
    this.engine.hud.toast(on ? 'Sound on' : 'Sound off', 1.8);
  }

  toggleSound() {
    this.setSound(!this.engine.audio.wanted);
  }

  private tune() {
    const e = this.engine;
    if (e.explore.vehicle?.o.kind !== 'car') return;
    const a = e.audio;
    if (!a.enabled) {
      if (!a.station) a.station = 1;
      e.setSound(true);
    } else {
      a.station = a.station === 1 ? 2 : a.station === 2 ? 0 : 1;
      a.ui(a.station ? 'pick' : 'off');
    }
    store.station = a.station;
    e.hud.tuner = 2.35;
  }

  /** Whether the browser can fill the screen (an iPhone cannot). */
  get canFullscreen() {
    return document.fullscreenEnabled;
  }

  /* ---- walking about ---- */

  /** Step into the world. The page gets out of the way; Escape comes back. */
  enterExplore(fullscreen = false) {
    const e = this.engine;
    if (this.lost || this.travelling || !e.enterExplore()) return;
    // (asked for by a button of the page's: the same click reaches the window a moment later)
    this.stepping = true;
    this.later(() => (this.stepping = false), 0);
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.touchAction = 'none';
    document.documentElement.style.cursor = '';
    // (looking about by dragging must not select the text of the page that is out of sight)
    this.selectable(false);
    this.owed = { mouse: false, screen: false };
    if (!e.touch) this.lock();
    if (fullscreen) this.fullscreen(true);
    this.keys();
    // (the frame's own interface now has the whole of it, not just what the page left clear)
    this.frame();
  }

  /** Whether dragging over the page selects its text. */
  private selectable(on: boolean) {
    const style = document.documentElement.style;
    style.userSelect = on ? '' : 'none';
    style.setProperty('-webkit-user-select', on ? '' : 'none');
    if (!on) window.getSelection()?.removeAllRanges();
  }

  exitExplore() {
    const e = this.engine;
    if (!e.exploring) return;
    e.exitExplore();
    this.locked = false;
    this.owed = { mouse: false, screen: false };
    this.keys();
    this.touches.clear();
    Object.assign(e.hud.stick, { held: false, at: null, dx: 0, dy: 0 });
    e.hud.jumpHeld = e.hud.leverHeld = e.hud.leverBrake = false;
    document.documentElement.style.overflow = '';
    document.documentElement.style.touchAction = '';
    this.selectable(true);
    if (document.pointerLockElement) document.exitPointerLock();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this.later(() => this.frame(), 50);
  }

  /** Hold the mouse, so that moving it turns the head. */
  private lock() {
    try {
      const p = document.body.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch {
      /* not allowed here: dragging turns the head instead */
    }
  }

  fullscreen(on = !document.fullscreenElement) {
    if (!document.fullscreenEnabled) return;
    if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => undefined);
    else if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }

  /** In a full screen a browser keeps Escape for itself: it leaves the full screen and lets go of the
   *  mouse, whatever the page wanted of the key. Chrome and Edge will hand the key over if asked, and
   *  are asked for as long as somebody is walking about with the screen filled. Escape then does only
   *  what it does here (drops a note; steps back out). Held down it still leaves, which is theirs to keep. */
  private keys() {
    const board = (window.navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
    if (!board?.lock) return;
    const want = this.engine.exploring && !!document.fullscreenElement;
    if (want === this.escape) return;
    this.escape = want;
    try {
      if (want) board.lock(['Escape']).catch(() => (this.escape = false));
      else board.unlock?.();
    } catch {
      this.escape = false;
    }
  }

  /** Begin a note about what is on the screen (N; by thumb, the Note button). */
  private note() {
    const e = this.engine;
    const had = { mouse: !!document.pointerLockElement || this.owed.mouse, screen: !!document.fullscreenElement || this.owed.screen };
    if (!this.notes.open()) return;
    this.before = e.exploring && !e.touch ? had : { mouse: false, screen: false };
  }

  /** Take back the mouse and the full screen that a note cost (owed). A browser allows it only from
   *  a key press or a click, and not for a moment after Escape: so every key and click tries, until it has them. */
  private retake() {
    const o = this.owed;
    if (!o.mouse && !o.screen) return;
    const e = this.engine;
    if (!e.exploring || e.touch) {
      o.mouse = o.screen = false;
      return;
    }
    const acting = (window.navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    const now = performance.now();
    if (this.notes.writing || (acting && !acting.isActive) || now < this.notBefore || now - this.retook < 250) return;
    this.retook = now;
    if (o.mouse && !document.pointerLockElement) this.lock();
    if (o.screen && !document.fullscreenElement) this.fullscreen(true);
  }

  /** Keys while walking. Returns true if the key was one of ours. */
  private walkKey(key: string, down: boolean): boolean {
    const e = this.engine;
    const c = e.controls;
    const v = down ? 1 : 0;
    switch (key.toLowerCase()) {
      // (flying, the arrow keys are a stick: Down pulls the nose up, Up pushes it down. W and S are the throttle.)
      case 'arrowup': if (e.explore.vehicle?.o.kind === 'plane') { c.stick = down ? -1 : (c.stick ?? 0) < 0 ? 0 : c.stick; break; }
      // falls through
      case 'w': c.f = down ? 1 : c.f > 0 ? 0 : c.f; break;
      case 'arrowdown': if (e.explore.vehicle?.o.kind === 'plane') { c.stick = down ? 1 : (c.stick ?? 0) > 0 ? 0 : c.stick; break; }
      // falls through
      case 's': c.f = down ? -1 : c.f < 0 ? 0 : c.f; break;
      case 'd': case 'arrowright': c.r = down ? 1 : c.r > 0 ? 0 : c.r; break;
      case 'a': case 'arrowleft': c.r = down ? -1 : c.r < 0 ? 0 : c.r; break;
      case 'shift': c.run = down; break;
      case 'q': if (down && !e.explore.vehicle && !e.down) c.dash = true; break;
      case 'r':
        if (down && e.explore.vehicle) this.tune();
        c.hook = down && !e.explore.vehicle && !e.down;
        break;
      case 'x': case 'c':
        if (!e.player.flying) {
          if (down && !e.explore.vehicle && !e.down && !e.inScope)
            c.deploy = key.toLowerCase() === 'x' ? 'wing' : 'chute';
          break;
        }
        if (key.toLowerCase() === 'x') return false;
        // falls through
      case 'control': c.up = down ? -1 : c.up < 0 ? 0 : c.up; break;
      case ' ':
        c.jump = down;
        c.up = e.player.flying ? v : c.up < 0 ? c.up : 0;
        break;
      case 'e': case 'enter': if (down) e.use(); break;
      case 'f': if (down) this.fullscreen(); break;
      case 'm': if (down) this.toggleSound(); break;
      case 'v': if (down) e.explore.seat = !e.explore.seat; break;
      case 'h': case '/': case '?':
        if (!down) break;
        if (key.toLowerCase() === 'h' && e.explore.vehicle) c.horn = true;
        else {
          const open = e.explore.hint > 0 && e.explore.help;
          e.explore.help = !open;
          e.explore.hint = open ? 0 : 12;
        }
        break;
      case 'escape': if (down) this.exitExplore(); break;
      default: return false;
    }
    return true;
  }

  /* ---- where the page leaves room ---- */

  /** Aim the view into whatever the page leaves clear, and tell the in-frame
   *  interface where that is. On a wide window the panels are docked left, so
   *  open sky begins at the furthest right any of them reaches. On an upright
   *  screen the clear part is everything below the page's name. */
  frame = () => {
    this.framing = 0;
    const e = this.engine;
    // The page is measured in the window, but the frame it is drawn into can be taller than the window
    // (a phone with its bars showing; see Engine.frameRect), so shares of the frame are worked out
    // against the frame itself. `H` is how much of it can be seen.
    const R = e.frameRect();
    const W = R.width || window.innerWidth;
    const FH = R.height || window.innerHeight;
    const H = Math.min(window.innerHeight, window.visualViewport?.height ?? Infinity);
    const edge = 26;
    const nav = document.querySelector('nav')?.getBoundingClientRect();
    const safe = e.hud.safe;
    if (e.exploring) {
      const m = this.insets();
      Object.assign(safe, { x0: (8 + m.left) / W, x1: 1 - (8 + m.right) / W, y0: (8 + m.top) / FH, y1: (H - 8 - m.bottom) / FH });
      return;
    }
    if (e.portrait) {
      // An upright screen opens as a title screen: the nav and the page's name at the top, and the rest
      // of it left clear as a window on the world. The clear part runs from under the name down to the
      // first panel, which is off the foot of the screen until the page is scrolled.
      e.setFocus(this.level?.portraitFocus ?? 0.5);
      // Keep camera lift steady on mobile so collapsing/expanding browser bars never snap the background world.
      e.setLift(0);
      e.setPanels([]);
      let head = (nav?.bottom ?? edge) + 6;
      let top = H;
      document.querySelectorAll('main [data-world-title], main h1, main [class*="glassFrame"], main img').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height <= 0) return;
        // (whatever starts in the top part of the first screen is the title; everything else is a panel)
        if (r.top + window.scrollY < H * 0.4) head = Math.max(head, Math.min(r.bottom, H * 0.5) + 6);
        else if (r.bottom > head && r.top < top) top = r.top;
      });
      safe.x0 = edge / W;
      safe.x1 = 1 - edge / W;
      safe.y0 = Math.min(0.5, head / FH);
      safe.y1 = clamp((top - 8) / FH, safe.y0 + 0.2, (H - edge) / FH);
      const dim = clamp(window.scrollY / (H * 0.5));
      document.documentElement.style.setProperty('--world-dim', dim.toFixed(3));
      return;
    }
    document.documentElement.style.setProperty('--world-dim', '0');
    e.setLift(0);
    // wider than the stage, the page keeps to the middle (see stageShare) and so does the interface
    const inset = ((1 - stageShare(W / FH)) * W) / 2;
    let right = nav?.right ?? W / 2;
    // panels, and big headings that stand outside any panel
    const panels: { x0: number; x1: number; y0: number; y1: number }[] = [];
    document.querySelectorAll('main [data-world-title], main [class*="glassFrame"], main h1').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      if (r.bottom > 0 && r.top < H * 0.8) right = Math.max(right, r.right);
      // (where it stands on the first screen, whatever the scroll: what the camera keeps its subject clear of)
      const top = r.top + window.scrollY;
      if (top < H) panels.push({ x0: r.left / W, x1: r.right / W, y0: top / FH, y1: Math.min(top + r.height, H) / FH });
    });
    e.setPanels(panels);
    const f = Math.min(right / W, 1);
    const crowded = f > 0.86;
    e.setFocus(crowded ? 0.6 : Math.min(0.8, Math.max(0.6, f + (1 - f) * 0.37)));
    safe.x0 = crowded ? 0.3 : f + 10 / W;
    safe.x1 = 1 - (edge + inset) / W;
    safe.y0 = edge / FH;
    safe.y1 = (H - edge) / FH;
  };

  /** The margins a phone keeps for its notch and home bar, in CSS pixels. */
  private insets() {
    if (!this.probe) {
      const p = document.createElement('div');
      p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
      document.body.appendChild(p);
      this.probe = p;
    }
    const c = getComputedStyle(this.probe);
    const n = (v: string) => parseFloat(v) || 0;
    return { top: n(c.paddingTop), right: n(c.paddingRight), bottom: n(c.paddingBottom), left: n(c.paddingLeft) };
  }

  private onScroll = () => {
    const doc = document.documentElement;
    const page = window.scrollY / Math.max(1, doc.scrollHeight - window.innerHeight);
    this.engine.setScroll(window.scrollY / (window.innerHeight * 1.1), page);
  };

  /* ---- input ---- */

  private listen() {
    const e = this.engine;
    const on = (target: Window | Document | HTMLElement, type: string, fn: (ev: never) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.undo.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    // Sound is on unless it has been switched off, but a browser will not let it start by itself: it
    // starts at the visitor's first click, tap or key press, wherever on the page that is. A browser does
    // not count every one of those (audio.wake), so all of them ask, before anything on the page can
    // keep the event to itself, until the sound is out.
    const wake = () => {
      if (!this.lost) e.audio.wake();
    };
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) on(window, type, wake, { capture: true, passive: true });
    /** The stick, pushed to a place on the frame: work out what it is asking for. */
    const pushStick = (fx: number, fy: number) => {
      const st = e.hud.stick;
      const home = e.hud.stickHome;
      const base = st.at ?? home;
      let dx = (fx - base.x) / home.r;
      let dy = (fy - base.y) / home.r;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        // a dish that was put down under the thumb is dragged along by it, so it is never lost
        if (st.at) {
          st.at.x += (dx - dx / len) * home.r;
          st.at.y += (dy - dy / len) * home.r;
        }
        dx /= len;
        dy /= len;
      }
      st.dx = dx;
      st.dy = dy;
      // nothing in the middle, then a gentle start: a small movement of the thumb is a small movement
      const m = Math.min(1, len);
      const DEAD = 0.16;
      const k = m <= DEAD ? 0 : Math.pow((m - DEAD) / (1 - DEAD), 1.25) / m;
      let r = dx * k;
      let f = -dy * k;
      const c = e.controls;
      if (e.explore.vehicle?.o.kind === 'plane') {
        // flying: side to side rolls it, and drawing the stick back toward you pulls the nose up
        c.r = Math.abs(r) < 0.1 ? 0 : r;
        c.stick = Math.abs(f) < 0.12 ? 0 : -f;
        c.run = false;
        if (!e.hud.leverBrake) c.f = 0;
        return;
      }
      if (e.explore.vehicle) {
        // steering wants the whole sweep of the stick; the throttle mostly wants to know which way
        c.r = Math.abs(r) < 0.12 ? 0 : r;
        c.f = Math.abs(f) < 0.2 ? 0 : f;
        c.run = false;
        return;
      }
      // nearly straight ahead (or straight sideways) is exactly that: no creeping off line
      if (Math.abs(r) < Math.abs(f) * 0.22) r = 0;
      else if (Math.abs(f) < Math.abs(r) * 0.22) f = 0;
      c.r = r;
      c.f = f;
      c.run = m > 0.9;
    };

    /** The throttle lever under a thumb (flying): how far up its track the thumb is. Below where it is
     *  shut are the brakes, for as long as the thumb stays there. */
    const pushLever = (fy: number) => {
      const L = e.hud.lever;
      const c = e.controls;
      const braking = fy > L.shut + L.r * 0.9;
      c.power = braking ? 0 : clamp((L.shut - fy) / Math.max(1, L.shut - L.open));
      c.f = braking ? -1 : 0;
      e.hud.leverBrake = braking;
    };

    on(window, 'contextmenu', (ev: MouseEvent) => {
      if (e.exploring && !this.notes.writing && !overUi(ev.target)) ev.preventDefault();
    });
    // Back reveals the page on pointerup. Its follow-up click can land
    // on the newly uncovered Home link. Consume just that click in capture,
    // before it reaches the page. A fresh press always stands on its own.
    let back: { x: number; y: number } | null = null;
    on(window, 'click', (ev: MouseEvent) => {
      const tap = back;
      back = null;
      if (!tap || !ev.detail || Math.hypot(tap.x - ev.clientX, tap.y - ev.clientY) > 8) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }, { capture: true });
    on(window, 'pointerdown', (ev: PointerEvent) => {
      back = null;
      e.touch = ev.pointerType === 'touch';
      // (while a note is being written the world is held: nothing in it is touched, pressed or looked round)
      if (this.notes.writing) return;
      if (e.exploring && !e.explore.vehicle && !e.touch && ev.button === 2 && !overUi(ev.target)) {
        this.walkKey('r', true);
        ev.preventDefault();
        return;
      }
      if (e.exploring && e.touch) {
        const hud = e.hud;
        const [fx, fy] = e.frameXY(ev.clientX, ev.clientY);
        const spot = hud.menu ? null : hud.touchSpot(fx, fy);
        const t = { role: 'look' as 'move' | 'look' | 'jump' | 'hook' | 'dash' | 'deploy' | 'button' | 'lever', spot, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, t0: performance.now(), far: 0 };
        const moving = Array.from(this.touches.values()).some((o) => o.role === 'move');
        if (spot === 'throttle') {
          t.role = 'lever';
          hud.leverHeld = true;
          pushLever(fy);
        } else if (spot === 'dash' || spot === 'hook') {
          // Like Jump these are also a surface to look around on.
          t.role = spot;
          this.walkKey(spot === 'dash' ? 'q' : 'r', true);
        } else if (spot === 'chute' || spot === 'wing') {
          // A press, not a held key. Keep taking look gestures on the button.
          t.role = 'deploy';
          this.walkKey(spot === 'wing' ? 'x' : 'c', true);
        } else if (spot === 'jump') {
          // (the same thumb can go on to look about; the button stays down until it lifts)
          t.role = 'jump';
          hud.jumpHeld = true;
          this.walkKey(' ', true);
        } else if (spot && spot !== 'stick') t.role = 'button';
        else if (!hud.menu && !e.talk.open && !moving && (spot === 'stick' || (ev.clientX < window.innerWidth * 0.45 && fy > hud.safe.y0 * e.stats.h + hud.css(70)))) {
          t.role = 'move';
          hud.stick.held = true;
          // on the dish, it stays where it is; anywhere else on the left, the dish comes to the thumb
          hud.stick.at = spot === 'stick' ? null : { x: fx, y: fy };
          pushStick(fx, fy);
        }
        this.touches.set(ev.pointerId, t);
        return;
      }
      if ((e.free.on || e.exploring) && !overUi(ev.target)) this.drag = true;
    });
    const up = (ev: PointerEvent) => {
      if (ev.button === 2 || (ev.type === 'pointercancel' && ev.pointerType !== 'touch')) this.walkKey('r', false);
      this.drag = false;
      const t = this.touches.get(ev.pointerId);
      if (!t) return;
      this.touches.delete(ev.pointerId);
      const hud = e.hud;
      if (t.role === 'move') {
        Object.assign(e.controls, { f: hud.leverBrake ? -1 : 0, r: 0, run: false, stick: 0 });
        Object.assign(hud.stick, { held: false, at: null, dx: 0, dy: 0 });
        return;
      }
      if (t.role === 'lever') {
        // (the lever stays where it was left; only the brakes let go with the thumb)
        hud.leverHeld = hud.leverBrake = false;
        e.controls.power = undefined;
        e.controls.f = 0;
        return;
      }
      if (t.role === 'deploy') return;
      if (t.role === 'dash' || t.role === 'hook') {
        this.walkKey(t.role === 'dash' ? 'q' : 'r', false);
        return;
      }
      if (t.role === 'jump') {
        hud.jumpHeld = false;
        this.walkKey(' ', false);
        return;
      }
      if (!e.exploring) return;
      if (t.role === 'button') {
        // (a browser only lets the screen be filled as a finger lifts, so that is when all of these act)
        if (ev.type !== 'pointerup' || t.far > 30) return;
        e.audio.ui('pick');
        if (t.spot === 'back') {
          back = { x: ev.clientX, y: ev.clientY };
          this.exitExplore();
        } else if (t.spot === 'full') this.fullscreen();
        else if (t.spot === 'note') this.note();
        else if (t.spot === 'out') {
          if (e.down) e.rise();
          else e.leave();
        }
        else if (t.spot === 'view') e.explore.seat = !e.explore.seat;
        else if (t.spot === 'horn') e.controls.horn = true;
        else if (t.spot === 'radio') this.tune();
        return;
      }
      // a touch that did not go anywhere is a tap: choose from the menu, or use what is in front
      if (ev.type !== 'pointerup' || t.far > 12 || performance.now() - t.t0 > 350) return;
      if (hud.menu) {
        const [fx, fy] = e.frameXY(ev.clientX, ev.clientY);
        hud.click(fx, fy);
      } else if (e.talk.open) {
        // (a reply is chosen by tapping it; a tap anywhere else is "go on")
        const [fx, fy] = e.frameXY(ev.clientX, ev.clientY);
        e.talk.click(fx, fy);
      } else if (!e.explore.vehicle || e.hovered) e.use();
    };
    on(window, 'pointerup', up);
    on(window, 'pointercancel', up);
    on(window, 'pointermove', (ev: PointerEvent) => {
      e.touch = ev.pointerType === 'touch';
      if (this.notes.writing) return;
      // A change of buttons while another is held arrives as a move.
      if (e.exploring && !e.explore.vehicle && !e.touch && ev.button === 2 && !overUi(ev.target)) this.walkKey('r', !!(ev.buttons & 2));
      const t = this.touches.get(ev.pointerId);
      if (t && e.exploring) {
        const dx = ev.clientX - t.x;
        const dy = ev.clientY - t.y;
        t.x = ev.clientX;
        t.y = ev.clientY;
        t.far = Math.max(t.far, Math.hypot(t.x - t.x0, t.y - t.y0));
        if (t.role === 'button') return;
        if (t.role === 'move') pushStick(...e.frameXY(t.x, t.y));
        else if (t.role === 'lever') pushLever(e.frameXY(t.x, t.y)[1]);
        else e.lookBy(dx * 0.28, dy * 0.28);
        return;
      }
      if (e.exploring) {
        if (this.locked || this.drag) e.lookBy(ev.movementX * LOOK, ev.movementY * LOOK);
        return;
      }
      if (this.drag) e.freeLook(ev.movementX, ev.movementY);
      // (a finger moving over the page is scrolling it: the view does not follow fingers)
      else if (!e.touch) e.setPointer(ev.clientX, ev.clientY, overUi(ev.target));
    }, { passive: true });
    /** The browser has let go of the mouse or of the full screen in the middle of a note. If that was
     *  Escape, it is the note that Escape drops (notes.letGo hears the key come up): the visitor stays
     *  where they are, and what the browser took is taken back at their next key (retake). If it was
     *  another window coming to the front (whatever is typing the note for them), nothing is dropped,
     *  and the Enter that keeps the note takes it back. */
    const taken = () => {
      this.letGo = performance.now();
      this.notes.letGo();
    };
    on(document, 'pointerlockchange', () => {
      const had = this.locked;
      this.locked = !!document.pointerLockElement;
      if (this.locked) this.owed.mouse = false;
      if (!had || this.locked || !e.exploring) return;
      if (this.notes.writing) taken();
      // (the same Escape that has just dropped a note, letting go of the second of the two)
      else if (performance.now() - this.letGo < 700) this.owed.mouse = this.before.mouse;
      // Escape lets go of the mouse; take that as stepping back out.
      else this.exitExplore();
    });
    on(document, 'fullscreenchange', () => {
      if (document.fullscreenElement) this.owed.screen = false;
      else if (e.exploring && this.before.screen) {
        if (this.notes.writing) taken();
        else if (performance.now() - this.letGo < 700) this.owed.screen = true;
      }
      this.keys();
      this.later(() => this.frame(), 80);
    });
    on(document.documentElement, 'pointerleave', () => e.clearPointer());
    on(window, 'click', (ev: MouseEvent) => {
      if (this.lost || this.stepping || this.notes.writing) return;
      if (e.exploring) {
        if (e.touch) return;                          // taps are handled as touches
        if (!this.locked && !document.pointerLockElement) this.lock();
        this.retake();
        e.click();
        return;
      }
      if (overUi(ev.target) || e.free.on) return;
      // (a tap is aimed where it lands, so that it uses what is under it, and barely leans the view)
      e.setPointer(ev.clientX, ev.clientY, false, e.touch ? 0.06 : 1);
      e.click();
      // a finger does not hover: let the prompt show for a moment, then let go
      if (e.touch) this.later(() => e.clearPointer(), 1900);
    });
    // (Scrolling does not hurry an opening along: a reload that comes back part way down the page
    // would never show it. What scrolling changes in the scene waits for the opening to finish.)
    on(window, 'scroll', () => {
      this.onScroll();
      if (!this.framing) this.framing = requestAnimationFrame(this.frame);
    }, { passive: true });
    // Come back to with the Back button, a page may be put up again just as it was left, without
    // loading. That is the page being opened too: at the top of it, the opening plays.
    on(window, 'pageshow', (ev: PageTransitionEvent) => {
      if (ev.persisted && !e.exploring && !e.inScope && window.scrollY < window.innerHeight * 0.5) this.replay();
    });
    on(window, 'resize', () => this.frame());
    // (a phone's bars sliding away change how much of the frame shows without resizing the window)
    if (window.visualViewport) on(window.visualViewport as unknown as Window, 'resize', () => this.frame());
    // Refreshing the page with the keyboard. A browser's own reload forgets that the visitor ever clicked
    // here, and holds the sound back on the page that comes up until they click again. Reloaded by the page
    // itself, from the key they have just pressed, it remembers, and the sound comes straight back. So the
    // refresh keys reload from here: F5 and Ctrl+R, or Cmd+R on a Mac. (With Shift, or Ctrl+F5, it is a
    // reload that also throws away what the browser has kept: that one is left to the browser. So is the
    // reload button, which no page hears.)
    const mac = /Mac|iPhone|iPad/.test(window.navigator.platform);
    on(window, 'keydown', (ev: KeyboardEvent) => {
      if (ev.repeat || ev.shiftKey || ev.altKey || ev.defaultPrevented || !e.audio.wanted) return;
      const r = ev.key === 'r' || ev.key === 'R';
      const refresh = mac ? r && ev.metaKey && !ev.ctrlKey : (r && ev.ctrlKey && !ev.metaKey) || (ev.key === 'F5' && !ev.ctrlKey && !ev.metaKey);
      if (!refresh) return;
      ev.preventDefault();
      window.location.reload();
    });
    on(window, 'keydown', (ev: KeyboardEvent) => {
      if (this.lost || ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const f = e.free;
      // (whatever a note cost of the mouse and the full screen comes back with the next key that is pressed)
      if (ev.key !== 'Escape') this.retake();
      if (this.notes.swallows(ev)) ev.preventDefault();
      // N, anywhere: a note about what is on the screen this moment (where notes can be left: notes.ts)
      else if ((ev.key === 'n' || ev.key === 'N') && this.notes.on) {
        // (the key is not also the first letter of the note)
        ev.preventDefault();
        if (!ev.repeat) this.note();
      } else if (ev.key === '`') this.onDebugKey?.();
      // Walking about, Escape steps back out, whatever else is up: it is the one thing a browser makes of
      // the key when it keeps it for itself, so it is all the key does when it is handed over (keys).
      else if (ev.key === 'Escape' && e.exploring && this.escape) {
        ev.preventDefault();
        if (!ev.repeat) this.exitExplore();
      }
      else if (f.on && this.flyKey(ev.key, true)) ev.preventDefault();
      else if (e.key(ev.key)) ev.preventDefault();
      else if (e.exploring) {
        if (!ev.repeat && this.walkKey(ev.key, true)) ev.preventDefault();
        else if (ev.repeat) ev.preventDefault();
      } else if (ev.key === 'm' || ev.key === 'M') this.toggleSound();
      else if ((ev.key === 'e' || ev.key === 'E') && this.level?.walk && !ev.repeat) this.enterExplore();
    });
    on(window, 'keyup', (ev: KeyboardEvent) => {
      this.notes.swallows(ev);
      if (e.free.on) this.flyKey(ev.key, false);
      if (e.exploring) this.walkKey(ev.key, false);
    });
    on(window, 'blur', () => {
      Object.assign(e.controls, { f: 0, r: 0, run: false, jump: false, up: 0, stick: 0 });
      this.touches.clear();
      e.hud.jumpHeld = e.hud.stick.held = this.drag = false;
      e.dropLine();
    });
    const lost = () => {
      this.lost = true;
      this.live = false;
      e.exitScope();
      this.exitExplore();
      e.stop();
      e.audio.pause(true);
      document.documentElement.style.cursor = '';
      this.onChange?.();
    };
    const restored = () => {
      this.lost = false;
      this.live = !!this.level;
      e.audio.pause(document.hidden);
      if (!document.hidden) e.start();
      this.onChange?.();
    };
    on(this.canvas, 'webglcontextlost', lost);
    on(this.canvas, 'webglcontextrestored', restored);
    this.onScroll();
    this.frame();
    this.later(() => this.frame(), 1200);         // once late content has laid out
    this.later(() => this.frame(), 3500);
  }

  /** Keys for the debug fly-about camera. */
  private flyKey(key: string, down: boolean): boolean {
    const f = this.engine.free;
    const v = down ? 1 : 0;
    switch (key.toLowerCase()) {
      case 'w': f.f = v; break;
      case 's': f.f = -v; break;
      case 'd': f.r = v; break;
      case 'a': f.r = -v; break;
      case 'e': f.u = v; break;
      case 'q': f.u = -v; break;
      case 'shift': f.fast = down; break;
      case '[': if (down) f.fov = Math.min(110, f.fov + 2); break;
      case ']': if (down) f.fov = Math.max(4, f.fov - 2); break;
      default: return false;
    }
    return true;
  }

  private later(fn: () => void, ms: number) {
    this.timers.push(window.setTimeout(fn, ms));
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.onChange = null;
    this.exitExplore();
    this.undo.forEach((f) => f());
    this.timers.forEach((t) => window.clearTimeout(t));
    cancelAnimationFrame(this.framing);
    document.documentElement.style.cursor = '';
    document.documentElement.style.overflow = '';
    document.documentElement.style.touchAction = '';
    this.selectable(true);
    this.notes.dispose();
    this.engine.dispose();
    this.level = null;
  }
}

export { DEFAULTS, WORLDS, store };
export { looksFor } from './cast/looks';
