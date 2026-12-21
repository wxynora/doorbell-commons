import {labels} from "./limited/Diary";
import { FurnitureUpdate } from "./limited/Furniture";
import {loadLive,playLive,purchaseLive,retryLive} from "./live";
import { UiIcon } from "./UiIcon";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Handmade, OrderBench } from "./workshop-panel";
import { craftName, nightlyArrivals, type Recipe } from "./workshop";
import { applyShopAction, goalFor, timeLeft, evenings, guestAt, startShop, totals, type ShopAction, type Shop } from "./merge-model";
import { art, GuestPortrait } from "./ornament-art";
import { materialIds, materialNames, projects, type ActivityCommand, type ActivityView, type Material, type Resident } from "./activity";
import { NeighborhoodPreview } from "./neighborhood-preview";
import "./merge-preview.css";
import "./shop-story.css";

const preview=location.pathname==="/christmas-merge-preview.html";
const resident: Resident = new URLSearchParams(location.search).get("resident") === "b" ? "b" : "a";
type Donation = Extract<ActivityCommand, { action: "donate" }>;

function startRound(evening = 0, tips = 0): {run:string;shop:Shop;moves:ShopAction[]} {
  return { run: crypto.randomUUID(), shop: startShop(evening, tips), moves: [] as ShopAction[] };
}

// Scale the scene, counter, controls and hit areas together. Extra space reveals more of the shop.
function sizeCanvas() {
  const { innerWidth: w, innerHeight: h } = window;
  const wide = w >= 760 && w >= h;
  const zoom = wide ? Math.min(w/1120,h/680) : Math.min(w/380,h/700);
  return { zoom, width: w/zoom, height: h/zoom };
}

function GuestAlbum({shop}:{shop:Shop}) {
  const [index,select]=useState(0);
  const sale=shop.sales[index];
  if(!sale) return <p className="globe-empty">今晚还没有售出礼物</p>;
  const guest=guestAt({...shop,phase:"serving",sales:shop.sales.slice(0,index)});
  const turn=(delta:number)=>select((index+delta+shop.sales.length)%shop.sales.length);
  return <div className="globe-album">
    <div className="globe-sale" key={index} aria-live="polite">
      {guest && <GuestPortrait kind={guest.kind}/>}
      <Handmade item={sale.custom}/>
      <span>{sale.guest} · {craftName(sale.custom)}　+{sale.price}</span>
    </div>
    {shop.sales.length>1 && <>
      <button aria-label="上一份礼物" onClick={()=>turn(-1)}><UiIcon name="left" size={20}/></button>
      <button aria-label="下一份礼物" onClick={()=>turn(1)}><UiIcon name="right" size={20}/></button>
    </>}
  </div>;
}

// The middle 780 units contain all physical shop landmarks. Crop only sky and snow.
function streetFrame(width:number,height:number) {
  const zoom=Math.min(width/543,height/780);
  const artHeight=Math.max(543*1752/898,height/zoom);
  return {openTop:577+Math.min(140,(height/zoom-724)*.34),style:{width:543,height:artHeight,zoom},safeTop:Math.max(0,(artHeight-height/zoom)/2)};
}

const menuIcons = {
  商店: <path d="M3 10 5 3h14l2 7q-3 4-6 0-3 4-6 0-3 4-6 0ZM5 12v9h14v-9M10 21v-5h4v5"/>,
  居民区: <path d="M2 11 12 2l10 9M5 9v11h5v-7h4v7h5V9"/>,
  包裹: <><rect x="2" y="8" width="20" height="5" rx="1"/><path d="M4 13v8h16v-8M12 21V8C2 9 5-3 12 8c7-11 10 1 0 0"/></>,
};
function MenuIcon({label}:{label:keyof typeof menuIcons}){
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{menuIcons[label]}</svg>;
}

function Arrivals({ day, label }: { day: number; label: string }) {
  const pieces = nightlyArrivals[day];
  if (!pieces?.length) return null;
  return <div className="arrivals">{label}{pieces.map(piece =>
    <span key={piece} title={piece}><img src={art[piece]} alt={piece}/><span>{piece}</span></span>
  )}</div>;
}

function GiftShop() {
  const [canvas, setCanvas] = useState(sizeCanvas);
  useEffect(() => {
    const resize = () => setCanvas(sizeCanvas());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const [round, setRound] = useState(startRound);
  const { shop } = round;
  const menu = useRef<HTMLDetailsElement>(null);
  const day = shop.evening % evenings.length;
  const title = evenings[day];
  const goal = goalFor(shop.evening);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const left = timeLeft(shop.evening,deadline,now);
  const clock = Math.floor(left/60)+":"+String(left%60).padStart(2,"0");

  const [pane, setPane] = useState<"shop" | "district" | "market">("shop");
  const [view, setView] = useState<ActivityView | null>(null);
  const [reward, setReward] = useState<ActivityView["claimed"]>(null);
  const [activityNotice, setActivityNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const pendingDonation = useRef<Donation | null>(null);
  const [notice, setNotice] = useState("");
  const lastSale = shop.sales.at(-1);
  const departing = lastSale && guestAt({...shop,phase:"serving",sales:shop.sales.slice(0,-1)});
  const [isFull, setFull] = useState(Boolean(document.fullscreenElement));
  const guest = guestAt(shop);
  const summary = totals(shop);
  const serving = shop.phase === "serving";
  const closed = shop.phase === "closed";

  useEffect(() => {
    void activity();
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (deadline === null || closed) return;
    const tick = () => {
      const instant = Date.now();
      setNow(instant);
      if (instant>=deadline) {
        setPane("shop");
        setNotice("铃声响了，今晚到这里。");
        setRound(current=>{
          if (current.shop.phase==="closed") return current;
          const action: ShopAction = {op:"timeout"};
          return {...current,shop:applyShopAction(current.shop,action),moves:[...current.moves,action]};
        });
        return;
      }
      timer=window.setTimeout(tick,(deadline-instant)%1000 || 1000);
    };
    let timer: number;
    tick();
    return ()=>window.clearTimeout(timer);
  },[deadline,closed]);

  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setNotice("这扇窗口已经铺满，浏览器未授予原生全屏权限。");
    }
  }

  async function move(action: ShopAction) {
    if (!preview) {
      if (inFlight.current) return;
      inFlight.current=true;
      setBusy(true);
      try {
        const next=await playLive(round,action);
        if (next.deadline!==undefined) {
          setNow(Date.now());
          setDeadline(next.deadline);
        }
        const expired=deadline!==null && Date.now()>=deadline;
        setRound({run:next.run,shop:expired?applyShopAction(next.shop,{op:"timeout"}):next.shop,moves:[]});
        return;
      } catch {
        inFlight.current=false;
        const restored=await activity();
        setNotice(restored?"已同步店铺进度。":"暂时连不上礼物铺，请刷新重试。");
      } finally {
        inFlight.current=false;
        setBusy(false);
      }
      return;
    }
    const instant=Date.now();
    if (deadline !== null && instant>=deadline) return;
    if (action.op==="open" && deadline===null) {
      setDeadline(instant+goal.seconds*1000);
      setNow(instant);
    }
    setRound(current => {
      const next = applyShopAction(current.shop, action);
      return next === current.shop ? current : { ...current, shop: next, moves: [...current.moves, action] };
    });
  }

  async function activity(command?: ActivityCommand) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setActivityNotice("");
    try {
      let next:ActivityView;
      if(!preview && command?.action==="buy"){
        if(!view) return false;
        next=await purchaseLive(view,command);
      } else if(!preview && command?.action!=="buy"){
        const live=await loadLive(command);
        next=live.view;
        if(!reward && command?.action!=="claim"){
          setRound(live.round);
          setNow(Date.now());
          setDeadline(live.deadline);
        }
      } else {
        const response = await fetch(`/api/christmas-preview?resident=${resident}`, command ? {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
        } : undefined);
        const result = await response.json() as ActivityView & { error?: string };
        if (!response.ok) {
          if (response.status === 400 && command?.action === "donate") pendingDonation.current = null;
          throw new Error(result.error ?? "活动操作没完成，请再试一次。");
        }
        next=result;
        if (!view) setRound(startRound(next.evening,next.tips));
      }
      setView(next);
      if(command?.action==="buy"){
        const item=command.item;
        const name=item in materialNames ? materialNames[item as Material] :
          labels[item]+(item==="bell_tomato" || item==="star_berry"?"种子":"");
        setActivityNotice(name+" ×1");
      }
      if (command?.action === "claim") {
        setReward(next.claimed);
        setActivityNotice("材料放进你的圣诞背包了。");
      } else if (command?.action === "donate") {
        pendingDonation.current = null;
        const unlocked=next.unlocked.slice(view?.unlocked.length??0);
        setActivityNotice(unlocked.length
          ? "已点亮"+unlocked.map(id=>projects[id].title).join("、")
          : `提交了 ${materialNames[command.material]} ×${next.donated}。`);
      }
      return true;
    } catch (error) {
      setActivityNotice(error instanceof SyntaxError || error instanceof TypeError ? "活动服务暂时连不上，请刷新后重试。" : (error as Error).message);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function openDistrict(target:"district"|"market"="district") {
    setActivityNotice("");
    setPane(target);
    void activity();
  }

  function donate(material: Material, count: number) {
    const pending = pendingDonation.current;
    const command: Donation = pending && pending.material === material && pending.count === count
      ? pending : { action: "donate", id: crypto.randomUUID(), material, count };
    pendingDonation.current = command;
    void activity(command);
  }

  async function restart() {
    if (!view || inFlight.current) return;
    if(!preview && !reward){
      inFlight.current=true;
      setBusy(true);
      try { await retryLive(round.run); }
      catch { setActivityNotice("未能重开，请刷新后重试。"); return; }
      finally {inFlight.current=false;setBusy(false);}
      await activity();
      return;
    }
    setDeadline(null);
    setRound(startRound(view.evening,view.tips));
    setReward(null);
    setActivityNotice("");
    setNotice("");
  }

  function make(recipe: Recipe) {
    const action: ShopAction = { op:"make", recipe };
    const next = applyShopAction(shop,action);
    if (next === shop || !guest) return;
    move(action);
    setNotice("");
  }

  if (!view) return <main className="boot">{activityNotice || "正在点亮橱窗…"}{!busy && <button onClick={()=>void activity()}>再试一次</button>}</main>;
  const wrap=(page:React.ReactNode)=><FurnitureUpdate offer={shop.phase==="ready"} zoom={Math.min(canvas.zoom,1.35)}>{page}</FurnitureUpdate>;
  if (pane !== "shop") return wrap(
    <>
    {deadline!==null && !closed && <span className="district-timer">营业中　{clock}</span>}
    <NeighborhoodPreview startInStore={pane==="market"} full={isFull} onFullscreen={fullscreen} canvas={canvas} onBuy={item=>void activity({action:"buy",item,id:crypto.randomUUID()})} view={view} resident={preview?resident:undefined} busy={busy} notice={activityNotice}
      onExit={() => setPane("shop")} onRefresh={() => void activity()} onDonate={donate} /></>
  );

  const finished=view.finished===true || view.eventPhase==="ended";
  const ready = shop.phase==="ready";
  const frame=streetFrame(canvas.width,canvas.height);
  const fullControl = document.fullscreenEnabled && <button className="fullscreen" aria-label={isFull ? "退出全屏" : "全屏"} onClick={()=>void fullscreen()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={isFull ? "M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6" : "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"}/></svg>
      {serving && (isFull?"退出全屏":"全屏")}
    </button>;
  const controls = <>
    <button className="district-link" title="居民区" aria-label="居民区" type="button" onClick={()=>openDistrict()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 11 12 3 22 11M5 9v12h5v-7h4v7h5V9M16 6V3h3v5"/></svg>居民区
    </button>
    {fullControl}
  </>;

  const shortcuts = <>
    <button aria-label="圣诞商店" title="圣诞商店" onClick={()=>openDistrict("market")}><MenuIcon label="商店"/></button>
    <button className="district-link" aria-label="提交共建材料" title="提交共建材料" onClick={()=>openDistrict()}><MenuIcon label="居民区"/></button>
  </>;
  const stageZoom=Math.min(canvas.width/400,canvas.height/800);
  return wrap(
    <main className="shop" data-phase={shop.phase} style={canvas}>
      {view.reminder && !serving && <aside className="season-alert">{view.reminder}</aside>}
      {ready ? <section className="shop-street" aria-label="雪夜礼物铺">
        <div className="storefront" style={frame.style}>
          <div className="street-hud" style={{top:frame.safeTop+10}}>
            <span className="balance" title="铺币"><i aria-hidden="true"><UiIcon name="shine" size={13}/></i>{shop.coins}</span>
            {fullControl}
          </div>
          <div className="street-paint">
            <span className="door-label">尚未开门</span>
            {!finished && <section className="blackboard" aria-label="今晚营业">
              <strong>今晚营业</strong>
              <div>接待客人 <b>6</b> 位</div>
              <div>营业时间 <b data-time>{clock}</b></div>
              <div>营业额目标 <b>{goal.target}</b></div>
              <div className="chalk-gifts">
                <small>{day===0?"初雪开张":"今晚新到"}</small>
                {(day===0?["铜铃","灯珠"] as const:nightlyArrivals[day])?.map(piece=>
                  <span key={piece}><img src={art[piece]} alt=""/>{piece}</span>)}
              </div>
            </section>}
            <nav className="snow-tags" aria-label="礼物铺入口">

              {shortcuts}
            </nav>
            <button className="street-open" style={{top:frame.openTop}} disabled={busy} aria-label={view.eventPhase==="ended"?"返回铃野":finished?"去居民区":"开门营业"} data-open onClick={async event=>{
              if(view.eventPhase==="ended"){location.assign("/");return;}
              if(finished){openDistrict();return;}
              const scene=event.currentTarget.closest<HTMLElement>(".storefront")!;
              if(scene.inert) return;
              scene.inert=true;
              setNotice("");
              if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
                await scene.animate([{transform:"scale(1)"},{transform:"scale(2.35)",opacity:0}],
                  {duration:520,easing:"cubic-bezier(.6,0,.4,1)",fill:"forwards"}).finished;
              }
              await move({op:"open"});
              scene.inert=false;
              scene.getAnimations().forEach(animation=>animation.cancel());
            }}>
              <svg viewBox="0 0 300 94" aria-hidden="true">

                <path d="M8 51Q8 34 25 30Q27 18 49 18H251Q273 18 275 30Q292 34 292 51T275 73Q272 86 251 86H49Q27 86 25 73Q8 69 8 51Z" fill="#bc1f2c" stroke="#ffdc90" strokeWidth="3"/>
                <path d="M16 51Q16 39 31 35Q33 25 48 25H252Q267 25 269 35Q284 39 284 51T269 68Q267 79 252 79H48Q33 79 31 68Q16 64 16 51Z" stroke="#ffcd87" strokeWidth="1.2" fill="none"/>
                <path d="M21 31Q24 19 37 19Q41 12 56 16Q64 9 77 16L113 17Q104 22 90 21L61 22Q50 28 41 23ZM190 17Q203 12 214 16Q218 11 231 15Q236 10 248 16Q270 11 278 33Q264 31 258 22L229 21Q217 26 211 21Z" fill="#fff9ee"/>
                <path d="m52 42 2 8 8 2-8 2-2 8-2-8-8-2 8-2ZM248 42l2 8 8 2-8 2-2 8-2-8-8-2 8-2Z" fill="#ffde8c"/>
              </svg>
              <img src={art.红带} alt=""/><span>{view.eventPhase==="ended"?"返回铃野":finished?"去居民区":"开门营业"}</span>
            </button>
            {notice && <p role="status">{notice}</p>}
          </div>
        </div>
      </section> : closed ? (
        <section className="globe-stage" aria-label="营业结算" style={{zoom:stageZoom}}>
          <div className="street-hud">
            <span className="balance" title="铺币"><i aria-hidden="true"><UiIcon name="shine" size={13}/></i>{shop.coins}</span>{fullControl}
          </div>
          <h2 className="globe-title" data-met={summary.met}
            aria-label={`今夜打烊 · 第${day+1}夜 · ${shop.timedOut?"时间到 · ":""}${summary.met?"达标":"未达标"}`}>
            <svg viewBox="0 0 110 30" aria-hidden="true">
              <path d="M4 17Q18 13 37 15M73 15Q92 13 106 17" fill="none" stroke="currentColor"/>
              <path d="M55 2 59 10 68 11.5 61.5 18 63 27 55 23 47 27 48.5 18 42 11.5 51 10Z"
                fill={summary.met?"currentColor":"none"} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
            </svg>
          </h2>
          {reward ? <div className="globe-reward" role="status">
            <strong>活动金币余额　{view.eventGold}</strong>
            <span>{materialIds.filter(id=>reward[id]>0).map(id=>materialNames[id]+" ×"+reward[id]).join("　") || "今晚没有售出礼物"}</span>
            <Arrivals day={day+1} label="明晚上新"/>
            <span>{day===4?"这一季收摊啦。":`明晚多 ${view.tips} 币（小费 ${summary.count} + 留存 ${summary.savings}${summary.met?" + 奖励 5":""}）`}</span>
          </div> : <GuestAlbum shop={shop}/>}
          <dl>
            <div><dt>营业额</dt><dd>{summary.revenue}/{goal.target}</dd></div>
            <div><dt>净入账</dt><dd>{summary.profit}</dd></div>
            <div><dt>送对心愿</dt><dd>{shop.sales.filter(s=>s.matched).length}/6</dd></div>
          </dl>
          <div className="globe-actions">
            {reward ? <>
              <button onClick={()=>openDistrict()} aria-label="去居民区"><MenuIcon label="居民区"/></button>
              <button data-next onClick={restart} aria-label={finished?"返回店门":day===4?"再玩五晚":"下一晚"}><UiIcon name={day===4?"refresh":"next"} size={32}/></button>
            </> : <>
              <button data-claim disabled={busy} aria-label="结算并领取材料"
                onClick={()=>void activity({action:"claim",evening:shop.evening,run:round.run,moves:round.moves})}>
                <MenuIcon label="包裹"/>
              </button>
              {(preview || (!summary.met && view.eventPhase==="active")) && <button disabled={busy} data-reset onClick={restart} aria-label="再试一次"><UiIcon name="refresh" size={30}/></button>}
            </>}
          </div>
          <p className="globe-line" role="status">{reward ? (finished?"去居民区　 ·　 返回店门":day===4?"去居民区　 ·　 再玩五晚":"去居民区　 ·　 下一晚") :
            busy?"正在结算…":activityNotice || (summary.met ? day===4?"圣诞店主达成":"明晚奖励 +5 币" : "还差 "+(goal.target-summary.revenue)+" 币，可重试或结算")}</p>
          <nav className="globe-nav" aria-label="礼物铺入口">{!reward && shortcuts}</nav>
        </section>
      ) : <div className="craft-stage" style={{zoom:stageZoom}}>
      <div className="window-snow" aria-hidden="true"/>
      {serving && !lastSale && <div aria-hidden="true" className="turned-sign">营业中</div>}
      <header className="masthead">
        <span className="balance" title="铺币"><i aria-hidden="true"><UiIcon name="shine" size={13}/></i> {shop.coins} <small>铺币</small>
          {serving && lastSale && <span className="sale-notice" role="status" key={summary.count}>+{lastSale.price} 币</span>}
        </span>
        {serving ? <>
          <div className="goal-strip" data-urgent={left<=30}>
            <span className="timer" title="剩余时间" aria-label={"剩余时间 "+clock}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg><b data-time>{clock}</b></span>
            <span className="revenue" title="营业额" data-met={summary.met} aria-label={`营业额 ${summary.revenue}，目标 ${goal.target}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10m8 10V4m8 16v-7" stroke="currentColor" strokeWidth="4"/></svg>
              <b>{summary.revenue}/{goal.target}</b>
            </span>
          </div>
          <details className="shop-menu" ref={menu} onKeyDown={e=>{if(e.key==="Escape") e.currentTarget.open=false;}}
            onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false;}}>
            <summary aria-label="店铺菜单"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></summary>
            <div className="menu-paper" onClick={()=>{if(menu.current) menu.current.open=false;}}>
              <strong>第 {day+1} 晚 · {title}</strong>
              {controls}{preview && <button className="retry" data-reset onClick={restart}>重开今晚</button>}
            </div>
          </details>
        </> : <div className="controls">{controls}</div>}
      </header>
      <section className="floor" aria-label="店铺营业区" onPointerDown={()=>{if(menu.current) menu.current.open=false;}}>
        {serving && <>
          <OrderBench key={round.run+"-"+summary.count} shop={shop} onMake={make} />

          {notice && <div className="shop-message" role="status">{notice}</div>}
        </>}
        {departing && lastSale && <div className="gift-flight" key={summary.count} aria-hidden="true">
          <GuestPortrait kind={departing.kind}/><Handmade item={lastSale.custom}/>{lastSale.matched && <b><UiIcon name="heart" size={25}/></b>}
        </div>}
      </section>
      </div>}
    </main>
  );
}

createRoot(document.getElementById("christmas-shop-root")!).render(<GiftShop />);
