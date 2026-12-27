import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
const n = new ImprovedNoise();
export const radius = (a: number) => 120 + 30 * Math.sin(3 * a);
export const trackPoint = (a: number) => ({ x: radius(a) * Math.cos(a), z: radius(a) * Math.sin(a), yaw: Math.atan2(90*Math.cos(3*a)*Math.cos(a)-radius(a)*Math.sin(a), 90*Math.cos(3*a)*Math.sin(a)+radius(a)*Math.cos(a)) });
const off = (x: number, z: number) => Math.abs(Math.hypot(x, z) - radius(Math.atan2(z, x)));
export function height(x: number, z: number) {
  const d = off(x, z);
  const dune = n.noise(x/22, z/22, 0)*2.5*THREE.MathUtils.smoothstep(d, 6, 20) + n.noise(x/7, z/7, 3)*0.25;
  const wall = THREE.MathUtils.smoothstep(d, 20, 55) * (24 + n.noise(x/40, z/40, 7)*22 + n.noise(x/11, z/11, 2)*5);
  return dune + Math.floor(wall/6)*3 + wall*0.5;
}
function noiseMap(scale: number, normal: boolean) {
  const s = 128, data = new Uint8Array(s*s*4);
  const h = (i: number, j: number) => n.noise((i%s)/4, (j%s)/4, 0.5);
  for (let j=0;j<s;j++) for (let i=0;i<s;i++) {
    const v = normal ? [128+(h(i,j)-h(i+1,j))*300, 128+(h(i,j)-h(i,j+1))*300, 255] : Array(3).fill(215+h(i,j)*80);
    data.set([...v, 255], (j*s+i)*4);
  }
  const t = new THREE.DataTexture(data, s, s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(scale, scale);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export const normalMap = noiseMap(90, true), roughMap = noiseMap(40, false);
export function buildWorld(scene: THREE.Scene, world: RAPIER.World) {
  const g = new THREE.PlaneGeometry(440, 440, 220, 220); g.rotateX(-Math.PI/2);
  const p = g.attributes.position, colors: number[] = [], c = new THREE.Color();
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i), y=height(x,z); p.setY(i,y);
    if (y>4) c.set(Math.floor(y/3)%2 ? 0x8f3b24 : 0xab5330); else c.set(off(x,z)<9 ? 0xb9784a : 0xd39a62);
    c.multiplyScalar(1+n.noise(x/3,z/3,9)*0.18); colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors,3)); g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({vertexColors:true, normalMap, roughnessMap:roughMap, roughness:1}));
  ground.receiveShadow = ground.castShadow = true; scene.add(ground);
  world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(p.array), new Uint32Array(g.index!.array)).setFriction(0.8));
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,1), new THREE.MeshStandardMaterial({color:0x8a4128, roughnessMap:roughMap, normalMap, flatShading:true}), 140);
  const o = new THREE.Object3D();
  for (let i=0;i<140;i++) {
    const a=i*2.399, r=radius(a)+(i%2?1:-1)*(11+Math.random()*14), x=r*Math.cos(a), z=r*Math.sin(a), s=0.6+Math.random()*2;
    o.position.set(x,height(x,z),z); o.rotation.set(i,i*2,0); o.scale.set(s,s*0.8,s); o.updateMatrix(); rocks.setMatrixAt(i,o.matrix);
    world.createCollider(RAPIER.ColliderDesc.ball(s*0.8).setTranslation(x,o.position.y,z));
  }
  rocks.castShadow = rocks.receiveShadow = true; scene.add(rocks);
}
