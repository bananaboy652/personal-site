// THE NIGHT TRAIN, AND WHERE IT GOES
// The town, the station and the sleeper are built here (town.ts, station.ts,
// train.ts) and run from here: their lamps, who can be spoken to, the doors,
// the bunk.
//
// THE TRAIN IN THE VALLEY. There is one train. Seen from the bend it comes
// along the line under the tower, draws up at the platform, stands a while
// with its windows lit, and goes on (index.ts moves it: town.runTrain). For
// somebody out in the scene it comes in and waits, for as long as they like.
//
// THE RIDE. Stepping aboard is what starts it. The timetable says so ("when
// you are aboard"), and nobody has to be asked: a few seconds after somebody
// is well inside, clear of the door, the doors shut and it goes. (Lying down
// in the made-up bunk before then starts it at once. Stepping back off while
// the doors are still closing calls it off: they open again.) It is done
// the old way: the train never moves. In the moment its lamps dip, the train
// and whoever is in it are put on a stretch of line a long way off and high
// above the valley (nothing of the valley can be seen from there, nor it from
// the valley), and from then on it is the scenery that moves: the station's
// lamps sliding off, a short tunnel through a headland, and then the line out
// along a sea wall beside a great sheet of dark water under the moon, the tower
// standing in it on the horizon, a bank of snow and pines close on the landward
// side, poles whipping past, a crossing with its bell now and then. That last
// stretch is a few hundred metres of scenery drawn a dozen times end to end
// and wrapped round, for ever.
// Once it has left there is no way off but to sleep: lie down in the bunk, the
// lamp dims, and you wake at the Relay, as the gate would have brought you.
// Anybody who gets over the rail of the open platform at the tail wakes in the
// bunk a moment later, as from a dream, and the train runs on. That is the only
// thing that puts anybody there: the bunk holds nobody. Whoever lies in it gets
// up by wanting to move, and finds their feet on the floor beside it (never in
// the bed itself, which is solid: see clearOf in train.ts, which does the same
// for anybody getting up out of a seat).
import { Group, InstancedMesh, Matrix4, Mesh, type ShaderMaterial, Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import { Detail } from '../../engine/detail';
import type { Interactable } from '../../engine/engine';
import { GlowBatch } from '../../engine/fx';
import { EMBER, type Hud } from '../../engine/hud';
import { FarTower } from '../../engine/kit';
import { type RGB, TAU, clamp, hash2, ridged, rng, smooth } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { store } from '../../engine/store';
import type { Surface } from '../../engine/surface';
import type { Ctx } from './afield';
import { type Arcade, TOYS, arcadeFrame, buildArcade } from './arcade';
import { Batch, Frame, type Mats, type V, dim, lantern, makeMats, person, wall } from './make';
import { fitStreet } from './village';
import { PlatformSound } from './railSound';
import { HALL, PLAT, type Station, buildPlatform, buildStation, buildTrack, furnishStation, lineFrame } from './station';
import { D, FLOOR, N, TRACK_N, nOf, tOf } from './terrain';
import { ARCADE, type Kit, RAIL_Y, RUN_OUT, STONE_A, STONE_B, STOP_T, type Town, type TownLamp, buildTown } from './town';
import { CARS, DOORS, FY, SPOTS, buildDoor, buildTrain, clearOf, furnishTrain, solidTrain } from './train';

/** where the stretch of line it runs on is: this far back behind the mountain, and this high */
const SET_BACK = 5000;
const SET_Y = 2400;
/** how long somebody has been well inside it before its doors shut, seconds; and how far in from its
 *  sides "well inside" is (clear of a doorway, and of the wall that will be there once it is shut) */
const BOARD = 3;
const CLEAR = 1.0;
/** the water, below the rails there */
const WATER = -2.2;
/** how fast it goes, metres a second, and how quickly it gets there */
const SPEED = 30;
const PULL = 2.1;
/** the tunnel, in metres along the line from where its nose stood at the platform; the length of scenery that is wrapped round */
const TUNNEL: [number, number] = [250, 480];
const LAP = 240;
const LAPS = 12;
const SNOW: RGB = [1.02, 1.07, 1.18];

interface Lamp {
  id: number;
  color: RGB;
  flame: number;
}

interface Stage {
  group: Group;
  /** what slides off behind and is never seen again: the station, the tunnel */
  first: Group;
  /** the stretch that is wrapped round */
  laps: InstancedMesh[];
  lap: number;
  streaks: Mesh;
  streakMat: ShaderMaterial;
  crossing: Group;
  tower: FarTower;
  /** what the tower hangs on, and its lights (they are put out when nobody is riding) */
  towerAt: Group;
  towerIds: number[];
  glitter: Mesh[];
  /** lamps that move with the scenery: [glow, where along the line, height, across], and what they belong to */
  lamps: { id: number; x: number; y: number; z: number; color: RGB; of: 'first' | 'crossing'; blink?: number }[];
}

export class Rail {
  readonly interactables: Interactable[] = [];
  readonly town: Town;
  private station: Station;
  readonly mats: Mats;
  private trainMats: Mats;
  private glows: GlowBatch;
  private lamps: Lamp[] = [];
  /** everything of the railway that is drawn: shown with the rest of what lies beyond the frame, and while riding */
  private stage = new Group();
  private train = new Group();
  private doors: Group[] = [];
  private gate = new Group();
  private inside: Mesh[] | null = null;
  private detail = new Detail();
  /** the platform's frame, the frame of the stretch it runs on, and where the train is now */
  private F: Frame;
  private S: Frame;
  private at: Frame;
  private mode: 'valley' | 'leaving' | 'away' = 'valley';
  private clock = 0;
  /** the doors: 0 open, 1 shut. The lamps: 1 up. */
  private door = 0;
  private light = 1;
  private lit = -1;
  /** how far it has run, and how fast it is going */
  private s = 0;
  private v = 0;
  private nap: { t: number; out: boolean } | null = null;
  private sat = -1;
  private aboard = false;
  /** how long somebody has been well inside it as it stands at the platform */
  private boarded = 0;
  private set: Stage | null = null;
  private approach = new PlatformSound();
  private snd = { rumble: 0, joint: 0, creak: 4, bell: 0, n: 0 };
  private cross = { x: 1150 };
  private ids = { head: [0, 0], tail: 0, fire: 0 };
  private pos = {
    master: new Vector3(),
    timetable: new Vector3(),
    bell: new Vector3(),
    conductor: new Vector3(),
    bunk: new Vector3(),
    seats: SPOTS.seats.map(() => new Vector3()),
  };
  private smoke = 0;
  /** the covered lane off Main Street (arcade.ts): there once somebody has been near; and what a capsule has just held */
  private arcade: Arcade | null = null;
  private prize: { name: string; have: number; t: number } | null = null;
  private crankAt = new Vector3();
  private cabinets = [new Vector3(), new Vector3(), new Vector3()];

  constructor(private c: Ctx, kit: Kit) {
    const { engine, root, tex, local } = c;
    const shared = engine.shared;
    this.mats = makeMats(shared, tex, local);
    this.trainMats = makeMats(shared, tex, local);
    this.glows = new GlowBatch(shared, 280);
    this.stage.add(this.glows.mesh, this.train);
    (root.parent ?? root).add(this.stage);
    this.F = this.at = lineFrame();
    this.S = this.F.moved(-N[0] * SET_BACK, SET_Y - RAIL_Y, -N[1] * SET_BACK);

    /* ---- the town and the station ---- */
    const base = new Batch(this.mats);
    const town = (this.town = buildTown(kit, c.sparks, base));
    const st = (this.station = buildStation(kit, base, c.station));
    town.addresses.push(st.address);
    town.lights.push(...st.lights);
    town.ways.push(...st.ways);
    // the station master, on the platform by the door, looking at his train
    person(base, (b) => b.reset().translate(st.master.x, st.master.y, st.master.z).rotateY(this.F.yaw + Math.PI - 0.5), { coat: [0.16, 0.2, 0.36], legs: [0.12, 0.14, 0.22], cap: [0.16, 0.2, 0.36], peak: true, trim: [1.3, 1.0, 0.42], hair: [0.7, 0.7, 0.74], scarf: [0.2, 0.36, 0.85] });
    for (const m of base.finish(root, c.ground)) m.frustumCulled = false;
    c.ground.circle(st.master.x, st.master.z, 0.3, st.master.y - 0.5, st.master.y + 2);
    for (const f of town.folk) c.ground.circle(f.at.x, f.at.z, f.r * 0.7, f.at.y - 2, f.at.y + 0.8);
    for (const l of [...town.lamps, ...st.lamps]) this.lamp(l);
    town.lamps = [];
    this.ids.fire = this.glows.add(st.fire.x, st.fire.y, st.fire.z, 0.5, [0, 0, 0]);
    // what is only built for somebody near: the station's furniture
    const mid = this.F.pt(-50, 2, 12);
    this.detail.add({
      at: [mid.x, mid.y, mid.z],
      within: 125,
      build: () => {
        const k = new Batch(this.mats);
        k.lights.push(...base.lights.filter((l) => Math.hypot(l.pos[0] - mid.x, l.pos[2] - mid.z) < 70));
        for (const l of furnishStation(k)) this.lamp(l);
        return k.finish(root, c.ground);
      },
    });

    // Along Main Street, load both sides of each block together.
    for (const first of [0, 1]) {
      const houses = town.houses.filter((b) => b.kind !== 'outlying' && (b.z < town.square.z ? 1 : 0) === first);
      const centre = houses[Math.floor(houses.length / 2)];
      this.detail.add({
        at: [centre.x, centre.y + 2, centre.z],
        within: 126,
        build: () => {
          const k = new Batch(this.mats);
          k.lights.push(...base.lights.filter((l) => Math.hypot(l.pos[0] - centre.x, l.pos[2] - centre.z) < 112));
          fitStreet(k, houses);
          return k.finish(root);
        },
      });
    }

    // ...and the covered lane off Main Street
    const AF = arcadeFrame(c.floor);
    const roof = (f: Frame, x0: number, x1: number, z0: number, z1: number, bottom: number, top: number) => {
      const p = f.pt((x0 + x1) / 2, (bottom + top) / 2, (z0 + z1) / 2);
      c.roofs.add([p.x, p.y, p.z], [x1 - x0, top - bottom, z1 - z0], f.yaw);
    };
    roof(AF, -ARCADE.wide / 2, ARCADE.wide / 2, -0.37, ARCADE.t1 - ARCADE.t0 + 0.37, -0.2, 4.47);
    roof(this.F, PLAT.x0 + 2, PLAT.x1 - 9, PLAT.z0 - 0.4, 7.7, PLAT.top - 0.1, PLAT.top + 3.45);
    roof(this.F, HALL.x0 - 0.67, HALL.x1 + 0.67, HALL.z0 - 0.74, HALL.z1 + 0.74, PLAT.top - 0.1, HALL.eave + 0.75);
    c.roofs.add([(CARS[0].x0 + CARS[2].x1) / 2, FY + 1.26, 0], [CARS[2].x1 - CARS[0].x0, 2.68, 2.91], 0, this.train);
    const am = AF.pt(0, 2, 10);
    this.detail.add({
      at: [am.x, am.y, am.z],
      within: 95,
      build: () => {
        const k = new Batch(this.mats);
        k.lights.push(...base.lights.filter((l) => Math.hypot(l.pos[0] - am.x, l.pos[2] - am.z) < 40));
        const arc = (this.arcade = buildArcade(k, AF, shared, tex));
        for (const l of arc.lamps) this.lamp(l);
        const out = k.finish(root, c.ground);
        for (const s of arc.screens) {
          root.add(s.mesh);
          out.push(s.mesh);
        }
        return out;
      },
    });
    const cr = AF.pt(1.79, 0.95, 13.13);
    this.crankAt.set(cr.x, cr.y, cr.z);
    this.cabinets.forEach((v, i) => {
      const p = AF.pt(1.6, 1.4, 8 + i * 1.1);
      v.set(p.x, p.y, p.z);
    });

    /* ---- the train ---- */
    const shell = new Batch(this.trainMats);
    buildTrain(shell);
    this.shellLights = shell.lights.slice();
    for (const m of shell.finish(this.train)) m.frustumCulled = false;
    DOORS.forEach(([a, b], i) => {
      const g = new Group();
      const k = new Batch(this.trainMats);
      buildDoor(k);
      k.lights.push(...this.shellLights.map((l) => ({ ...l, pos: [l.pos[0] - (a + b) / 2, l.pos[1] - FY, l.pos[2] - 1.47] as V })));
      k.finish(g);
      g.position.set((a + b) / 2, FY, 1.47);
      g.userData.x = (a + b) / 2;
      // (each slides back along its own car's side: the sleeping car's door is at that car's far end, and
      // a leaf slid the other way would stand out past the corner of it)
      g.userData.slide = i === 0 ? 1.16 : -1.16;
      this.train.add(g);
      this.doors.push(g);
    });
    {
      // the chain that is hooked across the tail's side once it is under way
      const k = new Batch(this.trainMats);
      const c0 = CARS[0];
      for (const y of [FY + 1.0, FY + 0.5]) k.on('panel').reset().translate((c0.x0 + c0.xa) / 2, y, 1.39).box(c0.xa - c0.x0 - 1.0, 0.035, 0.035, [1.25, 0.95, 0.45]);
      k.finish(this.gate);
      this.gate.visible = false;
      this.train.add(this.gate);
    }
    // (a glow to each headlamp, where its glass is, and one to the tail lamp)
    this.ids.head = SPOTS.headlamps.map(() => this.glows.add(0, FLOOR - 90, 0, 0.78, [0, 0, 0]));
    this.ids.tail = this.glows.add(0, FLOOR - 90, 0, 0.6, [0, 0, 0]);
    this.place(this.F);
    this.things();
  }

  private shellLights: Batch['lights'] = [];

  private lamp(l: TownLamp) {
    this.lamps.push({ id: this.glows.add(l.at.x, l.at.y, l.at.z, l.size, [0, 0, 0]), color: l.color, flame: l.flame ?? 0 });
  }

  /** Put the train somewhere, and everything that is used in it with it. */
  private place(f: Frame) {
    this.at = f;
    this.train.position.set(f.x, f.y, f.z);
    this.train.rotation.y = f.yaw;
    const put = (v: Vector3, p: V, lift = 0) => {
      const w = f.pt(p[0], p[1] + lift, p[2]);
      v.set(w.x, w.y, w.z);
    };
    put(this.pos.conductor, SPOTS.conductor, 1.5);
    put(this.pos.bunk, SPOTS.bunk, 0.1);
    SPOTS.seats.forEach((s, i) => put(this.pos.seats[i], s.at, 0.1));
    SPOTS.headlamps.forEach((p, i) => {
      const h = f.pt(...p);
      this.glows.setPos(this.ids.head[i], h.x, h.y, h.z);
    });
    const t = f.pt(...SPOTS.tail);
    this.glows.setPos(this.ids.tail, t.x, t.y, t.z);
  }

  /** the way something faces in the world (degrees, as a walker's yaw), from the way it faces in the train */
  private yawOf(dx: number, dz: number) {
    const a = this.at.pt(0, 0, 0);
    const b = this.at.pt(dx, 0, dz);
    return (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI;
  }

  /** where somebody is, in the train's own space */
  private within(p: { x: number; y: number; z: number }): V {
    const [lx, lz] = this.at.local(p.x, p.z);
    return [lx, p.y - this.at.y, lz];
  }

  /** standing at the platform */
  get parked() {
    return this.mode === 'valley' && this.c.line.t === STOP_T;
  }

  /** What is underfoot, where that is the railway's business. */
  surfaceAt(x: number, z: number, y: number): Surface | null {
    const [tx, ty, tz] = this.within({ x, y, z });
    if (Math.abs(tz) < 1.5 && tx > CARS[0].x0 - 0.2 && tx < 0 && ty > FY - 0.4 && ty < FY + 2.6) return 'wood';
    if (this.mode === 'away') return null;
    const [lx, lz] = this.F.local(x, z);
    const ly = y - this.F.y;
    if (lx > HALL.x0 && lx < HALL.x1 && lz > PLAT.z1 - 0.1 && lz < HALL.z1 + 0.3 && Math.abs(ly - PLAT.top) < 0.6) return 'wood';
    if (lx > PLAT.x0 - 5 && lx < PLAT.x1 + 5 && lz > PLAT.z0 - 0.1 && lz < PLAT.z1 + 0.1 && ly > -0.1 && ly < PLAT.top + 0.6) return 'concrete';
    if (Math.abs(lx + 90) < 3.9 && Math.abs(lz) < 2.5 && Math.abs(ly) < 0.6) return 'wood';
    return null;
  }

  /* ---- things that are used ---- */

  private things() {
    const e = this.c.engine;
    const a = e.audio;
    const st = this.station;
    this.pos.master.set(st.master.x, st.master.y + 1.5, st.master.z);
    this.pos.timetable.set(st.timetable.x, st.timetable.y, st.timetable.z);
    this.pos.bell.set(st.bell.x, st.bell.y, st.bell.z);
    const say = (lines: string[], seconds = 6) => {
      for (const l of lines) e.hud.toast(l, seconds);
    };
    const hello = (pitch: number) => {
      a.tone({ f: [pitch, pitch * 1.2], dur: 0.09, type: 'triangle', gain: 0.05, send: 0.3 });
      a.tone({ f: [pitch * 1.15, pitch * 1.4], dur: 0.12, type: 'triangle', gain: 0.045, at: 0.12, send: 0.3 });
    };
    const MASTER = [
      ['"Evening. That is the sleeper, for the Relay."', '"She is made up. Car three."'],
      ['"She does not come back tonight, mind."', '"Once you are aboard, you are away."'],
      ['"She runs to time."', '"Not me, without my points heater."'],
    ];
    // (The conductor is on a train that runs to its time. He says where things are and when it gets
    // there; he is not waiting on anybody, and asks nothing of them.)
    const GUARD = [
      ['"Berths are made up in car three."', '"We call you at the Relay."'],
      ['"Relay by first light. She keeps her time."', '"Most sleep through to it."'],
      ['"Dining car is forward of here."', '"The tail is open, for those who like the cold."'],
    ];
    let m = 0;
    let g = 0;
    const walk = { walkOnly: true, marker: false } as const;
    this.interactables.push(
      {
        id: 'master', label: 'Talk to the station master', center: this.pos.master, radius: 0.45, ...walk,
        onClick: () => {
          hello(200);
          say(MASTER[m++ % MASTER.length]);
        },
      },
      {
        id: 'timetable', label: 'Read the timetable', center: this.pos.timetable, radius: 0.7, reach: 4, ...walk,
        onClick: () => {
          a.noise({ dur: 0.014, gain: 0.05, f: 2000, q: 3.5 });
          say(['Sleeper for the Relay: when you are aboard', 'No train back tonight']);
        },
      },
      {
        id: 'ticket-bell', label: 'Ring the bell', center: this.pos.bell, radius: 0.3, reach: 3, ...walk,
        onClick: () => {
          a.chime(19, { gain: 0.1, decay: 2.5 });
          say(['Nobody comes. Nobody needs a ticket tonight'], 4);
        },
      },
      {
        id: 'conductor', label: 'Talk to the conductor', center: this.pos.conductor, radius: 0.45, ...walk,
        onClick: () => {
          hello(260);
          say(this.mode === 'away' ? GUARD[g++ % GUARD.length] : ['"Mind the doors."', '"Away on the minute. Next stop, the Relay."']);
        },
      },
      // (The bunk and the seats are for somebody who is in the train: seen through a window from the
      // platform they are not in reach, whatever the distance says. Somebody lying in the bunk awake,
      // which is how the dream leaves them, is offered it too: they are in it.)
      { id: 'bunk', label: 'Sleep', center: this.pos.bunk, radius: 0.6, reach: 3.2, ...walk, hidden: () => !this.aboard || e.seated || !!this.nap || this.mode === 'leaving', onClick: () => this.sleep() },
    );
    // the game corner: the capsule machines, and the three cabinets showing off
    this.interactables.push({ id: 'capsules', label: 'Turn the crank', center: this.crankAt, radius: 0.75, reach: 3.2, ...walk, hidden: () => !this.arcade || !!this.prize, onClick: () => this.crank() });
    const TUNES = [[0, 4, 7, 12, 7, 12, 16], [12, 10, 7, 3, 7, 10, 12], [0, 7, 5, 12, 10, 17, 19]];
    this.cabinets.forEach((v, i) => {
      this.interactables.push({
        id: `cabinet-${i}`,
        label: 'Watch the screen',
        center: v,
        radius: 0.45,
        reach: 3,
        ...walk,
        hidden: () => !this.arcade,
        onClick: () => {
          TUNES[i].forEach((n, q) => a.tone({ f: a.hz(n, 1), dur: 0.09, type: 'square', gain: 0.03, at: q * 0.1, lp: 2400 }));
          say([['"INSERT COIN"', 'You have a truck, and no coins'], ['"HI SCORE  WIL  999990"'], ['"PRESS START"', 'It is only showing off']][i], 4);
        },
      });
    });
    SPOTS.seats.forEach((s, i) => {
      this.interactables.push({
        id: `seat-${i}`,
        label: 'Sit down',
        center: this.pos.seats[i],
        radius: 0.5,
        reach: 2.8,
        ...walk,
        hidden: () => !this.aboard || e.down || this.mode === 'leaving',
        onClick: () => {
          const p = this.at.pt(...s.at);
          e.sit([p.x, p.y, p.z], this.yawOf(...s.look), s.pitch);
          this.sat = i;
          a.noise({ dur: 0.2, gain: 0.06, type: 'lowpass', f: [800, 300], attack: 0.04 });
        },
      });
    });
  }

  /** A crank is turned: a capsule drops, with one of the dozen toys in it. What has been had is kept. */
  private crank() {
    const c = this.c;
    const a = c.engine.audio;
    const have = store.notes('switchback').filter((s) => s.startsWith('toy:')).map((s) => s.slice(4));
    const lacking = TOYS.filter((t) => !have.includes(t));
    // (more often than not it is one they have not got)
    const from = lacking.length && c.rand() < 0.8 ? lacking : TOYS;
    const name = from[Math.floor(c.rand() * from.length) % from.length];
    store.note('switchback', `toy:${name}`);
    this.prize = { name, have: new Set([...have, name]).size, t: -0.95 };
    for (let i = 0; i < 4; i++) a.noise({ dur: 0.03, gain: 0.09, f: 1700 - i * 120, q: 3, at: i * 0.14 });
    a.noise({ dur: 0.09, gain: 0.16, type: 'lowpass', f: 360, at: 0.78 });
    a.tone({ f: [240, 150], dur: 0.12, type: 'triangle', gain: 0.08, at: 0.8 });
    [0, 7, 12].forEach((n, q) => a.chime(n, { at: 1.0 + q * 0.1, gain: 0.07, decay: 2 }));
  }

  /** What is written on the frame: the toy a capsule has just held, and how many of the dozen are had. */
  hud(hud: Hud) {
    const p = this.prize;
    if (p && p.t > 0) hud.shout(p.name, { words: `${p.have} / ${TOYS.length}`, color: EMBER, kick: p.t < 0.14 });
  }

  /** Somebody is aboard (or has gone straight to bed): the doors shut, and it goes. */
  private depart() {
    if (!this.parked || this.mode !== 'valley') return;
    const a = this.c.engine.audio;
    this.mode = 'leaving';
    this.clock = 0;
    this.boarded = 0;
    this.gate.visible = true;
    for (const at0 of [0, 0.45]) a.chime(12, { gain: 0.12, decay: 1.6, at: at0 });
    a.noise({ dur: 1.1, gain: 0.07, type: 'lowpass', f: [260, 180], attack: 0.1, at: 0.35 });
    a.noise({ dur: 0.07, gain: 0.14, type: 'lowpass', f: 300, at: 1.5 });
    // (and a long note on the whistle as it takes up)
    a.tone({ f: a.hz(7, 0), dur: 1.5, type: 'triangle', gain: 0.05, attack: 0.15, lp: 1100, at: 1.7, send: 0.8 });
    a.tone({ f: a.hz(10, 0), dur: 1.5, type: 'triangle', gain: 0.04, attack: 0.15, lp: 1100, at: 1.7, send: 0.8 });
  }

  /** Whoever it was shutting its doors for has stepped off again: it stays, and they open. */
  private stay() {
    if (this.clock > 2.2) void this.c.engine.fadeTo(0, 0.4);
    this.mode = 'valley';
    this.boarded = 0;
  }

  /** The bunk. At the platform, going to bed is also leaving. */
  private sleep() {
    const e = this.c.engine;
    if (this.nap || this.mode === 'leaving') return;
    if (e.down) e.rise();
    const p = this.at.pt(...SPOTS.bunk);
    e.rest([p.x, p.y, p.z], this.yawOf(...SPOTS.bunkFeet));
    if (!e.resting) return;
    this.nap = { t: 0, out: false };
    e.audio.noise({ dur: 0.34, gain: 0.08, type: 'lowpass', f: [800, 260], attack: 0.06 });
    if (this.parked) this.depart();
  }

  /** The moment it leaves: the train, and whoever is in it, are on the line it runs on. */
  private go() {
    const c = this.c;
    const e = c.engine;
    const pl = e.player;
    this.set ??= this.buildStage();
    const [dx, dy, dz] = [this.S.x - this.F.x, this.S.y - this.F.y, this.S.z - this.F.z];
    const [lying, sitting] = [e.resting, e.seated];
    // (whoever is stood in a doorway as it goes is stood inside: where the door was there is a wall now)
    const [lx, , lz] = this.within(pl);
    if (Math.abs(lz) > CLEAR) {
      const w = this.at.pt(lx, 0, clamp(lz, -CLEAR, CLEAR));
      pl.x = w.x;
      pl.z = w.z;
    }
    pl.x += dx;
    pl.y += dy;
    pl.z += dz;
    this.place(this.S);
    // (somebody lying or sat is where the bunk or the seat is: say again where that is)
    if (lying) {
      e.rise();
      const p = this.at.pt(...SPOTS.bunk);
      e.rest([p.x, p.y, p.z], this.yawOf(...SPOTS.bunkFeet));
    } else if (sitting && this.sat >= 0) {
      e.rise();
      const s = SPOTS.seats[this.sat];
      const p = this.at.pt(...s.at);
      e.sit([p.x, p.y, p.z], this.yawOf(...s.look), s.pitch);
    }
    this.mode = 'away';
    this.s = this.v = 0;
    this.set.group.visible = this.set.towerAt.visible = true;
    this.set.first.visible = true;
    this.set.lap = -1;
    this.cross.x = 1150;
    Object.assign(c.line, { t: 9999, wait: 1e9, gone: true });
  }

  /** Over the rail: a dream. They wake in the bunk, and the train is still running. Their feet are on
   *  the floor beside it (the bed is solid: somebody stood in it could not walk out of it), so that
   *  wanting to move gets them up and away, as it does from anywhere else they lie down. */
  private dream() {
    const e = this.c.engine;
    const pl = e.player;
    const p = this.at.pt(...SPOTS.bunk);
    const f = this.at.pt(...SPOTS.bedside);
    if (e.down) e.rise();
    pl.place(f.x, f.y, f.z, this.yawOf(...SPOTS.bunkFeet));
    // (they are not asleep, only lying there: the bunk offers "Sleep" again, as it does to anybody beside it)
    e.rest([p.x, p.y, p.z], this.yawOf(...SPOTS.bunkFeet));
    this.nap = null;
    e.setFade(1);
    void e.fadeTo(0, 1.6);
    e.audio.chime(7, { gain: 0.06, decay: 3 });
  }

  /* ---- every frame ---- */

  /** While somebody is walking or driving about. */
  tick(dt: number, pl: Player, v: Vehicle | null) {
    const c = this.c;
    const e = c.engine;
    const line = c.line;
    const who = v ?? pl;
    const [lx, ly, lz] = this.within(who);
    const inTrain = !v && Math.abs(lz) < 1.5 && lx > CARS[0].x0 - 0.2 && lx < CARS[2].x1 + 0.2 && ly > FY - 0.5 && ly < FY + 2.7;
    this.aboard = inTrain && this.mode !== 'valley' ? true : inTrain && this.parked;
    if (this.sat >= 0 && !e.seated) this.sat = -1;
    // Nobody is left standing in a seat, at a table or in the bed. Those are solid, and whoever gets up
    // out of one was put where it is: they are stood in the gangway beside it instead, and the eye
    // comes across to them as it comes up.
    if (inTrain && (this.parked || this.mode !== 'valley') && !e.down) {
      const clear = clearOf(lx, lz);
      if (clear !== null) {
        const w = this.at.pt(lx, 0, clear);
        pl.x = w.x;
        pl.z = w.z;
      }
    }
    // Stepping aboard is what starts it. Once somebody has been well inside for a few seconds (clear of
    // the doorway they came in by, or of the gap in the tail's rail), the doors shut and it goes.
    if (this.parked && inTrain && Math.abs(lz) < CLEAR) {
      if ((this.boarded += dt) >= BOARD) this.depart();
    } else if (!inTrain) this.boarded = 0;

    if (this.mode === 'valley') {
      // nobody gets to stand in front of it while it moves: it shoulders whatever is on the line aside
      if (line.t !== STOP_T && line.t <= RUN_OUT) {
        const n = nOf(who.x, who.z);
        const along = line.t - tOf(who.x, who.z);
        if (Math.abs(n - TRACK_N) < 2.3 && along > -3 && along < 78 && who.y < RAIL_Y + 4) {
          const side = n < TRACK_N ? -1 : 1;
          who.x += N[0] * (TRACK_N + side * 2.4 - n);
          who.z += N[1] * (TRACK_N + side * 2.4 - n);
          v?.slow(0.6);
          e.audio.noise({ dur: 0.2, gain: 0.14, type: 'lowpass', f: 300 });
        }
      }
    } else if (this.mode === 'away' && !v && !e.down) {
      // off the train: over the rail, or through anything that should have stopped them. (Only somebody
      // on their feet can be: whoever is lying in the bunk or sat in a seat is where that is.)
      const off = Math.abs(lz) > 2.1 || lx < CARS[0].x0 - 0.7 || lx > 0.6 || ly < FY - 1.3;
      if (off) this.dream();
    }
  }

  /** Every frame, whether anybody is out there or not. `shown`: what lies beyond the frame is being drawn. */
  update(dt: number, time: number, shown: boolean) {
    const c = this.c;
    const e = c.engine;
    const g = this.glows;
    const line = c.line;
    const away = this.mode === 'away';
    this.stage.visible = shown || away;
    this.approach.update(e, this.F, dt, line.t, away || !shown || line.t > RUN_OUT);
    // (riding, the valley is a long way below and behind, and nothing of it need be drawn)
    if (away) c.root.visible = false;
    if (!this.stage.visible) return;
    const cam = e.camera.position;

    for (const l of this.lamps) {
      const f = l.flame ? 1 - l.flame + l.flame * (0.6 + 0.4 * Math.sin(time * 9 + l.id) * Math.sin(time * 5.3 + l.id * 2)) : 1;
      g.setColor(l.id, l.color[0] * f, l.color[1] * f, l.color[2] * f);
    }
    // the stove in the waiting room: its fire, and smoke from its flue
    const fk = 0.75 + 0.25 * Math.sin(time * 11) * Math.sin(time * 6.3);
    g.setColor(this.ids.fire, 1.5 * fk, 0.62 * fk, 0.2 * fk);
    this.smoke -= dt;
    if (this.smoke <= 0 && !away && dt > 0) {
      this.smoke = 0.3;
      for (const [p, near] of [[this.station.flue, 200], [this.town.smoke, 500]] as const) {
        if (Math.hypot(cam.x - p.x, cam.z - p.z) < near) c.puffs.spawn({ x: p.x, y: p.y, z: p.z, vx: 0.5, vy: 0.5 + c.rand() * 0.3, vz: 0.25, life: 3 + c.rand() * 1.5, size: 0.25, grow: 5, color: [0.6, 0.62, 0.7], fade: [0.34, 0.38, 0.48], alpha: 0.2, drag: 0.4, wander: 0.25 });
      }
    }

    // the game corner's three screens, each showing off in its own way: bars of colour going round, a
    // field of sparks, a slow pulse; and the capsule's toy, held up for a moment
    this.arcade?.screens.forEach((s, i) => {
      const u = s.mat.uniforms.uTint.value as Vector3;
      if (i === 0) u.set(0.6 + 0.6 * Math.sin(time * 2.1), 0.6 + 0.6 * Math.sin(time * 2.1 + 2.1), 0.6 + 0.6 * Math.sin(time * 2.1 + 4.2));
      else if (i === 1) {
        const k = hash2(Math.floor(time * 9), 7, 3) > 0.45 ? 1.3 : 0.25;
        u.set(1.2 * k, 0.9 * k, 0.3 * k);
      } else {
        const k = 0.45 + 0.4 * Math.sin(time * 1.3) + (Math.floor(time * 2) % 5 === 0 ? 0.7 : 0);
        u.set(0.4 * k, 0.9 * k, 1.3 * k);
      }
    });
    if (this.prize && (this.prize.t += dt) > 3.6) this.prize = null;

    /* ---- the train in the valley: along the line, and at the platform ---- */
    if (!away) {
      const on = line.t <= RUN_OUT;
      this.train.visible = on;
      const d = line.t === STOP_T || !on ? 0 : line.t - STOP_T;
      this.place(d ? this.F.moved(D[0] * d, 0, D[1] * d) : this.F);
      // what is in it is made when somebody is near enough to see in
      const p = this.F.pt(-45, 2, 0);
      const near = line.t === STOP_T && Math.hypot(cam.x - p.x, cam.y - p.y, cam.z - p.z) < (this.inside?.[0]?.visible ? 170 : 150);
      if (near && !this.inside) this.furnish();
      for (const m of this.inside ?? []) m.visible = near;
      this.detail.update(cam);
    } else for (const m of this.inside ?? []) m.visible = true;
    const hk = this.train.visible ? 1 : 0;
    for (const id of this.ids.head) g.setColor(id, 0.81 * hk, 0.77 * hk, 0.69 * hk);
    g.setColor(this.ids.tail, 0.9 * hk, 0.08 * hk, 0.05 * hk);

    /* ---- leaving ---- */
    // (it goes for whoever is aboard: if they have stepped off again while the doors were closing, it stays)
    if (this.mode === 'leaving' && !this.aboard) this.stay();
    if (this.mode === 'leaving') {
      this.clock += dt;
      const t = this.clock;
      this.door = smooth(0.3, 1.5, t);
      // the lamps dip as it takes up, and in the dip everything is somewhere else
      if (t > 2.2 && t - dt <= 2.2) void e.fadeTo(1, 0.28);
      this.light = 1 - 0.8 * smooth(2.1, 2.5, t);
      if (t > 2.55) {
        this.go();
        void e.fadeTo(0, 0.7);
      }
    } else if (away) this.ride(dt, time);
    else if (!this.parked) {
      this.door = 1;
      this.gate.visible = true;
    } else {
      this.door = Math.max(0, this.door - dt * 1.2);
      if (this.door === 0) this.gate.visible = false;
    }
    this.doors.forEach((d) => (d.position.x = (d.userData.x as number) + (1 - this.door) * (d.userData.slide as number)));

    /* ---- going to sleep ---- */
    const nap = this.nap;
    let want = away ? Math.min(1, this.light + dt * 1.6) : this.mode === 'leaving' ? this.light : 1;
    if (nap) {
      nap.t += dt;
      // (getting up before the dark has begun calls it off)
      if (!nap.out && !e.resting) this.nap = null;
      else {
        want = Math.min(want, 1 - 0.72 * smooth(2.4, 5, nap.t));
        if (!nap.out && nap.t > 5.4 && this.mode === 'away' && this.s > 12) {
          nap.out = true;
          nap.t = 100;
          void e.fadeTo(1, 2.6);
          e.audio.chime(0, { gain: 0.05, decay: 5, octave: -1 });
        }
        if (nap.out && nap.t > 103.2) {
          // The noise lets up, and the next platform is already there.
          this.nap = null;
          if (e.onTravel) e.onTravel('relay', 'sleeper');
          else void e.fadeTo(0, 1.5);
        }
      }
    }
    this.light = want;
    if (Math.abs(this.light - this.lit) > 0.004) dim(this.trainMats, (this.lit = this.light));
    g.commit();
  }

  /** Under way: the scenery goes by, and makes its noise. */
  private ride(dt: number, time: number) {
    const st = this.set;
    if (!st) return;
    const c = this.c;
    const e = c.engine;
    const a = e.audio;
    const g = this.glows;
    this.v = Math.min(SPEED, this.v + PULL * dt);
    const was = this.s;
    this.s += this.v * dt;
    const s = this.s;
    // the station and the tunnel slide off behind; the stretch beyond is wrapped round
    st.first.visible = s < 2600;
    st.first.position.x = -s;
    const lap = Math.floor(s / LAP);
    if (lap !== st.lap) {
      st.lap = lap;
      const m = new Matrix4();
      for (let i = 0; i < LAPS; i++) {
        // (nothing of it stands on the station's side of the tunnel)
        const from = (lap + i - LAPS / 2) * LAP;
        if (from < TUNNEL[1]) m.makeScale(0, 0, 0);
        else m.makeTranslation((i - LAPS / 2) * LAP, 0, 0);
        for (const mesh of st.laps) mesh.setMatrixAt(i, m);
      }
      for (const mesh of st.laps) mesh.instanceMatrix.needsUpdate = true;
    }
    for (const mesh of st.laps) mesh.position.x = -(s % LAP);
    // snow going past the glass
    st.streakMat.uniforms.uAlpha.value = 0.55 * smooth(3, 16, this.v);
    st.streaks.position.x = 40 - ((s * 1.15) % 40);
    // (the moon's path on the water runs from whoever is looking toward the moon: it goes where the eye goes)
    const [gx, gz] = this.S.local(e.camera.position.x, e.camera.position.z);
    st.glitter.forEach((m, i) => {
      m.position.set(gx, 0, gz);
      m.visible = Math.floor(time * 5 + i * 0.5) % 2 === 0;
    });
    st.tower.update(dt, time);
    // where whoever is aboard is along the line: in the tunnel the sound closes in
    const [lx] = this.within(e.player);
    const here = s + lx;
    const tun = smooth(TUNNEL[0] - 8, TUNNEL[0] + 12, here) * (1 - smooth(TUNNEL[1] - 12, TUNNEL[1] + 8, here));
    const k = this.v / SPEED;
    // a crossing now and then: it comes up ahead, its bell rising, and falls away behind
    if (this.cross.x - s < -420) this.cross.x = s + 520 + c.rand() * 520;
    const cx = this.cross.x - s;
    st.crossing.visible = Math.abs(cx) < 900;
    st.crossing.position.x = cx;
    for (const l of st.lamps) {
      const x = l.of === 'first' ? l.x - s : l.x + cx;
      const on = (l.of === 'first' ? st.first.visible : st.crossing.visible) && Math.abs(x) < 1500;
      const b = on ? (l.blink === undefined ? 1 : Math.floor(time * 2.2 + l.blink) % 2 ? 1 : 0.04) : 0;
      const w = this.S.pt(x, l.y, l.z);
      g.setPos(l.id, w.x, w.y, w.z);
      g.setColor(l.id, l.color[0] * b, l.color[1] * b, l.color[2] * b);
    }
    if (dt <= 0) return;
    const snd = this.snd;
    if ((snd.rumble -= dt) <= 0) {
      snd.rumble = 0.21;
      a.noise({ dur: 0.36, gain: (0.035 + 0.075 * tun) * k, type: 'lowpass', f: 150 + 260 * tun + 60 * k, attack: 0.09, send: 0.1 + 0.6 * tun });
      if (tun > 0.3) a.noise({ dur: 0.3, gain: 0.03 * tun * k, type: 'bandpass', f: 900, q: 0.6, attack: 0.1, send: 0.8 });
    }
    // the wheels over the joints: two and two
    if (Math.floor(s / 25) !== Math.floor(was / 25)) {
      const gain = (0.05 + 0.05 * tun) * (0.5 + 0.5 * k);
      for (const at0 of [0, 0.085, 0.42, 0.505]) {
        a.noise({ dur: 0.03, gain, f: 1300, q: 2.5, at: at0 / Math.max(0.3, k), send: 0.15 + 0.5 * tun });
        a.noise({ dur: 0.06, gain: gain * 0.9, type: 'lowpass', f: 160, at: at0 / Math.max(0.3, k) });
      }
    }
    if ((snd.creak -= dt) <= 0) {
      snd.creak = 3 + c.rand() * 6;
      a.tone({ f: [170 + c.rand() * 60, 130], dur: 0.34, type: 'sawtooth', gain: 0.012 * k, lp: 520, attack: 0.08, pan: c.rand() * 1.4 - 0.7 });
    }
    // out of the tunnel: the whistle, once
    if (was < TUNNEL[1] + 60 && s >= TUNNEL[1] + 60) {
      a.tone({ f: a.hz(7, 0), dur: 1.2, type: 'triangle', gain: 0.035, attack: 0.15, lp: 1000, send: 0.9 });
      a.tone({ f: a.hz(10, 0), dur: 1.2, type: 'triangle', gain: 0.028, attack: 0.15, lp: 1000, send: 0.9 });
    }
    // the crossing's bell: higher as it comes, lower as it goes
    const far = cx - lx;
    if (Math.abs(far) < 330 && (snd.bell -= dt) <= 0) {
      snd.bell = 0.4;
      const bend = far > 0 ? 1 + this.v / 340 : 1 - this.v / 340;
      const loud = 0.11 / (1 + (far / 34) ** 2);
      a.tone({ f: [620, 520][snd.n++ % 2] * bend * (far > 0 ? 1.03 : 0.97), dur: 0.2, type: 'triangle', gain: loud, attack: 0.004, send: 0.3, pan: clamp(far / 60, -0.8, 0.8) });
    }
  }

  dispose() {
    this.approach.stop();
  }

  /** Somebody stepped in, or back out. On the way out everything is as it was found. */
  explore(on: boolean) {
    if (on) return;
    this.approach.stop();
    const line = this.c.line;
    if (this.mode !== 'valley') Object.assign(line, { t: STOP_T, dwell: 14, wait: 7 });
    line.gone = false;
    this.mode = 'valley';
    this.nap = null;
    this.door = 0;
    this.light = 1;
    this.sat = -1;
    this.aboard = false;
    this.boarded = 0;
    this.gate.visible = false;
    if (this.set) {
      this.set.group.visible = this.set.towerAt.visible = false;
      for (const id of [...this.set.towerIds, ...this.set.lamps.map((l) => l.id)]) this.glows.setColor(id, 0, 0, 0);
    }
    this.place(this.F);
    this.detail.reset();
  }

  /* ---- what is made late ---- */

  /** What is in the cars, and what of them is solid (as they stand at the platform, doors open). */
  private furnish() {
    const k = new Batch(this.trainMats);
    furnishTrain(k);
    k.lights.push(...this.shellLights);
    this.inside = k.finish(this.train);
    for (const m of this.inside) m.frustumCulled = false;
    const s = new Batch(this.trainMats);
    solidTrain(s, true);
    s.solidify(this.c.ground, (m) => {
      m.position.set(this.F.x, this.F.y, this.F.z);
      m.rotation.y = this.F.yaw;
    });
  }

  /** The stretch of line it runs on, far from the valley, and everything that goes by there. */
  private buildStage(): Stage {
    const c = this.c;
    const { engine, tex } = c;
    const shared = engine.shared;
    const S = this.S;
    const I = new Frame(0, 0, 0, 0);
    const r = rng(4242);
    if (!this.inside) this.furnish();
    // (the train as it is there: solid, with its doors shut)
    const sb = new Batch(this.trainMats);
    solidTrain(sb, false);
    sb.solidify(c.ground, (m) => {
      m.position.set(S.x, S.y, S.z);
      m.rotation.y = S.yaw;
    });
    const group = new Group();
    group.position.set(S.x, S.y, S.z);
    group.rotation.y = S.yaw;
    this.stage.add(group);
    const far = psxMaterial(shared, { map: tex.white, lit: false, vertexColors: true, twoSided: true, fogScale: 0.86 });
    const hang = (b: Builder, mat: ShaderMaterial, parent: Group, order = 0) => {
      const m = new Mesh(b.build(), mat);
      m.frustumCulled = false;
      m.renderOrder = order;
      parent.add(m);
      return m;
    };
    const lamps: Stage['lamps'] = [];
    const glow = (x: number, y: number, z: number, size: number, color: RGB, of: 'first' | 'crossing', blink?: number) => lamps.push({ id: this.glows.add(0, FLOOR - 90, 0, size, [0, 0, 0]), x, y, z, color, of, blink });

    /* ---- what stands still: the water, the moon's path on it, the far ranges, the tower ---- */
    const sea = new Builder();
    const rings = [0, 60, 220, 700, 2000, 5200, 13000];
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < 20; j++) {
        const p = (rr: number, q: number): V => [Math.cos((q / 20) * TAU) * rr, WATER, Math.sin((q / 20) * TAU) * rr];
        const tone = (q: number): RGB => [0.02 + 0.045 * q, 0.035 + 0.07 * q, 0.07 + 0.11 * q];
        const [ca, cb] = [tone(i / 5), tone((i + 1) / 5)];
        sea.quad(p(rings[i], j), p(rings[i], j + 1), p(rings[i + 1], j + 1), p(rings[i + 1], j), [0, 0, 1, 1], ca, ca, cb, cb);
      }
    }
    hang(sea, this.mats.glow, group);
    // (which way the moon is from there, in the stretch's own frame)
    const [mx, mz] = S.local(S.x + Math.sin(0.445) * 100, S.z - Math.cos(0.445) * 100);
    const [ux, uz] = [mx / Math.hypot(mx, mz), mz / Math.hypot(mx, mz)];
    // The moon's path: flecks of light lying on the water under it, drawn out long toward the horizon
    // (seen from a carriage window a fleck half a kilometre off has to be a hundred metres long to be a
    // dot at all), and a hair nearer than they lie, so that the water never comes through them.
    const lit = psxMaterial(shared, { map: tex.white, lit: false, vertexColors: true });
    lit.polygonOffset = true;
    lit.polygonOffsetFactor = -2;
    lit.polygonOffsetUnits = -12;
    const glitter = [0, 1].map((n) => {
      const b = new Builder();
      for (let i = 0; i < 52; i++) {
        const d = 24 * 1.108 ** i;
        const side = (hash2(i, n, 5) - 0.5) * (2.5 + d * 0.03);
        // (never so long that one of them reaches back under the train)
        const [w, l] = [(0.25 + d * 0.004) * (0.5 + hash2(i, n, 7)), Math.min(d * 0.3, Math.max(0.3, d * d * 0.00045))];
        const v = (0.9 - i * 0.006) * (0.45 + 0.55 * hash2(i, n, 9));
        b.reset().translate(ux * d - uz * side, WATER + 0.05, uz * d + ux * side).rotateY(Math.atan2(ux, uz));
        b.quad([-w, 0, l], [w, 0, l], [w, 0, -l], [-w, 0, -l], [0, 0, 1, 1], [0.5 * v, 0.57 * v, 0.74 * v]);
      }
      return hang(b, lit, group, 2);
    });
    const ranges = new Builder();
    for (let j = 0; j < 80; j++) {
      const top = (q: number) => 180 + 720 * ridged(Math.cos((q / 80) * TAU) * 3.3 + 5, Math.sin((q / 80) * TAU) * 3.3 + 2, 7, 3);
      const p = (q: number, rr: number, y: number): V => [Math.cos((q / 80) * TAU) * rr, y, Math.sin((q / 80) * TAU) * rr];
      const lo: RGB = [0.05, 0.07, 0.13];
      const hi: RGB = [0.2, 0.25, 0.38];
      ranges.quad(p(j, 9800, WATER - 2), p(j + 1, 9800, WATER - 2), p(j + 1, 10900, top(j + 1)), p(j, 10900, top(j)), [0, 0, 1, 1], lo, lo, hi, hi);
    }
    hang(ranges, far, group, -40);
    // (The tower stands in the water exactly over where the valley's own stands, far below: so the one
    // beam serves for both, and there is never a second beam in the sky.)
    const tm = c.tower.mid;
    const towerAt = new Group();
    this.stage.add(towerAt);
    const mark = this.glows.add(0, FLOOR - 90, 0, 0.1, [0, 0, 0]);
    const tower = new FarTower(engine, towerAt, this.glows, { x: tm.x, z: tm.z, base: S.y + WATER, scale: 2.3, fogScale: 0.45, metal: tex.metal, white: tex.white });
    const towerIds = [1, 2, 3, 4].map((n) => mark + n);

    /* ---- what slides off and is not seen again: the station, the line out of the valley, the tunnel ---- */
    const first = new Group();
    group.add(first);
    {
      const k = new Batch(this.mats);
      buildTrack(k, I, -700, TUNNEL[1], true);
      for (const p of buildPlatform(k, I, false)) {
        k.light(p, [1.9, 1.6, 1.1], 12);
        glow(p.x, p.y, p.z, 0.9, [1.3, 1.15, 0.8], 'first');
      }
      // the building, as the platform sees it: its back wall, its lit windows, its roof
      I.at(k.on('wood')).translate((HALL.x0 + HALL.x1) / 2, PLAT.top, (HALL.z0 + HALL.z1) / 2).box(HALL.x1 - HALL.x0, HALL.eave - PLAT.top, HALL.z1 - HALL.z0, [1.05, 0.84, 0.68], [1.25, 1.02, 0.84], 0.5);
      for (const x of [-74, -70, -58.5]) I.at(k.on('panes')).translate(x, PLAT.top + 0.9, HALL.z0 - 0.03).box(3, 1.3, 0.03, [1, 1, 1]);
      I.at(k.on('snow')).quad([HALL.x0 - 0.8, HALL.ridge, 9.3], [HALL.x1 + 0.8, HALL.ridge, 9.3], [HALL.x1 + 0.8, HALL.eave - 0.5, HALL.z0 - 0.9], [HALL.x0 - 0.8, HALL.eave - 0.5, HALL.z0 - 0.9], [0, 0, 6, 2], SNOW);
      // the ground either side: the forecourt's level on the town's side, the fields below the bank on the other
      const sheet = (x0: number, x1: number, z0: number, z1: number, y: number, c0: RGB) => {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
          const [xa, xb, za, zb] = [x0 + ((x1 - x0) * i) / 4, x0 + ((x1 - x0) * (i + 1)) / 4, z0 + ((z1 - z0) * j) / 4, z0 + ((z1 - z0) * (j + 1)) / 4];
          I.at(k.on('snow')).quad([xa, y, zb], [xb, y, zb], [xb, y, za], [xa, y, za], [0, 0, 8, 8], c0);
        }
      };
      sheet(-700, TUNNEL[0] + 10, 2.3, 500, 0, [0.62, 0.67, 0.82]);
      sheet(-700, TUNNEL[1] + 40, -2700, -6.4, -1.9, [0.7, 0.76, 0.92]);
      I.at(k.on('snow')).quad([-700, -0.2, -2.3], [TUNNEL[0], -0.2, -2.3], [TUNNEL[0], -1.9, -6.4], [-700, -1.9, -6.4], [0, 0, 60, 1], SNOW);
      // the headland the line goes through: a ridge across the valley's end, a portal either side of it
      const xs = [215, 250, 300, 365, 430, 480, 520];
      const zs = [-2700, -1400, -600, -250, -90, -40, -14, 14, 40, 90, 250, 520];
      const high = (x: number, z: number) => (58 + 60 * ridged(z * 0.004, 3.1, 11, 3) + Math.abs(z) * 0.02) * smooth(215, 315, x) * (1 - smooth(405, 520, x));
      const pt = (j: number, i: number): V => {
        const z = zs[j];
        const edge = i === 0 || i === xs.length - 1;
        if (Math.abs(z) <= 14) {
          const x = clamp(xs[i], TUNNEL[0], TUNNEL[1]);
          return [x, edge ? -0.5 : Math.max(high(x, z), 12.5), z];
        }
        // (at its foot: the forecourt's side, the fields, and beyond it the bank and the water)
        const foot = i === 0 ? (z > 0 ? -0.3 : -2.2) : z > 0 ? 3 : WATER - 0.4;
        return [xs[i], edge ? foot : high(xs[i], z), z];
      };
      for (let j = 0; j < zs.length - 1; j++) {
        for (let i = 0; i < xs.length - 1; i++) {
          // (the two faces the tunnel's mouths are in are walls of their own)
          if (Math.abs(zs[j]) <= 14 && Math.abs(zs[j + 1]) <= 14 && (i === 0 || i === xs.length - 2)) continue;
          const cA: RGB = [0.5, 0.55, 0.7];
          const cB: RGB = [0.78, 0.84, 1.0];
          const tone = (v: V): RGB => (v[1] > 30 ? cB : cA);
          const [p0, p1, p2, p3] = [pt(j + 1, i), pt(j + 1, i + 1), pt(j, i + 1), pt(j, i)];
          I.at(k.on('snow')).quad(p0, p1, p2, p3, [0, 0, 6, 6], tone(p0), tone(p1), tone(p2), tone(p3));
        }
      }
      const stone = { b: k.on('conc'), c: STONE_A, top: STONE_B, uv: 0.3 };
      wall((b) => I.at(b).translate(TUNNEL[0], 0, 0).rotateY(-Math.PI / 2), -14, 14, -0.5, 12.5, 1.6, [[-3.3, 3.3, -0.5, 6.4]], stone, stone);
      wall((b) => I.at(b).translate(TUNNEL[1], 0, 0).rotateY(Math.PI / 2), -14, 14, -0.5, 12.5, 1.6, [[-3.3, 3.3, -0.5, 6.4]], stone, stone);
      for (const x of TUNNEL) I.at(k.on('snow')).translate(x, 12.5, 0).box(1.9, 0.3, 28.4, SNOW);
      // on the way to it: poles, a signal showing green, a few pines back from the line
      for (let x = 30; x < TUNNEL[0] - 20; x += 40) {
        I.at(k.on('wood')).translate(x, -0.4, -2.95).prism(0.12, 0.08, 7, 6, { color: [0.55, 0.5, 0.5], colorTop: [0.8, 0.75, 0.75] });
        I.at(k.on('wood')).translate(x, 6.0, -2.95).box(0.09, 0.09, 1.5, [0.6, 0.55, 0.55]);
      }
      I.at(k.on('panel')).translate(120, -0.2, 3.2).box(0.12, 5.2, 0.12, [0.3, 0.32, 0.4]);
      I.at(k.on('panel')).translate(120, 4.4, 3.2).box(0.4, 0.9, 0.2, [0.1, 0.1, 0.12]);
      glow(119.8, 4.7, 3.2, 0.5, [0.2, 1.3, 0.5], 'first');
      for (let i = 0; i < 9; i++) pine(k.on('snow'), 30 + r() * 170, 0, 16 + r() * 50, 9 + r() * 6);
      for (const m of k.finish(first)) m.frustumCulled = false;
      // the tunnel's inside: dark walls and roof, a lamp every so often flicking by
      const tube = new Builder();
      const dark: RGB = [0.035, 0.035, 0.05];
      for (const z of [-3.3, 3.3]) tube.quad([TUNNEL[0], -0.5, z], [TUNNEL[1], -0.5, z], [TUNNEL[1], 6.4, z], [TUNNEL[0], 6.4, z], [0, 0, 1, 1], dark);
      tube.quad([TUNNEL[0], 6.4, -3.3], [TUNNEL[1], 6.4, -3.3], [TUNNEL[1], 6.4, 3.3], [TUNNEL[0], 6.4, 3.3], [0, 0, 1, 1], dark);
      for (let x = TUNNEL[0] + 12; x < TUNNEL[1]; x += 23) {
        tube.reset().translate(x, 2.6, 3.24).box(0.34, 0.14, 0.06, [2.4, 1.8, 0.9]);
        tube.reset().quad([x + 1.6, 1.5, 3.27], [x - 1.6, 1.5, 3.27], [x - 1.6, 3.8, 3.27], [x + 1.6, 3.8, 3.27], [0, 0, 1, 1], [0.03, 0.03, 0.04], [0.03, 0.03, 0.04], [0.22, 0.15, 0.07], [0.22, 0.15, 0.07]);
        tube.reset();
      }
      hang(tube, far, first);
    }

    /* ---- the stretch that is wrapped round: the sea wall, the line, the bank and its pines ---- */
    const laps: InstancedMesh[] = [];
    {
      const k = new Batch(this.mats);
      buildTrack(k, I, 0, LAP, true);
      // the sea wall on the left, a stone post on it every few metres
      I.at(k.on('conc')).translate(LAP / 2, WATER - 0.5, -3.0).box(LAP, 0.85 - WATER, 1.0, STONE_A, STONE_B, 0.3);
      I.at(k.on('snow')).translate(LAP / 2, 0.35, -3.0).box(LAP, 0.07, 0.9, SNOW);
      for (let x = 6; x < LAP; x += 12) {
        I.at(k.on('conc')).translate(x, 0.35, -3.0).box(0.34, 0.5, 0.34, STONE_A, STONE_B, 0.5);
        I.at(k.on('snow')).translate(x, 0.85, -3.0).box(0.4, 0.09, 0.4, SNOW);
      }
      for (let x = 20; x < LAP; x += 40) {
        I.at(k.on('wood')).translate(x, 0.2, -3.0).prism(0.12, 0.08, 6.6, 6, { color: [0.55, 0.5, 0.5], colorTop: [0.8, 0.75, 0.75] });
        I.at(k.on('wood')).translate(x, 6.2, -3.0).box(0.09, 0.09, 1.5, [0.6, 0.55, 0.55]);
      }
      for (const z of [-3.62, -2.38]) I.at(k.on('panel')).translate(LAP / 2, 6.28, z).box(LAP, 0.025, 0.025, [0.1, 0.1, 0.13]);
      // the bank on the landward side: a ditch, the rise, a fence along its foot, pines up it
      const prof: [number, number][] = [[2.3, -0.2], [3.3, -0.45], [7.4, 3.3], [15, 4.3], [70, 7]];
      for (let i = 0; i < prof.length - 1; i++) {
        for (let x = 0; x < LAP; x += 60) {
          const [[za, ya], [zb, yb]] = [prof[i], prof[i + 1]];
          const c0: RGB = i === 1 ? [0.74, 0.8, 0.96] : [0.9, 0.95, 1.06];
          I.at(k.on('snow')).quad([x, yb, zb], [x + 60, yb, zb], [x + 60, ya, za], [x, ya, za], [0, 0, 10, 2], c0);
        }
      }
      for (let x = 3; x < LAP; x += 6) I.at(k.on('wood')).translate(x, -0.5, 3.1).box(0.09, 1.3, 0.09, [0.7, 0.6, 0.55]);
      I.at(k.on('wood')).translate(LAP / 2, 0.55, 3.1).box(LAP, 0.07, 0.04, [0.7, 0.6, 0.55]);
      for (let i = 0; i < 16; i++) {
        const z = 8 + r() * r() * 46;
        pine(k.on('snow'), 8 + ((i * 15 + r() * 9) % (LAP - 14)), 3.3 + (z - 7.4) * 0.07, z, 7 + r() * 7);
      }
      const m0 = new Matrix4();
      for (const [name, shape] of k.shapes()) {
        const mesh = new InstancedMesh(shape, k.material(name), LAPS);
        for (let i = 0; i < LAPS; i++) mesh.setMatrixAt(i, m0.makeScale(0, 0, 0));
        mesh.frustumCulled = false;
        group.add(mesh);
        laps.push(mesh);
      }
    }

    /* ---- snow past the glass: short bright strokes either side, wrapped the same way ---- */
    const strokes = new Builder();
    for (let rep = -3; rep <= 0; rep++) {
      for (let i = 0; i < 90; i++) {
        const side = i % 2 ? 1 : -1;
        const [x, y, z] = [rep * 40 + hash2(i, 1, 3) * 40 - 10, 0.4 + hash2(i, 2, 3) * 5, side * (1.72 + hash2(i, 3, 3) ** 2 * 9)];
        const len = 0.5 + hash2(i, 4, 3) * 1.1;
        const v = 0.35 + 0.65 * hash2(i, 5, 3);
        strokes.quad([x, y, z], [x + len, y - 0.05, z], [x + len, y - 0.02, z], [x, y + 0.03, z], [0, 0, 1, 1], [0.75 * v, 0.82 * v, v]);
      }
    }
    const streakMat = psxMaterial(shared, { map: tex.white, lit: false, vertexColors: true, blend: 'add', twoSided: true, alpha: 0 });
    const streaks = hang(strokes, streakMat, group, 15);

    /* ---- a crossing: boards over the line, a lane up the bank, lamps that wink, a jetty on the water side ---- */
    const crossing = new Group();
    group.add(crossing);
    {
      const k = new Batch(this.mats);
      I.at(k.on('mark')).quad([-2.6, 0.012, 2.4], [2.6, 0.012, 2.4], [2.6, 0.012, -2.4], [-2.6, 0.012, -2.4], [0, 0, 3, 2.5], [0.8, 0.66, 0.58]);
      I.at(k.on('road')).quad([-2.2, 3.5, 7.6], [2.2, 3.5, 7.6], [2.2, -0.15, 2.4], [-2.2, -0.15, 2.4], [0, 0, 1, 2], [0.4, 0.44, 0.56]);
      I.at(k.on('road')).quad([-2.2, 4.5, 16], [2.2, 4.5, 16], [2.2, 3.5, 7.6], [-2.2, 3.5, 7.6], [0, 0, 1, 2], [0.4, 0.44, 0.56]);
      for (const [x, z, n] of [[3.4, 3.4, 0], [-3.4, -2.2, 1]] as const) {
        I.at(k.on('panel')).translate(x, -0.2, z).box(0.1, 3.6, 0.1, [0.9, 0.9, 0.95]);
        for (const q of [0.62, -0.62]) I.at(k.on('panel')).translate(x, 2.95, z).rotateY(Math.PI / 2).rotateZ(q).translate(0, -0.08, 0).box(1.5, 0.16, 0.03, [1.15, 1.15, 1.12]);
        I.at(k.on('panel')).translate(x, 2.1, z).box(0.1, 0.3, 0.74, [0.1, 0.1, 0.12]);
        for (const s of [-0.24, 0.24]) glow(x, 2.25, z + s, 0.42, [1.5, 0.12, 0.08], 'crossing', n + (s > 0 ? 1 : 0));
      }
      // the jetty, and the lamp at the end of it
      I.at(k.on('wood')).translate(0, 0.2, -10).box(2.2, 0.14, 13, [0.9, 0.74, 0.6]);
      for (const z of [-5, -10, -15.5]) for (const x of [-1, 1]) I.at(k.on('wood')).translate(x, WATER - 0.6, z).box(0.16, 3.0, 0.16, [0.6, 0.5, 0.45]);
      I.at(k.on('wood')).translate(0.9, 0.3, -16).box(0.1, 2.6, 0.1, [0.6, 0.5, 0.45]);
      lantern(k, (b) => I.at(b).translate(0.9, 2.9, -16), 0.4);
      k.light({ x: 0.9, y: 2.9, z: -16 }, [1.5, 1.0, 0.5], 9);
      glow(0.9, 3.1, -16, 0.9, [1.4, 0.9, 0.42], 'crossing');
      for (const m of k.finish(crossing)) m.frustumCulled = false;
    }
    group.visible = towerAt.visible = false;
    return { group, first, laps, lap: -1, streaks, streakMat, crossing, tower, towerAt, towerIds, glitter, lamps };
  }
}

/** A pine under snow: a trunk and three skirts. Built where the builder is put, in a frame of its own. */
function pine(b: Builder, x: number, y: number, z: number, h: number) {
  const green: RGB = [0.16, 0.24, 0.27];
  b.reset().translate(x, y - 0.4, z).prism(0.16, 0.1, h * 0.3, 5, { color: [0.3, 0.26, 0.26] });
  for (let i = 0; i < 3; i++) {
    b.reset().translate(x, y + h * (0.2 + i * 0.25), z).rotateY(i * 0.9).prism(h * (0.26 - i * 0.06), 0, h * 0.4, 7, { color: green, colorTop: SNOW });
  }
}
