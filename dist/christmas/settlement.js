import { eventEnd } from "./calendar.js";
import {randomUUID} from "node:crypto";
import {check,ChristmasError} from "./rules.js";
import {installChristmas} from "./schema.js";

export function reminder(opensAt,now){
  const end=eventEnd(opensAt);
  if(!(now>=opensAt && now>=end-86400000 && now<end))return "";
  const time=new Date(end+8*3600000).toISOString().slice(0,16).replace("T"," ");
  return "圣诞活动将于 "+time+"（北京时间） 结束。未使用的活动金币将在活动结束后按 1:1 自动结算为铃野金币。";
}

export function christmasLedger(commands,residentForFarm,opensAt){
  function post(farm,amount,reference,charge){
    const residentId=residentForFarm(farm);
    check(residentId,"farm_binding_unavailable",409);
    const businessType=charge?"christmas_material":"christmas_settlement";
    const key=JSON.stringify([businessType,opensAt,farm,reference]);
    const input={residentId,amount,currency:"gold",businessType,businessRef:key,idempotencyKey:key};
    try{
      if(charge)commands.chargeToSystem({...input,actor:"human"});
      else commands.creditFromSystem(input);
    }catch(e){
      if(e.code==="BALANCE_INSUFFICIENT" || e.code==="SPEND_LIMIT_EXCEEDED")throw new ChristmasError(e.code.toLowerCase(),409);
      throw e;
    }
  }
  return {charge:(farm,n,id)=>post(farm,n,id,true),credit:(farm,n,id)=>post(farm,n,id,false)};
}

export function santa(db,homes,night,random=Math.random){
  db.exec("BEGIN IMMEDIATE");
  try {
    if(db.prepare("INSERT OR IGNORE INTO christmas_visit_nights VALUES(?)").run(night).changes){
      const seen=new Set(db.prepare("SELECT DISTINCT farm FROM christmas_gifts WHERE sender IS NULL AND sender_name='圣诞老人'").all().map(r=>r.farm));
      const pool=homes().map(({farm})=>({farm,rank:Number(seen.has(farm))+random()})).sort((a,b)=>a.rank-b.rank);
      const count=Math.floor(pool.length*0.3+random());
      const add=db.prepare("INSERT INTO christmas_gifts(id,sender_name,farm,item,wrapping,card) VALUES(?,'圣诞老人',?,?,'红带','雪地上留着一串驯鹿的脚印。圣诞快乐！')");
      for(const {farm} of pool.slice(0,count))add.run(randomUUID(),farm,random()<.5?"bell_tomato":"star_berry");
    }
    db.exec("COMMIT");
  } catch(e) {
    if(db.isTransaction)db.exec("ROLLBACK");
    throw e;
  }
}

export function settlementJob(db,config,sync){
  if(!config)return ()=>{};
  const end=eventEnd(config.opensAt);
  let done=false,lastNight;
  const visitEnd=Math.min(end,config.visitEndsAt??end);
  return now=>{
    if(done)return;
    const night=Math.floor((now-12*3600000)/86400000)*86400000+12*3600000;
    if(config.homes && night>=config.opensAt && now<visitEnd && night!==lastNight){
      installChristmas(db);
      santa(db,config.homes,night);
      lastNight=night;
    }
    if(now<end)return;
    installChristmas(db);
    let failed=false;
    for(const {farm} of db.prepare("SELECT farm FROM christmas_coins WHERE amount>0").all()){
      db.exec("BEGIN IMMEDIATE");
      try{
        const {amount}=db.prepare("SELECT amount FROM christmas_coins WHERE farm=?").get(farm);
        if(amount>0){
          config.ledger.credit(farm,amount,"balance");
          db.prepare("UPDATE christmas_coins SET amount=0 WHERE farm=?").run(farm);
        }
        db.exec("COMMIT");
      }catch(error){
        if(db.isTransaction)db.exec("ROLLBACK");
        failed=true;
        console.error("[christmas] settlement pending",error.code??error.message);
      }
    }
    sync();
    done=!failed;
  };
}
