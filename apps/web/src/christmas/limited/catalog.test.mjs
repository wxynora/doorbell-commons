import {test} from "node:test";
import assert from "node:assert/strict";
import {statSync} from "node:fs";
import {holidayModel,ids} from "./models.mjs";
import {days,finishes,shopOnly} from "./calendar.ts";
import {projects} from "../activity.ts";

test("all limited furniture and seasonal crops have independent 3D geometry and WebP plates",()=>{
 const goods=[...days.map(row=>row[0]),...finishes,...shopOnly];
 assert.equal(new Set(goods).size,15);
 assert.deepEqual(new Set(ids),new Set([...goods,"bell_tomato","star_berry"]));
 for(const id of ids){
   const root=holidayModel(id);
   assert.equal(root.name,id);
   assert.ok(root.children.length>0);
   for(const child of root.children){
     assert.ok(child.isMesh && child.geometry.attributes.position.count>0);
   }
   assert.ok(statSync(new URL(id+".webp",import.meta.url)).size>0);
 }
});
test("each independent public decoration has its own street and overview projection",()=>{
 const original=["wreath","post","lane","tree"];
 const overlays=Object.keys(projects).filter(id=>!original.includes(id));
 assert.equal(overlays.length,5);
 for(const id of overlays)for(const view of ["map","street"])
   assert.ok(statSync(new URL(view+"-"+id+".webp",import.meta.url)).size>0);
 for(const id of ["bridgebells-wreath","lanterns-post","riverstars-post"])
   assert.ok(statSync(new URL("street-"+id+".webp",import.meta.url)).size>0);
});

test("every packed piece has volume, rotates independently and uses 24 unlit environment palettes",async()=>{
 const {readFileSync}=await import("node:fs");
 const {gunzipSync}=await import("node:zlib");
 const {version,fileSize,rawSize,offsets,atlasEnd,paletteStart,paletteBytes}=await import("./pack-index.ts");
 const {loadPiece,applyPalette}=await import("./tryout.mjs");
 const {Box3,Vector3}=await import("three");
 const pack=readFileSync(new URL("winter.lypack",import.meta.url));
 assert.equal(pack.length,fileSize);
 const raw=gunzipSync(pack);
 assert.equal(raw.length,rawSize);
 assert.equal(raw.toString("ascii",0,version.length),version);
 assert.equal(raw.toString("ascii",version.length+8,version.length+12),"WEBP");
 assert.deepEqual(Object.keys(offsets),[...days.map(day=>day[0]),...finishes,...shopOnly]);
 const colors=raw.subarray(paletteStart);
 assert.equal(colors.length,24*paletteBytes);
 let cursor=atlasEnd;
 for(const [id,[start,end]] of Object.entries(offsets)){
   assert.equal(start,cursor);
   const mesh=await loadPiece(raw.buffer.slice(raw.byteOffset+start,raw.byteOffset+end));
   assert.equal(mesh.name,id);
   assert.ok(mesh.material.isMeshBasicMaterial && mesh.geometry.attributes.uv);
   const bounds=new Box3().setFromObject(mesh,true);
   const size=bounds.getSize(new Vector3());
   assert.ok(Math.abs(bounds.min.y)<.001 && size.x>0 && size.y>0 && size.z>0);
   mesh.rotation.y=Math.PI/2;
   mesh.position.x=1;
   const moved=new Box3().setFromObject(mesh,true);
   assert.ok(Math.abs(moved.getSize(new Vector3()).x-size.z)<.001);
   assert.ok(Math.abs(moved.getCenter(new Vector3()).x-1)<.001);
   const schemes=new Set();
   for(let i=0;i<24;i++){
     applyPalette(mesh,colors,paletteBytes,i);
     const values=mesh.geometry.attributes.color.array;
     let intensity=0;
     for(let j=0;j<values.length;j++)intensity+=values[j];
     assert.ok(Number.isFinite(intensity));
     schemes.add(intensity);
   }
   assert.equal(schemes.size,24,id);
   cursor=end;
 }
 assert.equal(cursor,paletteStart);
});
