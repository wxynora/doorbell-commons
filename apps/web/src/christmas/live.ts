import type { ActivityCommand,ActivityView,Material,Materials } from "./activity";
import {applyShopAction,startShop,type Shop,type ShopAction} from "./merge-model";

type State = ActivityView & {
  now:number; night:number; phase:Shop["phase"]|"finished"; eventPhase:string;
  run:string; deadline:number; sales:Shop["sales"]; coins:number; timedOut:boolean;
};
type Round = {shop:Shop; run:string; moves:ShopAction[]};

async function request<T>(op:string,args:object={},request_id?:string):Promise<T> {
  const response=await fetch("/api/lingye/christmas",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({op,args,request_id}),
  });
  const body=await response.json();
  if(!response.ok || !body.ok) {
    const errors:Record<string,string>={
      authentication_required:"请先登录铃野。",event_not_configured:"圣诞活动暂未开放。",
      event_closed:"圣诞活动已经结束。",event_gold_insufficient:"活动金币不足。",
      balance_insufficient:"铃野金币不足。",already_owned:"家里已经有这件装饰了。",
      nothing_accepted:"全区材料已收齐，或背包里没有这份材料。",
      sale_unavailable:"营业进度已更新。",stale_run:"营业进度已更新。",
    };
    throw Error(errors[body.error?.code]??"礼物铺暂时连不上，请稍后再试。");
  }
  return body.data;
}

type Purchase=Extract<ActivityCommand,{action:"buy"}>;
export async function purchaseLive(view:ActivityView,{item,id}:Purchase):Promise<ActivityView> {
  const receipt=await request<{goldSpent?:number;eventGoldSpent:number}>("buy",{item},id);
  if(receipt.goldSpent){
    const material=item as Material;
    return {...view,gold:view.gold-receipt.goldSpent,
      wallet:{...view.wallet,[material]:view.wallet[material]+1}};
  }
  const diary=view.diary;
  return {...view,eventGold:view.eventGold-receipt.eventGoldSpent,
    ...(diary ? {diary:{...diary,awards:[...diary.awards,item]}} : {})};
}

export async function loadLive(command?:Exclude<ActivityCommand,Purchase>) {
  let claimed:Materials|null=null,donated:number|null=null;
  if(command?.action==="claim") {
    claimed=(await request<{gain:Materials}>("claim",{run:command.run},"claim:"+command.run)).gain;
  } else if(command?.action==="donate") {
    const {material,count}=command;
    donated=(await request<{accepted:number}>("donate",{material,count},command.id)).accepted;
  }
  const state=await request<State>("view");
  const active=state.phase==="serving" || state.phase==="closed";
  if(state.eventPhase!=="active" && !active && !claimed)
    throw Error(state.eventPhase==="ended"?"圣诞活动已经结束。":"圣诞活动暂未开放。");
  const evening=Math.min(4,state.night);
  const view:ActivityView={...state,evening,claimed,donated,finished:state.phase==="finished"};
  const shop:Shop=active ? {evening,phase:state.phase as Shop["phase"],coins:state.coins,
    sales:state.sales,timedOut:state.timedOut} : startShop(evening,state.tips);
  const round:Round={shop,run:state.run??"",moves:[]};
  return {view,round,deadline:active?Date.now()+state.deadline-state.now:null};
}

export async function playLive(round:Round,action:ShopAction) {
  if(action.op==="open") {
    const {night,coins,run,deadline,now}=await request<State>("open",{},crypto.randomUUID());
    return {run,shop:{...startShop(night),phase:"serving" as const,coins},deadline:Date.now()+deadline-now};
  }
  if(action.op!=="make")throw Error("营业已结束。");
  const {run,shop}=round;
  const position=shop.sales.length;
  const sale=await request<{price:number;cost:number;guest:string}>("make",
    {run,position,recipe:action.recipe},crypto.randomUUID());
  const next=applyShopAction(shop,action);
  const last=next.sales.at(-1);
  if(!last || last.price!==sale.price || last.cost!==sale.cost || last.guest!==sale.guest)
    throw Error("营业进度已更新。");
  return {run,shop:next};
}

export const retryLive=(run:string)=>request("retry",{run},"retry:"+run);
