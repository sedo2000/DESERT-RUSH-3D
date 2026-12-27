import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildWorld, height, trackPoint } from './world';

await RAPIER.init();
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xc2a27e); scene.fog = new THREE.FogExp2(0xc6a27e, 0.00135);
const camera = new THREE.PerspectiveCamera(65, 1, 0.3, 1900);
scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x8a4a2a, 1.3));
const sun = new THREE.DirectionalLight(0xffd6a5, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048,2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, {left:-95,right:95,top:95,bottom:-95,far:260}); scene.add(sun, sun.target);
const world = new RAPIER.World({x:0,y:-9.81,z:0}); buildWorld(scene, world);

const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene,camera));
const ao = new GTAOPass(scene,camera); const bloom = new UnrealBloomPass(new THREE.Vector2(256,256), 0.45, 0.4, 0.9);
composer.addPass(ao); composer.addPass(bloom); composer.addPass(new OutputPass());
let high = true;
function resize() {
  const w=innerWidth, h=innerHeight, r=Math.min(devicePixelRatio, high?1.5:0.8);
  renderer.setPixelRatio(r); renderer.setSize(w,h); composer.setPixelRatio(r); composer.setSize(w,h); camera.aspect=w/h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// buggy
const car = new THREE.Group(); scene.add(car);
const mat = (color: number, roughness: number, metalness=0, emissive=0, power=0) => new THREE.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity:power});
const paint = mat(0xe8a21c,0.35,0.4), steel = mat(0x222428,0.4,0.9), rubber = mat(0x151515,0.95);
paint.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.,.55,.3)*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.)*.7;\n#include <opaque_fragment>'); };
function part(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = car) {
  const o = new THREE.Mesh(geo,m); o.position.set(x,y,z); o.castShadow = true; parent.add(o); return o;
}
const box = (w: number,h: number,d: number) => new THREE.BoxGeometry(w,h,d);
part(box(1.7,0.4,3.2),paint,0,0,0); part(box(1.4,0.25,1),paint,0,0.3,1.1).rotation.x = 0.18; part(box(0.6,0.6,0.5),steel,0,0.45,-0.4);
function tube(a: number[], b: number[]) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const t = part(new THREE.CylinderGeometry(0.055,0.055,A.distanceTo(B),8), steel, 0,0,0);
  t.position.copy(A).add(B).multiplyScalar(0.5); t.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), B.sub(A).normalize());
}
for (const x of [-0.75,0.75]) { tube([x,0.2,0.7],[x,1.25,0.1]); tube([x,1.25,0.1],[x,1.25,-0.8]); tube([x,1.25,-0.8],[x,0.2,-1.5]);
  part(box(0.25,0.16,0.08), mat(0xffffff,0.2,0,0xfff0c0,3), x*0.7,0.15,1.62); }
tube([-0.75,1.25,0.1],[0.75,1.25,0.1]); tube([-0.75,1.25,-0.8],[0.75,1.25,-0.8]);
const tail = mat(0x550000,0.4,0,0xff1500,0.6); part(box(1.3,0.12,0.08),tail,0,0.1,-1.62);

const start = trackPoint(0);
const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setAdditionalMassProperties(600,{x:0,y:-0.4,z:0},{x:650,y:750,z:250},{x:0,y:0,z:0,w:1}).setAngularDamping(0.6).setCanSleep(false).setCcdEnabled(true));
world.createCollider(RAPIER.ColliderDesc.cuboid(0.85,0.3,1.6).setDensity(0), body);
const vc = world.createVehicleController(body); vc.indexUpAxis = 1; vc.setIndexForwardAxis = 2;
const wheels = [[-1,1.15],[1,1.15],[-1,-1.15],[1,-1.15]].map(([x,z],i) => {
  vc.addWheel({x,y:0,z},{x:0,y:-1,z:0},{x:-1,y:0,z:0},0.55,0.48);
  vc.setWheelSuspensionStiffness(i,24); vc.setWheelSuspensionCompression(i,2.5); vc.setWheelSuspensionRelaxation(i,3.5);
  const g = new THREE.Group(); car.add(g);
  part(new THREE.TorusGeometry(0.34,0.16,10,20),rubber,0,0,0,g).rotation.y = Math.PI/2;
  part(new THREE.CylinderGeometry(0.24,0.24,0.3,8),steel,0,0,0,g).rotation.z = Math.PI/2;
  return {g,x,z};
});
function place(a: number) {
  const t = trackPoint(a);
  body.setTranslation({x:t.x,y:height(t.x,t.z)+1.6,z:t.z},true); body.setRotation({x:0,y:Math.sin(t.yaw/2),z:0,w:Math.cos(t.yaw/2)},true);
  body.setLinvel({x:0,y:0,z:0},true); body.setAngvel({x:0,y:0,z:0},true);
}

const gates = Array.from({length:8},(_,i) => {
  const a=(i+1)*Math.PI/4, t=trackPoint(a), m=mat(0x222222,0.5,0,0x33ddff,0.4);
  const o=part(new THREE.TorusGeometry(7,0.25,8,32,Math.PI),m,t.x,height(t.x,t.z),t.z,scene); o.rotation.y=t.yaw; return {a,t,m};
});
const COUNT=300, dustPos=new Float32Array(COUNT*3).fill(-999), dustGeo=new THREE.BufferGeometry();
dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));
const cv=document.createElement('canvas'); cv.width=cv.height=64; const cx=cv.getContext('2d')!;
const gr=cx.createRadialGradient(32,32,0,32,32,32); gr.addColorStop(0,'#fff'); gr.addColorStop(1,'#fff0'); cx.fillStyle=gr; cx.fillRect(0,0,64,64);
const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xe0a878,size:2,map:new THREE.CanvasTexture(cv),transparent:true,opacity:0.35,depthWrite:false}));
dust.frustumCulled=false; scene.add(dust); let next=0;

const keys = new Set<string>(); let playing=false, freeRoam=false, gate=0, time=0, camMode=0, audio: AudioContext|undefined, osc: OscillatorNode, gain: GainNode;
const action = (a: string) => {
  if (a==='cam') camMode=(camMode+1)%3;
  if (a==='reset') place(gate?gates[gate-1].a:0);
  if (a==='pause' && playing) { playing=false; keys.clear(); audio?.suspend(); $('#menu').hidden=false; $('#play').textContent='Desert challenge'; }
};
addEventListener('keydown',e => { keys.add(e.code); if(e.code==='KeyC') action('cam'); if(e.code==='KeyR') action('reset'); if(e.code==='Escape') action('pause'); });
addEventListener('keyup',e => keys.delete(e.code)); addEventListener('blur',() => keys.clear());
document.querySelectorAll<HTMLElement>('[data-k]').forEach(b => {
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.k!); b.classList.add('on'); };
  b.onpointerup = b.onpointercancel = () => { keys.delete(b.dataset.k!); b.classList.remove('on'); };
});
document.querySelectorAll<HTMLElement>('[data-a]').forEach(b => b.onclick = () => action(b.dataset.a!));
$('#q').onclick = () => { high=!high; ao.enabled=bloom.enabled=high; renderer.shadowMap.enabled=high; sun.castShadow=high; $('#q').textContent='Graphics: '+(high?'high':'low'); resize(); };
$('#free').onclick = () => { freeRoam=true; playing=true; keys.clear(); $('#menu').hidden=true; if (!audio) startAudio(); else audio.resume(); };\nfunction startAudio() { if (!audio) { audio=new AudioContext(); osc=audio.createOscillator(); osc.type='sawtooth'; gain=audio.createGain(); gain.gain.value=0.04; const f=audio.createBiquadFilter(); f.frequency.value=500; osc.connect(f).connect(gain).connect(audio.destination); osc.start(); } audio.resume(); }\n$('#play').onclick = () => {
  if (!audio) { audio=new AudioContext(); osc=audio.createOscillator(); osc.type='sawtooth'; gain=audio.createGain(); gain.gain.value=0.04;
    const f=audio.createBiquadFilter(); f.frequency.value=500; osc.connect(f).connect(gain).connect(audio.destination); osc.start(); }
  audio.resume(); if (gate===8) { gate=0; time=0; place(0); } playing=true; $('#menu').hidden=true; (document.activeElement as HTMLElement).blur();
};
place(0);
const down = (...k: string[]) => k.some(c => keys.has(c));
let countdown=3, steer=0;
function step(dt: number) {
  if (countdown>0) countdown-=dt; else time+=dt;
  const go=countdown<=0, speed=vc.currentVehicleSpeed();
  const gas=go&&down('KeyW','ArrowUp'), back=go&&down('KeyS','ArrowDown'), hand=down('Space');
  const force = gas?1700 : back&&speed<1?-900 : 0;
  steer += ((Number(down('KeyA','ArrowLeft'))-Number(down('KeyD','ArrowRight')))*0.55/(1+Math.abs(speed)/25)-steer)*0.15;
  const p=body.translation(), sand = Math.abs(Math.hypot(p.x,p.z)-(120+30*Math.sin(3*Math.atan2(p.z,p.x))))>9;
  for (let i=0;i<4;i++) {
    vc.setWheelSteering(i,i<2?steer:0); vc.setWheelEngineForce(i,force*(sand?0.7:1));
    vc.setWheelBrake(i, back&&speed>=1?14 : i>1&&hand?10 : go?0.3:30);
    vc.setWheelFrictionSlip(i, i>1&&hand?0.8 : sand?1.6:2.4);
  }
  vc.updateVehicle(dt); world.step();
  const g=gates[gate]; if (Math.hypot(p.x-g.t.x,p.z-g.t.z)<9) gate++;
  if (gate===8) { playing=false; keys.clear(); audio?.suspend(); const best=Math.min(time,Number(localStorage.best)||Infinity); localStorage.best=String(best);
    $('#msg').textContent=`Finished in ${time.toFixed(2)} s (best ${best.toFixed(2)} s)`; $('#play').textContent='Race again'; $('#menu').hidden=false; countdown=3; }
  if (p.y < -20) action('reset');
}
let last=performance.now(), acc=0;
const fwd=new THREE.Vector3(), want=new THREE.Vector3(), look=new THREE.Vector3();
renderer.setAnimationLoop(now => {
  const dt=Math.min((now-last)/1000,0.1); last=now; acc+=dt;
  while (acc>=1/60) { if (playing) step(1/60); acc-=1/60; }
  const p=body.translation(); car.position.copy(p); car.quaternion.copy(body.rotation());
  wheels.forEach((w,i) => { w.g.position.set(w.x,-(vc.wheelSuspensionLength(i)??0.55),w.z); w.g.rotation.set(vc.wheelRotation(i)??0,vc.wheelSteering(i)??0,0,'YXZ'); });
  const speed=vc.currentVehicleSpeed(), kmh=Math.abs(speed*3.6);
  tail.emissiveIntensity = down('KeyS','ArrowDown')?4:0.6;
  if (playing) {
    if (kmh>15 && vc.wheelIsInContact(2)) { const i=(next++%COUNT)*3; want.set(Math.random()<0.5?-1:1,-0.6,-1.4).applyQuaternion(car.quaternion).add(car.position); dustPos.set([want.x,want.y,want.z],i); }
    for (let i=0;i<COUNT;i++) { dustPos[i*3]+=(Math.random()-0.3)*dt*3; dustPos[i*3+1]+=dt*0.7; }
    dustGeo.attributes.position.needsUpdate=true;
    const gear=Math.min(5,1+Math.floor(kmh/28)); osc.frequency.value=45+(kmh%28)*3+gear*12;
    gain.gain.value=down('KeyW','ArrowUp')?0.07:0.035;
  }
  fwd.set(0,0,1).applyQuaternion(car.quaternion); fwd.y=0; fwd.normalize();
  const dist=[11,7,-0.1][camMode];
  want.copy(car.position).addScaledVector(fwd,-dist); want.y+=[4.4,2.8,1][camMode];
  if (camMode<2) want.y=Math.max(want.y,height(want.x,want.z)+1);
  camera.position.lerp(want, camMode===2?1:1-Math.exp(-6*dt));
  look.copy(car.position).addScaledVector(fwd,5); look.y+=0.8; camera.lookAt(look);
  camera.fov=65+Math.min(kmh/8,14); camera.updateProjectionMatrix();
  sun.position.set(p.x+40,p.y+55,p.z+20); sun.target.position.copy(p);
  gates.forEach((g,i) => { g.m.emissiveIntensity = !freeRoam && i===gate?3:0.2; g.m.visible=!freeRoam; });
  $('#hud').textContent=`${kmh.toFixed(0)} km/h   gear ${speed<-0.5?'R':Math.min(5,1+Math.floor(kmh/28))}\n${freeRoam?'FREE ROAM • Explore the desert':`Gate ${gate}/8   ${time.toFixed(1)} s`}${playing&&!freeRoam&&countdown>0?'\n'+Math.ceil(countdown):''}`;
  composer.render();
});
