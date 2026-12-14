// Through the side panels, a slow diesel firing in sixes. The door
// and the driver's bell are close enough to hear from the shelter.
import type { Engine } from '../../engine/engine';
import { Foley, play } from '../../engine/foley';
import { hearing, type Point } from '../../engine/hearing';
import { clamp, smooth } from '../../engine/math';

function idle(ctx: BaseAudioContext) {
  const drum = new Foley(2.02, 37);
  for (let i = 0; i < 60; i++) {
    const at = i / 30 + drum.r() * 0.0025;
    const load = [0.88, 0.68, 0.71, 0.57, 0.96, 0.58][i % 6];
    drum.ring(at, 71, 0.01, load, 0.049);
    drum.ring(at, 129, 0.007, load * 0.44, 0.222);
    drum.ring(at, 290, 0.005, 0.135);
    drum.noise(at, 187, 1.23, 0.03, 0.133);
    drum.noise(at + 0.003, 2185, 0.856, 0.014, load * 0.054);
    drum.noise(at + 0.01, 836, 0.781, 0.021, load * 0.108);
  }
  const engine = ctx.createBufferSource();
  engine.buffer = drum.print(ctx);
  engine.loop = true;
  engine.loopEnd = 2;
  const filter = ctx.createBiquadFilter();
  filter.frequency.value = 425;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const pan = ctx.createStereoPanner();
  engine.connect(filter).connect(gain).connect(pan);
  engine.start();
  return { engine, filter, gain, pan };
}

export class Diesel {
  private live?: ReturnType<typeof idle>;
  private pitch = 1;
  private beep = 0;
  private lastSpeed = 0;
  private gear = 1;

  constructor(private e: Engine, private at: Point) {}

  ring() {
    play(this.e.audio, 'pull', 1.09, (b) => {
      b.noise(0, 853, 1.6, 0.056, 0.33);
      b.ring(0.009, 370, 0.032, 0.6, 0.21);
      b.ring(0.043, 1085, 0.209, 0.72, 0, 0.002);
      b.ring(0.045, 1092, 0.11, 0.26);
      b.ring(0.043, 2364, 0.099, 0.157);
      b.ring(0.057, 541, 0.153, 0.174);
      b.ring(0.147, 321, 0.044, 0.424);
    }, 0.139, 0.09, 0.127);
  }

  air(open: boolean) {
    const h = hearing(this.e.camera, this.at, 7);
    play(this.e.audio, open ? 'air-in' : 'air-out', 1.24, (b) => {
      // A valve, the rush of air, a roller riding the track and the
      // two halves coming together just a little out of time.
      b.ring(0, 188, 0.047, 0.606, 0.317);
      b.noise(0.003, 1797, 1.62, 0.083, 0.209);
      b.noise(0.018, 3243, 0.73, open ? 0.686 : 0.465, 0.234, 0.216);
      b.noise(0.029, 1072, 0.52, 0.809, 0.183, 0.444);
      b.ring(0.174, 685, 0.187, 0.082, open ? 0.17 : -0.143, 0.169);
      b.grit(0.133, 0.46, 30, 546, 0.163);
      for (const t of [0.768, 0.821]) {
        b.noise(t, 416, 1.05, 0.146, 0.533);
        b.ring(t, 131, 0.043, 0.691, 0.112);
        b.ring(t + 0.014, 301, 0.073, 0.227);
        b.grit(t, 0.114, 8, 1780, 0.353);
      }
    }, h.gain * 0.181, h.pan, 0.183);
  }

  update(dt: number, speed: number, backing: boolean, inside: boolean) {
    const g = this.e.audio.graph();
    const h = hearing(this.e.camera, this.at, 17);
    if (!g || h.gain < 0.01) return this.dispose();
    if (!this.live) {
      this.live = idle(g.ctx);
      this.live.pan.connect(g.out);
    }
    const { engine, filter, gain, pan } = this.live;
    const accel = clamp((speed - this.lastSpeed) / Math.max(0.008, 1.85 * dt));
    this.lastSpeed = speed;
    // Hysteresis matters on the spiral ramp. Otherwise it changes
    // gear on every little difference in radius between the piers.
    const up = [0, 4.7, 8.7, 14.6, 25];
    if (speed > up[this.gear]) this.gear++;
    if (speed < up[this.gear - 1] * 0.68) this.gear--;
    const road = [0, 0.392, 0.216, 0.141, 0.104][this.gear];
    const rev = Math.max(1, 0.797 + road * speed + 0.33 * accel);
    this.pitch += (rev - this.pitch) * (1 - Math.exp(-dt * 8));
    const now = g.ctx.currentTime;
    const load = smooth(0, 11, speed) + accel * 0.336;
    engine.playbackRate.setTargetAtTime(this.pitch, now, 0.079);
    filter.frequency.setTargetAtTime((inside ? 386 : 1433) + 735 * load, now, 0.131);
    gain.gain.setTargetAtTime(h.gain * (inside ? 0.102 : 0.134) * (0.92 + load * 0.32), now, 0.122);
    pan.pan.setTargetAtTime(inside ? 0.054 : h.pan, now, 0.052);
    if (!backing) this.beep = 0;
    else if ((this.beep -= dt) <= 0) {
      this.beep = 1.16;
      play(this.e.audio, 'reverse-warning', 0.436, (b) => {
        b.ring(0, 947, 0.185, 0.283, 0, 0.019);
        b.ring(0, 1894, 0.127, 0.052, 0, 0.021);
        b.noise(0, 968, 12, 0.32, 0.032, 0.41);
      }, h.gain * (inside ? 0.024 : 0.047), h.pan, 0.297, 1, 0, 1);
    }
  }

  dispose() {
    const m = this.live;
    if (!m) return;
    const t = m.gain.context.currentTime;
    m.gain.gain.setTargetAtTime(0, t, 0.073);
    m.engine.stop(t + 0.42);
    m.engine.onended = () => m.pan.disconnect();
    this.live = undefined;
  }
}
