// Offline only. Run node bake.mjs <scratch directory> [item IDs] with sharp and Blender.
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {writeFileSync} from "node:fs";
import {holidayModel,ids} from "./models.mjs";
const sharp=createRequire(import.meta.url)("sharp");
const dir=fileURLToPath(new URL(".",import.meta.url));
const [scratch,...selection]=process.argv.slice(2);
const items=selection.length?selection:ids;
for(const id of items){
  const model=holidayModel(id);
  model.updateMatrixWorld();
  const data=model.children.map(o=>{
    const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
    return {color:o.material.color.toArray(),surface:o.material.name,
      vertices:Array.from(g.attributes.position.array),normals:Array.from(g.attributes.normal.array),
      indices:g.index?Array.from(g.index.array):null};
  });
  writeFileSync(join(scratch,id+".json"),JSON.stringify(data));
}
execFileSync(process.env.BLENDER??"blender",["-b","--factory-startup","-t","7","--python-exit-code","1",
  "-P",join(dir,"studio.py"),"--",scratch,...items],{stdio:"inherit"});
for(const id of items){
  await sharp(join(scratch,id+".png")).resize(384).webp({quality:91}).toFile(join(dir,id+".webp"));
}
