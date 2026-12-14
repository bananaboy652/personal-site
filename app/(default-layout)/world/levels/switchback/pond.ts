// A reflection just for the spring. The reverse slope, pine, paper screens
// and lanterns fit into one small map. There is no second pass over the
// whole valley, and even this one disappears beyond the garden.
import { type BufferGeometry, Mesh, type Object3D, type Vector3, Vector4 } from 'three';
import type { Engine } from '../../engine/engine';
import { smooth } from '../../engine/math';
import { Reflection } from '../../engine/reflection';
import { customMaterial, psxMaterial } from '../../engine/shaders';
import type { Textures } from '../../engine/textures';

export class Pond extends Reflection {
  readonly water;
  private bed;

  /** This part of the spring is clear. The bed stays dark behind the
   * carp and the reflection is strongest at a grazing angle. */
  lay(g: BufferGeometry, root: Object3D) {
    const bottom = new Mesh(g, this.bed);
    bottom.position.y = -0.139;
    const surface = new Mesh(g, this.water);
    surface.renderOrder = 6;
    root.add(bottom, surface);
  }

  constructor(engine: Engine, centre: Vector3, tex: Textures) {
    super(engine, centre.y, 240, 156, 27, (eye, look) =>
      look.dot(centre) - look.dot(eye) < -9 ? 0 : 1 - smooth(21, 34, eye.distanceTo(centre)));
    this.bed = psxMaterial(engine.shared, { map: tex.white, lit: false, tint: [0.019, 0.078, 0.099] });
    this.water = customMaterial(engine.shared, {
      blend: 'alpha',
      uniforms: {
        uNoise: { value: tex.waterNoise },
        ...this.uniforms,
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
          vec3 col = surface;
          col += vec3(0.13, 0.19, 0.21) * (crest + 0.1 * (n + m - 0.86)) / reflectance;
          gl_FragColor = vec4(mix(col, vFog.rgb, vFog.a), reflectance);
        }`,
    });
  }
}
