// A reflection just for the spring. The reverse slope, pine, paper screens
// and lanterns fit into one small map. There is no second pass over the
// whole valley, and even this one disappears beyond the garden.
import {
  Matrix4, type Mesh, NearestFilter, PerspectiveCamera, Plane, Scene, Vector3, Vector4,
  type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { Engine } from '../../engine/engine';
import { smooth } from '../../engine/math';
import { customMaterial } from '../../engine/shaders';
import type { Textures } from '../../engine/textures';

export class Pond {
  private target = new WebGLRenderTarget(240, 156, {
    minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, stencilBuffer: false,
  });
  private reverse = new Scene();
  private camera = new PerspectiveCamera();
  private project = new Matrix4();
  private normal = new Vector3(0, 1, 0);
  private plane = new Plane();
  private look = new Vector3();
  private clip = new Vector4();
  private corner = new Vector4();
  private due = 0;
  readonly water;

  constructor(private engine: Engine, private centre: Vector3, tex: Textures) {
    this.water = customMaterial(engine.shared, {
      uniforms: {
        uNoise: { value: tex.waterNoise },
        uBank: { value: this.target.texture },
        uProject: { value: this.project },
        uShine: { value: 0 },
        uRipple: { value: Array.from({ length: 6 }, () => new Vector4(0, 0, -99, 0)) },
      },
      vertex: /* glsl */ `
        varying vec3 vSky;
        varying vec4 vFog;
        varying vec3 vBank;
        varying vec2 vPos;
        varying float vFacing;
        uniform mat4 uProject;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec3 v = wp.xyz - cameraPosition;
          vec3 R = normalize(v) * vec3(1., -1., 1.);
          vSky = skyColor(R);
          vFacing = 1.0 - clamp(R.y, 0.0, 1.0);
          vFog = vec4(fogColor(v), fogAmount(wp.xyz, length(v)));
          vBank = (uProject * wp).xyw;
          vPos = wp.xz;
          gl_Position = psxSnap(projectionMatrix * viewMatrix * wp);
        }`,
      fragment: /* glsl */ `
        varying vec3 vSky;
        varying vec4 vFog;
        varying vec3 vBank;
        varying vec2 vPos;
        varying float vFacing;
        uniform sampler2D uNoise;
        uniform sampler2D uBank;
        uniform vec4 uRipple[6];
        uniform float uTime;
        uniform float uShine;
        void main() {
          float n = texture2D(uNoise, vPos * vec2(0.042, 0.225) + vec2(0., uTime*0.009)).r;
          float m = texture2D(uNoise, vPos * vec2(-0.07, 0.15) + vec2(uTime*0.009, 0.)).r;
          float crest = 0.;
          for (int i = 0; i < 6; i++) {
            float age = uTime - uRipple[i].z;
            if (age < 0. || age > 5.) continue;
            float d = distance(vPos, uRipple[i].xy);
            float a = d - 1.63 * age;
            float w = 0.042 + 0.037 * age;
            float outer = 1. - smoothstep(0., w, abs(a));
            float inner = 1. - smoothstep(0., w, abs(a + 0.14 + 0.09 * age));
            crest += (outer - inner * 0.57) * uRipple[i].w * (1. - age * 0.2);
          }
          vec2 uv = vBank.xy / max(0.001, vBank.z) * 0.5 + 0.5;
          uv += vec2((n - m) * 0.008, (n + m - 1.) * 0.028 + crest * 0.036);
          vec4 image = texture2D(uBank, clamp(uv,0.,1.));
          float inFrame = step(max(abs(uv.x - 0.5),abs(uv.y - 0.5)), 0.5);
          vec3 surface = mix(vSky * 0.76, image.rgb, image.a * uShine * inFrame);
          float reflectance = 0.34 + 0.52 * vFacing * vFacing;
          vec3 col = mix(vec3(0.019, 0.078, 0.099), surface, reflectance);
          col += vec3(0.13, 0.19, 0.21) * (crest + 0.1 * (n + m - 0.86));
          gl_FragColor = vec4(mix(col, vFog.rgb, vFog.a), 1.);
        }`,
    });
    engine.mirrors.add(this);
  }

  reflect(meshes: Mesh[]) {
    // Static shapes share their buffers and materials with the bank.
    for (const m of meshes) {
      if (Array.isArray(m.material) || m.material.transparent) continue;
      this.reverse.add(m.clone());
    }
  }

  render(renderer: WebGLRenderer, _scene: Scene, viewer: PerspectiveCamera, now: number) {
    const eye = viewer.position;
    const d = eye.distanceTo(this.centre);
    const height = this.centre.y;
    const k = 1 - smooth(21, 34, d);
    if (k <= 0 || eye.y <= height) {
      this.water.uniforms.uShine.value = 0;
      return;
    }
    this.water.uniforms.uShine.value = k;
    viewer.getWorldDirection(this.look);
    if (this.look.dot(this.centre) - this.look.dot(eye) < -9) return;
    if (now > 0 && now < this.due) return;
    const c = this.camera;
    c.position.set(eye.x, 2 * height - eye.y, eye.z);
    c.up.set(0, 1, 0).applyQuaternion(viewer.quaternion);
    c.up.y *= -1;
    this.look.y *= -1;
    c.lookAt(this.look.add(c.position));
    c.updateMatrixWorld();
    c.projectionMatrix.copy(viewer.projectionMatrix);
    this.project.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);

    // Tilt the near clipping plane to lie along the water. A stone
    // between the reflected eye and the pond cannot hide the far bank.
    this.plane.set(this.normal, -height).applyMatrix4(c.matrixWorldInverse);
    const { normal: n, constant } = this.plane;
    const row = this.clip.set(n.x, n.y, n.z, constant);
    const q = this.corner.set(Math.sign(n.x), Math.sign(n.y), 1, 1).applyMatrix4(viewer.projectionMatrixInverse);
    row.multiplyScalar(2 / row.dot(q));
    const p = c.projectionMatrix.elements;
    p[2] = row.x;
    p[6] = row.y;
    p[10] = row.z + 1;
    p[14] = row.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const dest = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearAlpha(0);
    renderer.render(this.reverse, c);
    renderer.setClearAlpha(alpha);
    renderer.setRenderTarget(dest);
    this.due = now + 1 / 27;
  }

  dispose() {
    this.engine.mirrors.delete(this);
    this.target.dispose();
    this.reverse.clear();
  }
}
