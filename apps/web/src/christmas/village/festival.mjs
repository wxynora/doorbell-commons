// Frame-accurate offline staging. All movement is driven by film time, never browser time.
import * as T from './three.module.js';
const [plan,records,bytes]=await Promise.all(['plan.json','town.json','town.bin'].map(async path=>{
  const r=await fetch(path);return path.endsWith('bin')?r.arrayBuffer():r.json();
}));
const W=1024,H=720,scene=new T.Scene(),cam=new T.PerspectiveCamera(40,W/H,.09,450);
const gpu=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
gpu.setSize(W,H);gpu.setClearColor(0,0);
const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
const ctx=canvas.getContext('2d');
const {sin,cos,PI,exp,abs,max,min,pow,sqrt}=Math, tau=2*PI;
const clamp=x=>max(0,min(1,x)), mix=(a,b,t)=>a+(b-a)*t;
function ease(t){t=clamp(t);return t*t*(3-2*t)}
let seed=238;
function rand(){seed=16807*seed%2147483647;return seed/2147483647}
const V=(...a)=>new T.Vector3(...a);
const actors={},joints={},lights=[],mats=[];
const grp=()=>new T.Group();
function getActor(who){
 if(!actors[who]){
  actors[who]=grp();scene.add(actors[who]);joints[who]={};
 }
 return actors[who];
}
const sun=new T.DirectionalLight(0xffe6bc,2.07);
sun.position.set(-32,64,38);
const moon=new T.HemisphereLight(0xacc6ff,0x635576,1.37);
const rim=new T.DirectionalLight(0x94bcff,1.48);rim.position.set(22,30,-70);
const key=new T.PointLight(0xffbb6c,42,13);
scene.add(sun,moon,rim,key);
scene.fog=new T.FogExp2(0x334c78,.011);
let offset=0;
for(const [name,n,count,pivot] of records){
 const data=new Float32Array(bytes,offset,n*7);offset+=n*28;
 const idx=new Uint32Array(bytes,offset,count);offset+=count*4;
 const positions=new Float32Array(n*3),colors=new Float32Array(n*3),emit=new Float32Array(n);
 let glow=false;
 for(let i=0;i<n;i++){
  for(let c=0;c<3;c++){
   positions[3*i+c]=data[7*i+c]-(pivot?.[c]||0);
   colors[3*i+c]=data[7*i+3+c];
  }
  emit[i]=data[i*7+6];if(emit[i])glow=true;
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(positions,3));
 g.setAttribute('color',new T.BufferAttribute(colors,3));
 g.setIndex(new T.BufferAttribute(idx,1));g.computeVertexNormals();
 const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 if(glow){
  g.setAttribute('lit',new T.BufferAttribute(emit,1));
  const intensity={value:1};mats.push([intensity,name]);
  m.onBeforeCompile=s=>{
   s.uniforms.power=intensity;
   s.vertexShader='attribute float lit; varying float lamp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlamp=lit;');
   s.fragmentShader='varying float lamp;uniform float power;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lamp*power*vec3(2.6,1.15,.38);');
  };
 }
 const mesh=new T.Mesh(g,m);
 if(pivot){
  const [who,part]=name.split('/');
  mesh.position.set(...pivot);
  if(who==='props'){actors[part]=mesh;scene.add(mesh)}
  else{
   getActor(who).add(mesh);joints[who][part]=mesh;
   if(part.startsWith('ear'))joints[who].head.attach(mesh);
  }
 }else scene.add(mesh);
}
const cast=['南枝','冬青','泊泊','迟迟','砂砂','灰背','鹤姨'];
const [Nan,Dong,Bo,Chi,Sha,Hui,He]=cast;
function ground(x,z){return plan.grid[Math.round(z)+78][Math.round(x)+100]}
function at(who,x,z,a=0,y=ground(x,z),s=1){
 const obj=actors[who];obj.visible=true;obj.position.set(x,y,z);obj.rotation.set(0,a,0);obj.scale.setScalar(s);return obj;
}
const shadows={};
const texture=document.createElement('canvas');texture.width=texture.height=128;
const tc=texture.getContext('2d'),grad=tc.createRadialGradient(64,64,0,64,64,64);
grad.addColorStop(0,'#000b');grad.addColorStop(.42,'#0006');grad.addColorStop(1,'#0000');
tc.fillStyle=grad;tc.fillRect(0,0,128,128);
const shadowMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(texture),transparent:true,depthWrite:false});
function shade(x,y,z,w,h){
 const o=new T.Mesh(new T.PlaneGeometry(w,h),shadowMat);
 o.rotation.x=-PI/2;o.position.set(x,y,z);scene.add(o);return o;
}
for(const name of cast)shadows[name]=shade(0,0,0,2.86,1.83);
for(const [x,z] of plan.homes)shade(x,ground(x,z)+.25,z,18,15);
shade(-7,1.05,38,15,13);
const amber='#ffbd51',ivory='#fff19a',mint='#64e8ef',rose='#ff5166';
function bulb(x,y,z,size=.12,col=amber,group='street'){lights.push({x,y,z,size,col,group,k:rand()})}
for(const [j,path] of plan.paths.entries())for(let q=1;q<path.length;q++){
 const [x,z]=path[q-1],[u,v]=path[q],d=Math.hypot(u-x,v-z);
 for(let i=0;i<d;i+=1.52)for(const side of [-1,1]){
  const a=side*plan.widths[j]*.46/d;
  const X=mix(x,u,i/d)-(v-z)*a,Z=mix(z,v,i/d)+(u-x)*a;
  bulb(X,ground(X,Z)+.53,Z,.116,i%5===0?ivory:amber);
 }
}
for(const [x,z,yaw,style] of plan.homes){
 const h=ground(x,z);
 for(const side of [-1,1])for(let i=0;i<14;i++){
  const u=side*(2+i*.37);
  bulb(x+u*cos(yaw)+8*sin(yaw),h+1.64-.49*sin(PI*i/13),z+8*cos(yaw)-u*sin(yaw),.145,i%4?ivory:rose);
 }
 for(let i=0;i<46;i++){
  const a=i*tau/46;
  const r=style==='stump'?4.25:4.66;
  bulb(x+r*cos(a),h+(style==='classic3'?7:5.37)+.38*cos(6*a),z+r*sin(a),.118,i%4===0?rose:amber);
 }
}
for(let i=0;i<plan.water.length-1;i++){
 const [x,y,z]=plan.water[i],[u,,v]=plan.water[i+1],r=3.6/Math.hypot(u-x,v-z);
 for(const s of [-1,1])bulb(x-s*r*(v-z),y+1,z+s*r*(u-x),.154,i%3?mint:ivory,'river');
 if(i%3===0)bulb(x+sin(i)*1.8,y+.45,z,.19,amber,'river');
}
for(let i=0;i<50;i++)for(const s of [-1,1]){
 const u=i/49;
 bulb(3-2*u+2*s,4.99-.53*u+1.42*sin(u*PI),12+19*u,.094,i%4?ivory:rose,'river');
}
for(let j=0;j<9;j++)for(let i=0;i<40;i++){
 const a=i*tau/40,r=5.18-.44*j;
 bulb(-7+r*cos(a),3.39+j*1.24+.33*cos(6*a+j),38+r*sin(a),.146,i%3?ivory:rose,'tree');
}
const star=V(-7,17.91,38);
const screen=V(),fwd=V();
function project(x,y,z){
 screen.set(x,y,z).applyMatrix4(cam.matrixWorldInverse);
 const d=-screen.z;
 if(d<.6)return null;
 screen.applyMatrix4(cam.projectionMatrix);
 if(abs(screen.x)>1.21||abs(screen.y)>1.21)return null;
 return [(1+screen.x)*W/2,(1-screen.y)*H/2,990/d];
}
const halos={};
function halo(x,y,r,c,power){
 if(power<=0||r<.24)return;
 if(!halos[c]){
  const tex=document.createElement('canvas');tex.width=tex.height=96;
  const g=tex.getContext('2d'),a=g.createRadialGradient(48,48,0,48,48,48);
  for(const [pos,alpha] of [[0,'ff'],[.09,'de'],[.17,'61'],[.45,'1a'],[1,'00']])a.addColorStop(pos,c+alpha);
  g.fillStyle=a;g.fillRect(0,0,96,96);halos[c]=tex;
 }
 ctx.globalAlpha=clamp(power);ctx.drawImage(halos[c],x-r,y-r,r*2,r*2);
}
// Use depth-tested points so lanterns never bleed through a face or a roof.
const dots=new T.BufferGeometry();
dots.setAttribute('position',new T.Float32BufferAttribute(lights.flatMap(l=>[l.x,l.y,l.z]),3));
dots.setAttribute('tint',new T.Float32BufferAttribute(lights.flatMap(l=>new T.Color(l.col).toArray()),3));
dots.setAttribute('size',new T.Float32BufferAttribute(lights.map(l=>l.size),1));
const power=new T.BufferAttribute(new Float32Array(lights.length),1);
dots.setAttribute('power',power);
scene.add(new T.Points(dots,new T.ShaderMaterial({
 transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`attribute vec3 tint;attribute float size,power;varying vec3 c;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
 gl_PointSize=clamp(size*11400./-p.z,12.,112.);c=pow(tint,vec3(.74))*power;}`,
 fragmentShader:`varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;
 gl_FragColor=vec4(c*(1.4*exp(-d*d*94.)+.46*exp(-d*4.)+.08*max(0.,1.-d)),1.);}`
})));
const snow=Array.from({length:480},()=>[rand()*W,rand()*H,rand()**3,rand()*12]);
const stars=Array.from({length:620},()=>[rand()*W,rand()*H*.76,rand()]);
function sky(t){
 const gradient=ctx.createLinearGradient(0,0,0,H*.65);
 gradient.addColorStop(0,'#081331');gradient.addColorStop(.55,'#21345f');gradient.addColorStop(1,'#b588a4');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
 ctx.globalCompositeOperation='lighter';
 for(const [x,y,r] of stars)halo(x,y,1+r*4,ivory,.55+.33*sin(t*2+x));
 for(let x=0;x<W;x+=3){
  const a=77+sin(x*.008+t*.59)*40+21*sin(t*.4+x*.014);
  const g=ctx.createLinearGradient(x,a-93,x,a+85);
  g.addColorStop(0,'#1bfeeb00');g.addColorStop(.69,'#28d7bd45');g.addColorStop(1,'#5554ff00');
  ctx.fillStyle=g;ctx.globalAlpha=.63+.21*sin(x*5)+.16*sin(x*.12+t);ctx.fillRect(x,0,3,270);
 }
 ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}
function look(x,y,z,X,Y,Z,fov=40){
 cam.position.set(x,y,z);cam.lookAt(X,Y,Z);cam.fov=fov;cam.updateProjectionMatrix();cam.updateMatrixWorld();
}
const party=[Chi,Nan,Sha,Hui,Bo,Dong,He];
function group(t,back=false){
 party.forEach((who,j)=>{
  const x=-8.7+1.81*(j-3),z=48.7-.102*(j-3)**2;
  const a=back?PI-.12*(j-3):-.115*(j-3);
  at(who,x,z,a,ground(x,z)+.13,who===Sha?.85:who===Hui?1.13:1);
 });
}
function pose(t){
 for(const obj of Object.values(actors))obj.visible=false;
 for(const [i,name] of cast.entries()){
  for(const [part,mesh] of Object.entries(joints[name])){
   mesh.rotation.set(0,0,0);
   if(part==='head')mesh.rotation.set(.05*sin(3*t+i),.122*sin(t*2+i),.054*sin(2*t+i));
   if(part.startsWith('arm'))mesh.rotation.x=-.137+.121*sin(t*4+i);
  }
 }
 const wave=(who,s,v)=>{const arm=joints[who]['arm'+s];arm.rotation.z=s*v;arm.rotation.x=-v*.44};
 const hop=(who,age,duration,h)=>{const u=clamp(age/duration);actors[who].position.y+=4*h*u*(1-u)};

 let mist=.011;
 if(t<2.2){
  const q=ease(t/2.2);look(-21+10*q,22-9*q,80-18*q,-7,10,37,43);
 }else if(t<7.8){
  const shot=Math.min(7,Math.floor((t-2.2)/.7)),q=(t-2.2)/.7-shot;
  const [x,z,a]=plan.homes[[0,14,11,4,8,13,5,7][shot]],h=ground(x,z),angle=a-.17+.36*q;
  look(x+sin(angle)*20,h+(shot===1?16.2:9.5)-2*q,z+cos(angle)*20,x,h+4.78,z,40);
 }else if(t<10){
  const q=(t-7.8)/2.2;
  const x=-19.11+1.4*ease(q);
  at('truck',x-2,47,0,.13,1.1);
  at(Hui,x+.83,47.87,-.34,.114+.048*abs(sin(10*t)));
  for(const s of [-1,1])joints[Hui]['foot'+s].rotation.x=s*.55*sin(t*10);
  at(Chi,-13.7-q*2,47.68,-.45,.26+.096*abs(sin(t*10)));
  wave(Chi,1,.94);wave(Hui,1,1.6+.36*sin(11*t));
  for(const s of [-1,1])joints[Chi]['foot'+s].rotation.x=s*.66*sin(t*10);
  look(-19+4*q,3.04,57,-17.2+.44*q,1.76,47,36);
 }else if(t<12.2){
  const q=(t-10)/2.2;
  at('bench',-3.7,46,0,.53);
  at(He,-5.91,46.7,.56,.41);wave(He,1,.83-.52*q);
  at('blanket',-4.49+.84*ease(q*1.66),46,0,1.29-.76*ease(q*1.66));
  at(Nan,-2.46,47.34,-.32,.75);
  wave(Nan,-1,1.46+.71*sin(PI*q));hop(Nan,q-.19,.52,.47);
  look(-3.11-2*q,3.61,54,-4.24,2.49,46.65,36);
 }else if(t<14.4){
  const q=(t-12.2)/2.2;
  at('kiosk',-15,45.2,0,.12);
  at(Dong,-15,44.5,0,.48);wave(Dong,1,.61+.16*sin(4*t));
  at(Sha,-12.63,45.45,-.81,.26,.87);
  look(-13.63-1.56*q,3.08,51,-14.41,1.95,45.05,35);
 }else if(t<16.7){
  const q=(t-14.4)/2.3;
  at(Bo,1.21,21.5,-1.98,4.69);
  joints[Bo].head.rotation.x=.34-.29*q;
  look(-6+3*q,8.31+.7*q,18-3.1*q,1.12,6.17,21.6,37);
 }else if(t<21.8){
  group(t);
  if(t<19.7){
   const n=Math.floor(t-16.7),age=t-16.7-n;
   at(String(3-n),-10.51,49.28,0,3.43+.15*sin(PI*age)).rotation.z=.075*sin(t*8);
   wave(Sha,1,2.18);wave(Hui,-1,1.77+.38*sin(12*t));
   const q=ease((t-16.7)/3);
   look(-9.95-.45*q,3.2,60.75-4.21*q,-10.34,2.21,48.5,34);
  }else{
   const q=t-19.7;
   for(const name of cast)joints[name].head.rotation.x=-.363*ease(q*3);
   for(const s of [-1,1]){
    joints[Chi]['ear'+s].rotation.z=s*1.61*sin(PI*clamp(q/.72));
    wave(Nan,s,1.82);
   }
   hop(Nan,q-.15,.73,.91);hop(Nan,q-1,.68,.59);
   look(-12.39+2.6*q,2.66,54.66+2.59*q,-12.42+1.93*q,2,48.2,38);
  }
 }else if(t<25.5){
  group(t,true);
  const q=ease((t-21.8)/3.7);
  look(-9-17*sin(q*2.6),2.71+19.45*q,55+14*q,-7,3.03+10.73*q,39,48);
 }else if(t<32.6){
  group(t,true);
  const q=1-(1-clamp((t-25.5)/3.74))**2;
  mist=mix(.011,.0027,ease((t-25.5)/1.25));
  look(-17.765+13*q,22.16+83*q,69+71*q,-7+7*q,13.76-7*q,39-46*q,48+3*q);
 }else{
  const q=(t-32.6)/2.4;
  at('bench',-8.21,48,0,.25,1.38);at('blanket',-8.21,48,0,.47,1.38);
  at(Nan,-9.35,49.66,.61,.54);at(Bo,-7.11,49.66,-.64,.54);
  at(Chi,-11.11,48.67,.64,.23);at(Dong,-5.26,48.69,-.64,.39);
  at(He,-12.87,48.12,.73,.22);at(Hui,-3.41,48.19,-.78,.78);
  at(Sha,-8.31,46.91,0,1.42,.9);
  wave(Nan,1,.88-.7*ease(1.6*q));wave(Bo,-1,.48+.46*ease(1.6*q));
  at('gift',-8.78+1.22*ease(1.65*q),50.28,0,1.43+.21*sin(PI*q));
  look(-8.55+q,3.21,60.71+2*q,-8.11,2.08,48.9,35);
 }
 scene.fog.density=mist;
 key.position.copy(cam.position).lerp(cam.getWorldDirection(fwd).multiplyScalar(5).add(cam.position),.76);key.position.y+=1.61;
 for(const name of cast){
  const a=actors[name],s=shadows[name];s.visible=a.visible;
  s.position.copy(a.position);s.position.y+=.068;
 }
}
function lightScene(t){
 const night=ease((t-1.2)/6),all=ease((t-24)/2);
 for(const [i,name] of mats)i.value=name.startsWith('tree')?ease((t-21.9)/2):.04+.9*night;
 for(let i=0;i<lights.length;i++){
  const l=lights[i];
  const v=l.group==='tree'?ease((t-21.88-l.y*.143)*2.7):l.group==='river'?ease(t-13.9):ease((t-2.1-.041*(80-l.z))*1.9);
  power.array[i]=v*(.94+.22*sin(t*3+l.k*20)+all*.36);
 }
 power.needsUpdate=true;
 const far=ease((t-23.8)/3)*(1-ease((t-32.1)/.5));
 const flash=flashes(t);
 moon.intensity=(.6+.41*night)*(1-.64*far)+flash*.56;
 sun.intensity=(.49+night*1.06)*(1-.76*far)+flash*.97;
 rim.intensity=1.02-.67*far+flash*1.1;
 rim.color.set(t>25?0xffda98:0xbde1ff);
}
// Snow ridges and a distant pine belt hide the edge of the 17-lot terrain.
for(let layer=0;layer<3;layer++){
 const vs=[],faces=[];
 for(let j=0;j<=140;j++){
  const a=j*tau/140,r=131+layer*27,b=7+layer*14+sin(a*9+layer)*7+rand()*12;
  for(const [radius,y] of [[r-53,-11],[r,b],[r+10,b-18]])vs.push(cos(a)*radius,y,sin(a)*radius);
  if(j)for(let i=0;i<2;i++){const k=j*3+i;faces.push(k,k+1,k-3,k-3,k+1,k-2)}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vs,3));geo.setIndex(faces);geo.computeVertexNormals();
 scene.add(new T.Mesh(geo,new T.MeshLambertMaterial({color:[0x354e76,0x647ba3,0x9badc9][layer],side:T.DoubleSide,flatShading:true})));
}
const base=new T.Mesh(new T.PlaneGeometry(460,460),new T.MeshLambertMaterial({color:0x243757}));
base.rotation.x=-PI/2;base.position.y=-4;scene.add(base);
const trees=new T.InstancedMesh(new T.ConeGeometry(1,1,7),new T.MeshLambertMaterial({color:0x14374b}),1350);
const poseTree=new T.Object3D();
for(let i=0;i<450;i++){
 const a=rand()*tau,r=1+rand()*.23,x=101*r*cos(a),z=83*r*sin(a),size=10+rand()*18;
 for(let j=0;j<3;j++){
  const w=(.24-.046*j)*size;
  poseTree.scale.set(w,.68*size,w);poseTree.position.set(x,size*(.21+j*.201)-1,z);poseTree.updateMatrix();trees.setMatrixAt(i*3+j,poseTree.matrix);
 }
}
scene.add(trees);
window.draw=t=>{
 pose(t);lightScene(t);
 sky(t);gpu.render(scene,cam);ctx.drawImage(gpu.domElement,0,0);
 ctx.globalCompositeOperation='lighter';
 effects(t);
 if(t>23 && t<32.6){
  const p=project(...star.toArray());if(p)halo(p[0],p[1],106,amber,.98);
 }
 for(const [x,y,k,phase] of snow)halo((x+14*t+sin(t+phase)*13+W)%W,(y+t*(24+66*k))%H,1.87+8*k,'#eeffff',.56);
 ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;

 const vignette=ctx.createRadialGradient(W/2,H*.47,H*.29,W/2,H*.47,W*.68);
 vignette.addColorStop(0,'#190f2900');vignette.addColorStop(1,'#0a0c30a6');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
 return canvas.toDataURL('image/jpeg',.955);
};

const shows=[
 [19.82,485,-96,230,amber],[23.89,543,85,130,ivory],
 [26.48,523,119,149,amber],[27.42,202,172,126,rose],[27.91,806,219,148,mint],
 [28.7,390,100,101,'#ff91a7',5],[29.02,629,115,119,'#ade9ff',6],
 [29.61,109,223,111,ivory],[29.88,918,160,133,rose],
 [30.47,512,126,232,'#ffb347',1]
];
function flashes(t){return shows.reduce((s,[time])=>s+(t>=time?exp((time-t)*4.5):0),0)}
const sparks=Array.from({length:320},()=>[rand()*tau,rand(),rand(),rand()]);
function stroke(ax,ay,bx,by,col,w,p){
 ctx.globalAlpha=clamp(p);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();
}
function hand(who,s){
 const obj=joints[who]['arm'+s];
 return project(...obj.localToWorld(V(s*.099,-.42,.468)).toArray());
}
function effects(t){
 if(t>=10&&t<12.2){
  const s=ease((t-10.65)*5);
  const anchor=hand(Nan,-1),left=project(-5.98,3.91,47.39);
  if(anchor && left){
   let prev=left;
   for(let j=0;j<=14;j++){
    const u=j/14;
    const p=[mix(left[0],anchor[0],u),mix(left[1],anchor[1],u)+43*sin(u*PI)];
    stroke(prev[0],prev[1],p[0],p[1],'#cc8045',1.7,.83);
    halo(p[0],p[1],32,j%3?ivory:rose,.24+s);
    prev=p;
   }
  }
 }
 if(t>=12.2&&t<14.4){
  for(const x of [-16.21,-15.64,-14.34,-13.78])for(let j=0;j<11;j++){
   const q=(j/11+t*.88)%1,p=project(x+.054*sin(q*8+x),1.76+q*.74,45.23);
   if(p)halo(p[0],p[1],15+q*18,'#ffe3c7',.148*(1-q));
  }
 }
 if(t>=14.4&&t<16.7){
  for(let j=0;j<12;j++){
   const p=project(-3+sin(j)*1.5,1.3,16+j*.968);
   if(p)halo(p[0],p[1],21,amber,.92);
  }
 }
 if(t>23.36&&t<25.7){
  const p=project(...star.toArray()),u=t-23.36;
  if(p)for(const [a,r,h] of sparks){
   const d=(1-exp(-u*1.3))*(80+r*391);
   halo(p[0]+cos(a)*d,p[1]+sin(a)*d+55*u*u,3+8*h,ivory,(1-u/2.34)*.9);
  }
 }
 for(const [when,x,y,r,col,kind] of shows){
  const age=t-when;
  if(age<-.96||age>2.2)continue;
  if(age<0){
   if(when<25)continue;
   const v=-age,px=x+(512-x)*v*.59,py=y+(506-y)*pow(v,1.36);
   stroke(px,py,px+v*(512-x)*.12,py+66*v,ivory,2,.97);halo(px,py,24,ivory,1);continue;
  }
  const willow=kind===1;
  halo(x,y,237,col,exp(-age*4));
  if(when<21)continue;
  for(let i=0;i<(willow?280:180);i++){
   let [a,b,g,h]=sparks[i];
   let radius=r*(.42+.76*sqrt(1-b*b)),life=.97+g*.71;
   if(kind>1){
    const j=i/180*kind*2,k=Math.floor(j);
    const v=k=>[cos(k*PI/kind-PI/2)*(k%2?.46:1),sin(k*PI/kind-PI/2)*(k%2?.46:1)];
    const p=v(k),q=v(k+1),dx=mix(p[0],q[0],j-k),dy=mix(p[1],q[1],j-k);
    a=Math.atan2(dy,dx);radius=r*Math.hypot(dx,dy);
   }
   if(willow){life=2+g*.54;radius=r*(.68+.46*b)}
   if(age>life)continue;
   const pos=u=>{
    const travel=radius*(1-exp(-u*(willow?1.8:3.4)));
    return [x+cos(a)*travel+u*9,y+sin(a)*travel*(willow?.69:1)+u*u*(willow?67:38)];
   };
   const [X,Y]=pos(age),p=clamp((life-age)*1.43)*(.78+.22*sin(33*age+g*60));
   const trail=willow?.51:.17;
   let ax=X,ay=Y;
   for(let j=1;j<=6;j++){
    const [bx,by]=pos(max(0,age-j*trail/6));
    stroke(ax,ay,bx,by,col,.56+h,p*(1-j/7)*.89);ax=bx;ay=by;
   }
   halo(X,Y,4+h*8,i%4?col:ivory,p);
  }
  if(when>26)for(let i=0;i<32;i++){
   const [X,Y,Z]=plan.water[64+i];
   const p=project(X,Y+.21,Z);
   if(p)halo(p[0]+2*sin(i*21+t*9),p[1],11,col,.39*exp(-age*2));
  }
 }
 if(t>=32.6){
  for(const j of [-1,1]){
   const p=j<0?hand(Chi,-1):hand(Hui,1);
   if(!p)continue;
   const x=p[0]+j*(54+24*cos(5*t)),y=p[1]-59+27*sin(5*t);
   stroke(p[0],p[1],x,y,'#d6ac72',2,.87);
   halo(x,y,52,amber,1);
   for(const [a,r] of sparks.slice(0,42)){
    const q=(r+t*2)%1;
    stroke(x+q*34*cos(a),y+q*34*sin(a)+q*q*14,x+q*42*cos(a),y+q*42*sin(a)+q*q*14,ivory,1.3,1-q);
   }
  }
 }
}
