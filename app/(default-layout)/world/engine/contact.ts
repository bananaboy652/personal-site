// The soft dark patch where a small moving object meets the ground.
// Vertex alpha keeps the outer edge on the same grid as everything else.
import { CircleGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';

export function contact(rx: number, rz: number, opacity = 0.65) {
  const g = new CircleGeometry(1, 12);
  const rgba = [];
  for (let i = 0; i < g.attributes.position.count; i++) rgba.push(0.015, 0.02, 0.057, i === 0 ? 1 : 0);
  g.setAttribute('color', new Float32BufferAttribute(rgba, 4));
  g.rotateX(-Math.PI / 2).scale(rx, 1, rz);
  const m = new Mesh(g, new MeshBasicMaterial({
    transparent: true, depthWrite: false, vertexColors: true, opacity,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3,
  }));
  m.userData.noHook = true;
  return m;
}
