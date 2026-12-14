// Look into the gate at speed and see the next hill from the air.
// One wide view, drawn from the actual far bank as soon as it's built.
// Project the rays through the opening, so it behaves like a window
// even while crossing the line diagonally.
import { DoubleSide, Mesh, type Object3D, PerspectiveCamera, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { Approach } from './approach';
import { Survey } from './cable';
import type { Engine } from './engine';
import type { GateOptions } from './kit';
import { rad, smooth } from './math';
import type { Player } from './player';
import { Link, carryThrough } from './through';

export const soaring = (p: Player) =>
  !p.flying && (p.flight.mode !== null || (!p.swimming && Math.hypot(p.vx, p.vz) > 17));

const lens = 122;
const far = 0.5 / Math.tan(rad(lens / 2));
const pane = (width: number, height: number) => new Mesh(
  new PlaneGeometry(width, height),
  new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: {
      uView: { value: null }, uEye: { value: new Vector3() }, uTime: { value: 0 },
      uOpen: { value: 0 }, uFocus: { value: far },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uEye;
      varying vec3 vLocal;
      varying vec2 vUV;
      void main() {
        vLocal = position;
        vUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // Shift the whole plane together. If one corner lies behind
        // the eye, clamping each corner would fold the glass in two.
        gl_Position.z *= smoothstep(0.5, 1.8, abs(uEye.z));
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uView;
      uniform vec3 uEye;
      uniform float uOpen, uTime, uFocus;
      varying vec3 vLocal;
      varying vec2 vUV;
      void main() {
        vec3 ray = vLocal - uEye;
        vec2 uv = vec2(-ray.x * sign(ray.z), ray.y) * uFocus / max(0.001, abs(ray.z));
        float edge = min(0.5 - max(abs(uv.x), abs(uv.y)), min(min(vUV.x, 1.0 - vUV.x), min(vUV.y, 1.0 - vUV.y)));
        float film = smoothstep(0.0, 0.104, edge);
        float stream = sin(vLocal.y * 6.8 + uTime * 2.4 + sin(vLocal.x * 2.1));
        uv.x += stream * 0.0026 * (1.0 - film);
        vec3 beyond = texture2D(uView, uv + 0.5).rgb;
        beyond += vec3(0.058, 0.23, 0.28) * (1.0 - film) * (0.8 + 0.2 * stream);
        gl_FragColor = vec4(beyond, uOpen * smoothstep(0.0, 0.02, edge));
      }`,
  }),
);

export class Skyline extends Link {
  readonly exit: Survey;
  private window: ReturnType<typeof pane>;
  private aperture = 0;
  private reverse = false;

  constructor(parent: Object3D, o: GateOptions, to: string, [x, y, z, heading]: [number, number, number, number]) {
    const { width, height, yaw } = o;
    const line = new Survey(o.x, o.y + 0.5 * height, o.z, Math.sin(yaw), Math.cos(yaw));
    super('sky', to, line, 1, width / 2 - 0.085, -height / 2 - 0.21, height / 2 - 0.72);
    this.exit = new Survey(x, y, z, Math.sin(rad(heading)), -Math.cos(rad(heading)));
    const mesh = this.window = pane(width, height);
    mesh.position.set(line.x, line.y, line.z);
    mesh.rotation.y = yaw;
    mesh.visible = mesh.frustumCulled = false;
    // Paint over the far tower and its halo, but keep the wind and
    // snow whipping across the front of the opening all the way in.
    mesh.renderOrder = 23;
    mesh.userData.noHook = true;
    parent.add(mesh);
  }

  override approach(p: Player, vx = p.vx, vz = p.vz) {
    // A walker coming up the steps may launch on the threshold.
    if (!soaring(p) && Math.hypot(p.x - this.line.x, p.y - this.line.y, p.z - this.line.z) > 29) return Infinity;
    this.out = this.line.along(p.x, p.z) < 0 ? 1 : -1;
    return super.approach(p, vx, vz);
  }

  override crossed(x: number, y: number, z: number, p: Player) {
    if (!soaring(p)) return false;
    this.out = this.line.along(x, z) < 0 ? 1 : -1;
    if (!super.crossed(x, y, z, p)) return false;
    this.reverse = this.out < 0;
    return true;
  }

  override receive(p: Player, from: Link) {
    if (!(from instanceof Skyline)) return;
    const l = from.line;
    const entering = !from.reverse ? l : new Survey(l.x, l.y, l.z, -l.dx, -l.dz);
    carryThrough(p, entering, this.exit);
    p.onGround = p.swimming = false;
  }

  look(e: Engine, pending: Approach | undefined, dt: number) {
    const mesh = this.window, l = this.line;
    const active = pending?.destination.id === this.to && soaring(e.player);
    if (!active && !mesh.visible) return;
    const { x, y, z } = e.camera.position;
    const across = l.across(x, z), along = l.along(x, z);
    const d = Math.hypot(across, y - l.y, along);
    const next = active && d < 145 ? pending.ready : undefined;
    if (next && pending && !pending.picture) {
      const door = next.walk?.links?.find(q => q instanceof Skyline);
      if (door instanceof Skyline) {
        const a = door.exit;
        const eye = new PerspectiveCamera(lens, 1, 0.34, 14000);
        eye.position.set(a.x, a.y, a.z);
        eye.lookAt(a.x + a.dx, a.y, a.z + a.dz);
        pending.draw(e, eye);
      }
    }
    const picture = pending?.destination.id === this.to ? pending.picture?.texture : undefined;
    const target = active && picture ? smooth(142, 41, d) : 0;
    this.aperture += (target - this.aperture) * (1 - Math.exp(-dt * 9));
    const u = mesh.material.uniforms;
    u.uView.value = picture ?? null;
    u.uEye.value.set(across, y - l.y, along);
    u.uOpen.value = this.aperture;
    u.uTime.value = e.time;
    mesh.visible = !!picture && this.aperture > 0.002;
  }

  get clear() { return this.window.visible ? this.aperture : 0; }
}
