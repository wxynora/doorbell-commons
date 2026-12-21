import {atlasEnd,paletteStart,paletteBytes,fileSize,offsets,rawSize,version} from "./pack-index";

export const download = new URL("./winter.lypack",import.meta.url).href;
export const megabytes = (fileSize/1e6).toFixed(2);
export type Piece = keyof typeof offsets;

export async function downloadPack(onProgress:(percent:number)=>void){
  const response=await fetch(download);
  if(!response.ok || !response.body)throw Error("download");
  let received=0, percent=0;
  const compressed=response.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>,BufferSource>({
    transform(chunk,controller){
      received+=chunk.byteLength;
      if(received>fileSize)throw Error("version");
      const next=Math.floor(received*100/fileSize);
      if(next!==percent)onProgress(percent=next);
      controller.enqueue(chunk);
    },
    flush(){if(received!==fileSize)throw Error("version")}
  }));
  return unpack(compressed);
}

export function pieceBytes(data:Blob,id:Piece){
  return data.slice(...offsets[id]).arrayBuffer();
}

export async function sharedAssets(data:Blob){
  const colors=await data.slice(paletteStart).arrayBuffer();
  return {colors:new Uint8Array(colors),stride:paletteBytes,atlas:data.slice(version.length,atlasEnd,"image/webp")};
}

// Only local image bytes. Never interpret paths, scripts or URLs supplied by a file.
async function unpack(compressed:ReadableStream<BufferSource>){
  let size=0;
  const stream=compressed.pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
      transform(chunk,controller){
        size+=chunk.byteLength;
        if(size>rawSize)throw Error("length");
        controller.enqueue(chunk);
      }
    }));
  // Let the browser spool the stream into the Blob that will be stored in IndexedDB.
  // Inspect just the embedded headers, never buffer the complete GLBs during install.
  const data=await new Response(stream).blob();
  if(data.size!==rawSize || await data.slice(0,version.length).text()!==version)throw Error("version");
  const image=await createImageBitmap(data.slice(version.length,atlasEnd,"image/webp"));
  image.close();
  for(const [id,[start,end]] of Object.entries(offsets)){
    const header=new DataView(await data.slice(start,start+20).arrayBuffer());
    const length=header.getUint32(12,true);
    const binary=start+20+length;
    if(header.getUint32(0,true)!==0x46546c67 || header.getUint32(4,true)!==2 ||
       header.getUint32(8,true)!==end-start || header.getUint32(16,true)!==0x4e4f534a ||
       binary+8>end)throw Error("GLB");
    const meta=await data.slice(start+20,binary+8).arrayBuffer();
    const bin=new DataView(meta,length);
    const byteLength=bin.getUint32(0,true);
    if(bin.getUint32(4,true)!==0x004e4942 || binary+8+byteLength!==end)throw Error("GLB");
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(meta,0,length)));
    if(doc.nodes.length!==1 || doc.nodes[0].name!==id || doc.nodes[0].children ||
       doc.buffers.length!==1 || doc.buffers[0].uri!==undefined || doc.buffers[0].byteLength!==byteLength ||
       doc.images || doc.textures || doc.meshes.length!==1 || doc.extensionsUsed.join()!=="KHR_mesh_quantization,KHR_materials_unlit" ||
       doc.accessors[doc.meshes[0].primitives[0].attributes._PALETTE].max[0]*3>=paletteBytes)throw Error("model");
  }
  return data;
}

// One atomic replacement, independent of all household progress.
export async function localPack(change?:Blob|null):Promise<Blob|null>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const open=indexedDB.open("lingye-christmas-furniture",1);
    open.onupgradeneeded=()=>open.result.createObjectStore("assets");
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
  try {
    return await new Promise<Blob|null>((resolve,reject)=>{
      const tx=db.transaction("assets",change===undefined?"readonly":"readwrite");
      const table=tx.objectStore("assets");
      const request=change===undefined?table.get("winter"):change===null?table.delete("winter"):
        table.put({version,data:change},"winter");
      tx.onabort=()=>reject(tx.error);
      tx.oncomplete=()=>{
        if(change!==undefined) return resolve(change);
        const record=request.result;
        resolve(record?.version===version && record.data?.size===rawSize ? record.data : null);
      };
    });
  } finally {db.close()}
}
