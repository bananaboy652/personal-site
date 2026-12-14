// A very short station on the uphill side of the sea wall. One
// counterweighted arm for the driver to see, one bench in the lee.
import { Group, Vector3 } from 'three';
import type { Engine, Interactable } from '../../engine/engine';
import { type RGB, smooth } from '../../engine/math';
import { Batch, type Frame, type Mats, write } from './make';
import { APPROACH, PIER, RequestStop } from './railway';
import { SNOW, STONE_A, STONE_B } from './town';

const TOP = 1.1;
const SHAFT = PIER + 13.96;
export const SEAT = PIER + 17.32;
const WOOD: RGB = [0.61, 0.543, 0.474];
const WHITE: RGB = [1.11, 1.06, 0.98];
const STEEL: RGB = [0.38, 0.42, 0.45];
const RED: RGB = [1.3, 0.27, 0.098];

export class FlagStop {
  readonly call = new RequestStop();
  private blade = new Group();
  private handle = new Group();
  private lens = new Group();
  private raised = 0;
  private sit = 0;

  constructor(private e: Engine, f: Frame, things: Interactable[], open: () => boolean) {
    const pin = f.pt(SHAFT, TOP + 1.21, 3.61);
    const bench = f.pt(SEAT, TOP + 0.468, 4.16);
    things.push({
      id: 'request', label: 'Signal the train', center: new Vector3(pin.x, pin.y, pin.z),
      reach: 3.4, radius: 0.56, marker: false, walkOnly: true,
      hidden: () => !open() || this.call.raised || this.call.accepted || e.down,
      onClick: () => {
        this.call.signal();
        const a = e.audio;
        a.noise({ dur: 0.221, f: [850, 2300], q: 2.1, gain: 0.065 });
        for (let n = 1; n <= 5; n++) {
          a.tone({ type: 'triangle', f: [395 + 42 * n, 140], at: 0.062 * n, dur: 0.047, gain: 0.056 });
          a.noise({ dur: 0.04, gain: 0.068, f: 2700, at: 0.063 * n });
        }
        a.tone({ type: 'sine', f: [146, 75], at: 0.398, dur: 0.088, gain: 0.11 });
        a.chime(16, { gain: 0.059, decay: 2.3, at: 0.47 });
      },
    }, {
      id: 'pier-bench', label: 'Sit', center: new Vector3(bench.x, bench.y + 0.13, bench.z),
      reach: 3, radius: 0.76, marker: false, walkOnly: true, hidden: () => !open() || e.down,
      onClick: () => {
        e.sit([bench.x, bench.y, bench.z], -31, -3.9);
        if (e.seated && this.call.raised) this.sit = 0.01;
      },
    });
  }

  /** If someone waits on the bench, let time go by. Standing up
   * before the view dims leaves the request in and the clock alone. */
  station(dt: number, tr: { t: number }) {
    const e = this.e;
    const was = this.sit;
    if (was) {
      if (!e.seated || !this.call.raised || (this.call.accepted && tr.t >= APPROACH)) {
        if (was >= 3.2) void e.fadeTo(0, 0.32);
        this.sit = 0;
      } else {
        this.sit += dt;
        if (was < 3.2 && this.sit >= 3.2) void e.fadeTo(1, 0.52);
        if (this.sit >= 3.87) {
          this.call.wait(tr);
          void e.fadeTo(0, 0.83);
          this.sit = 0;
        }
      }
    }
    return this.call.station(tr.t);
  }

  clear() {
    this.sit = this.raised = 0;
    this.call.clear();
    this.update(0);
  }

  update(dt: number) {
    this.raised = Math.max(0, Math.min(1, this.raised + dt * (this.call.raised ? 2.4 : -1.9)));
    const k = smooth(0, 1, this.raised);
    this.handle.position.y = TOP - 0.39 * k;
    this.blade.rotation.x = (1 - k) * 1.34;
    this.lens.visible = k > 0.83;
  }

  build(k: Batch, group: Group, mats: Mats) {
    const panel = k.on('panel'), wood = k.on('wood'), snow = k.on('snow');
    // Two car doors and the tail come to rest above the platform.
    // The ramp lands squarely on the boards of the crossing.
    const a = PIER + 7.17, b = PIER + 69.42, w = 1.607, z = 4.8;
    for (const m of [k.col, k.on('conc')]) {
      m.reset().translate((a + b) / 2, -0.66, (w + z) / 2).box(b - a, TOP + 0.66, z - w, STONE_A, STONE_B, 0.48);
      for (const [left, h0, right, h1] of [[a - 5.62, -0.06, a, TOP], [b, TOP, b + 5.62, -0.06]]) {
        m.reset().quad([left, h0, z], [right, h1, z], [right, h1, w], [left, h0, w], [0, 0, 3, 2], STONE_B);
        m.reset().quad([left, h0, w], [right, h1, w], [right, -0.67, w], [left, -0.67, w], [0, 0, 3, 1], STONE_A);
        m.reset().quad([right, h1, z], [left, h0, z], [left, -0.67, z], [right, -0.67, z], [0, 0, 3, 1], STONE_A);
      }
    }
    for (let x = a; x < b - 0.56; x += 0.62) {
      panel.reset().translate(x + 0.311, TOP, w + 0.116).box(0.608, 0.027, 0.226, [0.97, 0.87, 0.61]);
    }
    // Waste edge and the back rail. The narrow deck stays swept.
    snow.reset().translate((a + b) / 2, TOP - 0.034, z - 0.24).box(b - a, 0.143, 0.48, SNOW);
    for (const [start, end] of [[a, SHAFT - 0.78], [SEAT + 2.29, b]]) {
      const bars = Math.ceil((end - start) / 3);
      for (let i = 0; i <= bars; i++) {
        const x = start + (i / bars) * (end - start);
        panel.reset().translate(x, TOP, z - 0.12).box(0.082, 1.02, 0.082, STEEL);
      }
      for (const y of [0.47, 0.96]) panel.reset().translate((start + end) / 2, TOP + y, z - 0.12).box(end - start, 0.055, 0.07, STEEL);
      k.fence.reset().translate((start + end) / 2, TOP, z - 0.12).box(end - start, 1, 0.07);
    }

    // Windbreak and a single bench, open toward the sea.
    const hut = (m: typeof wood) => m.reset().translate(SEAT, TOP, 4.55);
    for (const m of [wood, k.fence]) {
      hut(m).box(4.19, 2.59, 0.12, WOOD, WOOD, 0.77);
      for (const side of [-1, 1]) hut(m).translate(2.029 * side, 0, -0.64).box(0.13, 2.59, 1.24, WOOD);
      hut(m).translate(0, 0.368, -0.383).box(3.63, 0.094, 0.55, WOOD);
    }
    for (const x of [-1.46, 0, 1.46]) hut(panel).translate(x, 0, -0.4).box(0.092, 0.372, 0.52, STEEL);
    for (const h of [0.674, 0.898]) hut(wood).translate(0, h, -0.149).box(3.64, 0.15, 0.074, WOOD);
    for (const m of [panel, k.col]) hut(m).translate(0, 2.49, -0.65).rotateX(0.063).box(4.57, 0.122, 2.01, STEEL);
    hut(snow).translate(0, 2.608, -0.65).rotateX(0.063).box(4.65, 0.194, 2.08, SNOW);
    hut(panel).translate(0, 1.42, -0.098).box(2.63, 0.49, 0.08, [0.15, 0.27, 0.35]);
    write(hut(k.on('text')).translate(0, 1.53, -0.143).rotateY(Math.PI), 'LANDING', 0.224, WHITE);
    hut(panel).translate(0, 2.34, -0.65).box(0.96, 0.114, 0.28, STEEL);
    hut(k.on('glow')).translate(0, 2.29, -0.65).box(0.81, 0.06, 0.143, [1.32, 1.64, 1.73]);
    k.light({ x: SEAT, y: TOP + 2.19, z: 3.8 }, [1.05, 1.37, 1.46], 5.49);

    // A request arm rotates about an axle parallel to the rails.
    for (const m of [panel, k.fence]) m.reset().translate(SHAFT, TOP, 3.94).box(0.19, 4.32, 0.2, STEEL);
    const flag = (m: typeof panel) => m.reset().translate(SHAFT, TOP, 3.94);
    for (let i = 0; i < 9; i++) flag(panel).translate(0, i * 0.425, 0).box(0.196, 0.21, 0.212, WHITE);
    flag(panel).translate(0, 0.777, -0.147).box(0.39, 0.9, 0.26, STEEL);
    flag(panel).translate(0.221, 1.72, -0.124).box(0.9, 0.24, 0.085, [0.69, 0.68, 0.66]);
    write(flag(k.on('text')).translate(0.377, 1.79, -0.18).rotateY(Math.PI), 'STOP', 0.106, [0.18, 0.164, 0.201]);
    flag(panel).translate(0, 2.78, -0.19).box(0.42, 0.21, 0.39, STEEL);
    flag(k.on('glow')).translate(0, 2.7, -0.19).box(0.167, 0.137, 0.21, [1.61, 1.14, 0.61]);
    k.light({ x: SHAFT, y: TOP + 2.47, z: 3.54 }, [0.96, 0.73, 0.46], 3.9);
    this.blade.position.set(SHAFT - 0.119, TOP + 3.86, 3.94);
    this.handle.position.set(SHAFT, TOP, 3.94);
    this.lens.position.set(SHAFT - 0.209, TOP + 3.91, 3.94);
    group.add(this.blade, this.handle, this.lens);
    const swing = new Batch(mats);
    swing.on('panel').translate(0, -0.157, 0.684).box(0.09, 0.324, 2.14, RED);
    swing.on('panel').reset().translate(0, -0.157, 1.38).box(0.1, 0.324, 0.21, WHITE);
    swing.on('panel').reset().translate(0, -0.189, -0.333).box(0.133, 0.36, 0.313, STEEL);
    swing.finish(this.blade);
    const pull = new Batch(mats);
    pull.on('panel').translate(0, 1.26, -0.342).box(0.496, 0.108, 0.142, [1.96, 1.14, 0.22]);
    pull.on('panel').reset().translate(-0.149, 1.36, -0.288).box(0.047, 2.35, 0.052, STEEL);
    flag(panel).translate(-0.155, 3.287, -0.135).box(0.087, 0.637, 0.36, STEEL);
    pull.finish(this.handle);
    const on = new Batch(mats);
    on.on('glow').translate(0, -0.121, 0).box(0.15, 0.226, 0.23, [2.62, 1.32, 0.42]);
    on.finish(this.lens);
    this.clear();
  }
}
