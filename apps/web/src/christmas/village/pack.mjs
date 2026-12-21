// After layout.mjs, give Blender model.py -- plan.json followed by the names
// from node pack.mjs --names. Then run node pack.mjs <render directory> (sharp). Use render.mjs for the film.
import {createRequire} from "node:module";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const names = Array.from({length:16}, (_,mask) =>
  ["wreath","lane","post","tree"].filter((_,bit)=>mask & (1<<bit)).join("-") || "base");
const portraits=["classic1","classic2","classic3","rose_cottage","pumpkin","witch_pumpkin","stump","mushroom"];
const dir = process.argv[2];
if (dir === "--names") {
  console.log(...names,...portraits,"map");
  process.exit();
}
const sharp = createRequire(import.meta.url)("sharp");
const out = fileURLToPath(new URL(".",import.meta.url));
const width=1024, height=720;
const raw={width,height,channels:3};
const clamp = x => Math.min(255,Math.max(0,x));

// Transparent camera background on portrait passes keeps the map boundary out of the sky.
function nightSky() {
  const rgb=Buffer.alloc(width*height*3);
  for (let y=0,i=0;y<height;y++) for(let x=0;x<width;x++){
    const horizon=Math.min(1,y/220);
    const arc=52+28*Math.cos(x/190)+8*Math.sin(x/51);
    const ribbon= Math.exp(-Math.abs(y-arc)/32)*(.65+.13*Math.cos(x/7)+.22*Math.cos(x/31));
    rgb[i++]=16+46*horizon+12*ribbon;
    rgb[i++]=34+49*horizon+91*ribbon;
    rgb[i++]=77+61*horizon+61*ribbon;
  }
  let state=89;
  for(let n=0;n<164;n++){
    state=state*16807%2147483647;
    const x=state%width;
    state=state*16807%2147483647;
    shine(rgb,x,state%260,1+state%3,.31+(state%8)/16);
  }
  return rgb;
}
async function grade(name) {
  const path=join(dir,name+".png");
  const input=portraits.includes(name)
    ? sharp(nightSky(),{raw}).composite([{input:path}])
    : sharp(path);
  const {data,info}=await input.removeAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.channels!==3 || (portraits.includes(name) && (info.width!==width || info.height!==height))) throw Error(name);
  const {width:w,height:h}=info;
  const highlights=Buffer.from(data);
  for(let i=0;i<data.length;i+=3) {
    const weight=Math.max(0,(data[i]-195)/60);
    for(let c=0;c<3;c++) highlights[i+c]*=weight;
  }
  const blur = radius => sharp(highlights,{raw:{width:w,height:h,channels:3}}).blur(radius).raw().toBuffer();
  const [near,far]=await Promise.all([blur(7),blur(29)]);
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++) {
    const edge=((x/w-.5)**2+(y/h-.53)**2);
    const shade=1-.64*edge;
    for(let c=0;c<3;c++,i++){
      const light=(near[i]*.24+far[i]*.49)*(1-data[i]/285);
      data[i]=clamp(data[i]*(shade-(2-c)*.033)+light+[3,1,9][c]);
    }
  }
  return sharp(data,{raw:{width:w,height:h,channels:3}});
}
const tiles=[];
for (const [i,name] of portraits.entries()){
  const house=await grade(name);
  tiles.push({input:await house.resize(480,338).png().toBuffer(),left:(i%4)*484,top:Math.floor(i/4)*342});
}
await sharp({create:{width:1932,height:680,channels:3,background:"#172034"}})
  .composite(tiles).webp({quality:89}).toFile(join(out,"houses.webp"));
if(process.argv.includes("--portraits")) process.exit();
for (const id of [...names.keys(),"map"]) {
  const plate=await grade(id==="map"?id:names[id]);
  await plate.clone().webp({quality:86}).toFile(join(out,id+".webp"));
}
function shine(frame,x,y,r,alpha,star=false) {
  const size=Math.ceil(r);
  for(let v=-size;v<=size;v++) for(let u=-size;u<=size;u++){
    const px=Math.round(x)+u, py=Math.round(y)+v;
    if(px<0 || px>=width || py<0 || py>=height)continue;
    const d=star ? Math.abs(u)+Math.abs(v)+Math.abs(u*v)*.6 : Math.hypot(u,v);
    const a=Math.max(0,1-d/r)*alpha;
    for(let c=0;c<3;c++){
      const i=(py*width+px)*3+c;
      frame[i]=clamp(frame[i]+a*(star?[255,215,138][c]:255-frame[i]));
    }
  }
}
