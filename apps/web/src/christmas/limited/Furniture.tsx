import { UiIcon } from "../UiIcon";
import {useEffect,useRef,useState} from "react";
import {downloadPack,localPack,megabytes} from "./furniture-pack";

export function FurnitureUpdate({children,zoom,offer}:{children:React.ReactNode;zoom:number;offer:boolean}){
  const [progress,setProgress]=useState<number|null>(null);
  const [error,setError]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const initialOffer=useRef(offer);
  const show=()=>dialog.current?.showModal();
  useEffect(()=>{
    let live=true;
    localPack().catch(()=>null).then(pack=>{
      if(!live)return;
      if(!pack && initialOffer.current)show();
    });
    return ()=>{live=false};
  },[]);
  async function install(){
    setProgress(0);
    setError(false);
    try{
      const pack=await downloadPack(setProgress);
      await localPack(pack);
      dialog.current?.close();
    }catch{setError(true)}
    finally{setProgress(null)}
  }
  return <>
    {children}
    <dialog ref={dialog} className="winter-update" style={{zoom}} aria-labelledby="pack-title">
      <button className="dismiss" aria-label="关闭" onClick={()=>dialog.current?.close()}><UiIcon name="close"/></button>
      <img src={new URL("./bench.webp",import.meta.url).href} alt=""/>
      <h2 id="pack-title">冬日家具材质包</h2>
      <p>{error?"更新失败，原有资源已保留。":"15 件家具 · "+megabytes+" MB"}</p>
      {progress!==null ? <div className="pack-transfer">
        <span role="status">{progress===100?"正在启用…":`下载中 ${progress}%`}</span>
        <div role="progressbar" aria-label="材质包下载" aria-valuenow={progress}>
          <i style={{width:progress+"%"}}/>
        </div>
      </div> : <button className="install" onClick={()=>void install()}>
        <UiIcon name="download" size={17}/>{error?"重新下载":"下载并启用"}
      </button>}
    </dialog>
  </>;
}
