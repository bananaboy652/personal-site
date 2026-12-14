// The runtime: owns the renderer, the low-resolution frame, the camera rig,
// picking, sound, the in-frame interface and the frame loop. A level plugs
// into it; nothing here knows what any level contains, so worlds can be
// swapped at will (and one of them could one day be walked around in).
import {
  Camera,
  ColorManagement,
  DepthTexture,
  LinearSRGBColorSpace,
  Mesh,
  NearestFilter,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  type ShaderMaterial,
  type Texture,
  Vector3,
  type Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { clearLights } from './atmos';
import { AudioEngine, type AudioSpec } from './audio';
import { type Deck, Ground } from './deck';
import { Hud, isHidden } from './hud';
import { Knife } from './knife';
import { Horizon } from './horizon';
import { Skyline } from './skyline';
import { Approach, type LevelModule } from './approach';
import { worldOf } from './worlds';
import { CrossingLight, type Link, type Route } from './through';
import { FlightView } from './flightView';
import { clamp, lerp, rad, smooth } from './math';
import type { Mirror } from './mirror';
import { People } from './people';
import { type Controls, Player, type Vehicle } from './player';
import { createShared, postMaterial } from './shaders';
import type { Crossing, Ropeway } from './ropeway';
import type { LandingName, ServiceLift, Transfer } from './serviceLift';
import type { Solid } from './solid';
import { Fall } from './fall';
import { Line } from './line';
import { Steps } from './steps';
import { store } from './store';
import type { SurfaceAt } from './surface';
import { Talk } from './talk';
import { limitToView } from './visibility';

/** The widest shape of window a view is composed for: twice as wide as it is tall. On anything wider the
 *  page keeps to a stage of this shape in the middle, and the world shows more to either side of it. */
export const STAGE = 2;
/** A frame narrower than this (width over height) is an upright screen: a phone, or a tablet held
 *  upright with the browser's bars taking some of its height. The page lays itself out as a title screen
 *  at the same point (`max-aspect-ratio: 9/10` in its CSS): the two must agree. */
export const UPRIGHT = 0.9;

/** How much of a frame's width the stage takes up, for a frame `aspect` times as wide as it is tall. The
 *  page does the same sum in CSS (--stage-inset in globals.css): everything up to 2.2:1 is all stage (a
 *  16:9 display with the browser's bars round the page comes to about 2:1 and must not be touched), and
 *  from 2.3:1 it is exactly the 2:1 stage. */
export function stageShare(aspect: number) {
  const inset = clamp((aspect - 2.2) * 1.5, 0, Math.max(0, (aspect - STAGE) / 2));
  return 1 - (2 * inset) / aspect;
}

export interface Interactable {
  id: string;
  /** what the prompt says; a function if it changes ("Radio: on") */
  label: string | (() => string);
  /** A ball in the world... */
  center?: Vector3;
  radius?: number;
  /** ...and more balls that are part of the same thing, for something that is not the shape of one
   *  (somebody sitting down is a face, a chest and a pair of knees): the pointer is on it if it is on
   *  any of them. */
  more?: { center: Vector3; radius: number }[];
  /** Somebody, or something small, that may be in or on a bigger thing which can itself be used: a
   *  passenger in the back of a truck, a bather in a pool. When the pointer is on one of these, the
   *  bigger thing round it is passed over (see Engine.pick): it has the rest of itself to be pointed at. */
  nested?: boolean;
  /** ...or a direction in the sky and an angular radius in radians. */
  dir?: Vector3;
  angle?: number;
  /** where the prompt and marker are drawn, if not just above the ball */
  anchor?: Vector3;
  /** false for things that should not advertise themselves (secrets) */
  marker?: boolean;
  /** Keep it usable while the label would obscure the response. */
  quiet?: () => boolean;
  /** not there at the moment (cannot be picked, shows no marker) */
  hidden?: boolean | (() => boolean);
  /** on foot, how near you must be to use it (default: a few metres, more for big things) */
  reach?: number;
  /** only when walking about (getting into a truck), or only from the framed view */
  walkOnly?: boolean;
  frameOnly?: boolean;
  onClick: () => void;
}

export type Passage = 'sleeper' | 'lift' | LandingName | Route;
export interface Landing {
  pos: [number, number, number];
  yaw: number;
  pitch?: number;
}

/** What a level gives so that it can be walked around in. */
export interface Walk {
  /** the ground and the walls (see solid.ts): hand it the level's meshes */
  solid: Solid;
  /** the height of open water, if there is any: below it you swim */
  water?: number;
  /** Below this height, the terrain is generated as far as anyone goes. */
  openBelow?: number;
  /** Rising air in metres per second at the harness. */
  updraft?(x: number, y: number, z: number): number;
  /** A swimmer rides the surface drawn under their head. */
  swell?(x: number, z: number): number;
  /** Ground reached on foot or by train. Vehicles left behind still
   * need the terrain and water level where they were parked. */
  footing?(): { solid: Solid; water: number } | undefined;
  /** what the ground is made of at a spot (see surface.ts): footsteps, grip and the noise of tyres
   *  follow from it. Without it everything is 'dirt'. */
  surface?: SurfaceAt;
  /** where you step in (your feet) and which way you face. Default: right
   *  under the framed camera, facing what it faces. */
  spawn?: Landing;
  /** Where the far ends of the railway and the cable are. */
  arrivals?: Partial<Record<Passage, Landing>>;
  lift?: Ropeway;
  /** Passes shared across the two landscapes, even on foot. */
  links?: Link[];
  /** Paired goods lifts at the tower. */
  services?: ServiceLift[];
  /** things that can be driven */
  vehicles?: Vehicle[];
  /** Whatever else moves and can be stood on (deck.ts), that is the level's own to move and nobody's
   *  to drive: a snow plough on its rounds. (A vehicle's own deck is found on the vehicle.) */
  decks?: Deck[];
  /** eye height, metres (default 1.62) */
  eye?: number;
  /** Every frame while somebody is walking about, before anybody has moved: the level moves whatever
   *  of its own can be stood on (`decks`) here, so that whoever is on it goes with it in the same
   *  frame and is not left a frame behind. `dt` is the world's own time, which may be standing still. */
  before?(dt: number): void;
  /** every frame while somebody is walking about */
  tick?(dt: number, player: Player, vehicle: Vehicle | null): void;
}

/** Where somebody is to be found in a world, and what they are doing there. */
export interface Spot {
  /** Where: the ground under their feet (standing, leaning), under their seat (sitting, lounging), or
   *  under the small of their back (lying). In the world, or in `parent`'s own space if that is given. */
  at: [number, number, number];
  /** Which way they face, degrees, like a walker's yaw: 0 looks down -Z, positive turns right. Lying on
   *  their back, it is the way their feet point (their head lies the other way). */
  yaw: number;
  /** What they are doing:
   *   stand     on their feet
   *   sit       on something `seat` metres high (a log, a bench; default 0.45)
   *   lean      standing with their back against something behind them
   *   lounge    sat on the ground with their back against something behind them and their knees up
   *   starfish  flat on their back, arms and legs spread, looking at the sky */
  pose: 'stand' | 'sit' | 'lean' | 'lounge' | 'starfish';
  seat?: number;
  /** what they have in their hands: a games console they are playing */
  holding?: 'handheld';
  /** Something that moves, which they are in or on (the bed of a truck): `at` and `yaw` are then in its
   *  own space, and they go where it goes. */
  parent?: Object3D;
  /** Lying down: the place beside them where a visitor can lie down too (the ground there, in the world). */
  beside?: [number, number, number];
}

/** A camera position. Angles are in degrees; yaw is positive to the right.
 *  Without `look`, yaw is an offset from the bearing the engine works out to
 *  put the level's subject in the clear part of the window. With `look`, the
 *  camera aims at that point and yaw and pitch are offsets from it. */
export interface Shot {
  pos: [number, number, number];
  yaw: number;
  pitch: number;
  fov: number;
  /** Keep both sides of a narrow view in shot on a tall phone. */
  minHorizontal?: number;
  look?: [number, number, number];
}

/** How a level should open: the full cutscene (first visit), a short arrival
 *  (repeat visits, and coming through a gate), or already settled (when the
 *  visitor has asked for no motion). */
export type IntroKind = 'full' | 'quick' | 'none';

export interface Level {
  readonly id: string;
  /** shown on the place-name card, e.g. "The Overlook" */
  readonly title: string;
  subtitle?: () => string;
  interactables: Interactable[];
  shots: Record<string, Shot>;
  /** the same views composed for a phone held upright */
  portraitShots?: Record<string, Shot>;
  /** compass bearing of the thing the view is composed around */
  focusAz: number;
  /** where across an upright phone that thing should sit (0..1, default 0.5) */
  portraitFocus?: number;
  /** Something that holds the edge of the picture on any shape of window (the pine at the right of the
   *  Overlook). The camera turns to put the point `at` at `x` across the frame (0 left, 1 right), and the
   *  page's panels no longer decide where it looks: what they cover, they cover. `x` is measured on a
   *  frame up to twice as wide as it is tall; on anything wider the view is not turned further, and the
   *  extra width shows more of the world on both sides. `portraitX` is the same for an upright screen.
   *  When this is set, `focusAz` and `portraitFocus` are not used. */
  anchor?: {
    at: [number, number, number];
    x: number;
    portraitX?: number;
    /** What the picture is about (the tower). If one of the page's panels would stand in front of it, the
     *  camera turns to bring it just clear of them, pushing the anchor toward the edge as it does, but
     *  no further than `most` across the frame (default: `x` + 0.09, about where a tree's trunk leaves
     *  the picture and its boughs still hang into it). */
    keep?: [number, number, number];
    most?: number;
  };
  audio: AudioSpec;
  intro(kind: IntroKind): void;
  /** Set the distant view through a gate without starting playback. */
  glimpse?(position: Vector3): void;
  /** the visitor clicked or scrolled during the opening: get on with it */
  hurry?(): void;
  update(dt: number, time: number): void;
  /** draw anything of its own on the interface layer */
  hud?(hud: Hud): void;
  /** present if the world can be walked around in */
  walk?: Walk;
  /** A bank of drifting fog centred on a fixed height in the world. */
  mistLayer?: { kind: 'coast' | 'hill'; y: number; tint: Vector3; clouds: Texture };
  /** Who is about. `will` is where the site's owner is to be found, to be talked to (the figure and
   *  the talk are the engine's; a level only says where he is and what he is doing there). */
  cast?: { will?: Spot };
  /** somebody stepped into the world, or back out to the page. On the way
   *  out, put back anything that changes the framed view. */
  explore?(on: boolean): void;
  /** How far down the page the visitor has scrolled: 0 at the top, 1 at the
   *  bottom. Change something in the scene (the hour, the weather); the
   *  camera does not move for scrolling. Called when it changes. */
  scroll?(t: number): void;
  /** named actions offered in the debug menu */
  debug?: [string, () => void][];
  /** times of day or kinds of weather the debug menu can switch between: [id, label] */
  moods?: [string, string][];
  mood?: string;
  setMood?(name: string, seconds?: number): void;
  dispose(): void;
}

export interface Settings {
  /** target number of scanlines; the frame is scaled up from this */
  lines: number;
  /** vertex snapping: 0 off, 1 to the pixel, 2 twice as coarse */
  snap: number;
  /** 0 = perspective-correct textures, 1 = fully affine */
  affine: number;
  /** strength of the ordered dither */
  dither: number;
  /** colour levels per channel (32 = 15-bit) */
  levels: number;
  /** false freezes the world: one still frame, no parallax */
  motion: boolean;
}

export const DEFAULTS: Settings = { lines: 720, snap: 1, affine: 1, dither: 1, levels: 32, motion: true };

interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
  /** degrees the view is tipped over, right side down (the eye of somebody in a banking aeroplane) */
  roll?: number;
}

const deg = (r: number) => (r * 180) / Math.PI;

/** Where the view is and what is going on, in plain numbers and words: enough to stand in the same place
 *  again. A note left from inside the world carries one (see notes.ts). */
export interface Where {
  /** which world, and which of its views the page is asking for */
  world: string;
  view: string;
  /** what the visitor is doing: only the page is up, on foot, at a wheel, flying, lying down, at a telescope, or the debug camera */
  mode: 'page' | 'walk' | 'drive' | 'fly' | 'lie' | 'sit' | 'climb' | 'scope' | 'free';
  /** the eye: x, y, z, then yaw, pitch and the lens in degrees (the same six numbers ?cam= takes) */
  eye: number[];
  /** on foot or at a wheel: where the walker is (x, y, z, yaw, pitch) */
  feet?: number[];
  /** what is being driven, where it is, which way it points, how fast, and whether the view is from its seat */
  riding?: { kind: string; at: number[]; heading: number; speed: number; seat: boolean };
  /** the world's own clock in seconds, its hour or weather, and how far down the page has been scrolled (0..1) */
  time: number;
  mood?: string;
  scroll: number;
  /** a conversation is open; and what the thing in front of the visitor offers ("Talk to Will") */
  talking: boolean;
  offered?: string;
  /** what Will and the visitor's own character are wearing, and whether a tower has answered */
  will: string;
  you: string;
  answered: boolean;
  /** the frame: its width and height in its own pixels, and how many screen pixels each is drawn as */
  frame: number[];
  lines: number;
  fps: number;
  draws: number;
  tris: number;
  motion: boolean;
  touch: boolean;
  upright: boolean;
  /** the part of the frame the page leaves clear (x0, y0, x1, y1 as shares of it), and the page's panels the same way */
  clear: number[];
  panels: number[][];
}

export class Engine {
  readonly renderer: WebGLRenderer;
  private readonly liveScene = new Scene();
  private readonly activeMirrors = new Set<Pick<Mirror, 'render'>>();
  preparing?: Approach;
  private incoming?: Approach;
  private receding = 0;
  /** Keep the last frame at the threshold until the opposite bank
   * can take the next step, even on a late module download. */
  passing = false;
  get scene() { return this.preparing?.scene ?? this.liveScene; }
  get mirrors() { return this.preparing?.mirrors ?? this.activeMirrors; }
  readonly camera = new PerspectiveCamera(50, 1, 0.3, 14000);
  readonly shared = createShared();
  readonly settings: Settings;
  readonly audio = new AudioEngine();
  readonly hud: Hud;
  /** a conversation with somebody in the world (talk.ts) */
  readonly talk: Talk;
  /** who is about: the site's owner, and the visitor's own character (people.ts) */
  readonly people: People;
  readonly stats = { fps: 0, ms: 0, w: 0, h: 0, scale: 1, calls: 0, tris: 0 };
  /** Last CSS size used for the backing canvas; on mobile we lock height to the max seen for a given width
   *  so dynamic browser toolbars expanding/contracting on scroll never reallocate or flicker the WebGL buffer. */
  private hostSize = { w: 0, h: 0 };
  level: Level | null = null;
  time = 0;
  /** the window is taller than it is wide (a phone held upright) */
  portrait = false;
  /** how far up the frame the picture is slid on a phone (see setLift) */
  private lift = { x: 0, target: 0 };
  /** the last input was a finger, not a mouse */
  touch = false;
  /** the thing under the pointer, if any */
  hovered: Interactable | null = null;
  /** the name of the view the current page wants ("home", "games", ...) */
  shotName = 'home';
  /** a gate was used: go to another world */
  onTravel: ((world: string, via?: Passage) => void) | null = null;
  onCursor: ((pointing: boolean) => void) | null = null;
  /** looking through a telescope began or ended */
  onScope: ((on: boolean) => void) | null = null;
  /** somebody stepped into the world to walk about, or stepped back out */
  onExplore: ((on: boolean) => void) | null = null;
  /** the sound was switched on or off (the radio, a key, or the page's own button) */
  onSound: (() => void) | null = null;
  /** the frame has changed size (whoever lays the page's panels over it should measure again) */
  onResize: (() => void) | null = null;
  /** whoever is walking about */
  readonly player = new Player();
  private steps = new Steps();
  private grapple = new Line();
  private horizon = new Horizon();
  /** what a long drop looks and sounds like (fall.ts) */
  readonly fall = new Fall();
  /** what somebody who has hopped their way up to the most that hopping gives has in their hand (knife.ts) */
  readonly knife = new Knife(this.shared, this.audio);
  private rig?: FlightView;
  /** what their keys or thumbs are asking for */
  readonly controls: Controls = { f: 0, r: 0, run: false, jump: false, up: 0 };
  /** walking-about state: `t` runs 0..1 as the camera goes from the framed view to the eye */
  private knownControls = new Set<string>();
  readonly explore = { on: false, t: 0, vehicle: null as Vehicle | null, orbit: 0, seat: false, hint: 0, help: false, idle: 0 };
  /** something has hold of the walker and moves them itself (see hold) */
  private carry: ((dt: number, pl: Player) => boolean) | null = null;
  /** what is under a walker's feet: the level's ground, and whatever of its vehicles can be stood on (deck.ts) */
  private ground = new Ground();
  /** the deck the walker is stood on (or in the air over), which takes them with it: see afoot */
  private riding: Deck | null = null;
  /** how much of the world's own time this frame is (see Walk.before) */
  private worldDt = 0;
  /** lying on your back somewhere, looking at the sky (see rest), or sat on the ground (see sit): `t` runs 0..1 as you go down */
  /** On a moving deck, both the seat and the spot in the aisle where
   *  you stand back up are in the vehicle's own coordinates. */
  private aboard: { deck: Deck; aisle: Vector3; from: Vector3 } | null = null;
  private lying = { on: false, t: 0, x: 0, y: 0, z: 0, yaw: 0, sit: false, pitch: 0, use: null as (() => void) | null };
  /** Whoever is walking about was lying down (asleep, in a bunk) when this world took the place of the last.
   *  A world that has somewhere for them to wake may lay them down there when they step into it
   *  (Level.explore); it is forgotten as soon as they have. */
  asleep = false;
  onFirstFrame: (() => void) | null = null;
  /** the debug fly-about camera */
  readonly free = { on: false, x: 0, y: 2, z: 0, yaw: 0, pitch: 0, fov: 50, f: 0, r: 0, u: 0, fast: false };
  /** Held still: nothing moves and no time passes, but the picture stays up (somebody is writing a note
   *  about exactly this moment: see notes.ts). The sound goes on. */
  held = false;

  private target: WebGLRenderTarget;
  private crossingLight?: CrossingLight;
  private postScene = new Scene();
  private postCam = new Camera();
  private postMat: ShaderMaterial;
  private raf = 0;
  private last = 0;
  private frames = 0;
  private acc = { t: 0, n: 0, ms: 0, slowWindows: 0 };
  private pointer = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, ui: true };
  private scroll = { t: 0, target: 0, page: 0, pageTarget: 0, told: -1 };
  private focus = { x: 0.63, target: 0.63, set: false };
  /** the page's panels as they stand before any scrolling, in shares of the frame (see setPanels) */
  private panels: { x0: number; x1: number; y0: number; y1: number }[] = [];
  /** how far across the frame those panels reach at the height of whatever the level wants kept clear */
  private clear = { x: 0, target: 0, set: false };
  private fromPose: Pose = { x: 0, y: 2, z: 0, yaw: 0, pitch: 0, fov: 50 };
  private to: Shot = { pos: [0, 2, 0], yaw: 0, pitch: 0, fov: 50 };
  private toNamed = true;
  private pose: Pose = { ...this.fromPose };
  private shotT = 1;
  private shotDur = 1;
  private shotEase: (k: number) => number = (k) => smooth(0, 1, k);
  /** Looking closely at something (enterScope): how far into it the view is; how far the glass has been
   *  swung from where it was first pointed, degrees to the right and up, and how far it may be; whether
   *  it is a plain look with no glass round it; (on foot) that the view is to be put back where the
   *  page keeps it once the eye has come away; and where the pointer was when the glass was taken up,
   *  and at the last look. */
  private scope = { on: false, t: 0, yaw: 0, pitch: 0, arc: [0, 0] as [number, number], plain: false, back: false, px: 0, py: 0, lx: 0, ly: 0 };
  private fade = { v: 0, from: 0, to: 0, t: 1, dur: 1, done: null as (() => void) | null };
  private flashV = new Vector3();
  private observer: ResizeObserver;
  private ray = new Vector3();
  private tmp = new Vector3();
  /** which ball of a thing the pointer was last found to be best on (see pointedAt) */
  private ball = { center: this.tmp, radius: 0, t: 0 };
  private disposed = false;
  private pointing = false;

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, settings: Partial<Settings> = {}) {
    limitToView(this.scene);
    this.settings = { ...DEFAULTS, ...settings };
    // Colours are authored as the values that reach the screen. Lighting is
    // done in that same space, the way the old hardware did it.
    ColorManagement.enabled = false;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setPixelRatio(1);
    this.target = new WebGLRenderTarget(4, 4, { minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
    // Use the depth we already draw to give the far shore finer pixels.
    // No second camera or extra pass through the world.
    this.target.depthTexture = new DepthTexture(4, 4);
    this.postMat = postMaterial();
    this.postMat.uniforms.tDepth.value = this.target.depthTexture;
    this.postMat.uniforms.tScene.value = this.target.texture;
    const quad = new Mesh(new PlaneGeometry(2, 2), this.postMat);
    quad.frustumCulled = false;
    this.postScene.add(quad);
    this.camera.rotation.order = 'YXZ';
    this.hud = new Hud(this);
    this.talk = new Talk(this);
    this.people = new People(this);
    // (the air going past somebody on a long fall stands in the world, not on the glass: fall.ts)
    this.scene.add(this.fall.object, this.grapple.object);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  /* ---- lifecycle ---- */

  /** Let go of the departing level, including voices which have their own
   * audio nodes outside the scene graph. Keep the visitor for the crossing. */
  releaseLevel(through = false) {
    this.crossingLight = through ? new CrossingLight(this.shared) : undefined;
    const level = this.level;
    this.level = null;
    this.hovered = null;
    for (const v of level?.walk?.vehicles ?? []) v.dispose();
    level?.dispose();
  }

  private forgetApproach() {
    this.incoming?.discard(this);
    this.incoming = undefined;
  }

  /** Discard an unused approach if somebody went another way. */
  arrive(id: string, mod: LevelModule) {
    const approach = this.incoming;
    this.incoming = undefined;
    if (approach?.destination.id === id) return approach.enter(this, mod);
    approach?.discard(this);
    return new mod.default(this);
  }

  /** Swap a level in. The one before, if any, should already be disposed. */
  setLevel(level: Level, shot = this.shotName, through = false) {
    clearLights(this.shared);
    if (!through) this.dropLine();
    this.level = level;
    this.shotName = shot;
    this.hovered = null;
    this.hud.menu = null;
    this.scope.on = false;
    this.scope.t = 0;
    Object.assign(this.explore, { on: false, t: 0, vehicle: null });
    this.scroll.told = -1;
    this.to = this.named(shot);
    this.toNamed = true;
    this.shotT = 1;
    this.pose = this.resolve(this.to, this.aimFor(this.to));
    this.audio.setSpec(level.audio);
    this.talk.close();
    this.carry = null;
    this.riding = null;
    this.asleep = this.lying.on && !this.lying.sit;
    this.lying.on = false;
    this.lying.t = 0;
    this.aboard = null;
    this.people.setLevel(level);
  }

  start() {
    if (this.raf || this.disposed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  dispose() {
    this.disposed = true;
    this.forgetApproach();
    this.stop();
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.people.dispose();
    this.releaseLevel();
    this.audio.dispose();
    this.hud.dispose();
    this.knife.dispose();
    this.rig?.dispose();
    this.grapple.dispose();
    this.fall.dispose();
    this.target.dispose();
    this.postMat.dispose();
    (this.postScene.children[0] as Mesh).geometry.dispose();
    this.renderer.dispose();
  }

  private onVisibility = () => {
    const pause = document.hidden || this.renderer.getContext().isContextLost();
    this.audio.pause(pause);
    if (pause) this.stop();
    else this.start();
  };

  /** The visitor wants sound, or does not, and it is remembered. Call it from a click, a tap or a key
   *  press: a browser lets sound start no other way. */
  setSound(on: boolean) {
    const a = this.audio;
    a.wanted = on;
    store.sound = on;
    if (on) {
      a.enable();
      a.ui('on');
    } else {
      if (a.enabled) a.ui('off');
      a.disable();
    }
    this.onSound?.();
  }

  /* ---- sizing ---- */

  /** Budget for the distant view first. The film pass groups neighbouring pixels
   *  on near surfaces. Keep the same budget on wide and high density displays. */
  resize() {
    const cw = this.host.clientWidth;
    const ch = this.host.clientHeight;
    if (cw <= 0 || ch <= 0) return;
    const coarse = this.touch || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    if (coarse && cw === this.hostSize.w && ch < this.hostSize.h) {
      // Browser chrome (address/bottom bar) expanded on scroll: keep the larger backing buffer so the scene stays steady.
      return;
    }
    const effH = coarse && cw === this.hostSize.w ? Math.max(ch, this.hostSize.h) : ch;
    this.hostSize.w = cw;
    this.hostSize.h = effH;
    const dpr = window.devicePixelRatio || 1;
    const devW = Math.max(1, Math.round(cw * dpr));
    const devH = Math.max(1, Math.round(effH * dpr));
    const scale = Math.max(1, devH / this.settings.lines, Math.sqrt(devW * devH / 1_200_000));
    const w = Math.ceil(devW / scale);
    const h = Math.ceil(devH / scale);
    if (w === this.stats.w && h === this.stats.h && scale === this.stats.scale) return;
    Object.assign(this.stats, { w, h, scale });
    this.renderer.setSize(w, h, false);
    this.target.setSize(w, h);
    this.canvas.style.width = `${(w * scale) / dpr}px`;
    this.canvas.style.height = `${(h * scale) / dpr}px`;
    this.camera.aspect = w / h;
    this.postMat.uniforms.uAspect.value = w / h;
    this.postMat.uniforms.uFrame.value.set(w, h);
    this.hud.resize(w, h, scale / dpr);
    const portrait = w / h < UPRIGHT;
    if (portrait !== this.portrait) {
      this.portrait = portrait;
      if (this.level && this.toNamed) this.to = this.named(this.shotName);
    }
    this.hud.centred = portrait;
    this.applySettings();
    // Redraw immediately after setSize() so the freshly cleared WebGL buffer never flashes black before the next rAF.
    if (this.level && this.frames > 0) this.repaint();
    this.onResize?.();
  }

  /** Synchronously re-renders the current camera/scene into the resized buffer without advancing simulation time. */
  private repaint() {
    this.camera.updateProjectionMatrix();
    this.paint();
  }

  private paint() {
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.render(this.scene, this.camera);
    this.stats.calls = r.info.render.calls;
    this.stats.tris = r.info.render.triangles;
    this.postMat.uniforms.uClip.value.set(this.camera.near, this.camera.far);
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);
    // Screen lettering and touch controls keep the same size on every backdrop.
    r.autoClear = false;
    if (this.fade.v < 0.5) {
      this.knife.draw(r);
      this.rig?.draw(r);
    }
    r.render(this.hud.scene, this.hud.camera);
    r.autoClear = true;
  }

  applySettings() {
    const { w, h } = this.stats;
    const s = this.settings;
    const k = s.snap > 0 ? 1 / s.snap : 1e4;
    this.shared.uSnap.value.set((w / 2) * k, (h / 2) * k);
    this.shared.uAffine.value = s.affine;
    this.postMat.uniforms.uDither.value = s.dither;
    this.postMat.uniforms.uLevels.value = s.levels;
  }

  setLines(lines: number) {
    this.settings.lines = lines;
    this.resize();
  }

  /* ---- input ---- */

  /** Pointer position in CSS pixels. `overUi` is true while it is over page
   *  content, which always wins over the scene behind it. `lean` is how far the
   *  page's view leans after it: all the way for a mouse, next to nothing for a
   *  finger, which is on the page to scroll it or to tap something and not to
   *  point (a view that swung after every touch felt broken). */
  setPointer(clientX: number, clientY: number, overUi: boolean, lean = 1) {
    const p = this.pointer;
    const r = this.frameRect();
    p.nx = ((clientX - r.left) / r.width) * 2 - 1;
    p.ny = -(((clientY - r.top) / r.height) * 2 - 1);
    p.tx = p.nx * lean;
    p.ty = p.ny * lean;
    p.ui = overUi;
  }

  /** Where the frame is on the page, in CSS pixels. It is NOT the window: on a phone the frame is as
   *  tall as the screen gets with the browser's bars away, so it does not jump when they come and go,
   *  and the foot of it may be under them. Anything that turns a touch into a place on the frame, or a
   *  place on the page into a share of the frame, must measure against this. */
  frameRect(): DOMRect {
    return this.canvas.getBoundingClientRect();
  }

  /** A point of the page (CSS pixels) in the frame's own pixels. */
  frameXY(clientX: number, clientY: number): [number, number] {
    const r = this.frameRect();
    return [((clientX - r.left) / r.width) * this.stats.w, ((clientY - r.top) / r.height) * this.stats.h];
  }

  clearPointer() {
    this.pointer.tx = 0;
    this.pointer.ty = 0;
    this.pointer.ui = true;
  }

  /** Is the pointer over the world (not the page)? If so, `out` is set to the
   *  direction it points in; the ray starts at camera.position. */
  pointerRay(out: Vector3): boolean {
    if (this.explore.on) {
      // on foot the pointer is wherever you are looking
      this.camera.getWorldDirection(out);
      return true;
    }
    out.set(this.pointer.nx, this.pointer.ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return !this.pointer.ui;
  }

  /** `t` is how far past the opening screen the page is (1 = a screen and a
   *  bit); `page` is how far down the whole page (0 top, 1 bottom). */
  setScroll(t: number, page = 0) {
    this.scroll.target = clamp(t);
    this.scroll.pageTarget = clamp(page);
    if (this.scope.on && t > 0.04) this.exitScope();
  }

  /** Where the page's panels stand on its first screen (before any scrolling), in shares of the frame.
   *  A level with an anchor uses them to keep its subject out from behind them (Level.anchor.keep). They
   *  are the unscrolled positions on purpose: the view must not turn as the page scrolls. */
  setPanels(rects: { x0: number; x1: number; y0: number; y1: number }[]) {
    this.panels = rects;
  }

  /** Where across the window (0 left, 1 right) the level's subject should sit. */
  setFocus(x: number) {
    this.focus.target = clamp(x, 0.2, 0.85);
    if (!this.focus.set) this.focus.x = this.focus.target;
    this.focus.set = true;
  }

  /** Click at the last pointer position. Returns true if something took it. */
  click(): boolean {
    const [hx, hy] = this.hudXY();
    if (this.explore.on) {
      // the mouse is held while walking, so a click chooses rather than points
      if (this.hud.menu) return this.hud.key('Enter');
      // (a click in an aeroplane that is in the air is not a wish to get out of it, and is not told off for being one)
      const v = this.explore.vehicle;
      if (v && !this.hovered && !this.talk.open && !this.scope.on && !v.canLeave(true)) return true;
      return this.use();
    }
    if (this.talk.click(hx, hy)) return true;
    if (this.hud.click(hx, hy)) return true;
    this.level?.hurry?.();
    if (this.scope.on) {
      this.exitScope();
      return true;
    }
    const hit = this.pick();
    if (!hit) return false;
    hit.onClick();
    return true;
  }

  /** A key was pressed. Returns true if the world used it. */
  key(key: string): boolean {
    if (this.talk.key(key)) return true;
    if (this.hud.key(key)) return true;
    if (key === 'Escape' && this.scope.on) {
      this.exitScope();
      return true;
    }
    return false;
  }

  private hudXY(): [number, number] {
    return [(this.pointer.nx * 0.5 + 0.5) * this.stats.w, (0.5 - this.pointer.ny * 0.5) * this.stats.h];
  }

  /** Where a point in the world lands on the frame, in frame pixels. */
  project(world: Vector3, out: { x: number; y: number }): boolean {
    const v = this.tmp.copy(world).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z > -0.2) return false;
    v.applyMatrix4(this.camera.projectionMatrix);
    out.x = (v.x * 0.5 + 0.5) * this.stats.w;
    out.y = (0.5 - v.y * 0.5) * this.stats.h;
    return true;
  }

  private pick(): Interactable | null {
    const level = this.level;
    const walking = this.explore.on;
    // (Somebody driving, sailing or flying has their hands full: nothing is offered them and nothing
    // answers but the thing they are in, which E gets them out of. See use.)
    if (!level || (this.pointer.ui && !walking) || this.hud.menu || this.scope.on || this.carry || (walking && this.explore.vehicle)) return null;
    const cam = this.camera;
    const dir = walking ? cam.getWorldDirection(this.ray) : this.ray.set(this.pointer.nx, this.pointer.ny, 0.5).unproject(cam).sub(cam.position).normalize();
    const own = level.interactables;
    const others = this.people.interactables;
    const count = own.length + others.length;
    // Somebody sat in something bigger (the back of a truck, a pool) is a small thing INSIDE a big one, and
    // by the rule below would never be picked: wherever the pointer is on them, it is nearer the big
    // thing's middle for its size. So first: is the pointer on one of those (Interactable.nested)? If it
    // is, the bigger thing they are inside of is passed over. And if it is squarely on them (their balls
    // are a good deal bigger than they are), so is anything that lies beyond them: the cab of the truck,
    // seen past somebody in the back of it. They are in front of it.
    let inner: Vector3 | null = null;
    let innerR = 0;
    let innerT = 0;
    let innerScore = 1;
    for (let i = 0; i < count; i++) {
      const it = i < own.length ? own[i] : others[i - own.length];
      if (!it.nested || isHidden(it) || (walking ? it.frameOnly : it.walkOnly)) continue;
      const score = this.pointedAt(it, dir, walking);
      if (score <= innerScore) {
        innerScore = score;
        inner = this.ball.center;
        innerR = this.ball.radius;
        innerT = this.ball.t;
      }
    }
    // Of everything the pointer is over, take the one whose middle it is
    // nearest to (measured against that thing's own size), so a small thing
    // beside a big one can still be picked. Things in the sky come last.
    let best: Interactable | null = null;
    let bestScore = 1;
    for (let i = 0; i < count; i++) {
      const it = i < own.length ? own[i] : others[i - own.length];
      if (isHidden(it) || (walking ? it.frameOnly : it.walkOnly)) continue;
      if (it.center && it.radius) {
        if (inner && !it.nested) {
          if (it.radius > innerR && it.center.distanceToSquared(inner) < it.radius * it.radius) continue;
          if (innerScore < 0.3 && this.tmp.copy(it.center).sub(cam.position).dot(dir) > innerT) continue;
        }
        const score = this.pointedAt(it, dir, walking);
        if (score <= bestScore) {
          best = it;
          bestScore = score;
        }
      } else if (it.dir && it.angle && !best) {
        if (dir.dot(it.dir) >= Math.cos(it.angle)) best = it;
      }
    }
    return best;
  }

  /** How squarely the pointer is on a thing that is a ball (or several): 0 at its middle, 1 at its edge,
   *  more than 1 off it; Infinity if it is behind, or too far off to be used. Measured against the size of
   *  whichever of its balls the pointer is best on, and that ball is left in `ball`, with how far off
   *  along the pointer's line it is. */
  private pointedAt(it: Interactable, dir: Vector3, walking: boolean): number {
    const cam = this.camera.position;
    if (!it.center || !it.radius) return Infinity;
    // on foot you have to be somewhere near a thing to use it
    if (walking && it.center.distanceTo(cam) > (it.reach ?? 5 + it.radius * 2)) return Infinity;
    let best = Infinity;
    const more = it.more;
    for (let k = -1; k < (more ? more.length : 0); k++) {
      const center = more && k >= 0 ? more[k].center : it.center;
      const radius = more && k >= 0 ? more[k].radius : it.radius;
      const oc = this.tmp.copy(center).sub(cam);
      const t = oc.dot(dir);
      if (t <= 0) continue;
      // small far things are given a little help: never smaller than about 1.3 degrees
      const r = Math.max(radius, t * 0.023);
      const score = (oc.lengthSq() - t * t) / (r * r);
      if (score < best) {
        best = score;
        this.ball.center = center;
        this.ball.radius = radius;
        this.ball.t = t;
      }
    }
    return best;
  }

  private updateHover() {
    const [hx, hy] = this.hudXY();
    const overMenu = !this.pointer.ui && this.hud.pointer(hx, hy);
    const hit = overMenu ? null : this.pick();
    this.hovered = hit;
    const pointing = !this.explore.on && (!!hit || (overMenu && this.hud.hot));
    if (pointing !== this.pointing) {
      this.pointing = pointing;
      this.onCursor?.(pointing);
    }
  }

  /* ---- camera ---- */

  private named(name: string): Shot {
    const l = this.level;
    if (!l) return this.to;
    return (this.portrait ? l.portraitShots?.[name] ?? l.portraitShots?.home : undefined) ?? l.shots[name] ?? l.shots.home ?? Object.values(l.shots)[0];
  }

  /** Move to one of the level's named views (the page changed). */
  goTo(name: string, seconds = 2.4) {
    this.shotName = name;
    if (!this.level || this.scope.on) return;
    const next = this.named(name);
    if (next === this.to) return;
    this.moveTo(next, seconds);
    this.toNamed = true;
  }

  /** Jump straight to a view. */
  cut(shot: Shot) {
    this.to = shot;
    this.toNamed = false;
    this.shotT = 1;
    // be there at once, so a move started in the same breath sets off from here
    this.pose = this.resolve(shot, this.aimFor(shot));
  }

  private lens(shot: Shot) {
    if (!shot.minHorizontal) return shot.fov;
    const half = Math.tan(rad(shot.minHorizontal) / 2);
    return clamp(2 * deg(Math.atan(half / this.camera.aspect)), shot.fov, 90);
  }

  /** The bearing that puts the level's subject where the page leaves room, for a view of this width. */
  private aimFor(shot: Shot): number {
    const cam = this.camera;
    const usingPortrait = this.portrait && !!this.level?.portraitShots;
    const narrow = usingPortrait || this.scope.t > 0 ? 0 : 1 - smooth(0.7, 1.35, cam.aspect);
    const tanHalf = Math.tan(rad(this.lens(shot) + narrow * 9) / 2) * cam.aspect;
    return (this.level?.focusAz ?? 0) - deg(Math.atan((this.focus.x - 0.5) * 2 * tanHalf));
  }

  /** Travel from wherever the camera is now to a view, over `seconds`. */
  moveTo(shot: Shot | string, seconds = 2.4, ease?: (k: number) => number) {
    this.fromPose = { ...this.pose };
    this.to = typeof shot === 'string' ? this.named(shot) : shot;
    this.toNamed = typeof shot === 'string';
    if (typeof shot === 'string') this.shotName = shot;
    this.shotT = seconds > 0 ? 0 : 1;
    this.shotDur = Math.max(seconds, 0.001);
    this.shotEase = ease ?? ((k) => smooth(0, 1, k));
  }

  /** Put an eye to something: the view closes to a circle on `shot`. Any click, Escape or scroll steps
   *  back. While it is looked through, a telescope is steered: by the mouse or the look stick on foot,
   *  and from the page by moving the pointer away from where it was when the glass was taken up (the
   *  further, the faster it swings; a finger drags the view with it). `arc` is how far it swings
   *  either way from where it was first pointed, degrees across and degrees up and down (a telescope on
   *  its stand, unless told otherwise). `plain`: no glass at all, only the eye brought in close on the
   *  thing (a mirror looked into): no circle is drawn round the view, and it stays on what it is on. */
  enterScope(shot: Shot, o: { arc?: [number, number]; plain?: boolean } = {}) {
    if (this.scope.on) return;
    this.moveTo(shot, 1.3);
    const at = this.pointer;
    Object.assign(this.scope, { on: true, yaw: 0, pitch: 0, arc: o.plain ? [0, 0] : (o.arc ?? [32, 16]), plain: !!o.plain, back: false, px: at.tx, py: at.ty, lx: at.tx, ly: at.ty });
    this.hovered = null;
    this.onCursor?.(false);
    this.onScope?.(true);
    this.audio.ui('open');
  }

  exitScope() {
    if (!this.scope.on) return;
    this.scope.on = false;
    // (On foot the eye simply comes away from it, back to where the walker's own is: the page's view is
    // not travelled to on the way, and is put back once it has. See updateCamera.)
    if (this.explore.on) this.scope.back = true;
    else this.moveTo(this.shotName, 1.1);
    this.onScope?.(false);
    this.audio.ui('close');
  }

  get inScope() {
    return this.scope.on;
  }

  /** Dissolve the whole picture to black (1) or back (0). */
  fadeTo(v: number, seconds: number): Promise<void> {
    const f = this.fade;
    f.done?.();
    return new Promise((resolve) => {
      f.from = f.v;
      f.to = v;
      f.t = seconds > 0 && this.settings.motion ? 0 : 1;
      f.dur = Math.max(seconds, 0.001);
      f.done = resolve;
      if (f.t >= 1) {
        f.v = v;
        f.done = null;
        resolve();
      }
    });
  }

  /** Set the dissolve at once. */
  setFade(v: number) {
    this.fade.v = this.fade.from = this.fade.to = v;
    this.fade.t = 1;
  }

  /** A burst of light over the whole picture (lightning); it dies away by itself. */
  flash(r: number, g: number, b: number) {
    this.flashV.set(Math.max(this.flashV.x, r), Math.max(this.flashV.y, g), Math.max(this.flashV.z, b));
  }

  /** Switch the debug fly-about camera on or off. */
  setFree(on: boolean) {
    const f = this.free;
    if (on && !f.on) Object.assign(f, { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z, yaw: this.pose.yaw, pitch: this.pose.pitch, fov: this.camera.fov });
    f.on = on;
    f.f = f.r = f.u = 0;
  }

  /** Turn the fly-about camera by a mouse movement in CSS pixels. */
  freeLook(dx: number, dy: number) {
    const f = this.free;
    f.yaw += dx * 0.12 * (f.fov / 50);
    f.pitch = clamp(f.pitch - dy * 0.12 * (f.fov / 50), -89, 89);
  }

  private resolve(s: Shot, aim: number): Pose {
    if (s.look) {
      const dx = s.look[0] - s.pos[0];
      const dy = s.look[1] - s.pos[1];
      const dz = s.look[2] - s.pos[2];
      return { x: s.pos[0], y: s.pos[1], z: s.pos[2], yaw: deg(Math.atan2(dx, -dz)) + s.yaw, pitch: deg(Math.atan2(dy, Math.hypot(dx, dz))) + s.pitch, fov: this.lens(s) };
    }
    return { x: s.pos[0], y: s.pos[1], z: s.pos[2], yaw: aim + s.yaw, pitch: s.pitch, fov: this.lens(s) };
  }

  private updateCamera(dt: number, real: number) {
    const cam = this.camera;
    const f = this.free;
    if (f.on) {
      const speed = (f.fast ? 60 : 7) * real;
      const yr = rad(f.yaw);
      const pr = rad(f.pitch);
      f.x += (Math.sin(yr) * Math.cos(pr) * f.f + Math.cos(yr) * f.r) * speed;
      f.y += (Math.sin(pr) * f.f + f.u) * speed;
      f.z += (-Math.cos(yr) * Math.cos(pr) * f.f + Math.sin(yr) * f.r) * speed;
      cam.fov = f.fov;
      cam.position.set(f.x, f.y, f.z);
      cam.rotation.set(pr, -yr, 0);
      cam.near = this.nearPlane();
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      this.shared.uPx.value = this.stats.h / (2 * Math.tan(rad(cam.fov) / 2));
      this.pose = { x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch, fov: f.fov };
      return;
    }
    const m = this.settings.motion ? 1 : 0;
    const p = this.pointer;
    const ex0 = this.explore;
    // (what little a touch moves it, it moves slowly)
    const k = 1 - Math.exp(-dt * (this.touch ? 1.1 : 3));
    p.x += (p.tx * m - p.x) * k;
    p.y += (p.ty * m - p.y) * k;
    this.scroll.t += (this.scroll.target - this.scroll.t) * (1 - Math.exp(-dt * 6));
    if (this.shotT < 1) this.shotT = Math.min(1, this.shotT + dt / this.shotDur);
    const sk = this.scope;
    sk.t = clamp(sk.t + (sk.on ? dt / 1.1 : -dt / 0.7));
    if (sk.back && sk.t <= 0) {
      sk.back = false;
      this.cut(this.named(this.shotName));
    }
    // From the page a telescope is swung by the pointer. A mouse leans it: moved away from where it
    // was when the glass was taken up, it swings the glass that way, the further the faster (a view's
    // width and a half a second at most), and brought back it leaves it where it has got to. A finger
    // drags the view along with it. (A finger put down somewhere new is not a drag.)
    if (sk.on && !ex0.on && !this.pointer.ui) {
      const [mx, my] = [p.tx - sk.lx, p.ty - sk.ly];
      if (this.touch) {
        if (Math.abs(mx) + Math.abs(my) < 0.3) {
          sk.yaw = clamp(sk.yaw - mx * this.to.fov * cam.aspect * 0.5, -sk.arc[0], sk.arc[0]);
          sk.pitch = clamp(sk.pitch - my * this.to.fov * 0.5, -sk.arc[1], sk.arc[1]);
        }
      } else {
        const push = (v: number) => Math.sign(v) * clamp((Math.abs(v) - 0.16) / 0.5);
        sk.yaw = clamp(sk.yaw + push(p.tx - sk.px) * this.to.fov * 1.6 * dt, -sk.arc[0], sk.arc[0]);
        sk.pitch = clamp(sk.pitch + push(p.ty - sk.py) * this.to.fov * 1.6 * dt, -sk.arc[1], sk.arc[1]);
      }
    }
    sk.lx = p.tx;
    sk.ly = p.ty;
    if (!m) {
      // with motion off nothing eases: the view simply is where it should be
      this.scroll.t = this.scroll.target;
      this.focus.x = this.focus.target;
      this.shotT = 1;
      sk.t = sk.on ? 1 : 0;
    }
    // turn so the subject lands at the wanted place across the frame
    const fo = this.focus;
    fo.x += (fo.target - fo.x) * (1 - Math.exp(-dt * 4));
    const usingPortrait = this.portrait && !!this.level?.portraitShots;
    const narrow = usingPortrait || sk.t > 0 ? 0 : 1 - smooth(0.7, 1.35, cam.aspect);
    const fovGuess = this.lens(this.to) + narrow * 9;
    const tanHalf = Math.tan(rad(fovGuess) / 2) * cam.aspect;
    let aim = (this.level?.focusAz ?? 0) - deg(Math.atan((fo.x - 0.5) * 2 * tanHalf));
    const an = this.level?.anchor;
    if (an) {
      // hold the level's anchor at its place across the frame (see Level.anchor)
      const want = usingPortrait ? an.portraitX ?? an.x : an.x;
      const share = stageShare(cam.aspect);
      const p = this.to.pos;
      const az = deg(Math.atan2(an.at[0] - p[0], -(an.at[2] - p[2])));
      const aimAt = (bearing: number, x: number) => bearing - deg(Math.atan((x - 0.5) * 2 * tanHalf));
      aim = aimAt(az, 0.5 + (want - 0.5) * share);
      const cl = this.clear;
      if (an.keep && !usingPortrait) {
        // ...unless that leaves what the picture is about behind one of the page's panels: then turn
        // (left) until it stands just clear of them, or until the anchor is as far over as it may go
        const kx = an.keep[0] - p[0];
        const kz = an.keep[2] - p[2];
        const el = deg(Math.atan2(an.keep[1] - p[1], Math.hypot(kx, kz))) - this.to.pitch;
        const y = 0.5 - Math.tan(rad(el)) / (2 * Math.tan(rad(fovGuess) / 2));
        let edge = 0;
        for (const r of this.panels) if (y > r.y0 - 0.05 && y < r.y1 + 0.05) edge = Math.max(edge, r.x1);
        cl.target = edge;
        if (!cl.set) cl.x = edge;
        cl.set = true;
        cl.x += (cl.target - cl.x) * (m ? 1 - Math.exp(-dt * 4) : 1);
        if (cl.x > 0) {
          const clearAt = Math.min(cl.x + 0.04, 0.72);
          const most = 0.5 + ((an.most ?? want + 0.09) - 0.5) * share;
          aim = Math.max(aimAt(az, most), Math.min(aim, aimAt(deg(Math.atan2(kx, -kz)), clearAt)));
        }
      }
    }
    const b = this.resolve(this.to, aim);
    let s = b;
    if (this.shotT < 1) {
      const t = this.shotEase(this.shotT);
      const a = this.fromPose;
      s = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), yaw: lerp(a.yaw, b.yaw, t), pitch: lerp(a.pitch, b.pitch, t), fov: lerp(a.fov, b.fov, t) };
    }
    this.pose = s;
    cam.fov = s.fov + narrow * 9;
    // through a telescope the pointer looks around (and the glass is swung: see enterScope); in a
    // plain close look it does nothing at all; otherwise it only leans
    const lookX = lerp(2.4, sk.plain ? 0 : s.fov * 0.55, sk.t);
    const lookY = lerp(1.4, sk.plain ? 0 : s.fov * 0.35, sk.t);
    const drift = (this.touch ? 2.6 : 1) * (1 - sk.t * (sk.plain ? 1 : 0.8)) * m;
    const yaw = s.yaw + sk.yaw * sk.t + p.x * lookX + Math.sin(this.time * 0.19) * 0.3 * drift;
    const pitch = s.pitch + sk.pitch * sk.t + p.y * lookY + Math.sin(this.time * 0.15 + 1.3) * 0.18 * drift;
    const yr = rad(yaw);
    const lean = 1 - sk.t;
    cam.position.set(s.x + Math.cos(yr) * p.x * 0.4 * lean, s.y + p.y * 0.16 * lean, s.z + Math.sin(yr) * p.x * 0.4 * lean);
    cam.rotation.set(rad(pitch), -yr, 0);
    // stepping into the world: the camera travels from the framed view to the walker's eye
    const ex = this.explore;
    ex.t = clamp(ex.t + (ex.on ? real / 0.9 : -real / 0.01));
    if (ex.t > 0) {
      const e = this.eyePose(real);
      // (looking through a telescope takes the view away from the walker's eye for a while)
      const k = ex.t * ex.t * (3 - 2 * ex.t) * (1 - sk.t * sk.t * (3 - 2 * sk.t));
      let dy = (e.yaw - yaw) % 360;
      if (dy > 180) dy -= 360;
      if (dy < -180) dy += 360;
      cam.position.set(lerp(cam.position.x, e.x, k), lerp(cam.position.y, e.y, k), lerp(cam.position.z, e.z, k));
      // (on foot the view rolls a touch into a sideways step and the lens opens a touch at a run)
      const foot = ex.vehicle || !this.settings.motion ? 0 : k;
      cam.rotation.order = 'YXZ';
      cam.rotation.set(rad(lerp(pitch, e.pitch, k)), -rad(yaw + dy * k), -rad(this.player.lean + this.player.motion.tilt) * foot - rad(e.roll ?? 0) * k);
      cam.fov = lerp(cam.fov, e.fov, k) + (this.player.kick + this.player.motion.burst * 26) * foot;
    }
    // On a phone the page's first panel may stand taller than the view was composed for.
    // The picture is slid up the frame to clear it (the lens is shifted; nothing turns).
    const li = this.lift;
    li.x += (li.target - li.x) * (m ? 1 - Math.exp(-real * 4) : 1);
    const up = li.x * (1 - ex.t * ex.t * (3 - 2 * ex.t)) * (1 - sk.t);
    if (up > 0.002) cam.setViewOffset(cam.aspect, 1, 0, up, cam.aspect, 1);
    else if (cam.view?.enabled) cam.clearViewOffset();
    cam.near = this.nearPlane();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.shared.uPx.value = this.stats.h / (2 * Math.tan(rad(cam.fov) / 2));
  }

  /** How near the nearest thing drawn may be. A depth buffer is spent mostly on what is close: with the
   *  near plane at arm's length, things a few hundred metres off that lie a hand's breadth apart (a road
   *  on the snow, drifts on a frozen river) can no longer be told from one another, and flicker. On foot,
   *  in something's own seat and in the page's view it has to be at arm's length, and is. From the camera
   *  behind something driven or flown, or the debug camera, when that is high over the ground, nothing
   *  is so near, and it is moved out: twenty metres up and more, to four metres. */
  private nearPlane(): number {
    const ex = this.explore;
    const solid = this.level?.walk?.solid;
    if (!solid || (ex.on ? !ex.vehicle || ex.seat : !this.free.on)) return 0.3;
    const p = this.camera.position;
    let g = solid.floor(p.x, p.z, p.y + 0.5);
    // Looking back onto a shelf or a bridge, the camera itself
    // can hang above a long drop. Keep the lip of the road and
    // the back of the cab in focus right across that edge.
    if (p.y - g > 3.5) {
      const f = this.tmp.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      for (const d of [2.6, 5.1]) {
        g = Math.max(g, solid.floor(p.x + d * f.x, p.z + d * f.z, p.y + 0.5));
      }
    }
    return clamp((g > -1e8 ? p.y - g : 60) * 0.2 - 0.4, 0.3, 4);
  }

  /** On an upright phone: slide the picture up the frame by this fraction of it. */
  setLift(v: number) {
    this.lift.target = clamp(v, 0, 0.3);
  }

  /* ---- walking about ---- */

  get exploring() {
    return this.explore.on;
  }

  /** Step into the world. Returns false if this world cannot be walked in. */
  enterExplore(via?: Passage, crossing?: Crossing, transit?: Transfer, from?: Link): boolean {
    const level = this.level;
    const w = level?.walk;
    const ex = this.explore;
    if (!level || !w || ex.on) return false;
    level.hurry?.();
    if (this.scope.on) this.exitScope();
    this.hud.clearToasts();
    this.hud.menu = null;
    const pl = this.player;
    this.horizon = new Horizon();
    pl.eye = w.eye ?? 1.62;
    pl.flying = false;
    const car = via && w.services?.find(s => s.bay.via === via);
    const stop = car ? car.landing(transit) : via && w.arrivals?.[via];
    const start = stop || w.spawn;
    if (stop) this.asleep = false;
    if (from) {
      const to = w.links?.find(l => l.via === via);
      if (!to) throw new Error('Missing far end of ' + from.via);
      to.receive(pl, from);
      pl.remember(w.spawn);
    } else if (start) pl.place(...start.pos, start.yaw);
    else {
      // (Where the page's own view of this world is from, not wherever the camera happens to be: somebody
      // who has just come through a gate still has the camera where it was in the world they left, and
      // used to be put down under it, in the middle of nowhere.)
      const c = this.pose;
      const g = w.solid.floor(c.x, c.z, c.y + 0.5);
      pl.place(c.x, g > -1e8 ? g : c.y - pl.eye, c.z, this.pose.yaw);
    }
    if (!from) pl.pitch = start?.pitch ?? clamp(this.pose.pitch, -25, 25);
    Object.assign(ex, { on: true, vehicle: null, orbit: 0, seat: false, hint: this.knownControls.has('foot') ? 0 : 6.5, help: false, idle: 0 });
    if (!from) Object.assign(this.controls, { f: 0, r: 0, run: false, jump: false, up: 0 });
    this.hovered = null;
    if (from || stop) {
      ex.t = 1;
      ex.hint = 0;
    }
    if (!stop) this.knownControls.add('foot');
    level.explore?.(true);
    this.asleep = false;
    this.audio.setInside(true);
    if (from) {
      this.grapple.rejoin(pl, from.via === 'sky' ? undefined : this.scene);
      if (from.via === 'sky') {
        this.audio.noise({ dur: 0.46, type: 'bandpass', f: [1460, 171], q: 1.8, attack: 0.028, gain: 0.19, send: 0.72 });
        this.audio.chime(14, { gain: 0.044, decay: 1.3, octave: 1 });
      }
      this.setFade(0);
    } else if (car) {
      car.receive();
      this.setFade(1);
      void this.fadeTo(0, 0.236);
    } else if (crossing && w.lift) {
      this.riding = w.lift.join(crossing);
      this.setFade(0);
    } else if (stop) {
      this.setFade(1);
      void this.fadeTo(0, via === 'sleeper' ? 2.15 : 1.15);
    }
    this.onExplore?.(true);
    return true;
  }

  hooked(part: Object3D) {
    return this.grapple.heldBy(part);
  }

  turnLine(about: (x: number, z: number) => [number, number]) {
    this.grapple.turn(this.player, about);
  }

  /** Change the origin of a stretch of line under cover of a tunnel.
   * A seat, the player's feet and a hook on the roof must all arrive
   * in the same frame. The far end of a rope tied to land stays behind. */
  crossWith(deck: Deck, dx: number, dy: number, dz: number) {
    const p = this.player;
    p.x += dx;
    p.y += dy;
    p.z += dz;
    deck.refresh();
    if (this.aboard?.deck === deck) {
      this.lying.x += dx;
      this.lying.y += dy;
      this.lying.z += dz;
      deck.hold(this.lying);
    } else if (this.riding === deck) deck.hold(p);
    this.grapple.translate(p, deck.object, dx, dy, dz);
  }

  dropLine() {
    this.controls.dash = this.controls.hook = false;
    this.controls.deploy = undefined;
    this.grapple.clear(this.player);
  }

  /** Step back out to the page: the scene is put back as it was framed. */
  exitExplore() {
    this.forgetApproach();
    const ex = this.explore;
    if (!ex.on) return;
    this.board(null);
    this.talk.close();
    ex.on = false;
    ex.t = 0;
    this.carry = null;
    this.riding = null;
    this.lying.on = false;
    this.lying.t = 0;
    this.aboard = null;
    this.hud.clearToasts();
    this.hud.menu = null;
    for (const v of this.level?.walk?.vehicles ?? []) v.reset();
    for (const car of this.level?.walk?.services ?? []) car.reset();
    this.level?.explore?.(false);
    this.audio.setInside(false);
    this.setFade(1);
    void this.fadeTo(0, 0.6);
    // (what the towers had answered in this stretch of play is not carried into the next: people.ts)
    this.people.steppedOut();
    this.onExplore?.(false);
  }

  /** Get into something that can be driven, or (null) out of what you are in. */
  board(v: Vehicle | null) {
    this.player.clearFlight();
    this.dropLine();
    const ex = this.explore;
    const pl = this.player;
    const was = ex.vehicle;
    if (was && was !== v) {
      was.occupied = false;
      // step out on the left (unless it has somewhere better to put you: see Vehicle.alight)
      const hr = rad(was.heading);
      const side = was.o.half[0] + 0.9;
      const at = was.alight();
      if (at) pl.place(at[0], at[1], at[2], was.heading);
      else pl.place(was.x - Math.cos(hr) * side, was.y + 0.4, was.z - Math.sin(hr) * side, was.heading);
      // (left standing on its own boards, they go on with it from this moment, wherever it is going)
      const deck = was.deck;
      if (deck) {
        deck.refresh();
        if (deck.floor(pl.x, pl.z, pl.y + 0.3) > pl.y - 0.6) {
          deck.hold(pl);
          this.riding = deck;
        }
      }
      // A jump from a moving cab keeps its velocity. A passenger who
      // steps onto the deck already travels with it.
      if (this.riding !== was.deck || !this.riding) {
        pl.vx = was.vx;
        pl.vy = was.vy;
        pl.vz = was.vz;
      }
    }
    if (v) this.riding = null;
    ex.vehicle = v;
    this.audio.inCar = v?.o.kind === 'car';
    this.hud.tuner = this.audio.inCar ? 3.3 : 0;
    ex.help = false;
    ex.hint = 0;
    // (nothing an aeroplane's stick or lever was last asked for is carried into the next thing)
    this.controls.stick = 0;
    this.controls.power = undefined;
    if (v) {
      v.occupied = true;
      ex.orbit = 0;
      ex.hint = this.knownControls.has(v.o.kind) ? 0 : v.o.kind === 'plane' ? 5 : 4.2;
      this.knownControls.add(v.o.kind);
      pl.pitch = 0;
    }
  }

  /** Get out of what you are in, if it will let you just now (everything does, an aeroplane in the air
   *  included: that is a jump). True if you are out. */
  leave(): boolean {
    const v = this.explore.vehicle;
    if (!v) return true;
    if (!v.canLeave()) return false;
    this.board(null);
    return true;
  }

  /** Somebody walking about lies down on their back at a place and looks up at the sky. `yaw` is the way
   *  their feet point. They can still look about, as far as a head on the ground turns; any wish to
   *  move gets them up again. `use` is what E (or a tap) does while they lie there with nothing else
   *  in front of them. A level can tell by `resting`, and make the sky worth it. `already` is for somebody
   *  who wakes there: they are flat out and looking up from the first frame, and get up from that spot. */
  rest(at: [number, number, number], yaw: number, use?: () => void, already = false, ride?: { deck: Deck; aisle: Vector3 }) {
    const ex = this.explore;
    if (!ex.on || ex.vehicle || this.lying.on || this.carry) return;
    this.dropLine();
    Object.assign(this.lying, { on: true, x: at[0], y: at[1], z: at[2], yaw, sit: false, use: use ?? null });
    this.passenger(ride);
    Object.assign(this.controls, { f: 0, r: 0, run: false, jump: false, up: 0 });
    Object.assign(this.player, { vx: 0, vy: 0, vz: 0 });
    ex.hint = 0;
    if (already) {
      this.lying.t = 1;
      this.player.place(at[0], at[1], at[2], yaw);
      this.player.pitch = 80;
    }
  }

  /** Somebody walking about sits down on the ground at a place. They are turned to face `yaw` as they go
   *  down, looking `pitch` degrees up (down, if negative): the view the place was chosen for. After that
   *  they can look where they like, and use whatever is in reach; any wish to move gets them up again. */
  sit(at: [number, number, number], yaw: number, pitch = -6, ride?: { deck: Deck; aisle: Vector3 }) {
    const ex = this.explore;
    if (!ex.on || ex.vehicle || this.lying.on || this.carry) return;
    this.dropLine();
    Object.assign(this.lying, { on: true, x: at[0], y: at[1], z: at[2], yaw, sit: true, pitch, use: null });
    this.passenger(ride);
    Object.assign(this.controls, { f: 0, r: 0, run: false, jump: false, up: 0 });
    Object.assign(this.player, { vx: 0, vy: 0, vz: 0 });
    ex.hint = 0;
  }

  /** A seat or bunk can be on something that moves. Keep the
   * passenger relative to it right through getting up again. */
  private passenger(ride?: { deck: Deck; aisle: Vector3 }) {
    this.aboard = null;
    if (ride) {
      const p = this.player;
      const from = ride.deck.object.worldToLocal(new Vector3(p.x, p.y, p.z));
      this.aboard = { ...ride, from };
      ride.deck.hold(this.lying);
    }
  }

  /** Get up again. */
  rise() {
    this.lying.on = false;
  }

  /** Something takes hold of whoever is walking about: a rope they are climbing. While it has them the
   *  keys move nobody and nothing can be used. `carry` is called every frame in place of the walker's
   *  own stepping, to put them where they should be (they can still look about), and lets go of them
   *  by returning false. False if they are in no state to be taken hold of. */
  hold(carry: (dt: number, pl: Player) => boolean): boolean {
    const ex = this.explore;
    if (!ex.on || ex.vehicle || this.lying.on || this.carry) return false;
    this.dropLine();
    this.carry = carry;
    Object.assign(this.controls, { f: 0, r: 0, run: false, jump: false, up: 0 });
    Object.assign(this.player, { vx: 0, vy: 0, vz: 0 });
    ex.hint = 0;
    this.hovered = null;
    return true;
  }

  /** Something has hold of the walker. */
  get carried() {
    return !!this.carry;
  }

  /** Somebody is lying on their back looking at the sky. */
  get resting() {
    return this.lying.on && !this.lying.sit;
  }

  /** Somebody is sat on the ground. */
  get seated() {
    return this.lying.on && this.lying.sit;
  }

  /** Lying or sat: not on their feet. */
  get down() {
    return this.lying.on;
  }

  /** Where somebody who is lying or sat down is: the ground under the middle of them (see rest and sit),
   *  and the way their feet point, or they face, degrees. Null on their feet. */
  get lain(): { x: number; y: number; z: number; yaw: number } | null {
    return this.lying.on ? this.lying : null;
  }

  /** Down beside somebody: E has something to do there (see rest). A bunk has nobody to talk to. */
  get downUse() {
    return this.lying.on && !!this.lying.use;
  }

  /** Lying down, or on the way down or up. True while the walker is not to be moved by the keys. */
  private lieAbout(dt: number, c: Controls): boolean {
    const L = this.lying;
    const pl = this.player;
    if (L.on && (c.f || c.r || c.jump)) this.rise();
    L.t = clamp(L.t + (L.on ? dt / 1.5 : -dt / 0.9));
    if (this.aboard) {
      const { deck, from, aisle } = this.aboard;
      const yaw = L.yaw;
      if (deck.shown && deck.carry(L)) {
        pl.yaw += L.yaw - yaw;
        const p = this.tmp.copy(L.on ? from : aisle).applyMatrix4(deck.object.matrixWorld);
        pl.x = p.x;
        pl.y = p.y;
        pl.z = p.z;
        if (L.t > 0) deck.hold(L);
        else {
          this.riding = deck;
          deck.hold(pl);
          this.aboard = null;
        }
      } else {
        L.on = false;
        this.aboard = null;
      }
    }
    if (L.t <= 0) return false;
    if (L.on && L.t < 1) {
      // on the way down the view comes round to lie along the body, and tips back to the sky
      // (sitting down, it comes round to what the seat faces)
      let dy = (L.yaw - pl.yaw) % 360;
      if (dy > 180) dy -= 360;
      if (dy < -180) dy += 360;
      const k = Math.min(1, dt * 3.2);
      pl.yaw += dy * k;
      pl.pitch += ((L.sit ? L.pitch : 80) - pl.pitch) * k;
    } else if (L.on && !L.sit) pl.pitch = clamp(pl.pitch, 20, 88);
    else if (!L.on && !L.sit) pl.pitch += (4 - pl.pitch) * Math.min(1, dt * 3);
    // (once they are sat, they are where the seat is: getting up, they stand up from it)
    if (L.on && L.sit && L.t >= 1) Object.assign(pl, { x: L.x, y: L.y, z: L.z, vx: 0, vy: 0, vz: 0, onGround: true });
    return true;
  }

  /** Use whatever is in front of you (or under the pointer). */
  use(): boolean {
    const ex = this.explore;
    if (this.talk.open) {
      this.talk.advance();
      return true;
    }
    if (this.scope.on) {
      this.exitScope();
      return true;
    }
    // (at the wheel, the tiller or the stick it gets out, and does nothing else: see pick)
    if (ex.vehicle) {
      this.leave();
      return true;
    }
    if (this.lying.on && !this.hovered && this.lying.use) {
      this.lying.use();
      return true;
    }
    if (this.carry) return true;
    const hit = this.hovered ?? this.pick();
    if (!hit) return false;
    hit.onClick();
    return true;
  }

  /** Turn the head (or swing the camera round what you are driving), in degrees. */
  lookBy(dx: number, dy: number) {
    const ex = this.explore;
    if (!ex.on) return;
    // (with an eye to a telescope it is the telescope that is turned, as far as its stand lets it and
    // the more finely the closer it looks; a plain close look stays where it is)
    const sk = this.scope;
    if (sk.on) {
      const fine = clamp(this.to.fov / 40, 0.03, 1);
      sk.yaw = clamp(sk.yaw + dx * fine, -sk.arc[0], sk.arc[0]);
      sk.pitch = clamp(sk.pitch - dy * fine, -sk.arc[1], sk.arc[1]);
      return;
    }
    ex.idle = 0;
    if (ex.vehicle) {
      ex.orbit += dx;
      this.player.pitch = clamp(this.player.pitch - dy, -70, 70);
    } else this.player.look(dx, dy);
  }

  private walkAbout(dt: number) {
    const ex = this.explore;
    const w = this.level?.walk;
    if (!ex.on || !w) return;
    const c = this.hud.menu || this.scope.on || this.talk.open ? { f: 0, r: 0, run: false, jump: false, up: 0 } : this.controls;
    const pl = this.player;
    const water = w.water ?? null;
    const x = pl.x, y = pl.y, z = pl.z;
    ex.hint = Math.max(0, ex.hint - dt);
    w.before?.(this.worldDt);
    for (const v of w.vehicles ?? []) {
      if (v === ex.vehicle) v.update(dt, c.r, c.f, c.jump, w.solid, water, w.surface);
      else if (Math.abs(v.speed) > 0.05 || v.moved) v.update(dt, 0, 0, false, w.solid, water, w.surface);
    }
    // what can be stood on that moves (deck.ts): where each of those is now. (Not what is being
    // driven, which its driver is inside; and nothing that is not there to be seen.)
    const ground = this.ground;
    const here = w.footing?.() ?? w;
    ground.solid = here.solid;
    ground.decks.length = 0;
    for (const each of w.vehicles ?? []) {
      if (!each.deck || each === ex.vehicle || !each.deck.shown) continue;
      each.deck.refresh();
      ground.decks.push(each.deck);
    }
    for (const car of w.services ?? []) car.tick(this.worldDt, ground.decks);
    for (const deck of w.decks ?? []) {
      if (!deck.shown) continue;
      deck.refresh();
      ground.decks.push(deck);
    }
    const v = ex.vehicle;
    if (v) {
      pl.x = v.x;
      pl.y = v.y;
      pl.z = v.z;
      pl.yaw = v.heading + ex.orbit;
      // left alone, the camera swings back round behind
      ex.idle += dt;
      if (ex.idle > 1.6 && Math.abs(v.speed) > 1.5) ex.orbit *= Math.exp(-dt * 2.2);
    } else if (this.carry) {
      if (!this.carry(dt, pl)) this.carry = null;
    } else if (!this.lieAbout(dt, c)) this.afoot(dt, c, here.water ?? null);
    if (v || this.carry || this.lying.t > 0) {
      pl.clearFlight();
      this.riding = null;
      this.dropLine();
    }
    w.tick?.(dt, pl, v);
    if (dt > 0 && !pl.flying && !this.free.on && !this.carry && this.lying.t <= 0
        && this.horizon.step(dt, pl.x, pl.y, pl.z, w.openBelow)) {
      const { dx, dy, dz } = this.horizon;
      // Take the pilot's craft and anything close enough to jump to,
      // including a plane they just stepped out of.
      for (const craft of w.vehicles ?? []) {
        if (craft === v || Math.hypot(pl.x - craft.x, pl.y - craft.y, pl.z - craft.z) < 150) {
          craft.translate(dx, dy, dz);
        }
      }
      pl.x += dx;
      pl.y += dy;
      pl.z += dz;
      this.riding?.hold(pl);
      if (dy) this.grapple.rejoin(pl);
      else this.grapple.translate(pl, null, dx, dy, dz);
      return;
    }
    if (dt > 0) {
      let next: string | undefined;
      if (!v && !pl.flying && !this.free.on && !this.carry && this.lying.t <= 0) {
        // Count the motion of the platform underfoot, too. A still
        // passenger has no velocity relative to the cabin.
        const dx = (pl.x - x) / dt, dz = (pl.z - z) / dt;
        let closest = Infinity;
        for (const link of w.links ?? []) {
          if (!w.lift?.crossing && link.crossed(x, y, z, pl)) {
            next = link.to;
            this.onTravel?.(next, link.via);
            break;
          }
          const d = link.approach(pl, dx, dz);
          if (d < closest) {
            closest = d;
            next = link.to;
          }
        }
        next ??= w.services?.find(car => car.boarding)?.bay.to;
      }
      if (next) {
        if (this.incoming?.destination.id !== next) {
          this.forgetApproach();
          this.incoming = new Approach(worldOf(next));
        }
        this.receding = 0;
      } else if (this.incoming && (this.receding += dt) > 5) this.forgetApproach();
    }
    // the horn, if the level did not take it for something of its own
    if (c.horn) {
      c.horn = false;
      v?.horn();
    }
  }

  /** One frame of somebody on their feet. The floor may be a level's own or the deck of something that
   *  moves (a boat's boards, a wing): whoever is stood on a deck, or is in the air just over one, is
   *  first taken wherever it has gone since the last frame, and then walks about on it as on anything
   *  else. Stepping or jumping clear of it, they keep for a moment the speed it was giving them. */
  private afoot(dt: number, c: Controls, water: number | null) {
    const pl = this.player;
    const ground = this.ground;
    let was = this.riding && ground.decks.includes(this.riding) ? this.riding : null;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    if (was && dt > 0) {
      const x = pl.x;
      const y = pl.y;
      const z = pl.z;
      // (put somewhere else since the last frame, by a gate or anything else, they are not carried back)
      if (!was.carry(pl)) was = null;
      vx = (pl.x - x) / dt;
      if (was?.launch) vy = (pl.y - y) / dt;
      vz = (pl.z - z) / dt;
    }
    if (pl.flying || c !== this.controls || this.free.on) this.dropLine();
    else this.grapple.before(pl, c, dt, this.scene, this.audio);
    this.people.will?.intercept(this.grapple, dt);
    const ice = !was && pl.onGround && pl.vx * pl.vx + pl.vz * pl.vz > 51
      && this.level?.walk?.surface?.(pl.x, pl.z, pl.y) === 'ice';
    const level = water !== null && pl.y < water + 2 ? this.level?.walk?.swell?.(pl.x, pl.z) ?? water : water;
    pl.update(dt, c, ground, level, ice, this.level?.walk?.updraft);
    this.grapple.after(pl, dt, this.audio);
    // which deck they are on now, if any: the floor under their feet (or under their jump) is its floor
    const gap = pl.y - ground.floor(pl.x, pl.z, pl.y + 0.3);
    const aboard = pl.onGround ? gap < 0.3 : !ground.on?.launch && gap < 2.5;
    const now = aboard && !pl.swimming && !pl.flying && !pl.flight.mode ? ground.on : null;
    if (now) now.hold(pl);
    else if (was && !pl.onGround && !pl.swimming) {
      // Keep even the night train's speed. A change of scene in the
      // middle of a tunnel, though, is no impulse at all.
      const speed = Math.hypot(vx, vy, vz);
      const k = speed > 65 ? 0 : Math.min(1, 32 / Math.max(1e-6, speed));
      pl.vx += vx * k;
      pl.vy += vy * k;
      pl.vz += vz * k;
    }
    this.riding = now;
  }

  /** Where the walker's eye is: in the head, or behind what is being driven. */
  private eyePose(dt: number): Pose {
    const pl = this.player;
    const ex = this.explore;
    const v = ex.vehicle;
    void dt;
    if (!v) {
      // (lying down, the eye is where the head lies: back from the middle of the body, a hand off the ground)
      const L = this.lying;
      const k = L.t * L.t * (3 - 2 * L.t);
      const hr = rad(L.yaw);
      // (sat on the ground, it is where it would be: over the seat, at the height of somebody sitting)
      // (Lying, and looking down the length of themselves, they lift their head to do it: the eye comes up
      // and a little forward, and sees over their own chest to their hands and their feet.)
      const lift = L.sit ? 0 : 1 - smooth(22, 52, pl.pitch);
      const back = L.sit ? 0 : 0.62 - 0.06 * lift;
      return {
        x: lerp(pl.x, L.x - Math.sin(hr) * back, k),
        y: lerp(pl.y + pl.eye - pl.bob, L.y + (L.sit ? 0.8 : 0.24 + 0.18 * lift), k),
        z: lerp(pl.z, L.z + Math.cos(hr) * back, k),
        yaw: pl.yaw,
        pitch: pl.pitch,
        fov: lerp(66, L.sit ? 66 : 76, k),
      };
    }
    // (An aeroplane's view takes on some of its attitude: Vehicle.camPitch and camRoll, nothing for a car.
    // Looking round, that attitude is seen from another side: what was a bank ahead is a climb abeam.)
    const cs = Math.cos(rad(ex.orbit));
    const sn = Math.sin(rad(ex.orbit));
    if (ex.seat) {
      const p = this.tmp.set(v.o.seat[0], v.o.seat[1], v.o.seat[2]).applyMatrix4(v.o.object.matrixWorld);
      // (an aeroplane can be any way up, on its back included, and says what is seen from its own seat)
      const own = v.seatView(ex.orbit, pl.pitch);
      if (own) return { x: p.x, y: p.y, z: p.z, yaw: own.yaw, pitch: own.pitch, fov: 70, roll: own.roll };
      return { x: p.x, y: p.y, z: p.z, yaw: v.heading + ex.orbit, pitch: pl.pitch + v.camPitch * cs - v.camRoll * sn, fov: 70, roll: v.camRoll * cs + v.camPitch * sn };
    }
    // The camera behind has some weight of its own (see Vehicle.follow): it comes round after the
    // thing it follows, drops back and widens a little with speed, and takes a jolt when it lands.
    const yaw = v.camYaw + ex.orbit;
    const yr = rad(yaw);
    // (tipped up to follow a climb, it also drops below what it follows, so that stays in the picture)
    const grade = v.camPitch * (v.o.kind === 'car' ? Math.cos(yr - rad(v.heading)) : cs);
    const tip = rad(grade);
    const back = v.o.chase[0] * v.camBack;
    let dist = back * Math.cos(tip) + v.o.chase[1] * Math.sin(tip);
    let height = v.o.chase[1] * Math.cos(tip) - back * Math.sin(tip);
    // Looking up and down swings the camera over the top of what is driven, or down behind it, the way
    // looking left and right swings it round: it stays the same way off and goes on looking at the same
    // place. (It stops just short of straight overhead, and just short of the ground.)
    const reach = Math.hypot(dist, height);
    const rest = Math.atan2(height, dist);
    const lift = clamp(rest - rad(pl.pitch), rad(-4), rad(82));
    dist = reach * Math.cos(lift);
    height = reach * Math.sin(lift);
    const x = v.x - Math.sin(yr) * dist;
    const z = v.z + Math.cos(yr) * dist;
    let y = v.camY + height + v.jolt;
    // Keep out of a hillside rising behind it. The ground is followed out from
    // the vehicle a stride at a time, so that something far overhead (a bridge
    // deck, a tunnel's roof) is never taken for it.
    const solid = this.level?.walk?.solid;
    if (solid) {
      let g = v.y;
      const steps = Math.max(1, Math.ceil(dist / 1.2));
      for (let i = 1; i <= steps; i++) {
        const f = solid.floor(v.x + ((x - v.x) * i) / steps, v.z + ((z - v.z) * i) / steps, Math.max(g, v.y) + 2.6);
        if (f > -1e8) g = f;
      }
      if (y < g + 0.5) y = g + 0.5;
    }
    return { x, y, z, yaw, pitch: deg(rest - lift) - 9 + grade, fov: 62 + v.camFov, roll: v.camRoll * cs };
  }

  /* ---- the loop ---- */

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    // Half rate once the page has scrolled past the opening view, and a slow
    // tick when motion is off (the world is frozen then; this only keeps
    // resizes and clicks showing up).
    const still = !this.settings.motion;
    const minGap = this.held || (still && !this.explore.on) ? 250 : this.scroll.target >= 1 && !this.scope.on && !this.explore.on ? 31 : 0;
    if (now - this.last < minGap) return;
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (this.held) {
      // (the same moment, drawn again now and then: a window that is resized while it is held keeps its picture)
      this.step(0, 0);
      return;
    }
    const t0 = performance.now();
    this.step(still && this.frames > 2 && !this.explore.on ? 0 : dt, dt);
    this.account(dt, performance.now() - t0, minGap > 0);
  };

  /** Advance the world by dt seconds and draw it. `real` is the time that
   *  actually passed (it still counts when the world is frozen). */
  step(dt: number, real = dt) {
    if (this.passing) return;
    this.time += dt;
    this.shared.uTime.value = this.time;
    this.worldDt = dt;
    this.walkAbout(real);
    if (this.passing) return;
    // (what their feet sound like; a vehicle has its own voice)
    const w = this.level?.walk;
    if (this.explore.on && w && !this.explore.vehicle) this.steps.update(real, this.player, w, this.audio, this.riding?.surface, this.controls.jump);
    this.fall.update(real, this.player, this.explore.on && !this.explore.vehicle && this.lying.t <= 0 && !this.carry, this.audio, this.ground.solid);
    this.updateCamera(dt, real);
    const ex = this.explore;
    const eye = ex.on && !ex.vehicle && !this.carry && this.lying.t <= 0 && !this.player.flying && this.scope.t <= 0 && !this.free.on;
    this.knife.update(real, this.player, eye && !this.player.flight.mode && !this.player.motion.attached, this.camera);
    if (eye && this.player.flight.mode) this.rig ??= new FlightView(this.shared);
    this.rig?.update(real, this.player, this.camera, eye, this.settings.motion);
    // scrolling the page changes the scene (the level decides how), not the view
    const sc = this.scroll;
    sc.page += (sc.pageTarget - sc.page) * (this.settings.motion ? 1 - Math.exp(-real * 3.5) : 1);
    if (Math.abs(sc.page - sc.told) > 0.0015) {
      sc.told = sc.page;
      this.level?.scroll?.(sc.page);
    }
    if (ex.on && w?.links) {
      for (const link of w.links) if (link instanceof Skyline) link.look(this, this.incoming, real);
    }
    this.level?.update(dt, this.time);
    this.people.update(real, this.time);
    this.grapple.draw(this.camera, this.player);
    this.talk.update(real);
    this.updateHover();
    this.audio.update(this.camera);
    this.hud.draw(real);

    const u = this.postMat.uniforms;
    const f = this.fade;
    if (f.t < 1) {
      f.t = Math.min(1, f.t + real / f.dur);
      f.v = lerp(f.from, f.to, f.t);
      if (f.t >= 1) {
        const done = f.done;
        f.done = null;
        done?.();
      }
    }
    u.uFade.value = f.v;
    u.uCloud.value = ex.on && w?.lift ? w.lift.mist(this.camera, u.uAlong.value, u.uDrift.value) : 0;
    const mist = this.level?.mistLayer;
    const bank = mist && (mist.kind === 'coast' || Math.abs(this.camera.position.y - mist.y) < 48);
    const { haze, cloud } = this.horizon;
    const far = ex.on && !this.free.on && !this.player.flying && (haze > 0 || cloud > 0);
    u.uBeyond.value.set(far ? haze : 0, far ? cloud : 0, this.time);
    if (far) u.uHorizon.value.copy(this.shared.uHorCool.value).lerp(this.shared.uHorWarm.value, 0.21);
    if (bank || far) {
      this.camera.updateMatrixWorld();
      const { x, y, z } = this.camera.position;
      const m = this.camera.matrixWorld.elements, p = this.camera.projectionMatrix.elements;
      u.uMistRays.value.set(2 * m[0] / p[0], 2 * m[4] / p[5], -m[8],
                          2 * m[1] / p[0], 2 * m[5] / p[5], -m[9],
                          2 * m[2] / p[0], 2 * m[6] / p[5], -m[10]);
      if (bank) u.uMistEye.value.set(x, y - mist.y, z, this.time);
    }
    if (bank) {
      u.uMistTint.value.set(mist.tint.x, mist.tint.y, mist.tint.z, mist.kind === 'hill' ? 2 : 1);
      u.tMist.value = mist.clouds;
    } else {
      u.uMistTint.value.w = 0;
      u.tMist.value = null;
    }
    this.flashV.multiplyScalar(Math.exp(-real * 9));
    (u.uFlash.value as Vector3).copy(this.flashV);
    const sk = this.scope.t;
    const ek = sk * sk * (3 - 2 * sk);
    (u.uScope.value as Vector4).set(0.5, 0.5, lerp(1.4, 0.43, ek), sk > 0 && !this.scope.plain ? 1 : 0);

    const r = this.renderer;
    this.mirrors.forEach((m) => m.render(r, this.scene, this.camera, this.last / 1000));
    this.crossingLight?.beforeDraw(real);
    this.paint();
    if (this.crossingLight?.restore()) this.crossingLight = undefined;
    if (real > 0 && ex.on && !ex.vehicle && this.receding < 0.75) this.incoming?.tick(this);
    if (this.frames++ === 1) this.onFirstFrame?.();
  }

  /** Watches the real frame rate; if the machine can't keep up, draws fewer lines. */
  private account(dt: number, ms: number, throttled: boolean) {
    const a = this.acc;
    a.t += dt;
    a.n++;
    a.ms += ms;
    if (a.t < 1) return;
    this.stats.fps = a.n / a.t;
    this.stats.ms = a.ms / a.n;
    if (!throttled && this.stats.fps < 40 && this.settings.lines > 240) {
      if (++a.slowWindows >= 3) {
        a.slowWindows = 0;
        this.setLines(Math.max(240, Math.round(this.settings.lines * 0.8)));
      }
    } else a.slowWindows = 0;
    a.t = a.n = a.ms = 0;
  }

  /** The current frame as a PNG data URL, at its native (small) size. */
  snapshot(): string {
    this.step(0);
    return this.canvas.toDataURL('image/png');
  }

  /** The frame as it stands this moment, as a PNG at its own (small) size: the world and everything
   *  written over it. The picture is taken before this returns; the file arrives a little later. */
  capture(): Promise<Blob | null> {
    this.step(0, 0);
    return new Promise((done) => this.canvas.toBlob(done, 'image/png'));
  }

  /** Where the view is and what is going on (see Where). */
  where(): Where {
    const c = this.camera;
    const ex = this.explore;
    const pl = this.player;
    const v = ex.vehicle;
    const n = (x: number, places = 2) => +x.toFixed(places);
    const hov = this.hovered;
    const s = this.hud.safe;
    return {
      world: this.level?.id ?? '',
      view: this.shotName,
      mode: this.free.on ? 'free' : this.scope.on ? 'scope' : !ex.on ? 'page' : v ? (v.o.kind === 'plane' ? 'fly' : 'drive') : this.carry ? 'climb' : this.lying.on ? (this.lying.sit ? 'sit' : 'lie') : 'walk',
      eye: [n(c.position.x), n(c.position.y), n(c.position.z), n(-deg(c.rotation.y), 1), n(deg(c.rotation.x), 1), n(c.fov, 1)],
      feet: ex.on ? [n(pl.x), n(pl.y), n(pl.z), n(pl.yaw, 1), n(pl.pitch, 1)] : undefined,
      riding: v ? { kind: v.o.kind, at: [n(v.x), n(v.y), n(v.z)], heading: n(v.heading, 1), speed: n(v.speed, 1), seat: ex.seat } : undefined,
      time: n(this.time, 1),
      mood: this.level?.mood,
      scroll: n(this.scroll.page, 3),
      talking: this.talk.open,
      offered: hov ? `${typeof hov.label === 'function' ? hov.label() : hov.label}` : undefined,
      will: this.people.wearing('will'),
      you: this.people.wearing('visitor'),
      answered: this.people.answered,
      frame: [this.stats.w, this.stats.h, this.stats.scale],
      lines: this.settings.lines,
      fps: Math.round(this.stats.fps),
      draws: this.stats.calls,
      tris: this.stats.tris,
      motion: this.settings.motion,
      touch: this.touch,
      upright: this.portrait,
      clear: [n(s.x0, 3), n(s.y0, 3), n(s.x1, 3), n(s.y1, 3)],
      panels: this.panels.map((r) => [n(r.x0, 3), n(r.y0, 3), n(r.x1, 3), n(r.y1, 3)]),
    };
  }
}

export type { AudioSpec };
