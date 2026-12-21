import { UiIcon } from "./UiIcon";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { guestAt, customQuote, type Shop } from "./merge-model";
import { art, GuestPortrait } from "./ornament-art";
import { bases, craftName, trims, wraps, decorations, decorationsFor, nightlyArrivals, type Decoration, type Sides, type Recipe } from "./workshop";
import "./workshop.css";

type Draft = { base: Recipe["base"]; trim: Recipe["trim"] | null; wrap: Recipe["wrap"] | null; sides: Sides };
type Slot = 0 | 1 | 2;
type Piece = Decoration | Recipe["wrap"];
const positions = [[80,84,58], [34,84,40], [126,84,40]] as const;
const blank = (): Draft => ({base: "松枝圈", trim: null, wrap: null, sides: [null,null]});

function PieceIcon({ piece, active = false }: { piece: Piece; active?: boolean }) {
  const effect = active && piece === "铜铃" ? "swing" : active && piece === "灯珠" ? "lit" : "";
  return <image href={art[piece]} width="80" height="80" className={effect}/>;
}

function parts(item: Recipe | Draft) {
  return [item.trim, item.sides?.[0] ?? null, item.sides?.[1] ?? null] as const;
}

export function Handmade({ item, editing=false, active=false }: { item: Recipe | Draft; editing?: boolean; active?: boolean }) {
  return <svg className="handmade" viewBox="0 0 160 160" aria-label={item.base} role="img">
    <image href={art[item.base]} x="8" y="12" width="144" height="144"/>
    {parts(item).map((piece,i) => {
      const [x,y,w] = positions[i]!;
      return <g key={i} transform={`translate(${x-w/2} ${y-w/2}) scale(${w/80})`}>
        {piece ? <PieceIcon key={piece} piece={piece} active={active}/> : editing &&
          <g className="stitch-mark" fill="#fff2c5">
            <circle cx="40" cy="40" r="36" fill="#613017de" stroke="#ffdc81" strokeWidth="2.5" strokeDasharray="6 4"/>
            <path d="M40 13v22M29 24h22" stroke="#fff0bc" strokeWidth="4" strokeLinecap="round"/>
            <text x="40" y="59" textAnchor="middle" fontSize={i===0?17:20}>{i===0?"主件":"侧饰"}</text>
          </g>}
      </g>;
    })}
    {item.wrap && <g key={item.wrap} className="tie-wrap" transform={item.wrap === "红带"?"translate(51 -5) scale(.725)":"translate(95 98) scale(.77)"}><PieceIcon piece={item.wrap}/></g>}
  </svg>;
}

export function OrderBench({ shop, onMake }: {
  shop: Shop;
  onMake: (recipe: Recipe) => void;
}) {
  const [draft,setDraft] = useState<Draft>(() => blank());
  const guest = guestAt(shop)!;
  const recipe: Recipe | null = draft.trim && draft.wrap
    ? {base:draft.base, trim:draft.trim, wrap:draft.wrap, sides:draft.sides} : null;
  const quote = recipe && customQuote(shop,recipe);
  const [message,say] = useState("");
  const hint = !draft.trim ? "把铜铃、灯珠或刺绣贴放在中央" :
    !draft.wrap ? "再选一种包装" : "可以交给客人了";
  return <div className="workbook order-bench">
    <div className="brief">
      <GuestPortrait kind={guest.kind}/>
      <div className="guest-speech">
        <div className="speaker"><strong>{guest.name}</strong></div>
        <div className="guest-note"><p>{guest.want}</p></div>
      </div>
    </div>
    <Assembly say={say} evening={shop.evening} draft={draft} setDraft={setDraft}/>
    <div className="finish">
      <div role="status">{message || (quote ? `${recipe?.wrap} · 用料 ${quote.cost} 币` : hint)}</div>
      <button className="deliver" data-make disabled={!quote || shop.coins<quote.cost} onClick={()=>recipe && onMake(recipe)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11v10h18V11M2 7h20v4H2zM12 7v14M12 7C0 7 6-4 12 7c12 0 6-11 0 0Z"/></svg>交给客人</button>
    </div>
  </div>;
}

function chime() {
  if (!window.AudioContext) return;
  const context = new AudioContext();
  const now = context.currentTime;
  [880,1320,1760].forEach((hz,i)=>{
    const note = context.createOscillator();
    const gain = context.createGain();
    note.frequency.value = hz;
    gain.gain.setValueAtTime(.035,now+i*.08);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.82);
    note.connect(gain).connect(context.destination);
    note.start(now+i*.08);
    note.stop(now+.85);
    if (i===2) note.onended = ()=>void context.close();
  });
}

function isTrim(piece: Piece): piece is Recipe["trim"] {
  return trims.some(t=>t===piece);
}
function isWrap(piece: Piece): piece is Recipe["wrap"] {
  return wraps.some(t=>t===piece);
}

function Assembly({ draft, setDraft, evening, say }: { say:(text:string)=>void; evening?: number; draft: Draft; setDraft: (next: Draft)=>void; }) {
  const available = evening === undefined ? decorations : decorationsFor(evening);
  const arrivals: readonly Piece[] = evening === undefined ? [] : nightlyArrivals[evening % nightlyArrivals.length]!;
  const board = useRef<HTMLDivElement>(null);
  const [selected,select] = useState<Piece | null>(null);

  const [active,test] = useState(false);
  const drag = useRef<{ piece: Piece; from?: Slot | undefined; pointer: number; x: number; y: number } | null>(null);
  const [ghost,show] = useState<{ piece: Piece; x: number; y: number } | null>(null);
  const [over,hover] = useState<Slot | null>(null);
  const installed = parts(draft);
  const hasBell = installed.includes("铜铃");
  const hasLight = installed.includes("灯珠");
  useEffect(()=>{
    if (!active || hasLight) return;
    const timer = window.setTimeout(()=>test(false),750);
    return ()=>window.clearTimeout(timer);
  },[active,hasLight]);
  function update(next: Draft) {
    setDraft(next);
    test(false);
    say("");
    select(null);
  }
  function put(piece: Piece | null, slot: Slot, from?: Slot) {
    if (piece && isWrap(piece)) {
      update({...draft,wrap:piece});
      return;
    }
    if (slot === 0 && piece && !isTrim(piece)) {
      say("这件装饰放在两侧哦");
      return;
    }
    if (from === slot) return;
    const next = {...draft,sides:[...draft.sides] as Sides};
    if (from === 0) next.trim=null;
    else if (from) next.sides[from-1]=null;
    if (slot === 0) next.trim=piece as Draft["trim"];
    else next.sides[slot-1]=piece;
    update(next);
    if(piece==="铜铃"){chime();test(true)}
    if(piece==="灯珠")test(true);
  }
  function nearest(x: number, y: number): Slot | null {
    const box=board.current!.getBoundingClientRect();
    const dx=(x-box.left)*160/box.width;
    const dy=(y-box.top)*160/box.height;
    if (dx<0 || dy<0 || dx>160 || dy>160) return null;
    return dx<57 ? 1 : dx>103 ? 2 : 0;
  }
  function down(e: ReactPointerEvent<HTMLButtonElement>, piece: Piece | null, from?: Slot) {
    if (!piece || !e.isPrimary || e.button!==0) return;
    drag.current={piece,from,pointer:e.pointerId,x:e.clientX,y:e.clientY};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function resetDrag() {
    drag.current=null;
    show(null);
    hover(null);
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const d=drag.current;
    if (!d || d.pointer!==e.pointerId || Math.hypot(e.clientX-d.x,e.clientY-d.y)<4) return;
    const box=board.current!.getBoundingClientRect();
    show({piece:d.piece,x:(e.clientX-box.left)/box.width*100,y:(e.clientY-box.top)/box.height*100});
    hover(nearest(e.clientX,e.clientY));
  }
  function up(e: ReactPointerEvent<HTMLDivElement>) {
    const d=drag.current;
    if (!d || d.pointer!==e.pointerId) return;
    const slot=nearest(e.clientX,e.clientY);
    resetDrag();
    if (!ghost && Math.hypot(e.clientX-d.x,e.clientY-d.y)<4) {
      if (d.from!==undefined) put(selected,d.from);
      else choose(d.piece);
    } else if (slot!==null) put(d.piece,slot,d.from);
    else if (d.from!==undefined) put(null,d.from);
    else say("拖到中间的礼物上，松开就能放好。");
  }
  function choose(piece: Piece) {
    if (isWrap(piece)) update({...draft,wrap:piece});
    else {
      select(piece);
      say(piece+" · "+(isTrim(piece)?"点加号放置":"点两侧的加号放置"));
    }
  }
  function tool(piece: Piece) {
    return <button key={piece} aria-label={piece} title={piece} data-piece={piece} data-new={arrivals.includes(piece)} aria-pressed={selected===piece || draft.wrap===piece}
      onPointerDown={e=>down(e,piece)} onClick={e=>{if(e.detail===0) choose(piece);}}>
      <img src={art[piece]} alt="" draggable={false}/>
    </button>;
  }
  return <div className="assembly" onPointerMove={move} onPointerUp={up} onPointerCancel={resetDrag}>
    <div className="mat">
      <div className="base-picker"><strong>选择坯子</strong>{bases.map(base=><button key={base} aria-label={base} title={base} aria-pressed={draft.base===base} onClick={()=>update({...draft,base})}><img src={art[base]} alt=""/></button>)}</div>
      <div className="piece-board" data-placing={!!(ghost||selected)} ref={board}>
        <Handmade item={draft} editing active={active}/>
        {positions.map(([x,y,w],index)=>{
          const i=index as Slot;
          const piece=installed[i];
          return <button key={i} data-slot={i} data-over={over===i} aria-label={["主件","左侧","右侧"][i]+(piece??"空位")}
            style={{left:x/1.6+"%",top:y/1.6+"%",width:w/1.6+"%"}}
            onPointerDown={e=>down(e,piece,i)}
            onClick={e=>{if (!piece || e.detail===0) put(selected,i);}}/>;
        })}
        {ghost && <svg className="drag-ghost" viewBox="0 0 80 80" style={{left:ghost.x+"%",top:ghost.y+"%"}}><PieceIcon piece={ghost.piece}/></svg>}
      </div>
      <div className="test-row">
        <button disabled={!hasBell && !hasLight} onClick={()=>{
          if (hasBell) chime();
          test(hasLight ? !active : true);
          say(hasBell && !hasLight?"叮铃！":active?"灯熄了。":"灯亮了！");
        }}><img src={art[hasLight?"灯珠":"铜铃"]} alt=""/>{hasLight ? active?"关灯":"试灯" : "摇铃"}</button>
        <button aria-label="拆掉重做" title="重做" onClick={()=>update(blank())}><span aria-hidden="true"><UiIcon name="refresh" size={20}/></span> 重做</button>
      </div>
    </div>
    <div className="supply-tray">
      <strong className="materials-title">今日可用材料</strong>
      <div aria-label="配饰" className="tools-grid ornaments" data-count={available.length}>{available.map(tool)}</div>
      <strong className="wrap-title">选择包装</strong>
      <div className="tools-grid" aria-label="包装">{wraps.map(tool)}</div>

    </div>
  </div>;
}
