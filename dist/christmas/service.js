import {stageMoment} from "./moment.js";
import {stageMomentRewards} from "./inventory.js";
import { eventEnd, eventDay } from "./calendar.js";
import {overview,sell} from "./stall.js";
import {balance,buy,earn,gift,openGift} from "./store.js";
import {reminder} from "./settlement.js";
import {diaryStore} from "./calendar.js";

import {isDeepStrictEqual} from "node:util";
import {randomUUID} from "node:crypto";
import {installChristmas} from "./schema.js";
import {check,empty,fields,materials,projects,text} from "./rules.js";

import {counter} from "./counter.js";

function district(db,thresholds) {
  // Include contributions recorded before donations became district-wide.
  const total=db.prepare("SELECT coalesce(sum(amount),0) AS n FROM christmas_progress").get().n;
  const goalTotal=thresholds.at(-1), progress=Math.min(total,goalTotal);
  const unlocked=projects.filter((_,i)=>progress>=thresholds[i]);
  return {progress,goalTotal,unlocked,moment:{progress:total-progress,goal:270}};
}
function districtThresholds(needs,days) {
  // Six households each contribute half of their six daily sales.
  const budget=6*3*days;
  const steps=projects.map(p=>needs===undefined?1:materials.reduce((n,m)=>n+needs[p][m],0));
  const total=steps.reduce((sum,n)=>sum+n,0);
  const goal=needs===undefined?budget:Math.min(total,budget);
  let cumulative=0;
  return steps.map(step=>{
    cumulative+=step;
    return total?Math.ceil(cumulative*goal/total):0;
  });
}
function wallet(db,farm) {
  const result=empty();
  for(const row of db.prepare("SELECT material,amount FROM christmas_wallet WHERE farm=?").all(farm))
    result[row.material]=row.amount;
  return result;
}
export function createChristmasService(db,{opensAt,needs,eligible=()=>false,ledger,stageRewards,goldForFarm,homes,readFarm}) {
  check(Number.isSafeInteger(opensAt) && (needs===undefined || projects.every(p=>materials.every(m=>
    Number.isSafeInteger(needs?.[p]?.[m]) && needs[p][m]>=0))),"invalid_event_config",503);
  const endsAt=eventEnd(opensAt);
  const thresholds=districtThresholds(needs,Math.max(0,eventDay(opensAt,endsAt)));
  installChristmas(db);
  const diary=diaryStore(db,opensAt);
  const receipt=db.prepare("SELECT op,args,result FROM christmas_receipts WHERE farm=? AND side=? AND id=?");
  const save=db.prepare("INSERT INTO christmas_receipts VALUES(?,?,?,?,?,?)");
  const add=db.prepare(`INSERT INTO christmas_wallet VALUES(?,?,?)
    ON CONFLICT(farm,material) DO UPDATE SET amount=amount+excluded.amount`);
  function execute({farmId:farm,side,op,args,requestId},now=Date.now(),together=false) {
    check(text(farm) && ["human","ai"].includes(side) && text(op) && Number.isSafeInteger(now));
    const read=["notice","view","district","postcard","catalog"].includes(op);
    check(together ? ["view","sell","catalog","gift","openGift","buy","donate"].includes(op)
      : (side==="human" && !["catalog","gift","openGift"].includes(op)) || op==="district","invalid_action");
    // Only caller-provided keys can be replayed. A plain Together choice has no retry key.
    const keyed=requestId!==undefined;
    check(read ? !keyed : keyed ? text(requestId) : together);
    db.exec(read?"BEGIN":"BEGIN IMMEDIATE");
    try {
      const prior=keyed?receipt.get(farm,side,requestId):null;
      if(prior) {
        check(prior.op===op && isDeepStrictEqual(JSON.parse(prior.args),args),"request_conflict",409);
        const replay=JSON.parse(prior.result);
        db.exec("COMMIT");
        return replay;
      }
      const phase=now<opensAt?"upcoming":now<endsAt?"active":"ended";
      check(phase==="active" || ["notice","view","district","postcard"].includes(op) ||
        (phase==="ended" && ["claim","openGift"].includes(op)),"event_closed",409);
      const ctx={db,farm,now,endsAt,credit:(material,n)=>add.run(farm,material,n)};
      const day=eventDay(opensAt,now);
      const game=side==="human"&&["view","open","make","retry","claim"].includes(op)?counter(ctx):null;
      const grants=[];
      let result,publishMoment;
      if(together && op==="catalog") {
        result={eventGold:balance(db,farm)};
      } else if(together && op==="view") {
        result={...overview(db,farm,day),wallet:wallet(db,farm),...district(db,thresholds)};
      } else if(together && op==="sell") {
        result=sell(ctx,day,args);
        if(result.revenue>=result.target && result.revenue-result.price<result.target) diary.record(farm,"sale",now,grants);
      } else if(op==="buy") {
        // Together buys only event-gold shop items; materials stay on the human Lingye-gold shop.
        check(!together || !materials.includes(args?.item));
        result=buy(ctx,args,requestId??randomUUID(),ledger);
        if(result.eventGoldSpent) grants.push(result.item);
      } else if(side==="human" && op==="notice") {
        fields(args);
        result={active:phase==="active",reminder:reminder(opensAt,now)};
      } else if(op==="gift") {
        result=gift(ctx,args,eligible);
      } else if(op==="openGift") {
        result=openGift(ctx,args);
        if(result) grants.push(result.item);
      } else if(op==="postcard") {
        fields(args);
        check(phase==="ended","postcard_unavailable",409);
        // Contributions close at endsAt. Private correspondence never enters this projection.
        result={endsAt,unlocked:district(db,thresholds).unlocked};
      } else if(op==="view" || op==="district") {
        fields(args);
        result={eventPhase:phase,opensAt,endsAt,now,...district(db,thresholds)};
        if(op==="view")Object.assign(result,game.state(),{
          gold:goldForFarm?.(farm)??0,wallet:wallet(db,farm),eventGold:balance(db,farm),reminder:reminder(opensAt,now),diary:diary.read(farm,now),
        });
      } else if(op==="donate") {
        fields(args,["material","count"]);
        const {material,count}=args;
        check(materials.includes(material)&&Number.isSafeInteger(count)&&count>0);
        const {progress,goalTotal,moment}=district(db,thresholds);
        const remaining=progress<goalTotal?goalTotal-progress:moment.goal-moment.progress;
        if(together)check(remaining>0,"district_complete",409);
        const stock=wallet(db,farm);
        const accepted=Math.min(stock[material],count,remaining);
        check(accepted>0,"nothing_accepted",409);
        db.prepare("UPDATE christmas_wallet SET amount=amount-? WHERE farm=? AND material=?").run(accepted,farm,material);
        db.prepare(`INSERT INTO christmas_progress VALUES('district',?,?)
          ON CONFLICT(project,material) DO UPDATE SET amount=amount+excluded.amount`).run(material,accepted);
        if(progress===goalTotal && accepted===remaining)
          publishMoment=stageMoment(db,now,homes,readFarm,stageMomentRewards);
        result={accepted};
        if(together){
          stock[material]-=accepted;
          if(progress===goalTotal)moment.progress+=accepted;
          Object.assign(result,{wallet:stock,progress:Math.min(progress+accepted,goalTotal),goalTotal,moment});
        }
      } else {
        check(game && Object.hasOwn(game,op)&&op!=="state","invalid_action");
        result=game[op](args);
      }
      // This runs only after a successful business operation, in its transaction.
      if (op==="claim" && result.count>0) {
        if(phase==="ended" && ledger)ledger.credit(farm,result.revenue,"late:"+args.run);
        else earn(db,farm,result.revenue);
        if (result.count===6) diary.finish(farm,"bench",grants);
      }
      const staged=grants.length ? stageRewards?.(farm,grants) : null;
      if(keyed)save.run(farm,side,requestId,op,JSON.stringify(args),JSON.stringify(result));
      db.exec("COMMIT");
      publishMoment?.();
      staged?.publish();
      return result;
    } catch(error) {
      if(db.isTransaction)db.exec("ROLLBACK");
      throw error;
    }
  }
  return {execute,executeTogether:(input,now)=>execute({...input,side:"ai"},now,true)};
}
