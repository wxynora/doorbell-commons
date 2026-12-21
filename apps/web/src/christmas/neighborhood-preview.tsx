import { UiIcon } from "./UiIcon";
import {art} from "./ornament-art";
import { labels } from "./limited/Diary";
import { prices } from "./limited/calendar";
import { useState } from "react";
import { materialIds, materialNames, projectIds, projects, type ActivityView, type Material, type Project, type Resident } from "./activity";
import "./neighborhood-preview.css";

const plates = import.meta.glob<string>("./village/[0-9]*.webp", {
  eager: true, query: "?url", import: "default",
});
const layers=import.meta.glob<string>("./limited/street-*.webp",{eager:true,query:"?url",import:"default"});
function FarmCoin(){
  return <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <circle cx="10" cy="10" r="9" fill="#e6a343" stroke="#fff1ad"/>
    <circle cx="10" cy="10" r="7" fill="#ffdb77" stroke="#bd6b25"/>
    <path d="M10 4Q11 9 16 10Q11 11 10 16Q9 11 4 10Q9 9 10 4" fill="#9d501f"/>
  </svg>;
}
const supplies={fir:art.松枝圈,ribbon:art.红带,lights:art.灯珠};
const bits:Partial<Record<Project,number>> = { wreath: 1, lane: 2, post: 4, tree: 8 };

interface Props {
  startInStore: boolean;
  canvas: { zoom:number; width:number; height:number };
  view: ActivityView | null;
  resident?: Resident;
  busy: boolean;
  notice: string;
  onBuy:(item:Material | keyof typeof prices)=>void;
  onExit: () => void;
  onRefresh: () => void;
  full:boolean;
  onFullscreen:()=>void;
  onDonate: (material: Material, count: number) => void;
}

// Ticket centres, shelf tops and hit widths on the 400 × 800 painting.
const cabinet = [
  ["wreath",93,293.5,175,106], ["stocking",200,293.5,175,106], ["lamp",309,293.5,171,107],
  ["cookie",124,423,313,149], ["friends",275,423,313,149],
  ["bell_tomato",121,546.5,442,149], ["star_berry",278,546.5,442,149],
  ["fir",87,698.5,603,110], ["ribbon",202,698.5,603,110], ["lights",315,698.5,603,110],
] as const;

function Cabinet({view,busy,onBuy}:Pick<Props,"busy"|"onBuy"> & {view:ActivityView}){
  const [pending,setPending]=useState<{id:typeof cabinet[number][0];held:number}>();
  return <div className="winter-market" role="group" aria-label="圣诞商店">
    {cabinet.map(([id,x,y,top,width])=>{
      const material=id==="fir"||id==="ribbon"||id==="lights";
      const seed=id==="bell_tomato"||id==="star_berry";
      const held=material?view.wallet[id]:view.diary?.awards.filter(entry=>entry===id).length??0;
      const owned=!material && !seed && held>0;
      const price=material?5000:prices[id];
      const name=material?materialNames[id]:labels[id]+(seed?"种子":"");
      const currency=material?"铃野金币":"活动金币";
      const priceText=price.toLocaleString("zh-CN");
      const sold=pending?.id===id && held>pending.held;
      return <button key={id} type="button" data-buy={id} data-owned={owned} title={name}
        style={{left:x-width/2,top,width,height:y-top+13}}
        aria-label={name+(owned?" 已拥有":" "+priceText+currency)}
        disabled={busy||owned||(material?view.gold:view.eventGold)<price}
        onClick={()=>{setPending({id,held});onBuy(id)}}>
        <span className="ticket">
          {owned?<><UiIcon name="check" size={14}/>已藏</>:<>
            {material?<FarmCoin/>:<UiIcon name="shine" size={13}/>}{priceText}
          </>}
        </span>
        {seed && held>0 && <small>×{held}</small>}
        {sold && <i className="purchase-glints" key={held} aria-hidden="true" onAnimationEnd={()=>setPending(undefined)}>
          {[12,21,15,10,18].map((size,index)=><UiIcon key={index} name="shine" size={size}/>)}
        </i>}
      </button>;
    })}
  </div>;
}

function ShopBalances({view}:{view:ActivityView}){
  const [tip,setTip]=useState<"event"|"gold"|null>(null);
  return <div className="shop-balances" onBlur={event=>{
    if(!event.currentTarget.contains(event.relatedTarget))setTip(null);
  }} onKeyDown={e=>{if(e.key==="Escape")setTip(null)}}>
    <button aria-label={"活动金币 "+view.eventGold} aria-expanded={tip==="event"} onClick={()=>setTip(tip==="event"?null:"event")}>
      <UiIcon name="shine" size={19}/>{view.eventGold.toLocaleString("zh-CN")}
    </button>
    <button data-large={view.gold>=1000000} aria-label={"铃野金币 "+view.gold} aria-expanded={tip==="gold"} onClick={()=>setTip(tip==="gold"?null:"gold")}>
      <FarmCoin/>{view.gold.toLocaleString("zh-CN")}
    </button>
    {tip && <p role="status">{tip==="event"?"活动金币可买限定家具和种子。节后余额按 1∶1 换成铃野金币。":"铃野金币可买共建材料，每份 5,000。"}</p>}
  </div>;
}

export function NeighborhoodPreview({ full,onFullscreen,startInStore, canvas, view, resident, busy, notice, onBuy, onExit, onRefresh, onDonate }: Props) {
  const [store,setStore]=useState(startInStore);
  const mask = projectIds.reduce((sum, id) =>
    view && view.unlocked.includes(id) ? sum | (bits[id]??0) : sum, 0);
  const [picked,setPicked]=useState<Material>();
  const [quantity,setQuantity]=useState<number>();
  const current=picked??materialIds.find(id=>(view?.wallet[id]??0)>0)??"fir";
  const [watch,setWatch]=useState(false);
  const moment=view && view.progress>=view.goalTotal ? view.moment : undefined;
  const progress=moment??view;
  const goal=moment?.goal??view?.goalTotal??0;
  const value=progress?.progress??0;
  const remaining=goal-value;
  const ready=moment && remaining===0;
  const allowed=Math.max(0,Math.min(remaining,view?.wallet[current]??0));
  const count=Math.min(allowed,quantity??allowed);
  const blocked=busy||!allowed;
  const next=projectIds[view?.unlocked.length??0];
  const scale=Math.min(canvas.width/400,canvas.height/800);

  return (
    <main className="district" data-store={store} style={{zoom:canvas.zoom,width:canvas.width,minHeight:canvas.height}}>
      <div className="district-scene" style={{zoom:scale,"--extra":Math.max(0,canvas.height/scale-800)+"px"} as React.CSSProperties}>
      <header className="district-header">
        {store && view?<ShopBalances view={view}/>:<div className="village-name"><img src={art.小树} alt=""/><h1>亮灯居民区</h1>{resident && <small>{resident==="a"?"甲户":"乙户"}</small>}</div>}
        <div className="district-nav">
          <button type="button" onClick={onRefresh} disabled={busy} aria-label="刷新进度"><UiIcon name="refresh" size={20}/></button>
          {document.fullscreenEnabled && <button aria-label={full?"退出全屏":"全屏"} onClick={onFullscreen}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={full?"M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6":"M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"}/>
            </svg>
          </button>}
          <button type="button" aria-label="回礼物铺" onClick={onExit}><UiIcon name="close"/></button>
        </div>
      </header>
      {view ? (
        <div className="district-layout">
          {!store && <section className="district-map" aria-label="居民区地图">
            <img className="streets" src={plates[`./village/${mask}.webp`]} alt="河边街景，按全区实际进度装扮" />
            {view.unlocked.filter(id=>!bits[id]).map(id=>{
              const block=id==="bridgebells" && (mask&1)?"-wreath":
                (id==="lanterns" || id==="riverstars") && (mask&4)?"-post":"";
              return <img className="streets street-layer" key={id} alt="" src={layers[`./limited/street-${id}${block}.webp`]}/>;
            })}
          </section>}

          <section className="district-panel" aria-label={store?"圣诞商店":"提交装扮材料"}>
            <nav className="market-tabs">
              {store && <button title="去共建" aria-label="去共建" onClick={()=>setStore(false)}>
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 11 12 3 22 11M5 9v12h5v-7h4v7h5V9M16 6V3h3v5"/>
                </svg>
              </button>}
              {!store && <button aria-pressed={store} onClick={()=>setStore(true)}><img src={art.礼盒} alt=""/>圣诞商店</button>}
            </nav>
            {store ? <Cabinet view={view} busy={busy} onBuy={onBuy}/> : <>
            <section className="district-build" aria-label="全区共建">
              <h2>{moment?"全区已点亮":"全区共建"}</h2>
              <div className="district-heading">
                <strong>{moment?"圣诞时刻":next?"下一处 · "+projects[next].title:"全区已点亮"}</strong>
                <span>{value} / {goal}</span>
              </div>
              <div role="progressbar" aria-label={moment?"圣诞时刻":"全区共同进度"} aria-valuenow={value} aria-valuemin={0} aria-valuemax={goal}>
                <i style={{width:Math.min(100,100*value/(goal||1))+"%"}}/>
              </div>
              {ready ? <button type="button" className="moment-play" onClick={()=>setWatch(true)}>▶  观看《铃野点灯夜》</button> : <>
              <div className="district-materials">
                {materialIds.map(id=><button className="offering" key={id} data-material={id} aria-pressed={current===id}
                  onClick={()=>{setPicked(id);setQuantity(undefined)}}>
                  <img src={supplies[id]} alt=""/>
                  <span>{materialNames[id]} <b data-held={id}>{view.wallet[id]}</b></span>
                </button>)}
              </div>
              <div className="give">
                <div className="quantity">
                  <button disabled={blocked||count<=1} onClick={()=>setQuantity(count-1)} aria-label="减少数量"><UiIcon name="minus" size={16}/></button>
                  <input type="number" min={allowed?1:0} max={allowed} value={count} disabled={blocked} aria-label="提交数量"
                    onChange={event=>setQuantity(Math.max(1,Math.min(allowed,Math.trunc(Number(event.target.value)))))}/>
                  <button disabled={blocked||count>=allowed} onClick={()=>setQuantity(count+1)} aria-label="增加数量"><UiIcon name="plus" size={16}/></button>
                </div>
                <button type="button" data-contribute={current} disabled={blocked}
                  onClick={()=>{onDonate(current,count);setPicked(undefined);setQuantity(undefined)}}>提交材料</button>
              </div>
              </>}
            </section>
          </>}
          </section>
        </div>
      ) : <p className="district-loading">{busy ? "正在取居民区进度…" : "暂时读不到居民区进度。"}</p>}
      {ready && watch && <div className="moment-screen" role="dialog" aria-label="铃野点灯夜">
        <video controls autoPlay playsInline src={new URL("./village/lingye-night.mp4",import.meta.url).href}/>
        <button aria-label="关闭影片" onClick={()=>setWatch(false)}>×</button>
      </div>}
      <p className="district-notice" data-purchase={store && notice.endsWith(" ×1")} role="status">{notice}</p>
      </div>
    </main>
  );
}
