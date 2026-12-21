import * as T from "three";
import { CELL_SIZE } from "./placement-geometry.js";

export const christmasItems = {
  christmas_wreath: {name:"双铃门环",cells:[1,1]},
  christmas_stocking: {name:"壁挂暖袜",cells:[1,1]},
  christmas_lamp: {name:"星光提灯",cells:[1,1]},
  christmas_cookie: {name:"姜饼门牌",cells:[1,1]},
  christmas_friends: {name:"初雪伙伴",cells:[1,1]},
  christmas_bench: {name:"松枝长椅",cells:[2,1]},
  christmas_tree: {name:"初雪云杉",cells:[2,2]},
  christmas_clock: {name:"报时小阁",cells:[1,1]},
  christmas_hearth: {name:"苹果红壁炉",cells:[2,1]},
  christmas_swing: {name:"雪夜秋千",cells:[2,2]},
  christmas_train: {name:"礼物小火车",cells:[3,1]},
};

export function christmasPalette({season,weather,night}){
  const quarter = {spring:0,summer:1,autumn:2,winter:3}[season] ?? 1;
  const sky = ["light_snow","blizzard"].includes(weather) ? 2 :
    ["light_rain","heavy_rain","thunderstorm","freezing_rain"].includes(weather) ? 1 : 0;
  return (quarter*3+sky)*2+Number(night>=.5);
}

async function openPack(){
  const {localPack,sharedAssets,pieceBytes}=await import("../../../../christmas/limited/furniture-pack");
  const data=await localPack();
  if(!data)return null;
  const [{loadPiece,applyPalette},shared]=await Promise.all([
    import("../../../../christmas/limited/tryout.mjs"), sharedAssets(data)
  ]);
  const bitmap=await createImageBitmap(shared.atlas);
  const texture=new T.Texture(bitmap);
  texture.flipY=false;
  texture.needsUpdate=true;
  return {
    async mesh(id){
      const mesh=await loadPiece(await pieceBytes(data,id));
      mesh.material.map=texture;
      return mesh;
    },
    paint(mesh,index){applyPalette(mesh,shared.colors,shared.stride,index)},
    close(){texture.dispose();bitmap.close()}
  };
}

// Resource lifetime follows the live scene. Only visible kinds own geometry.
export function christmasScene(refresh){
  const models=new Map();
  let pack,opening,index;
  function release(entry){
    for(const child of entry.children.values())child.removeFromParent();
    entry.mesh?.geometry.dispose();
    entry.mesh?.material.dispose();
    entry.preview?.dispose();
  }
  function attach(entry,root){
    const mesh=entry.mesh.clone();
    if(entry.id==="house")mesh.userData.house=true;
    else mesh.userData.decoration=root;
    root.add(mesh);
    entry.children.set(root,mesh);
  }
  async function load(entry){
    const {id}=entry;
    const current=()=>models.get(id)===entry;
    const [w,d]=id==="house"?[4.25,3.3]:christmasItems["christmas_"+id].cells.map(n=>n*CELL_SIZE);
    try{
      const request=opening??=openPack().catch(()=>null);
      const resources=await request;
      if(!current())return;
      pack=resources;
      if(!pack)throw Error("missing pack");
      const mesh=await resources.mesh(id);
      if(!current()){mesh.geometry.dispose();mesh.material.dispose();return}
      const size=new T.Box3().setFromObject(mesh).getSize(new T.Vector3());
      const scale=Math.min(w/size.x,d/size.z);
      mesh.position.multiplyScalar(scale);
      mesh.scale.multiplyScalar(scale);
      resources.paint(mesh,index);
      entry.mesh=mesh;
    }catch{
      if(!current())return;
      const url=new URL(`../../../../christmas/limited/${id}.webp`,import.meta.url);
      const texture=new T.TextureLoader().load(url.href);
      texture.colorSpace=T.SRGBColorSpace;
      entry.preview=texture;
      const side=Math.max(w,d);
      entry.mesh=new T.Mesh(new T.PlaneGeometry(side,side),
        new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.1,side:T.DoubleSide}));
      entry.mesh.position.y=side/2;
    }
    for(const root of entry.roots)attach(entry,root);
    refresh();
  }
  function sync(world,nature){
    const next=christmasPalette(nature), changed=next!==index;
    index=next;
    const wanted=new Map();
    if(world.house.userData.houseKind==="frosting")wanted.set("house",new Set([world.house]));
    for(const root of world.decorations){
      const key=root.userData.decorationId;
      if(!Object.hasOwn(christmasItems,key))continue;
      const id=key.slice("christmas_".length);
      if(!wanted.has(id))wanted.set(id,new Set());
      wanted.get(id).add(root);
    }
    for(const [id,entry] of models){
      if(!wanted.has(id)){release(entry);models.delete(id);continue}
      entry.roots=wanted.get(id);
      for(const [root,mesh] of entry.children){
        if(!entry.roots.has(root)){mesh.removeFromParent();entry.children.delete(root)}
      }
      if(entry.mesh){
        if(changed&&!entry.preview)pack.paint(entry.mesh,index);
        for(const root of entry.roots)if(!entry.children.has(root))attach(entry,root);
      }
    }
    for(const [id,roots] of wanted){
      if(models.has(id))continue;
      const entry={id,roots,children:new Map()};
      models.set(id,entry);
      entry.ready=load(entry);
    }
    if(!wanted.size)dispose();
  }
  function dispose(){
    for(const entry of models.values())release(entry);
    models.clear();
    if(opening)opening.then(resources=>resources?.close());
    opening=pack=null;
  }
  return {sync,dispose,ready:()=>Promise.all([...models.values()].map(entry=>entry.ready))};
}
