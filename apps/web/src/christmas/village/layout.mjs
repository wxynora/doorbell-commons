// Offline only. Sample the existing village geometry without packaging household identities.
import * as T from 'three';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const read = file=>execFileSync('git',['show','origin/main:apps/web/src/farm/scenes/village/'+file],{encoding:'utf8'});
const plan=await import('data:text/javascript;base64,'+Buffer.from(read('plan.js')).toString('base64'));
const {villageLots:lots,riverPoints,riverProfile,villageBridge,terrainHeight}=plan;
const runtime=read('runtime.js');
const section=(a,b)=>{
  const start=runtime.indexOf(a), end=runtime.indexOf(b,start);
  if(start<0||end<0)throw Error('Recheck upstream village geometry');
  return runtime.slice(start,end);
};
// Only extract the pure layout routines from the locally tracked release.
const source=section('function planWalkways','export function createVillage')+
  section('const curve=new T.CatmullRomCurve3(riverPoints','const terrain=geometry')+
  'const heights=[]; const pos={getY:i=>heights[i]??=surfaceHeight(-100+(i%73)*200/72,-77.5+Math.floor(i/73)*155/56)};'+
  section('const groundRay=', 'function ribbon(')+
  'return {surfaceHeight,curve,network:planWalkways(lots,distantGround,creekSamples)}';
const {surfaceHeight,curve,network}=Function('T','lots','riverPoints','riverProfile','villageBridge','terrainHeight',source)(T,lots,riverPoints,riverProfile,villageBridge,terrainHeight);
if(network.missing.length) throw Error('Disconnected roads');
const grid=Array.from({length:157},(_,j)=>Array.from({length:201},(_,i)=>+surfaceHeight(i-100,j-78).toFixed(3)));
// Load the original builders from the local release, without a checkout or a live farm.
import {registerHooks} from 'node:module';
import {join,dirname} from 'node:path';
const prefix=new URL('./field-models/',import.meta.url).href;
registerHooks({
  resolve(spec,ctx,next) {
    if (spec.startsWith(prefix) || (ctx.parentURL?.startsWith(prefix) && spec.startsWith('.')))
      return {shortCircuit:true,url:new URL(spec,ctx.parentURL).href};
    return next(spec,ctx);
  },
  load(url,ctx,next) {
    if (!url.startsWith(prefix)) return next(url,ctx);
    const path='origin/main:apps/web/src/farm/scenes/field/models/'+url.slice(prefix.length);
    return {shortCircuit:true,format:'module',source:execFileSync('git',['show',path],{encoding:'utf8'})};
  }
});
const {createFairytaleHouse}=await import(prefix+'fairytale-house.mjs');
const {createHouseStudy}=await import(prefix+'local-house-upgrades.js');
const {palette}=await import(prefix+'primitives.js');
const {setWinter}=await import(prefix+'fairytale-snow-cover.mjs');
const {setHouseNight}=await import(prefix+'fairytale-model-kit.mjs');
const {setRoseTreehouseNight}=await import(prefix+'rose-treehouse.mjs');
const output=process.argv[2];
const catalog=execFileSync('git',['show','origin/farm:dist/domain/farm-decoration/catalog.js'],{encoding:'utf8'});
const styles=['classic1','classic2','classic3','pumpkin','stump','mushroom','rose_cottage','witch_pumpkin'];
function bake(style) {
  if (!style.startsWith('classic') && !catalog.includes('"house_'+style+'"')) throw Error(style);
  const parent=new T.Group();
  const house=style.startsWith('classic')?createHouseStudy(parent,palette(),Number(style.at(-1))):createFairytaleHouse(parent,style);
  setWinter(house,true);
  if(style==='rose_cottage') setRoseTreehouseNight(house,true);
  else setHouseNight(house,true);
  parent.updateMatrixWorld(true);
  const points=[],faces=[],slots=[],colors=new Map(),bounds=new T.Box3();
  const vertex=new T.Vector3(),matrix=new T.Matrix4();
  parent.traverseVisible(o=>{
    if(!o.isMesh) return;
    const g=o.geometry, position=g.attributes.position;
    const count=o.isInstancedMesh?o.count:1;
    for(let instance=0;instance<count;instance++){
      if(o.isInstancedMesh){o.getMatrixAt(instance,matrix);matrix.premultiply(o.matrixWorld);}
      else matrix.copy(o.matrixWorld);
      const flip=matrix.determinant()<0;
      const start=points.length/3;
      for(let i=0;i<position.count;i++){
        vertex.fromBufferAttribute(position,i).applyMatrix4(matrix);
        bounds.expandByPoint(vertex);
        points.push(vertex.x,-vertex.z,vertex.y);
      }
      const ranges=Array.isArray(o.material)?g.groups:[{start:0,count:g.index?.count??position.count}];
      for(const range of ranges){
        const m=Array.isArray(o.material)?o.material[range.materialIndex]:o.material;
        if(!m.visible || m.opacity<.4)continue;
        const glow=o.userData.windowGlow || m.userData.windowGlow || (m.emissiveIntensity>0 && m.emissive?.getHex());
        const color=glow?'window':m.color.getHexString();
        if(!colors.has(color)) colors.set(color,colors.size);
        const index=i=>start+(g.index?g.index.getX(i):i);
        for(let j=range.start;j<range.start+range.count;j+=3){
          faces.push(index(j),index(j+(flip?2:1)),index(j+(flip?1:2)));
          slots.push(colors.get(color));
        }
      }
    }
  });
  const files=[new Float32Array(points),new Uint32Array(faces),new Uint32Array(slots)];
  writeFileSync(join(dirname(output),style+'.bin'),Buffer.concat(files.map(a=>Buffer.from(a.buffer))));
  console.log(style,slots.length,bounds.min.toArray().map(x=>x.toFixed(1)),bounds.max.toArray().map(x=>x.toFixed(1)));
  return {colors:[...colors.keys()],vertices:points.length/3,triangles:slots.length};
}
const models=Object.fromEntries(styles.map(style=>[style,bake(style)]));
// Anonymous local exhibit, never a claim about residents' equipped styles.
const exhibit=[1,4,6,0,3,4,3,6,2,6,3,1,0,7,5,7,2];
const homes=lots.map(({x,z,yaw},i)=>[x,z,yaw,styles[exhibit[i]]]);
writeFileSync(output,JSON.stringify({grid,homes,models,water:curve.getPoints(144).map(p=>p.toArray()),bridge:villageBridge,paths:network.paths,widths:network.widths}));
console.log(homes.map(([x,z,a,s])=>[x,z,a.toFixed(2),s]));
