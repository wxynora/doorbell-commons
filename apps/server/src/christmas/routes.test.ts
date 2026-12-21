import assert from "node:assert/strict";
import test from "node:test";
import {createServer} from "node:http";
import {once} from "node:events";
import Fastify from "fastify";
import {christmasClient} from "./client.js";
import {registerChristmasRoutes} from "./routes.js";
import {AuthenticationRequiredError,QqNotGroupMemberError} from "../registration-auth.js";

test("session-bound human proxy rejects cross-side and cross-household requests", async t=>{
  let calls=0;
  const server=createServer(async (req,res)=>{
    calls++;
    const chunks:Buffer[]=[];
    for await(const data of req) chunks.push(data);
    const input=JSON.parse(Buffer.concat(chunks).toString());
    assert.equal(req.url,"/internal/doorbell/christmas/human");
    assert.equal(req.headers.authorization,"Bearer local-test");
    assert.deepEqual(input,{op:"view",args:{},farm_human_key:"bound",expected_farm_doorplate:"ABCDEF"});
    res.end(JSON.stringify({ok:true,data:{night:0}}));
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>{server.close();});
  const address=server.address();
  assert.ok(address && typeof address!=="string");
  const app=Fastify();
  t.after(()=>app.close());
  registerChristmasRoutes(app,{
    secureCookies:true,
    registrationAuth:{async getCurrentSession(token){
      if(token==="expired")throw new AuthenticationRequiredError();
      if(token==="left")throw new QqNotGroupMemberError();
      return {farmBinding:{farmHumanKey:"bound",farmDoorplate:"ABCDEF"}};
    }},
    client:christmasClient({apiBaseUrl:"http://127.0.0.1:"+address.port,requestTimeoutMs:5000,serviceToken:"local-test"}),
  });
  const post=(payload:object,token="a")=>app.inject({method:"POST",url:"/api/lingye/christmas",
    headers:{cookie:"doorbell_session="+token},payload});
  const view={op:"view",args:{}};
  for(const bad of [{...view,side:"ai"},{...view,resident:"b"},{...view,args:{farmId:"b"}},
    {op:"deliver",args:{},request_id:"d"},{op:"claim",args:{run:"r",moves:[]},request_id:"r"}])
    assert.equal((await post(bad)).statusCode,400);
  assert.equal((await post(view,"expired")).statusCode,401);
  assert.equal((await post(view,"left")).statusCode,403);
  assert.equal(calls,0);
  const response=await post(view);
  assert.equal(response.statusCode,200);
  assert.equal(response.headers["cache-control"],"no-store");
  assert.equal(response.json().data.night,0);
  assert.equal(calls,1);
});
