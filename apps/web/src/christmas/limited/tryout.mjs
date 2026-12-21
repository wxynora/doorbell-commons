import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";

export async function loadPiece(bytes){
  const manager=new T.LoadingManager();
  manager.setURLModifier(()=>{throw Error("Embedded geometry only")});
  const {scene}=await new GLTFLoader(manager).parseAsync(bytes,"");
  const mesh=scene.children[0];
  if(!mesh.material.isMeshBasicMaterial || !mesh.geometry.attributes._palette)throw Error("Unlit furniture required");
  const original=mesh.material;
  mesh.material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader="attribute float _glow; varying float warmWindow;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nwarmWindow=_glow;");
    shader.fragmentShader="varying float warmWindow;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\ntotalEmissiveRadiance+=warmWindow*vec3(1.05,.61,.19)+diffuseColor.rgb*vec3(.032,.029,.022);");
  };
  original.dispose();
  return mesh;
}

// Ambient shading and snow are baked. Garden lights use the packed normals.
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
