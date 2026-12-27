import './style.css';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {Reflector} from 'three/examples/jsm/objects/Reflector.js';

const el=(id:string)=>document.getElementById(id)!;
const ui={speed:el('speed'),gear:el('gear'),timer:el('timer'),cp:el('checkpoint-label'),progress:el('progress') as HTMLElement,message:el('race-message'),menu:el('menu'),pause:el('pause-screen'),finish:el('finish-screen'),loading:el('loading'),toast:el('toast'),finalTime:el('final-time')};
const clamp=THREE.MathUtils.clamp;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x86b6d1);scene.fog=new THREE.FogExp2(0xc27d4f,.00255);
const camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,1100);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;el('game').appendChild(renderer.domElement);
let composer:EffectComposer|undefined;try{composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.2,.4,.88));}catch{composer=undefined;}
scene.add(new THREE.HemisphereLight(0xc9e8ff,0x6e2d17,1.85));const sun=new THREE.DirectionalLight(0xffd8a8,3.1);sun.position.set(-75,125,45);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.radius=4;sun.shadow.bias=-0.0002;sun.shadow.normalBias=.035;sun.shadow.camera.left=-120;sun.shadow.camera.right=120;sun.shadow.camera.top=120;sun.shadow.camera.bottom=-120;scene.add(sun);
const material=(c:number,r=1,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const sand=material(0xc98b49),roadMat=material(0xe1a75f),cliff=material(0x984323),cliffDark=material(0x71321f),rock=material(0x854027),frameMat=material(0x171c1d,.55,.45),teal=material(0x168c89,.38,.38),rubber=material(0x171514),alloy=material(0xb8b7ae,.32,.75);

// 01–04: procedural surface detail, tangent-space normal, roughness and AO maps.
function makeSurfaceMaps(size=128){
 const height=new Float32Array(size*size),normal=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4),ao=new Uint8Array(size*size*4);
 const hash=(x:number,y:number)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x;const n=hash(x,y)*.48+hash(Math.floor(x/4),Math.floor(y/4))*.32+hash(Math.floor(x/13),Math.floor(y/13))*.2;height[i]=n;}
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x,l=height[y*size+(x+size-1)%size],r=height[y*size+(x+1)%size],u=height[((y+size-1)%size)*size+x],d=height[((y+1)%size)*size+x];const nx=(l-r)*2.6,ny=(u-d)*2.6,nz=1,len=Math.hypot(nx,ny,nz);normal.set([Math.round((nx/len*.5+.5)*255),Math.round((ny/len*.5+.5)*255),Math.round((nz/len*.5+.5)*255),255],i*4);const v=Math.round((.62+hash(x*3,y*3)*.34)*255);rough.set([v,v,v,255],i*4);const cavity=Math.round((.76+height[i]*.24)*255);ao.set([cavity,cavity,cavity,255],i*4);}
 const texture=(data:Uint8Array)=>{const owned=new Uint8Array(size*size*4);owned.set(data);const t=new THREE.DataTexture(owned,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(18,18);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;};
 return {normal: texture(normal),roughness:texture(rough),ao:texture(ao)};
}
const surfaceMaps=makeSurfaceMaps();
function cinematicMaterial(m:THREE.MeshStandardMaterial,scatter=false){
 m.onBeforeCompile=(shader)=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   float fresnelEdge = pow(1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0), 3.0);
   totalEmissiveRadiance += vec3(0.10, 0.045, 0.018) * fresnelEdge * 0.62;
   ${scatter?'float warmScatter = pow(max(dot(normalize(normal), normalize(vViewPosition) * -1.0), 0.0), 2.0); totalEmissiveRadiance += vec3(0.16, 0.055, 0.018) * warmScatter * 0.22;':''}`);
 };
 m.customProgramCacheKey=()=>scatter?'desert-fresnel-sss-v1':'desert-fresnel-v1';
}
sand.normalMap=surfaceMaps.normal;sand.normalScale.set(.42,.42);sand.roughnessMap=surfaceMaps.roughness;sand.aoMap=surfaceMaps.ao;sand.aoMapIntensity=.65;cinematicMaterial(sand,true);cinematicMaterial(teal);cinematicMaterial(cliff);cinematicMaterial(cliffDark);cinematicMaterial(rock);

const height=(x:number,z:number)=>Math.sin(x*.028)*.38+Math.cos(z*.023)*.42+Math.sin((x+z)*.011)*.65+Math.sin(x*.09+z*.04)*.08;
const terrainGeo=new THREE.PlaneGeometry(1000,1000,140,140);terrainGeo.rotateX(-Math.PI/2);terrainGeo.setAttribute('uv2',new THREE.BufferAttribute(terrainGeo.attributes.uv.array,2));const pa=terrainGeo.attributes.position;for(let i=0;i<pa.count;i++)pa.setY(i,height(pa.getX(i),pa.getZ(i)));terrainGeo.computeVertexNormals();const terrain=new THREE.Mesh(terrainGeo,sand);terrain.receiveShadow=true;scene.add(terrain);

// 07–08: a reflective desert oasis with animated caustic light patterns.
const oasisX=36,oasisZ=-92;
const mirror=new Reflector(new THREE.PlaneGeometry(18,18),{clipBias:.003,textureWidth:512,textureHeight:512,color:0x718f9b});
mirror.rotation.x=-Math.PI/2;mirror.position.set(oasisX,.075,oasisZ);scene.add(mirror);
const causticMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uTime:{value:0}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`varying vec2 vUv;uniform float uTime;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}void main(){vec2 uv=vUv*8.0;float n=noise(uv+uTime*.22)+noise(uv*1.8-uTime*.14)*.5;float lines=pow(max(0.0,sin(n*13.0+uTime*.8)),12.0);float edge=smoothstep(0.0,.16,min(min(vUv.x,1.0-vUv.x),min(vUv.y,1.0-vUv.y)));gl_FragColor=vec4(0.45,0.78,0.86,lines*.27*edge);}`});
const caustics=new THREE.Mesh(new THREE.PlaneGeometry(17.8,17.8),causticMaterial);caustics.rotation.x=-Math.PI/2;caustics.position.set(oasisX,.095,oasisZ);scene.add(caustics);
// 10: low-density animated volumetric dust haze across the canyon.
const fogMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{uTime:{value:0}},vertexShader:`varying vec3 vLocal;void main(){vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`varying vec3 vLocal;uniform float uTime;float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}void main(){vec3 p=vLocal*.11+vec3(0.0,uTime*.018,uTime*.012);float n=h(floor(p))+h(floor(p*2.3))*.35;float vertical=1.0-smoothstep(1.0,8.0,abs(vLocal.y));float density=smoothstep(.35,.92,n)*vertical*.12;gl_FragColor=vec4(0.78,0.48,0.29,density);}`});
const fogVolume=new THREE.Mesh(new THREE.BoxGeometry(54,15,620),fogMaterial);fogVolume.position.set(0,7,-175);scene.add(fogVolume);

const points:THREE.Vector3[]=[];for(let i=0;i<=120;i++){const z=145-i*5.5,x=Math.sin(i*.065)*11+Math.sin(i*.019)*7+Math.sin(i*.15)*1.2;points.push(new THREE.Vector3(x,.13,z));}
const track=new THREE.CatmullRomCurve3(points);track.curveType='centripetal';const verts:number[]=[],indices:number[]=[];const segments=800;
for(let i=0;i<=segments;i++){const p=track.getPointAt(i/segments),t=track.getTangentAt(i/segments),s=new THREE.Vector3(-t.z,0,t.x).normalize();for(const side of [-1,1]){const v=p.clone().addScaledVector(s,side*7.8);verts.push(v.x,.19,v.z);}}
for(let i=0;i<segments;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}const roadGeo=new THREE.BufferGeometry();roadGeo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));roadGeo.setIndex(indices);roadGeo.computeVertexNormals();const road=new THREE.Mesh(roadGeo,roadMat);road.receiveShadow=true;scene.add(road);
const rand=(n:number)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
for(const side of [-1,1])for(let i=0;i<55;i++){const z=160-i*10.4+rand(i+side*31)*7,x=side*(34+rand(i+4)*27),h=18+rand(i+9)*46,r=8+rand(i+2)*13;const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,5+Math.floor(rand(i+7)*4),2),i%4===0?cliffDark:cliff);m.position.set(x,h*.5-1,z);m.scale.set(1.1,1,.94);m.rotation.y=rand(i+12)*2;m.castShadow=true;m.receiveShadow=true;scene.add(m);}
for(let i=0;i<240;i++){const z=155-rand(i+200)*650,x=(rand(i+400)-.5)*120;if(Math.abs(x)<18)continue;const r=.35+rand(i+600)*2.8,m=new THREE.Mesh(new THREE.DodecahedronGeometry(r,1),i%3?rock:cliffDark);m.position.set(x,r*.5,z);m.scale.set(1.2,.6,.85);m.rotation.set(rand(i)*2,rand(i+1)*3,rand(i+2));m.castShadow=true;m.receiveShadow=true;scene.add(m);}
for(let i=0;i<22;i++){const x=(rand(i+900)-.5)*480,z=-340-rand(i+1000)*300,h=45+rand(i+1100)*100,m=new THREE.Mesh(new THREE.ConeGeometry(22+rand(i+1200)*28,h,5),cliffDark);m.position.set(x,h/2-5,z);scene.add(m);}

await RAPIER.init();const world=new RAPIER.World({x:0,y:-9.81,z:0});world.timestep=1/60;
const floor=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.15,0));world.createCollider(RAPIER.ColliderDesc.cuboid(500,.15,500).setFriction(1.2),floor);
for(let i=0;i<65;i++){const z=130-rand(i+1300)*560,x=(rand(i+1500)>.5?1:-1)*(21+rand(i+1600)*19),r=1.5+rand(i+1700)*2.4,b=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,r*.35,z));world.createCollider(RAPIER.ColliderDesc.ball(r).setFriction(1.4),b);}
const car=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,1.7,105).setLinearDamping(.12).setAngularDamping(1.9).setCcdEnabled(true));car.setAdditionalMass(680,true);world.createCollider(RAPIER.ColliderDesc.cuboid(1.08,.48,1.62).setFriction(1.15).setRestitution(.08),car);
const visual=new THREE.Group();scene.add(visual);const box=(w:number,h:number,d:number,c:THREE.Material,y:number,z:number)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),c);m.position.set(0,y,z);m.castShadow=true;visual.add(m);return m;};
box(2.35,.62,3.55,teal,1.25,0);box(2.02,.38,1.15,teal,1.48,-1.15);
const glass=new THREE.MeshPhysicalMaterial({color:0x28434a,metalness:.45,roughness:.16,transparent:true,opacity:.72,clearcoat:1});box(1.58,.98,1.55,glass,2.04,.12);
function bar(a:THREE.Vector3,b:THREE.Vector3){const d=b.clone().sub(a),m=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,d.length(),9),frameMat);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());m.castShadow=true;visual.add(m);}
for(const x of [-.9,.9]){bar(new THREE.Vector3(x,1.45,-.75),new THREE.Vector3(x,2.85,-.55));bar(new THREE.Vector3(x,2.85,-.55),new THREE.Vector3(x,2.85,1));bar(new THREE.Vector3(x,2.85,1),new THREE.Vector3(x,1.45,1.35));bar(new THREE.Vector3(x,1.45,-.75),new THREE.Vector3(x,1.45,1.35));}bar(new THREE.Vector3(-.9,2.85,-.55),new THREE.Vector3(.9,2.85,-.55));bar(new THREE.Vector3(-.9,2.85,1),new THREE.Vector3(.9,2.85,1));
const wheels:{pivot:THREE.Group;wheel:THREE.Mesh;z:number}[]=[];for(const x of [-1.2,1.2])for(const z of [-1.17,1.18]){const g=new THREE.Group();g.position.set(x,.72,z);visual.add(g);const w=new THREE.Mesh(new THREE.CylinderGeometry(.53,.53,.38,24),rubber);w.rotation.z=Math.PI/2;w.castShadow=true;g.add(w);const hub=new THREE.Mesh(new THREE.CylinderGeometry(.24,.24,.4,16),alloy);hub.rotation.z=Math.PI/2;g.add(hub);wheels.push({pivot:g,wheel:w,z});}
for(const x of [-.72,.72]){const l=new THREE.Mesh(new THREE.BoxGeometry(.36,.18,.08),new THREE.MeshStandardMaterial({color:0xffe7bd,emissive:0xffa34c,emissiveIntensity:1.3}));l.position.set(x,1.48,-1.78);visual.add(l);}
const tail=new THREE.Mesh(new THREE.BoxGeometry(1.1,.12,.08),new THREE.MeshStandardMaterial({color:0xff2920,emissive:0xb20a05,emissiveIntensity:.8}));tail.position.set(0,1.42,1.8);visual.add(tail);

const gateMat=new THREE.MeshStandardMaterial({color:0xffa247,emissive:0x8c3908,emissiveIntensity:1.2,metalness:.35,roughness:.3});
const checkpoints:{point:THREE.Vector3;hit:boolean}[]=[];
for(let i=1;i<=6;i++){const p=track.getPointAt(i/7),g=new THREE.Group();g.position.set(p.x,0,p.z);for(const x of [-8,8]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,6.2,10),gateMat);pole.position.set(x,3.1,0);g.add(pole);}const beam=new THREE.Mesh(new THREE.BoxGeometry(16,.25,.25),gateMat);beam.position.y=6.2;g.add(beam);scene.add(g);checkpoints.push({point:p,hit:false});}
const dustCount=700,dustPositions=new Float32Array(dustCount*3),dustVelocity:THREE.Vector3[]=[];for(let i=0;i<dustCount;i++){dustPositions[i*3+1]=-100;dustVelocity.push(new THREE.Vector3());}
const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xe9bd8d,size:.42,transparent:true,opacity:.48,depthWrite:false}));scene.add(dust);
function rival(color:number){const g=new THREE.Group(),m=new THREE.Mesh(new THREE.BoxGeometry(2.1,.65,3.2),material(color,.45,.25));m.position.y=1.15;g.add(m);const top=new THREE.Mesh(new THREE.BoxGeometry(1.4,.8,1.35),glass);top.position.set(0,1.85,.1);g.add(top);for(const x of [-1,1])for(const z of [-1,1]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.32,16),rubber);w.rotation.z=Math.PI/2;w.position.set(x,.62,z);g.add(w);}scene.add(g);return g;}const rivals=[rival(0xc65a2c),rival(0xd4c6aa)];

const keys:Record<string,boolean>={};let started=false,paused=false,finished=false,elapsed=0,checkpointCount=0,cameraMode=0,steer=0,toastTimer=0,currentSpeed=0;
addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.code==='KeyC')cameraMode=(cameraMode+1)%3;if(e.code==='Escape')togglePause();});
addEventListener('keyup',e=>keys[e.code]=false);
document.querySelectorAll<HTMLButtonElement>('[data-control]').forEach(b=>{const k=b.dataset.control!;const down=(e:PointerEvent)=>{e.preventDefault();keys[k]=true;},up=(e:PointerEvent)=>{e.preventDefault();keys[k]=false;};b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointerleave',up);b.addEventListener('pointercancel',up);});
function toast(s:string){ui.toast.textContent=s;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>ui.toast.classList.remove('show'),1900);}
function togglePause(){if(!started||finished)return;paused=!paused;ui.pause.classList.toggle('hidden',!paused);}
el('pause').addEventListener('click',togglePause);el('resume').addEventListener('click',togglePause);
function formatTime(t:number){const m=Math.floor(t/60),s=t%60;return String(m).padStart(2,'0')+':'+s.toFixed(1).padStart(4,'0');}
function reset(){elapsed=0;checkpointCount=0;finished=false;checkpoints.forEach(c=>c.hit=false);ui.cp.textContent='0 / 6';ui.progress.style.width='0%';ui.message.textContent='FOLLOW THE TRACK';car.setTranslation({x:0,y:1.7,z:105},true);car.setRotation({x:0,y:0,z:0,w:1},true);car.setLinvel({x:0,y:0,z:0},true);car.setAngvel({x:0,y:0,z:0},true);}
el('start').addEventListener('click',()=>{started=true;paused=false;reset();ui.menu.classList.add('hidden');startAudio();toast('LIGHTS OUT — GO!');});
el('restart').addEventListener('click',()=>{reset();paused=false;ui.pause.classList.add('hidden');toast('NEW RUN — GOOD LUCK');});
el('again').addEventListener('click',()=>{reset();started=true;ui.finish.classList.add('hidden');toast('BACK TO THE CANYON');});

let audio:AudioContext|undefined,osc:OscillatorNode|undefined,gain:GainNode|undefined;
function startAudio(){if(audio)return;audio=new AudioContext();osc=audio.createOscillator();osc.type='sawtooth';const filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;gain=audio.createGain();gain.gain.value=.0001;osc.connect(filter).connect(gain).connect(audio.destination);osc.start();}
function updateAudio(speed:number,throttle:boolean){if(!audio||!osc||!gain)return;osc.frequency.setTargetAtTime(90+speed*7+(throttle?90:0),audio.currentTime,.08);gain.gain.setTargetAtTime((started&&!paused) ? .025 : 0,audio.currentTime,.12);}

function update(dt:number){if(!started||paused||finished)return;elapsed+=dt;
 const gas=keys.ArrowUp||keys.KeyW||keys.gas,brake=keys.ArrowDown||keys.KeyS||keys.brake,left=keys.ArrowLeft||keys.KeyA||keys.left,right=keys.ArrowRight||keys.KeyD||keys.right,hand=keys.Space;
 const rot=car.rotation(),q=new THREE.Quaternion(rot.x,rot.y,rot.z,rot.w),forward=new THREE.Vector3(0,0,-1).applyQuaternion(q),rightV=new THREE.Vector3(1,0,0).applyQuaternion(q),v=car.linvel(),velocity=new THREE.Vector3(v.x,v.y,v.z),forwardSpeed=velocity.dot(forward),lateral=velocity.dot(rightV);
 if(gas&&forwardSpeed<36)car.applyImpulse({x:forward.x*dt*780,y:0,z:forward.z*dt*780},true);
 if(brake)car.applyImpulse({x:-forward.x*dt*(forwardSpeed>1?1100:450),y:0,z:-forward.z*dt*(forwardSpeed>1?1100:450)},true);
 if(hand)car.applyImpulse({x:-rightV.x*lateral*.16,y:0,z:-rightV.z*lateral*.16},true);
 car.applyImpulse({x:-rightV.x*lateral*dt*(hand?2.3:7.5),y:0,z:-rightV.z*lateral*dt*(hand?2.3:7.5)},true);
 steer=THREE.MathUtils.damp(steer,(left?1:0)-(right?1:0),6,dt);car.applyTorqueImpulse({x:0,y:-steer*dt*(1.1+clamp(Math.abs(forwardSpeed)/9,0,1)*2.1)*Math.sign(forwardSpeed||1),z:0},true);
 const av=car.angvel();car.setAngvel({x:av.x*.94,y:av.y,z:av.z*.94},true);world.timestep=dt;world.step();
 const p=car.translation(),r=car.rotation();visual.position.set(p.x,p.y-.05,p.z);visual.quaternion.set(r.x,r.y,r.z,r.w);
 const vv=car.linvel();currentSpeed=Math.hypot(vv.x,vv.y,vv.z)*3.6;wheels.forEach(w=>{w.wheel.rotation.x+=forwardSpeed*dt*1.8;w.pivot.rotation.y=w.z<0?steer*.28:0;});
 const attr=dust.geometry.attributes.position as THREE.BufferAttribute;
 for(let i=0;i<dustCount;i++){const k=i*3;if(attr.array[k+1]<-50||Math.random()<Math.min(.24,currentSpeed*.0009)){const p2=new THREE.Vector3((Math.random()-.5)*2,.18,1.5).applyQuaternion(visual.quaternion).add(visual.position);attr.array[k]=p2.x;attr.array[k+1]=p2.y;attr.array[k+2]=p2.z;dustVelocity[i].set((Math.random()-.5)*1.8,.5+Math.random()*1.4,Math.random()*2).applyQuaternion(visual.quaternion);}else{attr.array[k]+=dustVelocity[i].x*dt;attr.array[k+1]+=dustVelocity[i].y*dt;attr.array[k+2]+=dustVelocity[i].z*dt;dustVelocity[i].y-=.85*dt;if(attr.array[k+1]>7)attr.array[k+1]=-100;}}attr.needsUpdate=true;
 rivals.forEach((g,i)=>{const t=(elapsed*(.018+i*.004)+.18+i*.32)%1,p3=track.getPointAt(t),tan=track.getTangentAt(t);g.position.set(p3.x+(i?3:-3),.25,p3.z);g.rotation.y=Math.atan2(-tan.x,-tan.z);});
 checkpoints.forEach(c=>{if(!c.hit&&Math.abs(p.z-c.point.z)<5&&Math.abs(p.x-c.point.x)<13){c.hit=true;checkpointCount++;ui.cp.textContent=checkpointCount+' / 6';ui.progress.style.width=(checkpointCount/6*100)+'%';ui.message.textContent=checkpointCount===6?'FINISH LINE AHEAD':'CHECKPOINT CLEARED';toast('CHECKPOINT '+checkpointCount+' / 6');if(checkpointCount===6){finished=true;ui.finish.classList.remove('hidden');ui.pause.classList.add('hidden');ui.finalTime.textContent='Your time: '+formatTime(elapsed);}}});
 if(p.y<-8){car.setTranslation({x:0,y:3,z:p.z-3},true);car.setLinvel({x:0,y:0,z:0},true);toast('VEHICLE RECOVERED');}
 ui.speed.textContent=String(Math.round(currentSpeed)).padStart(3,'0');ui.gear.textContent=currentSpeed<2?'N':currentSpeed<35?'1':currentSpeed<70?'2':currentSpeed<110?'3':'4';ui.timer.textContent=formatTime(elapsed);updateAudio(currentSpeed,!!gas);
}
function cameraUpdate(dt:number){const p=car.translation(),r=car.rotation(),q=new THREE.Quaternion(r.x,r.y,r.z,r.w);let offset:THREE.Vector3,look:THREE.Vector3;if(cameraMode===0){offset=new THREE.Vector3(0,5.3,11.5);look=new THREE.Vector3(0,1.25,-5.5);}else if(cameraMode===1){offset=new THREE.Vector3(0,3.2,7.4);look=new THREE.Vector3(0,1.2,-5.5);}else{offset=new THREE.Vector3(0,1.8,-.25);look=new THREE.Vector3(0,1.65,-15);}const base=new THREE.Vector3(p.x,p.y,p.z);camera.position.lerp(base.clone().add(offset.applyQuaternion(q)),1-Math.pow(.001,dt));camera.lookAt(base.clone().add(look.applyQuaternion(q)));camera.fov=THREE.MathUtils.damp(camera.fov,62+Math.min(currentSpeed*.09,10),3,dt);camera.updateProjectionMatrix();}
const clock=new THREE.Clock();function frame(){requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.04);causticMaterial.uniforms.uTime.value+=dt;fogMaterial.uniforms.uTime.value+=dt;update(dt);cameraUpdate(dt);if(composer)composer.render();else renderer.render(scene,camera);}camera.position.set(0,7,118);camera.lookAt(0,1,105);frame();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer?.setSize(innerWidth,innerHeight);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started&&!paused&&!finished)togglePause();});
await new Promise(resolve=>setTimeout(resolve,850));ui.loading.classList.add('done');
