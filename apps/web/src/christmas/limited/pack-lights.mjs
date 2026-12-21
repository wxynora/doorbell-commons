// Offline glow pass on transparent Blender layers.
import {createRequire} from "node:module";
import {join} from "node:path";
import {readdirSync} from "node:fs";
const dir=process.argv[2], sharp=createRequire(import.meta.url)("sharp");
for(const name of readdirSync(dir).filter(n=>/^(street|map)-[a-z-]+\.png$/.test(n))){
 const {data,info}=await sharp(join(dir,name)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const {width,height}=info;
 const light=Buffer.alloc(width*height);
 for(let i=0;i<light.length;i++){
   light[i]=Math.max(0,(data[4*i]-205)/50)*Math.min(1,data[4*i+1]/183)*data[i*4+3];
 }
 const blur=r=>sharp(light,{raw:{width,height,channels:1}}).blur(r).greyscale().raw().toBuffer();
 const [near,far]=await Promise.all(name.startsWith("map")?[blur(3),blur(9)]:[blur(6),blur(17)]);
 for(let i=0;i<light.length;i++){
   const a=data[4*i+3]/255;
   const halo=(1-a)*Math.min(.78,(near[i]*1.38+far[i]*1.74)/255);
   if(!halo)continue;
   for(let j=0;j<3;j++)data[4*i+j]=(data[4*i+j]*a+[255,164,58][j]*halo)/(a+halo);
   data[4*i+3]=255*(a+halo);
 }
 await sharp(data,{raw:{width,height,channels:4}}).webp({quality:91,alphaQuality:94}).toFile(new URL(name.replace(".png",".webp"),import.meta.url).pathname);
}
