// THE NIGHT TRAIN, AND WHERE IT GOES
// The town, the station and the sleeper are built here (town.ts, station.ts,
// train.ts) and run from here: their lamps, who can be spoken to, the doors,
// the bunk.
//
// From the bend the train comes and goes. In the valley it waits for
// someone, even someone standing on the roof. It takes the bridge and
// the east snow shed, skirts the water and comes back through the west.
// The train, its seats and bunk, and whoever jumps from them move over
// fixed ground on both sides of the tunnels. See railway.ts for where
// the two stretches meet. Sleeping through the journey takes you on
// to the Relay. Jumping clear leaves you exactly where you land.
import { type Parts, assemble } from '../../engine/approach';
import { Group, Mesh, type ShaderMaterial, Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import { Solid } from '../../engine/solid';
import { Detail } from '../../engine/detail';
import type { Interactable } from '../../engine/engine';
import { GlowBatch } from '../../engine/fx';
import { EMBER, type Hud } from '../../engine/hud';
import { FarTower } from '../../engine/kit';
import { type RGB, TAU, clamp, hash2, ridged, smooth } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { store } from '../../engine/store';
import type { Surface } from '../../engine/surface';
import { WATER, buildShore } from './coast';
import type { Ctx } from './afield';
import { type Arcade, TOYS, arcadeFrame, buildArcade } from './arcade';
import { Batch, Frame, type Mats, type V, dim, makeMats } from './make';
import { fitStreet } from './village';
import { Crew } from './crew';
import { FlagStop } from './flag';
import { PlatformSound } from './railSound';
import { EAST, END, HEADLAND, MOUTH, PIER, PIER_NOSE, PIER_STOP, WEST, crossing, inFrame, lineAt } from './railway';
import { HALL, PLAT, type Station, buildStation, furnishStation, lineFrame } from './station';
import { FLOOR, N } from './terrain';
import { ARCADE, type Kit, RAIL_Y, STOP_T, type Town, type TownLamp, buildTown } from './town';
import { CARS, DOORS, FY, OPEN_TO, SPOTS, TRACK_Z, buildDoor, buildTrain, clearOf, furnishTrain, solidTrain } from './train';

/** where the stretch of line it runs on is: this far back behind the mountain, and this high */
const SET_BACK = 5000;
const SET_Y = 2400;
/** how long somebody has been well inside it before its doors shut, seconds; and how far in from its
 *  sides "well inside" is (clear of a doorway, and of the wall that will be there once it is shut) */
const BOARD = 3;
const CLEAR = 1.0;
interface Lamp {
  id: number;
  color: RGB;
  flame: number;
}

interface Stage {
  solid: Solid;
  water: number;
  trees: ReturnType<typeof buildShore>;
  group: Group;
  streaks: Mesh;
  streakMat: ShaderMaterial;
  tower: FarTower;
  /** what the tower hangs on, and its lights (they are put out when nobody is riding) */
  towerAt: Group;
  towerIds: number[];
  glitter: Mesh[];
  lamps: { id: number; color: RGB; blink?: number }[];
}

export class Rail {
  readonly interactables: Interactable[] = [];
  town!: Town;
  private station!: Station;
  private master!: Crew;
  private guard!: Crew;
  mats!: Mats;
  private trainMats!: Mats;
  private glows!: GlowBatch;
  private lamps: Lamp[] = [];
  /** everything of the railway that is drawn: shown with the rest of what lies beyond the frame, and while riding */
  private stage = new Group();
  private train = new Group();
  deck!: Deck;
  latch!: Deck;
  private doors: Group[] = [];
  private gate = new Group();
  private inside: Mesh[] | null = null;
  private detail = new Detail();
  /** the platform's frame, the frame of the stretch it runs on, and where the train is now */
  private F!: Frame;
  private S!: Frame;
  private at!: Frame;
  private mode: 'valley' | 'away' = 'valley';
  private leaving = false;
  private flag!: FlagStop;
  private stop = STOP_T;
  private clock = 0;
  /** the doors: 0 open, 1 shut. The lamps: 1 up. */
  private door = 0;
  private light = 1;
  private lit = -1;
  /** The nose of the locomotive, in the shore's frame. */
  private get s() {
    return lineAt(this.c.line.t, true);
  }

  get atSea() {
    return this.mode === 'away';
  }

  get footing() {
    return this.atSea && this.set ? this.set : undefined;
  }

  private nap: { t: number; out: boolean } | null = null;
  private aboard = false;
  /** how long somebody has been well inside it as it stands at the platform */
  private boarded = 0;
  private set: Stage | null = null;
  private approach = new PlatformSound();
  private snd = { rumble: 0, creak: 4, bell: 0, n: 0, wash: 0, x: 0 };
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

  constructor(private c: Ctx, kit: Kit, parts?: Parts) {
    assemble(parts, this.prepare(c, kit));
  }

  private *prepare(c: Ctx, kit: Kit) {
    const { engine, root, tex, local } = c;
    const shared = engine.shared;
    this.mats = makeMats(shared, tex, local);
    this.trainMats = makeMats(shared, tex, local);
    this.glows = new GlowBatch(shared, 280);
    this.stage.add(this.glows.mesh, this.train);
    (root.parent ?? root).add(this.stage);
    this.F = this.at = lineFrame();
    this.S = this.F.moved(-N[0] * SET_BACK, SET_Y - RAIL_Y, -N[1] * SET_BACK);

    this.flag = new FlagStop(c.engine, this.S, this.interactables, () => this.atSea && !this.aboard);

    /* ---- the town and the station ---- */
    const base = new Batch(this.mats);
    const town = (this.town = yield* buildTown(kit, c.sparks, base));
    yield;
    const st = (this.station = buildStation(kit, base, c.station));
    town.addresses.push(st.address);
    town.lights.push(...st.lights);
    town.ways.push(...st.ways);
    // the station master, on the platform by the door, looking at his train
    yield;
    this.master = new Crew(c.engine, root, [st.master.x, st.master.y, st.master.z], this.F.yaw - 0.5, true);
    this.guard = new Crew(c.engine, this.train, SPOTS.conductor, Math.PI + Math.atan2(...SPOTS.conductorFaces), false);
    yield;
    for (const m of yield* base.layers(root, c.ground)) m.frustumCulled = false;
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
    for (const t of [WEST, EAST]) roof(this.F, t - STOP_T - 68, t - STOP_T + 68, -3.7, 3.7, -0.47, 6.9);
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
    yield;
    const shell = new Batch(this.trainMats);
    buildTrain(shell);
    this.shellLights = shell.lights.slice();
    yield;
    for (const m of shell.finish(this.train)) m.frustumCulled = false;
    DOORS.forEach(([a, b], i) => {
      const g = new Group();
      const k = new Batch(this.trainMats);
      buildDoor(k, i);
      k.lights.push(...this.shellLights.map((l) => ({ ...l, pos: [l.pos[0] - (a + b) / 2, l.pos[1] - FY, l.pos[2] - TRACK_Z] as V })));
      k.finish(g);
      g.position.set((a + b) / 2, FY, TRACK_Z);
      g.userData.x = (a + b) / 2;
      // (each slides back along its own car's side: the sleeping car's door is at that car's far end, and
      // a leaf slid the other way would stand out past the corner of it)
      g.userData.slide = 1.16 * OPEN_TO[i];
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
    // Keep the whole car in its own coordinates. A roof can be landed
    // on before the train is even under the station lamps.
    yield;
    const body = new Batch(this.trainMats);
    solidTrain(body);
    this.deck = new Deck(this.train, body.col.build());
    this.deck.solid.add(new Mesh(body.fence.build()), { floor: false });
    const chain = new DeckShape();
    for (const [a, b] of DOORS) chain.wall(a, 1.39, b, 1.39, FY, FY + 2.25);
    chain.wall(CARS[0].x0 + 0.5, 1.39, CARS[0].xa - 0.5, 1.39, FY, FY + 1.05);
    this.latch = new Deck(this.gate, chain.build(), 'metal');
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

  /** Choose the braking point before making this frame's movement. */
  stationAt(dt: number) {
    this.stop = this.atSea ? this.flag.station(dt, this.c.line) : STOP_T;
    return this.stop;
  }

  get parked() {
    return !this.leaving && this.c.line.t === this.stop && (this.atSea === (this.stop === PIER_STOP));
  }

  /** What is underfoot, where that is the railway's business. */
  surfaceAt(x: number, z: number, y: number): Surface | null {
    const [tx, ty, tz] = this.within({ x, y, z });
    if (Math.abs(tz) < 1.5 && tx > CARS[0].x0 - 0.2 && tx < 0 && ty > FY - 0.4 && ty < FY + 2.6) return 'wood';
    if (this.atSea) {
      const [x0, z0] = this.S.local(x, z);
      if (Math.abs(x0 - PIER) < 2.4 && z0 < 2.4) return 'wood';
      if (z0 < 2.4 && z0 > -3.5) return 'concrete';
      return 'snow';
    }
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
      ['"Count the tunnels."', '"Second one brings you back here."'],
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
          this.master.greet();
          hello(200);
          say(MASTER[m++ % MASTER.length]);
        },
      },
      {
        id: 'timetable', label: 'Read the timetable', center: this.pos.timetable, radius: 0.7, reach: 4, ...walk,
        onClick: () => {
          a.noise({ dur: 0.014, gain: 0.05, f: 2000, q: 3.5 });
          say(['Sleeper for the Relay: when you are aboard', 'Via the coast']);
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
        id: 'conductor', label: 'Talk to the conductor', hidden: () => !this.aboard, center: this.pos.conductor, radius: 0.45, ...walk,
        onClick: () => {
          this.guard.greet();
          hello(260);
          say(!this.parked ? GUARD[g++ % GUARD.length] : ['"Mind the doors."', '"Away on the minute. Next stop, the Relay."']);
        },
      },
      // The glass keeps someone outside from reaching a seat or the bunk.
      { id: 'bunk', label: 'Sleep', center: this.pos.bunk, radius: 0.6, reach: 3.2, ...walk, hidden: () => !this.aboard || e.seated || !!this.nap || this.leaving, onClick: () => this.sleep() },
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
        hidden: () => !this.aboard || e.down || this.leaving,
        onClick: () => {
          const p = this.at.pt(...s.at);
          const [x, , z] = s.at;
          e.sit([p.x, p.y, p.z], this.yawOf(...s.look), s.pitch, {
            deck: this.deck, aisle: new Vector3(x, FY, clearOf(x, z) ?? z),
          });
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
    if (!this.parked) return;
    const a = this.c.engine.audio;
    this.leaving = true;
    this.clock = 0;
    this.boarded = 0;
    for (const at0 of [0, 0.45]) a.chime(12, { gain: 0.12, decay: 1.6, at: at0 });
    a.noise({ dur: 1.1, gain: 0.07, type: 'lowpass', f: [260, 180], attack: 0.1, at: 0.35 });
    a.noise({ dur: 0.07, gain: 0.14, type: 'lowpass', f: 300, at: 1.5 });
    // (and a long note on the whistle as it takes up)
    a.tone({ f: a.hz(7, 0), dur: 1.5, type: 'triangle', gain: 0.05, attack: 0.15, lp: 1100, at: 1.7, send: 0.8 });
    a.tone({ f: a.hz(10, 0), dur: 1.5, type: 'triangle', gain: 0.04, attack: 0.15, lp: 1100, at: 1.7, send: 0.8 });
  }

  /** Whoever it was shutting its doors for has stepped off again: it stays, and they open. */
  private stay() {
    this.leaving = false;
    this.boarded = 0;
  }

  /** The bunk. At the platform, going to bed is also leaving. */
  private sleep() {
    const e = this.c.engine;
    if (this.nap || this.leaving) return;
    if (e.down) e.rise();
    const p = this.at.pt(...SPOTS.bunk);
    e.rest([p.x, p.y, p.z], this.yawOf(...SPOTS.bunkFeet), undefined, false, {
      deck: this.deck, aisle: new Vector3(...SPOTS.bedside),
    });
    if (!e.resting) return;
    this.nap = { t: 0, out: false };
    e.audio.noise({ dur: 0.34, gain: 0.08, type: 'lowpass', f: [800, 260], attack: 0.06 });
    if (this.parked) this.depart();
  }

  private hideCoast() {
    this.flag.clear();
    this.stop = STOP_T;
    if (!this.set) return;
    this.set.group.visible = this.set.towerAt.visible = false;
    for (const id of [...this.set.towerIds, ...this.set.lamps.map(l => l.id)]) this.glows.setColor(id, 0, 0, 0);
  }

  /** The same piece of tunnel, in either frame. Account for the shift
   * along the track as well as the height of the two snow lines. */
  private through(offset: number) {
    const from = this.atSea ? this.S : this.F;
    const to = this.atSea ? this.F : this.S;
    const p = to.pt(offset, 0, 0);
    if (this.atSea) {
      this.mode = 'valley';
      this.hideCoast();
    } else {
      this.set ??= this.buildStage();
      this.mode = 'away';
      this.set.group.visible = this.set.towerAt.visible = true;
      this.snd.x = this.s;
    }
    this.c.root.visible = !this.atSea;
    this.before();
    this.c.engine.crossWith(this.deck, p.x - from.x, p.y - from.y, p.z - from.z);
  }

  /** Move the roof before asking what is under a pair of boots. */
  before() {
    const t = this.c.line.t;
    this.train.visible = inFrame(t, this.atSea);
    if (!this.train.visible) return;
    const line = this.atSea ? this.S : this.F;
    const d = lineAt(t, this.atSea);
    if (d) {
      const p = line.pt(d, 0, 0);
      this.place(new Frame(p.x, p.y, p.z, line.yaw));
    } else if (this.at !== line) this.place(line);
  }

  /** While somebody is walking or driving about. */
  tick(dt: number, pl: Player, v: Vehicle | null) {
    const c = this.c;
    const e = c.engine;
    const line = c.line;
    const who = v ?? pl;
    if (!v) {
      const frame = this.atSea ? this.S : this.F;
      const [x, z] = frame.local(pl.x, pl.z);
      const shift = crossing(x, pl.y - frame.y, z, this.atSea);
      if (shift !== null) this.through(shift);
    }
    if (!this.train.visible) {
      this.aboard = false;
      return;
    }
    const [lx, ly, lz] = this.within(who);
    const inTrain = !v && Math.abs(lz) < 1.5 && lx > CARS[0].x0 - 0.2 && lx < CARS[2].x1 + 0.2 && ly > FY - 0.5 && ly < FY + 2.7;
    const onRoof = !v && Math.abs(lz) < 1.56 && lx > CARS[0].x0 - 0.25 && lx < 0.15 && ly > 3.62 && ly < 6.4;
    this.aboard = inTrain || onRoof;
    // Nobody is left standing in a seat, at a table or in the bed. Those are solid, and whoever gets up
    // out of one was put where it is: they are stood in the gangway beside it instead, and the eye
    // comes across to them as it comes up.
    if (inTrain && !e.down) {
      const clear = clearOf(lx, lz);
      if (clear !== null) {
        const w = this.at.pt(lx, 0, clear);
        pl.x = w.x;
        pl.z = w.z;
      }
    }
    // Stepping aboard is what starts it. Once somebody has been well inside for a few seconds (clear of
    // the doorway they came in by, or of the gap in the tail's rail), the doors shut and it goes.
    if (this.parked && (onRoof || (inTrain && Math.abs(lz) < CLEAR))) {
      if ((this.boarded += dt) >= BOARD) this.depart();
    } else if (!this.aboard) this.boarded = 0;

    // A passing locomotive nudges a walker aside. Leave a person
    // on a step, in a coach or over the roof alone.
    if (line.t !== this.stop && !inTrain && ly < 3.5 && ly > -2.6 && Math.abs(lz) < 2.3 && lx < 1.5 && lx > CARS[0].x0) {
      const push = (lz < 0 ? -2.4 : 2.4) - lz;
      who.x -= N[0] * push;
      who.z -= N[1] * push;
      v?.slow(0.6);
      e.audio.noise({ dur: 0.2, gain: 0.14, type: 'lowpass', f: 300 });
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
    this.approach.update(e, away ? this.S : this.F, dt, away ? this.s + STOP_T : line.t,
      !this.stage.visible || !this.train.visible, STOP_T + (away ? PIER_NOSE : 0));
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

    if (!e.exploring) this.before();
    const p = this.at.pt(-45, 2, 0);
    const near = this.train.visible && Math.hypot(cam.x - p.x, cam.y - p.y, cam.z - p.z) < (this.inside?.[0]?.visible ? 170 : 150);
    if (near && !this.inside) this.furnish();
    for (const m of this.inside ?? []) m.visible = near;
    if (!away) this.detail.update(cam);
    this.master.update(dt, time, !away, !this.aboard);
    this.guard.update(dt, time, near, this.aboard && cam.y - this.at.y < 3.76);
    const hk = this.train.visible ? 1 : 0;
    for (const id of this.ids.head) g.setColor(id, 0.81 * hk, 0.77 * hk, 0.69 * hk);
    g.setColor(this.ids.tail, 0.9 * hk, 0.08 * hk, 0.05 * hk);

    /* ---- leaving ---- */
    // (it goes for whoever is aboard: if they have stepped off again while the doors were closing, it stays)
    if (this.leaving && !this.aboard) this.stay();
    if (this.leaving) {
      this.clock += dt;
      const t = this.clock;
      this.door = smooth(0.3, 1.5, t);
      this.gate.visible = this.door >= 0.37;
      if (t > 2.55) {
        this.leaving = false;
        this.c.line.t = this.stop + 0.02;
        this.door = 1;
      }
    } else if (!this.parked) {
      this.door = 1;
      this.gate.visible = true;
    } else {
      this.door = Math.max(0, this.door - dt * 1.2);
      this.gate.visible = this.door >= 0.37;
    }
    if (away) this.ride(dt, time);
    this.doors.forEach((d) => (d.position.x = (d.userData.x as number) + (1 - this.door) * (d.userData.slide as number)));

    /* ---- going to sleep ---- */
    const nap = this.nap;
    let want = 1;
    if (nap) {
      nap.t += dt;
      // (getting up before the dark has begun calls it off)
      if (!nap.out && !e.resting) this.nap = null;
      else {
        want = Math.min(want, 1 - 0.72 * smooth(2.4, 5, nap.t));
        if (!nap.out && nap.t > 5.4 && line.t !== this.stop) {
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

  /** The bell belongs to the crossing, the whistle to the locomotive.
   * From the pier the wheel noise dies out long before the surf does. */
  private ride(dt: number, time: number) {
    const st = this.set;
    if (!st) return;
    const c = this.c;
    const e = c.engine;
    const a = e.audio;
    const g = this.glows;
    const s = this.s;
    const [gx, gz] = this.S.local(e.camera.position.x, e.camera.position.z);
    const h = e.camera.position.y - this.S.y;
    const near = Math.hypot(gx - clamp(gx, s - 75, s), gz, h - 2);
    const pass = s > PIER - 325 && s < PIER + 78;
    this.flag.update(dt);
    const snd = this.snd;
    const was = snd.x;
    if (dt > 0) snd.x = s;
    const speed = dt > 0 ? clamp((s - was) / dt, 0, 29) : 0;
    const moving = smooth(1, 17, speed);
    const tunnel = (1 - smooth(MOUTH - 12, MOUTH + 9, gx)) + smooth(HEADLAND - 9, HEADLAND + 12, gx);
    // Short streaks of snow whipping past a lit window.
    st.streaks.visible = near < 34 && this.train.visible;
    if (dt > 0) st.streakMat.uniforms.uAlpha.value = 0.36 * moving * (1 - tunnel) * (1 - smooth(10, 34, near));
    st.streaks.position.x = s + 40 - ((s * 1.15) % 40);
    st.glitter.forEach((m, i) => {
      m.position.set(gx, 0, gz);
      m.visible = Math.floor(time * 5 + i * 0.5) % 2 === 0;
    });
    st.tower.update(dt, time);
    st.trees.update(e.camera.position);
    for (const l of st.lamps) {
      const b = l.blink === undefined ? 1 : pass && Math.floor(time * 2.2 + l.blink) % 2 ? 1 : 0;
      g.setColor(l.id, l.color[0] * b, l.color[1] * b, l.color[2] * b);
    }
    if (dt <= 0 || !a.running) return;
    if (near < 68 && this.train.visible) {
      const k = moving / (1 + (near / 14) ** 2);
      if ((snd.rumble -= dt) <= 0) {
        snd.rumble = 0.21;
        a.noise({ dur: 0.36, gain: (0.029 + 0.061 * tunnel) * k, type: 'lowpass', f: 210 + 260 * tunnel, attack: 0.09, send: 0.1 + 0.6 * tunnel });
        if (tunnel > 0.3) a.noise({ dur: 0.3, gain: 0.03 * tunnel * k, type: 'bandpass', f: 900, q: 0.6, attack: 0.1, send: 0.8 });
      }
      if ((snd.creak -= dt) <= 0) {
        snd.creak = 3 + c.rand() * 6;
        a.tone({ f: [170 + c.rand() * 60, 130], dur: 0.34, type: 'sawtooth', gain: 0.012 * k, lp: 520, attack: 0.08, pan: c.rand() * 1.4 - 0.7 });
      }
    }
    if (was < MOUTH + 60 && s >= MOUTH + 60 && s - was < 10) {
      const k = 1 / (1 + (near / 190) ** 2);
      for (const note of [7, 10]) a.tone({ f: a.hz(note, 0), dur: 1.2, type: 'triangle', gain: 0.035 * k, attack: 0.15, lp: 1000, send: 0.9 });
    }
    const far = PIER - gx;
    const dist = Math.hypot(far, gz, h - 2);
    if (pass && dist < 250 && (snd.bell -= dt) <= 0) {
      snd.bell = 0.4;
      const bend = 1 + (this.aboard ? speed : 0) * far / ((dist + 1) * 340);
      const loud = 0.098 / (1 + (dist / 34) ** 2);
      const p = this.S.pt(PIER, 2, 0);
      const eye = e.camera.position;
      const right = e.camera.matrixWorld.elements;
      const pan = clamp(((p.x - eye.x) * right[0] + (p.z - eye.z) * right[2]) / (dist + 2), -0.82, 0.82);
      a.tone({ f: [620, 520][snd.n++ % 2] * bend, dur: 0.2, type: 'triangle', gain: loud, attack: 0.004, send: 0.3, pan });
    }
    if ((snd.wash -= dt) <= 0) {
      snd.wash = 1.52 + c.rand() * 0.74;
      const tide = (1 - tunnel) * (this.aboard ? 0.12 : 1) / (1 + (Math.max(0, gz + h) / 32) ** 2);
      a.noise({ dur: 3.1, type: 'lowpass', f: [650, 147], gain: 0.066 * tide, attack: 0.79, send: 0.36 });
      a.noise({ dur: 1.9, f: [2700, 4670], q: 0.93, gain: 0.021 * tide, attack: 0.56, at: 0.68, pan: c.rand() - 0.5 });
    }
  }

  dispose() {
    this.master.dispose();
    this.guard.dispose();
    this.approach.stop();
  }

  /** Somebody stepped in, or back out. On the way out everything is as it was found. */
  explore(on: boolean) {
    if (on) return;
    this.approach.stop();
    const line = this.c.line;
    if (this.atSea || this.leaving || (line.t > STOP_T && line.t < END)) Object.assign(line, { t: STOP_T, dwell: 14, wait: 7 });
    this.mode = 'valley';
    this.leaving = false;
    this.nap = null;
    this.door = 0;
    this.light = 1;
    this.aboard = false;
    this.boarded = 0;
    this.gate.visible = false;
    this.hideCoast();
    this.place(this.F);
    this.detail.reset();
  }

  /* ---- what is made late ---- */

  /** The furniture is drawn once there is somebody near enough to see it. */
  private furnish() {
    const k = new Batch(this.trainMats);
    furnishTrain(k);
    k.lights.push(...this.shellLights);
    this.inside = k.finish(this.train);
    for (const m of this.inside) m.frustumCulled = false;
  }

  /** The stretch of line it runs on, far from the valley, and everything that goes by there. */
  private buildStage(): Stage {
    const c = this.c;
    const { engine, tex } = c;
    const shared = engine.shared;
    const S = this.S;
    if (!this.inside) this.furnish();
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
    const glow = (x: number, y: number, z: number, size: number, color: RGB, blink?: number) => {
      const p = S.pt(x, y, z);
      lamps.push({ id: this.glows.add(p.x, p.y, p.z, size, [0, 0, 0]), color, blink });
    };

    /* ---- what stands still: the water, the moon's path on it, the far ranges, the tower ---- */
    const sea = new Builder();
    const rings = [0, 60, 220, 700, 2000, 5200, 13000, 29000];
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < 20; j++) {
        const p = (rr: number, q: number): V => [Math.cos((q / 20) * TAU) * rr, WATER, Math.sin((q / 20) * TAU) * rr];
        const tone = (q: number): RGB => [0.02 + 0.045 * q, 0.035 + 0.07 * q, 0.07 + 0.11 * q];
        const [ca, cb] = [tone(Math.min(1, i / 5)), tone(Math.min(1, (i + 1) / 5))];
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

    const solid = new Solid();
    const trees = buildShore(c, S, this.mats, group, towerAt, solid, this.flag, glow);

    // Snow streaks past each window as it moves.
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

    group.visible = towerAt.visible = false;
    return { group, solid, water: SET_Y + WATER, trees, streaks, streakMat, tower, towerAt, towerIds, glitter, lamps };
  }
}
