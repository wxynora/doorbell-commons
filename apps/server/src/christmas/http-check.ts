// Called from the isolated Farm HTTP fixture with ephemeral household credentials.
import assert from "node:assert/strict";
import type {TestContext} from "node:test";
import Fastify from "fastify";
import {christmasClient} from "./client.js";
import {registerChristmasRoutes} from "./routes.js";

export async function connectHuman(t:TestContext,config:Parameters<typeof christmasClient>[0],
  farm:{id:string;humanKey:string}) {
  const app=Fastify();
  t.after(()=>app.close());
  registerChristmasRoutes(app,{
    secureCookies:false,client:christmasClient(config),
    registrationAuth:{async getCurrentSession(token){
      assert.equal(token,"fixture");
      return {farmBinding:{farmDoorplate:farm.id,farmHumanKey:farm.humanKey}};
    }},
  });
  const base=await app.listen({host:"127.0.0.1",port:0});
  async function post(op:string,args:object={},request_id?:string){
    const response=await fetch(base+"/api/lingye/christmas",{method:"POST",
      headers:{cookie:"doorbell_session=fixture","content-type":"application/json"},
      body:JSON.stringify({op,args,request_id})});
    const result=await response.json() as {ok:boolean;data:Record<string,unknown>;error?:{code:string}};
    return {...result,status:response.status};
  }
  assert.equal((await post("notice")).data.reminder,"");
  assert.equal((await post("buy",{item:"wreath"},"wreath")).error?.code,"event_gold_insufficient");
  assert.equal((await post("buy",{item:"house"},"wrong-catalog")).status,400);
  assert.equal((await post("buy",{item:"lamp",price:0},"wrong-price")).status,400);
  assert.equal((await post("unwrap",{id:"old"},"unwrap")).status,400);
  const gift={item:"bell_tomato",wrapping:"棉纸",recipient:"2",card:"邻居晚安"};
  assert.equal((await post("gift",gift,"gift")).status,400);
  assert.equal((await post("openGift",{id:"test"},"open-gift")).status,400);
  const current=(await post("view")).data;
  assert.equal(current.eventGold,10);
  assert.equal("gift" in current || "neighbors" in current,false);
  const {run}=(await post("open",{},"open")).data;
  const sale=await post("make",{run,position:0,recipe:{
    base:"松枝圈",trim:"铜铃",wrap:"红带",sides:["松果",null],
  }},"sale");
  assert.equal(sale.status,200);
  assert.equal((await post("claim",{run},"early")).error?.code,"still_serving");
  assert.equal((await post("view")).data.count,1);
  assert.equal((await post("donate",{project:"tree",material:"fir",count:1},"manual")).status,400);
  for(let position=1;position<6;position++){
    const receipt=await post("make",{run,position,recipe:{base:"松枝圈",trim:"铜铃",wrap:"红带",sides:[null,null]}},"sale"+position);
    assert.equal(receipt.status,200);
  }
  assert.equal((await post("claim",{run},"close")).status,200);
  const before=await post("district");
  assert.equal((await post("donate",{material:"lights",count:1},"automatic")).data.accepted,1);
  assert.equal((await post("district")).data.progress,Number(before.data.progress)+1);
}
