// The tines have left little waves round the islands of the dry garden.
// Keep them in the top of the snow, so the light at the posts, the rake
// marks and somebody's steps can lie on the same shallow bed.
import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import { customMaterial } from '../../engine/shaders';
import type { Ctx } from './afield';
import type { Batch, Frame } from './make';
import { WHITE } from './stones';
import { GARDEN_Y } from './terrain';

export function waves(c: Ctx, k: Batch, f: Frame) {
  const b = new Builder();
  for (const m of [f.at(k.on('snow')), f.at(k.col), f.at(b)]) {
    // One row of panels for each metre so the pattern follows snap
    // and the baked lights don't have to reach in from the corners.
    for (let x = -6; x < 6; x++) for (let z = 0; z < 9; z++) {
      const h = m === b ? 0.125 : 0.112;
      m.quad([x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [x, h, z], m === b
        ? [x, z + 1, x + 1, z] : [x / 8, (z + 1) / 8, (x + 1) / 8, z / 8], WHITE);
    }
  }
  const lines = new Mesh(b.build(), customMaterial(c.engine.shared, {
    blend: 'alpha',
    vertex: `
      varying vec2 vBed;
      varying float vNear;
      void main(){
        vec4 w = modelMatrix * vec4(position,1.);
        gl_Position = psxSnap(projectionMatrix * viewMatrix * w);
        vNear = 1.-smoothstep(12.,35.,distance(w.xyz,cameraPosition));
        vBed = uv;
      }
    `,
    fragment: `
      varying vec2 vBed;
      varying float vNear;
      void main(){
        vec2 p = vBed;
        float a = length((p-vec2(-3.21,3.33))*vec2(.82,1.08));
        float b = length((p-vec2(3.43,6.42))*vec2(.92,1.14));
        float shore = min(a,b);
        float tide = p.y+.27*sin(p.x*1.03)+cos(p.x*.37+p.y*.47)*.37;
        float d = shore < 2.46 ? shore : tide;
        float t = d*3.93;
        float v = vNear * (1.-smoothstep(.16,.42,fwidth(t)));
        float ridge = sin(t*6.283-.18);
        float cut = 1.-smoothstep(.016,.047,abs(shore-2.46));
        vec3 col = mix(vec3(.45,.55,.69),vec3(.034,.059,.12),step(ridge,0.));
        gl_FragColor = vec4(mix(col,vec3(.03,.065,.09),cut),v*(.21*abs(ridge)+cut*.42));
      }
    `,
  }));
  lines.userData.noHook = true;
  c.root.add(lines);
}

const count = 54;
// One triangle pair per print. The sole pattern, depression and fading
// are resolved in the shader. No render target or update while idle.
export class Powder {
  private cursor = 0;
  private xyz = new BufferAttribute(new Float32Array(count * 18), 3);
  private times = new BufferAttribute(new Float32Array(count * 6).fill(-70), 1);
  private mesh;
  private last = -100;

  constructor(private c: Ctx) {
    const g = new BufferGeometry();
    g.setAttribute('position', this.xyz);
    g.setAttribute('birth', this.times);
    const uv = new Float32Array(count * 12);
    for (let i = 0; i < count; ++i) uv.set([-1, 1, 1, 1, 1, -1, 1, -1, -1, -1, -1, 1], i * 12);
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.boundingSphere = new Sphere(new Vector3(22, GARDEN_Y, -86), 44);
    const mesh = this.mesh = new Mesh(g, customMaterial(c.engine.shared, {
      blend: 'alpha', twoSided: true,
      vertex: `
        attribute float birth;
        varying vec2 vStep;
        varying float vAge;
        void main(){
          vStep = uv;
          vAge = (1.-smoothstep(1.,38.,uTime-birth))*(1.-smoothstep(12.,31.,distance(position,cameraPosition)));
          gl_Position = psxSnap(projectionMatrix * viewMatrix * vec4(position,1.));
        }
      `,
      fragment: `
        varying vec2 vStep;
        varying float vAge;
        void main() {
          vec2 uv = vStep;
          float width = .77-.14*uv.y;
          float edge = length(vec2(uv.x/width,max(0.,abs(uv.y)-.54)*2.81));
          float d = smoothstep(.77,1.17,edge);
          float seam = step(.26,uv.y)*step(uv.y,.39);
          float tread = step(.67,fract((uv.y-.18*abs(uv.x))*7.))*.32;
          float k = .63 - seam*.39 - tread;
          vec3 tone = mix(vec3(.025,.049,.107),vec3(.51,.68,.77),step(.74,edge)*step(.18,uv.x));
          gl_FragColor = vec4(tone,(1.-d)*k*vAge);
        }
      `,
    }));
    mesh.userData.noHook = true;
    mesh.visible = false;
    mesh.renderOrder = 2;
    c.root.add(mesh);
  }

  update(time: number, t: number, n: number) {
    const e = this.c.engine, p = e.player;
    this.mesh.visible = time < this.last + 38;
    if (!p.footfall || e.down || !p.onGround || !e.exploring || e.explore.vehicle || time - this.last < 0.06) return;
    if (t < -19 || t > 17.5 || n < 64 || n > 116 || p.y > GARDEN_Y + 0.131 || p.y < GARDEN_Y - 0.023) return;
    const s = Math.hypot(p.vx, p.vz);
    if (s < 0.35) return;
    const x = p.vx / s, z = p.vz / s;
    const side = this.cursor % 2 ? 0.112 : -0.112;
    const uv = this.mesh.geometry.getAttribute('uv');
    for (let j = 0; j < 6; ++j) {
      const v = 6 * this.cursor + j;
      const a = uv.getX(v) * 0.109 + side, b = 0.171 * uv.getY(v);
      this.xyz.setXYZ(v, p.x - z * a - x * b, p.y + 0.021, p.z + x * a - z * b);
      this.times.setX(v, time);
    }
    this.times.needsUpdate = this.xyz.needsUpdate = true;
    this.mesh.visible = true;
    this.cursor = (this.cursor + 1) % count;
    this.last = time;
  }
}
