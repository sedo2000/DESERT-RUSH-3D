import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
const noise = new ImprovedNoise();
const WORLD_SIZE = 1800;
export const radius = (a: number) => 120 + 30 * Math.sin(3 * a);
export const trackPoint = (a: number) => ({x:radius(a)*Math.cos(a),z:radius(a)*Math.sin(a),yaw:Math.atan2(90*Math.cos(3*a)*Math.cos(a)-radius(a)*Math.sin(a),90*Math.cos(3*a)*Math.sin(a)+radius(a)*Math.cos(a))});
const smooth=(a:number,b:number,x:number)=>THREE.MathUtils.smoothstep(x,a,b);
const roadDistance=(x:number,z:number)=>Math.abs(Math.hypot(x,z)-radius(Math.atan2(z,x)));
export function height(x:number,z:number){
 const broad=noise.noise(x/150,z/150,2.4)*7;
 const ripples=noise.noise(x/38,z/38,8)*2.3+noise.noise(x/13,z/13,1)*0.55;
 const mountainField=Math.max(0,noise.noise(x/205+11,z/205-7,4)-0.02);
 const edge=Math.max(Math.abs(x),Math.abs(z));
 const mountains=mountainField*(24+smooth(430,850,edge)*72);
 const ridges=Math.max(0,noise.noise(x/82,z/82,12)-0.12)*17*smooth(300,700,edge);
 const natural=broad+ripples+mountains+ridges;
 const roadBlend=1-smooth(7,15,roadDistance(x,z));
 return THREE.MathUtils.lerp(natural,0.35+noise.noise(x/18,z/18,3)*0.35,roadBlend);
}
function makeTexture(){
 const size=128,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const v=205+noise.noise(x/9,y/9,0.5)*38,i=(y*size+x)*4;data[i]=v;data[i+1]=v*0.78;data[i+2]=v*0.57;data[i+3]=255;}
 const t=new THREE.DataTexture(data,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(80,80);t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;
}
function addOasis(scene:THREE.Scene){
 const group=new THREE.Group();group.position.set(-360,0,260);scene.add(group);
 const water=new THREE.Mesh(new THREE.CircleGeometry(25,48),new THREE.MeshStandardMaterial({color:0x287f8a,roughness:0.18,metalness:0.25,transparent:true,opacity:0.88}));
 water.rotation.x=-Math.PI/2;water.position.y=height(-360,260)+0.2;group.add(water);
 const trunkMat=new THREE.MeshStandardMaterial({color:0x68401e,roughness:1}),leafMat=new THREE.MeshStandardMaterial({color:0x47733b,roughness:0.9,side:THREE.DoubleSide});
 for(let i=0;i<11;i++){const a=i*2.4,r=34+(i%3)*4,x=Math.cos(a)*r,z=Math.sin(a)*r,y=height(-360+x,260+z);
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.8,9,7),trunkMat);trunk.position.set(x,y+4.5,z);trunk.rotation.z=Math.sin(a)*0.12;trunk.castShadow=true;group.add(trunk);
 for(let j=0;j<7;j++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(1.25,9,5),leafMat);leaf.position.set(x+Math.cos(j*Math.PI/3.5)*3,y+9,z+Math.sin(j*Math.PI/3.5)*3);leaf.rotation.z=Math.PI/2;leaf.rotation.y=j*Math.PI/3.5;leaf.castShadow=true;group.add(leaf);}}
}
export function buildWorld(scene:THREE.Scene,world:RAPIER.World){
 const segments=300,geometry=new THREE.PlaneGeometry(WORLD_SIZE,WORLD_SIZE,segments,segments);geometry.rotateX(-Math.PI/2);
 const pos=geometry.attributes.position,colors:number[]=[],color=new THREE.Color();
 for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),y=height(x,z),d=roadDistance(x,z);pos.setY(i,y);
 if(d<9)color.set(0x9b6841);else if(y>38)color.set(0x76503d);else if(y>18)color.set(0x986344);else color.set(0xc99a65);
 color.multiplyScalar(0.94+noise.noise(x/8,z/8,5)*0.12);colors.push(color.r,color.g,color.b);}
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
 const ground=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,map:makeTexture(),roughness:1}));ground.receiveShadow=true;scene.add(ground);
 world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(pos.array),new Uint32Array(geometry.index!.array)).setFriction(1.05));
 const count=1250,rocks=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0x956044,roughness:1,flatShading:true}),count),dummy=new THREE.Object3D();
 let seed=19873;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<count;i++){const a=rand()*Math.PI*2,r=75+rand()*820,x=Math.cos(a)*r,z=Math.sin(a)*r;if(roadDistance(x,z)<17){i--;continue;}
 const s=1.2+rand()*8;dummy.position.set(x,height(x,z)+s*0.35,z);dummy.rotation.set(rand()*0.5,rand()*Math.PI,rand()*0.3);dummy.scale.set(s,s*(0.55+rand()*0.6),s*(0.7+rand()*0.6));dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);
 if(i<260)world.createCollider(RAPIER.ColliderDesc.ball(s*0.65).setTranslation(x,dummy.position.y,z).setFriction(0.9));}
 rocks.castShadow=true;rocks.receiveShadow=true;scene.add(rocks);addOasis(scene);
 for(const [x,z,s] of [[520,-380,95],[-610,-500,125],[680,520,110],[-760,410,140]] as number[][]){const y=height(x,z),mesa=new THREE.Mesh(new THREE.CylinderGeometry(s*0.72,s,s*1.35,7,1),new THREE.MeshStandardMaterial({color:0x87513a,roughness:1,flatShading:true}));mesa.position.set(x,y+s*0.45,z);mesa.castShadow=true;mesa.receiveShadow=true;scene.add(mesa);}
}