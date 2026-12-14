import { type Parts, assemble } from '../../engine/approach';
import { Group, Mesh, Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { Particles } from '../../engine/fx';
import { type RGB, TAU, clamp, rng, smooth } from '../../engine/math';
import type { Player } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { buildExchange, impeller } from './exchangeHall';
import { MID, X, Y, Z, inAisle, room, shafts, throughAisle, turn } from './exchangePlan';

// In the other aisle a coat keeps pace for a little while. It walks
// the line you walked, including the pauses, two seconds behind.
// Store the *unfolded* distance so the glass survives the turn.
interface Step {
  at: number;
  u: number;
  h: number;
  s: number;
  face: number;
  pace: number;
  foot: boolean;
}

class Echo {
  private record: Step[] = [];
  private t = 0;
  private stride = 0;
  private coat = new Group();
  private feet: Mesh[] = [];
  private fabric;
  private lamp;

  constructor(private e: Engine, site: Group, tex: Textures) {
    const b = new Builder();
    const soot: RGB = [0.026, 0.035, 0.049];
    b.translate(0, 0.39, 0).scale(1, 1, 0.69).prism(0.3, 0.226, 1.52, 8, { color: soot, capTop: true });
    b.reset().translate(0, 1.89, 0).prism(0.136, 0.18, 0.36, 7, { color: soot, capTop: true });
    b.reset().translate(0, 2.19, 0.044).box(0.39, 0.086, 0.44, soot);
    for (const s of [-1, 1]) b.reset().translate(s * 0.25, 0.82, 0).rotateZ(0.07 * s).prism(0.071, 0.091, 1.088, 6, { color: soot });
    const lit = () => psxMaterial(e.shared, { map: tex.white, vertexColors: true, lit: false, blend: 'alpha' });
    this.fabric = lit();
    this.lamp = lit();
    this.coat.add(new Mesh(b.build(), this.fabric));
    const lens = new Builder().translate(0, 1.99, 0.161).box(0.112, 0.058, 0.063, [1.01, 0.084, 0.039]);
    this.coat.add(new Mesh(lens.build(), this.lamp));
    const shin = new Builder().translate(0, -0.65, 0);
    shin.box(0.116, 0.65, 0.128, soot);
    shin.translate(0, 0, 0.044).box(0.135, 0.11, 0.253, soot);
    for (const s of [-1, 1]) {
      const foot = new Mesh(shin.build(), this.fabric);
      foot.position.set(s * 0.091, 0.65, 0);
      this.coat.add(foot);
      this.feet.push(foot);
    }
    site.add(this.coat);
    this.coat.visible = false;
  }

  update(dt: number) {
    const p = this.e.player;
    if (!inAisle(p.x, p.y, p.z)) {
      if (this.record.length) this.reset();
      return;
    }
    if (dt <= 0) return;
    this.t += dt;
    const side = Math.sign(p.x - X);
    const speed = Math.min(9, Math.hypot(p.vx, p.vz));
    this.stride += speed * 1.8 * dt;
    const last = this.record[this.record.length - 1];
    if (!last || this.t - last.at > 1 / 48 || p.footfall) {
      this.record.push({ at: this.t, u: Math.abs(p.x - X), h: p.y - Y, s: (p.z - Z - MID) * side,
        face: Math.atan2(-p.vx * side, -p.vz * side), pace: Math.sin(this.stride) * Math.min(0.38, speed * 0.087), foot: p.footfall });
    }
    const when = this.t - 1.83;
    while (this.record.length > 1 && this.record[1].at < when) this.record.shift();
    const at = this.record[0];
    const fade = smooth(0, 1.6, when) * smooth(3.9, 8.82, Math.abs(p.x - X) + at.u) * smooth(27, 21, Math.abs(at.s));
    this.coat.visible = fade > 0.003;
    if (!this.coat.visible) return;
    this.fabric.uniforms.uAlpha.value = fade * 0.96;
    this.lamp.uniforms.uAlpha.value = fade * 0.68;
    this.coat.position.set(-side * at.u, at.h, MID - at.s * side);
    this.coat.rotation.y = Math.abs(at.pace) < 0.045 ? side * Math.PI / 2 : at.face + (side < 0 ? Math.PI : 0);
    this.feet[0].rotation.x = at.pace;
    this.feet[1].rotation.x = -at.pace;
    if (at.foot) {
      at.foot = false;
      this.e.audio.noise({ dur: 0.19, f: [550, 170], q: 1.5, gain: 0.077 * fade, pan: -side * 0.54, send: 0.66 });
    }
  }

  reset() {
    this.record.length = 0;
    this.t = this.stride = 0;
    this.coat.visible = false;
  }
}

export class Exchange {
  private root!: Group;
  private dust!: Particles;
  private echo!: Echo;
  private blades: Mesh[] = [];
  private switches: Mesh[] = [];
  private emit = [0, 0];
  private power = [1, 1];
  private target = [1, 1];
  private sound = 0;
  private random = rng(7194);
  private contact = -1;

  constructor(private e: Engine, tex: Textures, solid: Solid, root: Group, things: Interactable[], parts?: Parts) {
    assemble(parts, this.prepare(tex, solid, root, things));
  }

  private *prepare(tex: Textures, solid: Solid, root: Group, things: Interactable[]) {
    const e = this.e;
    const site = this.root = yield* buildExchange(e, tex, solid, root);
    this.echo = new Echo(e, site, tex);
    this.dust = new Particles(e.shared, 320, 'alpha', 7);
    this.dust.points.visible = false;
    root.add(this.dust.points);
    const steel = psxMaterial(e.shared, { map: tex.metal, vertexColors: true, twoSided: true, emissive: [0.09, 0.108, 0.11] });
    const button = psxMaterial(e.shared, { map: tex.white, vertexColors: true, lit: false });
    const hub = impeller();
    shafts.forEach((s, i) => {
      const x = s.x - X, z = s.z - Z;
      const rotor = new Mesh(hub, steel);
      rotor.position.set(x, 0.095, z);
      site.add(rotor);
      this.blades.push(rotor);
      // The bearing sits a few inches proud of the floor. The grille
      // is a single tread to the player, right across its openings.
      const [x0, x1, z0, z1, y] = [s.x - 4.45, s.x + 4.45, s.z - 4.45, s.z + 4.45, Y + 0.375];
      solid.triangle(x0, y, z0, x1, y, z0, x1, y, z1);
      solid.triangle(x0, y, z0, x0, y, z1, x1, y, z1);

      const post = new Builder();
      post.box(0.78, 1.71, 0.34, [0.29, 0.41, 0.44]);
      post.translate(0, 0.73, -0.22).box(0.61, 0.83, 0.15, [0.13, 0.16, 0.17]);
      const housing = new Mesh(post.build(), steel);
      const u = x + (i ? -5.1 : 5.1);
      housing.position.set(u, 0, z - 5.62);
      site.add(housing);
      const lever = new Builder();
      for (const w of [-0.17, 0.17]) lever.reset().translate(w, 0, 0).box(0.043, 0.37, 0.067, [0.29, 0.32, 0.33]);
      lever.reset().translate(0, 0.34, 0).box(0.52, 0.084, 0.11, [0.85, 0.29, 0.11]);
      const handle = new Mesh(lever.build(), button);
      handle.position.set(u, 1.09, z - 5.96);
      site.add(handle);
      this.switches.push(handle);
      things.push({
        id: 'exhaust-' + i, label: () => this.target[i] === 1 ? 'Open the damper' : 'Return to idle',
        center: new Vector3(...room(u, 1.27, z - 6.12)), radius: 0.46, reach: 3.4, marker: false, walkOnly: true,
        onClick: () => {
          this.target[i] = this.target[i] === 1 ? 1.67 : 1;
          e.audio.noise({ dur: 0.19, f: [1700, 190], gain: 0.19, send: 0.52 });
          e.audio.tone({ dur: 0.52, f: [79, 43], gain: 0.042, at: 0.08, send: 0.41 });
        },
      });
    });
  }

  air(x: number, y: number, z: number) {
    if (z < Z - 43 || z > Z + 59 || Math.abs(x - X) > 73) return 0;
    let v = 0;
    for (let i = 0; i < shafts.length; i++) {
      const s = shafts[i];
      if (y - Y < s.lip && Math.max(Math.abs(x - s.x), Math.abs(z - s.z)) > 4.78) continue;
      v = Math.max(v, s.at(x, y, z) * this.power[i]);
    }
    return v;
  }

  surface(x: number, y: number, z: number) {
    if (y < Y - 0.26) return undefined;
    if (inAisle(x, y, z)) return 'concrete';
    if (Math.abs(x - X) < 27 && Math.abs(z - Z) < 22) {
      return (y > Y + 0.15 && y < Y + 6) ? 'metal' : 'concrete';
    }
    return Math.abs(x - X - 35) < 3.4 && Math.abs(z - Z + 17.5) < 25.5 ? 'concrete' : undefined;
  }

  walk(p: Player) {
    if (throughAisle(p.x, p.y, p.z)) {
      [p.x, p.z] = turn(p.x, p.z);
      p.vx *= -1;
      p.vz *= -1;
      p.yaw += 180;
      this.e.turnLine(turn);
    }
  }

  update(dt: number, time: number) {
    const e = this.e, eye = e.camera.position;
    const dist = Math.hypot(eye.x - X, eye.z - Z);
    this.root.visible = e.exploring && (dist < 359 || (eye.y > Y + 45 && dist < 1420));
    if (!this.root.visible || dist > 132) {
      this.echo.reset();
      this.dust.points.visible = false;
      return;
    }
    const random = this.random;
    this.echo.update(dt);
    this.sound -= dt;
    let hiss = 0;
    this.dust.points.visible = true;
    shafts.forEach((s, i) => {
      const power = this.power[i] += (this.target[i] - this.power[i]) * (1 - Math.exp(-dt * 1.7));
      const handle = this.switches[i];
      handle.rotation.x += ((this.target[i] === 1 ? -2.57 : -0.56) - handle.rotation.x) * (1 - Math.exp(-dt * 9));
      this.blades[i].rotation.y += (i ? 1 : -1) * dt * 2.68 * power;
      const near = smooth(31, 2.6, Math.hypot(s.x - eye.x, s.z - eye.z));
      hiss = Math.max(hiss, near * power * smooth(68, 0, eye.y - Y));
      this.emit[i] += dt * 31 * power;
      while (this.emit[i] >= 1) {
        this.emit[i]--;
        const a = random() * TAU, radius = 0.67 + random() * 2.7;
        this.dust.spawn({ x: s.x + radius * Math.cos(a), y: s.y + 0.42, z: s.z + radius * Math.sin(a),
          vx: -0.43 * Math.sin(a), vy: (7 + random() * 5) * power, vz: 0.43 * Math.cos(a),
          size: 0.079 + 0.11 * random(), life: 4.5 / power, grow: 1.15, color: [0.72, 0.81, 0.75],
          alpha: 0.7, wander: 0.45 });
      }
    });
    if (this.sound <= 0 && hiss > 0.001) {
      this.sound = 0.36;
      e.audio.noise({ dur: 1.26, attack: 0.5, f: 186, type: 'lowpass', gain: 0.21 * hiss, send: 0.15 });
      e.audio.tone({ dur: 1.2, attack: 0.48, f: 58 + 5.6 * hiss, gain: 0.012 * hiss });
    }
    // A selector advances as someone passes each pair of racks.
    const z = e.player.z - Z, x = e.player.x - X;
    const id = z > -20 && z < -4 && Math.abs(x) < 25 && e.player.y - Y < 6 ? Math.floor((x + 25) / 3.3) + 17 * Math.floor((z + 20) / 2) : -1;
    if (id >= 0 && id !== this.contact) {
      const pan = clamp(x * 0.06, -0.78, 0.78);
      for (let k = 0; k < 3; k++) e.audio.noise({ dur: 0.059, f: [2250 - k * 274, 409], gain: 0.051, pan, at: k * 0.073, send: 0.42 });
    }
    this.contact = id;
    this.dust.update(dt, time);
  }

  reset() {
    this.target.fill(1);
    this.power.fill(1);
    this.echo.reset();
  }
}
