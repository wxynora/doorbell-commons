import { eventEnd, eventDay } from "./calendar.js";
import {reminder} from "./settlement.js";
import {createChristmasService} from "./service.js";
import {ChristmasError} from "./rules.js";
import {bases,trims,wraps,decorations} from "./workshop.js";

import {prices} from "./store.js";

const products={wreath:"双铃门环",stocking:"壁挂暖袜",lamp:"星光提灯",cookie:"姜饼门牌",friends:"初雪伙伴",
  bell_tomato:"铃铛番茄种子",star_berry:"星灯浆果种子"};
const productIds=new Map(Object.entries(products).map(([id,name])=>[name,id]));
const giftFormat="圣诞:送:门牌号+商品名+包装+卡片";
const buyFormat="圣诞:买:商品名";
function catalog(eventGold){
  const list=Object.entries(products).map(([id,name])=>name+" "+prices[id]);
  return ["活动金币 "+eventGold,list.slice(0,5).join(" · "),list.slice(5).join(" · "),
    "包装 "+wraps.join(" · "),"自购 "+buyFormat,giftFormat].join("\n");
}
const rewards=new Map([["松枝","fir"],["缎带","ribbon"],["灯串","lights"]]);
const errors={
  district_complete:"全区共建和圣诞时刻都已完成啦。",
  invalid_neighbor:"请选择其他有效邻居。",
  already_owned:"对方已有这件家具。",
  event_gold_insufficient:"活动金币不足。",
  stall_closed:"今天的六位客人都招待完啦。",
  event_closed:"圣诞礼物铺暂未开放。",
  invalid_request:"组合没认出来，请按 a1+b2+c3 选坯子、主件和包装。",
};
export function christmasOption(option){
  return typeof option==="string" && (option==="圣诞" || option.startsWith("圣诞:") || /^a\d+\+/.test(option));
}
function progress({revenue,target}){
  return "今日营业额 "+revenue+"/"+target+(revenue>=target?"｜已签到":"");
}
function guestLine(guest){
  return guest ? guest.name+"｜"+guest.want : errors.stall_closed;
}
function contribution({wallet,progress,goalTotal,moment}){
  return [
    "自家材料｜"+[...rewards].map(([name,id])=>name+" ×"+wallet[id]).join(" · "),
    "全区共建 "+progress+"/"+goalTotal+"｜圣诞时刻 "+moment.progress+"/"+moment.goal,
    moment.progress>=moment.goal?errors.district_complete:"提交材料 圣诞:提交:材料名+数量，例如 圣诞:提交:松枝+3",
  ].join("\n");
}
function receipt(view,day){

  return [
    "雪夜礼物铺 · 第"+day+"天",
    "今日营业 "+view.sold+"/6｜活动金币 "+view.eventGold,
    progress(view),guestLine(view.guest),
    // The parts menu only matters while a guest is waiting.
    ...(view.guest?["卖给客人 a1+b2+c3，左右侧饰可加 +d1+e2。",
      "坯子 a1 松枝圈 · a2 毛毡星 · a3 木底座",
      "主件 b1 铜铃 · b2 灯珠 · b3 刺绣贴",
      "包装 c1 红带 · c2 棉纸 · c3 礼盒",
      "侧饰（可选）"+decorations.map((name,i)=>"d"+(i+1)+"/e"+(i+1)+" "+name).join(" · ")]:[]),
    "自购 "+buyFormat+"｜送礼 圣诞:送礼",
    contribution(view),
  ].join("\n");
}
const reply=(text,ok=true)=>({status:ok?200:400,json:{ok,text}});
export function createChristmasTogether(db,config){
  let service;
  const active=now=>config && now>=config.opensAt && now<eventEnd(config.opensAt);
  return {
    reminder(now){
      if(!active(now))return "";
      const entry='🎄 铃野圣诞集市《每一盏灯都有来处》已开放。使用 doorbell({"op":"farm.together.choose","args":{"option":"圣诞"}}) 进入。';
      const closing=reminder(config.opensAt,now);
      return closing?entry+"\n"+closing:entry;
    },
    entry(now){return active(now)?"圣诞 · 雪夜礼物铺｜圣诞":""},
    // Pending gifts arrive on a successful farm.status, also after the event ends.
    giftStatus(farmId,now){
      if(!config || now<config.opensAt)return "";
      service??=createChristmasService(db,config);
      const lines=[];
      for(let gift;(gift=service.executeTogether({farmId,op:"openGift",args:{}},now));)
        lines.push("来自"+gift.sender+" · "+products[gift.item]+" · "+gift.wrapping+(gift.card?"\n卡片｜"+gift.card:""));
      return lines.length?"🎁 收到圣诞礼物，已放进自家：\n"+lines.join("\n"):"";
    },
    choose(farmId,option,now){
      const ended=config && now>=eventEnd(config.opensAt);
      if(!active(now)){
        if(ended && option.startsWith("圣诞:送"))return reply("圣诞送礼已结束。",false);
        return reply(errors.event_closed,false);
      }
      try{
        service??=createChristmasService(db,config);
        const run=(op,args={})=>service.executeTogether({farmId,op,args},now);
        if(option==="圣诞")return reply(receipt(run("view"),1+eventDay(config.opensAt,now)));
        if(option==="圣诞:送礼")return reply(catalog(run("catalog").eventGold));
        if(option.startsWith("圣诞:提交")){
          const match=/^圣诞:提交:([^+]+)\+(\d+)$/.exec(option);
          const name=match?.[1], material=rewards.get(name), count=Number(match?.[2]);
          if(!material || !Number.isSafeInteger(count) || count<1)
            return reply("请按 圣诞:提交:材料名+数量 提交，材料可选松枝、缎带、灯串，数量填正整数。",false);
          try{
            const result=run("donate",{material,count});
            return reply("已提交"+name+" ×"+result.accepted+"。\n"+contribution(result));
          }catch(error){
            if(error instanceof ChristmasError && error.code==="nothing_accepted")
              return reply("自家没有可提交的"+name+"。",false);
            throw error;
          }
        }
        if(option.startsWith("圣诞:买")){
          const name=/^圣诞:买:(.+)$/s.exec(option)?.[1];
          if(!productIds.has(name))return reply("请按 "+buyFormat+" 购买。",false);
          try{
            const bought=run("buy",{item:productIds.get(name)});
            return reply("已买下 "+name+" · 活动金币 −"+bought.eventGoldSpent);
          }catch(error){
            if(error instanceof ChristmasError && error.code==="already_owned")return reply("自家已有这件家具。",false);
            throw error;
          }
        }
        if(option.startsWith("圣诞:送")){
          const match=/^圣诞:送:([^+]+)\+([^+]+)\+([^+]+)\+(.*)$/s.exec(option);
          if(!match || !productIds.has(match[2]) || !wraps.includes(match[3]))
            return reply("请按 "+giftFormat+" 送礼。",false);
          const [,recipient,name,wrapping,card]=match;
          const sent=run("gift",{recipient,item:productIds.get(name),wrapping,card});
          return reply("已送给 "+recipient+" 号小屋 · "+name+" · 活动金币 −"+sent.eventGoldSpent);
        }
        const recipe=/^a([1-3])\+b([1-3])\+c([1-3])(?:\+d([1-9]\d*))?(?:\+e([1-9]\d*))?$/.exec(option);
        if(recipe){
          const [,a,b,c,d,e]=recipe;
          const design={base:bases[a-1],trim:trims[b-1],wrap:wraps[c-1],
            sides:[d,e].map(n=>n?decorations[n-1]:null)};
          if(design.sides.includes(undefined))return reply(errors.invalid_request,false);
          const sale=run("sell",design);
          const material=[...rewards].find(([,id])=>id===sale.material)[0];
          return reply(sale.buyer+" 买下了礼物 · 活动金币 +"+sale.price+" · "+material+" ×1\n"+guestLine(sale.next)+"\n"+progress(sale));
        }
        return reply(errors.invalid_request,false);
      }catch(error){
        if(error instanceof ChristmasError && Object.hasOwn(errors,error.code))return reply(errors[error.code],false);
        return reply("礼物铺暂时无法使用，请稍后再试。",false);
      }
    }
  };
}
