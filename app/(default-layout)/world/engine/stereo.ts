// The receiver lives on the audio clock, independent of drawing and
// the world's time of day. After a bail-out, even a long one, tuning
// back in catches the song where it would have got to in the meantime.
import { Sampler, reference } from './sampler';
import { type Channel, type Hit, house, night, tempo } from './tracks';

interface Broadcast {
  signal: GainNode;
  harmony: GainNode;
  room: GainNode;
  channel: 1 | 2;
  step: number;
}

// Two receivers in the same visit hear the same broadcast. They
// can have different filters, levels and positions in the room.
const broadcasts = new WeakMap<BaseAudioContext, { kit: Sampler; start: number[] }>();

export class Stereo {
  private kit: Sampler;
  private start: number[];
  private live: Broadcast | null = null;

  constructor(private ctx: BaseAudioContext, private master: AudioNode) {
    const programmes = broadcasts.get(ctx) ?? { kit: new Sampler(ctx), start: [0, -1, -1] };
    broadcasts.set(ctx, programmes);
    this.kit = programmes.kit;
    this.start = programmes.start;
  }

  /** No receiver noise or looping delay left running out on the hill. */
  play(channel: Channel) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if ((this.live?.channel ?? 0) === channel) return;
    if (this.live) {
      const { signal, harmony, room } = this.live;
      signal.gain.cancelScheduledValues(t);
      signal.gain.setTargetAtTime(0, t, 0.016);
      // A silent, short source gives us an audio-clock callback even
      // while rendering into a buffer, and while the tab is hidden.
      const end = ctx.createBufferSource();
      end.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      end.onended = () => {
        signal.disconnect();
        harmony.disconnect();
        room.disconnect();
      };
      end.start(t + 0.14);
      this.live = null;
    }
    if (!channel) return;
    const dt = 15 / tempo[channel];
    const signal = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(780, t);
    filter.frequency.exponentialRampToValueAtTime(10100, t + 0.32);
    filter.Q.value = 0.31;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 34;
    high.Q.value = 0.6;
    signal.gain.value = 0;
    signal.gain.linearRampToValueAtTime(channel === 1 ? 0.337 : 0.319, t + 0.16);
    signal.connect(high).connect(filter).connect(this.master);
    const harmony = ctx.createGain();
    harmony.connect(signal);
    // A pair of quiet taps, first from one speaker then the other.
    const room = ctx.createGain();
    room.connect(harmony);
    for (const [steps, pan, vol] of [[3, -0.63, 0.29], [6, 0.56, 0.13]]) {
      const line = ctx.createDelay(1);
      line.delayTime.value = steps * dt;
      const stage = ctx.createStereoPanner(), level = ctx.createGain();
      stage.pan.value = pan;
      level.gain.value = vol;
      room.connect(line).connect(stage).connect(level).connect(harmony);
    }
    this.kit.play(this.master, t, 'tune', 0.092, -0.21);
    if (this.start[channel] < 0) this.start[channel] = t + 0.136;
    const step = Math.max(0, Math.ceil((t + 0.086 - this.start[channel]) / dt));
    this.live = { signal, harmony, room, channel, step };
  }

  write() {
    if (!this.live) return;
    const now = this.ctx.currentTime;
    const { signal, harmony, room, channel } = this.live;
    const dt = 15 / tempo[channel];
    const zero = this.start[channel];
    // A slow frame can miss a beat. Never catch up with a burst of
    // everything that should have sounded while the page was away.
    this.live.step = Math.max(this.live.step, Math.ceil((now - zero) / dt));
    while (zero + this.live.step * dt < now + 0.84) {
      const step = this.live.step++;
      const t = zero + (step + (step % 2 ? (channel === 1 ? 0.097 : 0.035) : 0)) * dt;
      const hit: Hit = (name, level, pan = 0, key = 1, span = 40, slide = 0, late = 0) => {
        if (name === 'kick') {
          const f = harmony.gain;
          f.setValueAtTime(1, t);
          f.linearRampToValueAtTime(0.38, t + 0.005);
          f.linearRampToValueAtTime(1, t + dt * 1.88);
        }
        const note = reference[name];
        const speed = note ? 2 ** ((key - note) / 12) : key;
        const bus = !note ? signal : name === 'sub' || name === 'bass' ? harmony : room;
        this.kit.play(bus, t + late, name, level, pan, speed, span * dt, slide);
      };
      (channel === 1 ? house : night)(step, hit);
    }
  }
}
