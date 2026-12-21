import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";

export async function loadPiece(bytes){
  const manager=new T.LoadingManager();
  manager.setURLModifier(()=>{throw Error("Embedded geometry only")});
  const {scene}=await new GLTFLoader(manager).parseAsync(bytes,"");
  const mesh=scene.children[0];
  if(!mesh.material.isMeshBasicMaterial || !mesh.geometry.attributes._palette)throw Error("Unlit furniture required");
  return mesh;
}

// All lighting is baked. Changing the environment only selects stored RGB values.
export function applyPalette(mesh,colors,stride,index){
  const palette=new Float32Array(stride);
  const color=new T.Color();
  for(let k=0;k<stride;k+=3){
    const i=index*stride+k;
    color.setRGB(colors[i]/255,colors[i+1]/255,colors[i+2]/255,T.SRGBColorSpace).toArray(palette,k);
  }
  const g=mesh.geometry,codes=g.attributes._palette;
  if(!(g.attributes.color.array instanceof Float32Array)){
    g.setAttribute("color",new T.BufferAttribute(new Float32Array(codes.count*3),3));
  }
  const tint=g.attributes.color;
  for(let i=0;i<codes.count;i++){
    const at=codes.getX(i)*3;
    tint.setXYZ(i,palette[at],palette[at+1],palette[at+2]);
  }
  tint.needsUpdate=true;
}
