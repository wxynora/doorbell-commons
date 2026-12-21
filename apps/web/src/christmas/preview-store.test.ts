import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { ShopAction } from "./merge-model.ts";
import { createPreviewStore, PreviewRuleError } from "./preview-store.ts";

const moves = [
  {op:"open"},
  {op:"make",recipe:{base:"松枝圈",trim:"刺绣贴",wrap:"棉纸",sides:["松果",null]}},
  {op:"make",recipe:{base:"松枝圈",trim:"铜铃",wrap:"红带",sides:["冬青果","灯珠"]}},
  {op:"make",recipe:{base:"毛毡星",trim:"刺绣贴",wrap:"红带",sides:[null,null]}},
  {op:"make",recipe:{base:"毛毡星",trim:"灯珠",wrap:"棉纸",sides:["灯珠","灯珠"]}},
  {op:"make",recipe:{base:"木底座",trim:"刺绣贴",wrap:"礼盒",sides:["松果","雪花"]}},
  {op:"make",recipe:{base:"毛毡星",trim:"灯珠",wrap:"红带",sides:["雪花","雪花"]}},
] satisfies readonly ShopAction[];

test("no direct checkout or finished-stock operations can be replayed even after opening", () => {
  using db = new DatabaseSync(":memory:");
  const store = createPreviewStore(db,()=>Date.UTC(2026,11,21));
  for(const action of [{op:"buy",card:"bell"},{op:"display",card:"bell"},{op:"serve",card:"pinecone"},
    {op:"serve",card:"handmade"},{op:"list",id:randomUUID(),price:9},{op:"rush"}]){
    assert.throws(()=>store.act("a",{action:"claim",evening:0,run:randomUUID(),
      moves:[{op:"open"},action,{op:"timeout"}]}),PreviewRuleError);
  }
  assert.equal(store.view("a").evening,0);
});

test("materials come from a valid, closed evening and can only be granted once per run", () => {
  using db = new DatabaseSync(":memory:");
  const store = createPreviewStore(db,()=>Date.UTC(2026,11,21));
  const run = randomUUID();
  assert.throws(() => store.act("a", { action: "claim", evening: 0, run, moves: moves.slice(0, -1) }), PreviewRuleError);
  assert.throws(() => store.act("a", { action: "claim", evening: 0, run, moves: [{ op: "serve", card: "gift" }, ...moves] }), PreviewRuleError);
  assert.deepEqual(store.act("a", { action: "claim", evening: 0, run, moves }).claimed, { fir: 1, ribbon: 2, lights: 4 });
  assert.deepEqual(store.act("a", { action: "claim", evening: 0, run, moves }).wallet, { fir: 1, ribbon: 2, lights: 4 });
  assert.throws(() => store.act("b", { action: "claim", evening: 0, run, moves }), PreviewRuleError);
});

test("two residents unlock the same project, deducting only actual accepted material", () => {
  using db = new DatabaseSync(":memory:");
  const store = createPreviewStore(db,()=>Date.UTC(2026,11,21));
  for (const resident of ["a", "b"] as const) store.act(resident, { action: "claim", evening: 0, run: randomUUID(), moves });
  const first = { action: "donate", id: randomUUID(), material: "ribbon", count: 5 };
  assert.equal(store.act("a", first).donated, 2);
  assert.equal(store.act("a", first).wallet.ribbon, 0);
  assert.throws(() => store.act("a", { ...first, count: 1 }), PreviewRuleError);
  assert.equal(store.view("b").wallet.ribbon, 2);
  assert.equal(store.view("b").unlocked.includes("wreath"), false);
  assert.equal(store.act("b", { action: "donate", id: randomUUID(), material: "lights", count: 3 }).donated, 3);
  assert.equal(store.view("a").wallet.lights, 4);
  assert.deepEqual(store.view("a").progress, store.view("b").progress);
  assert.equal(store.view("a").unlocked.includes("wreath"), true);
  assert.equal(createPreviewStore(db,()=>Date.UTC(2026,11,21)).view("b").unlocked.includes("wreath"), true);
});

test("each of the five nights welcomes six different people and the second guest list changes", async () => {
  const { guestAt, startShop, openDoors, applyShopAction } = await import("./merge-model.ts");
  const nights = new Set();
  for (let evening = 0; evening < 5; evening++) {
    let shop = openDoors(startShop(evening));
    const names = [];
    for (let i=0;i<6;i++) {
      names.push(guestAt(shop)!.name);
      const gift = moves.find(m => m.op==="make" && applyShopAction(shop,m)!==shop)!;
      shop = applyShopAction(shop,gift);
    }
    assert.equal(new Set(names).size, 6, "第 " + (evening + 1) + " 晚不应有客人重复进店");
    nights.add(names.join("/"));
  }
  assert.equal(nights.size, 5);
});

test("made-to-order layouts change the price, cost and timed checkout without purchasing finished goods", async () => {
  const { applyShopAction, startShop, openDoors, totals, timeLeft } = await import("./merge-model.ts");
  const recipe = {base:"松枝圈", trim:"铜铃", wrap:"红带", sides:["松果","松果"]} as const;
  const opened = openDoors(startShop());
  const precise = applyShopAction(opened, {op:"make",recipe:{...recipe,sides:["松果","松果"]}});
  const mixed = applyShopAction(opened, {op:"make",recipe:{...recipe,sides:["松果","雪花"]}});
  const plain = applyShopAction(opened, {op:"make",recipe:{...recipe,sides:[null,null]}});
  assert.equal(precise.coins,opened.coins+10);
  assert.equal(totals(precise).revenue,15);
  assert.equal(totals(precise).profit,10);
  assert.equal(totals(mixed).revenue,12);
  assert.equal(totals(plain).revenue,9);
  assert.equal(timeLeft(0,null,999999),180);
  assert.equal(timeLeft(4,null,0),120);
  assert.equal(timeLeft(1,2000,1999),1);
  assert.equal(timeLeft(1,2000,3000),0);
  using db = new DatabaseSync(":memory:");
  const store = createPreviewStore(db,()=>Date.UTC(2026,11,21));
  const receipt = {action:"claim", evening:0, run:randomUUID(), moves:[{op:"open"},{op:"make",recipe},{op:"timeout"}]};
  assert.throws(()=>store.act("a",{...receipt,moves:[...receipt.moves,{op:"serve",card:"bell"}]}),PreviewRuleError);
  assert.throws(()=>store.act("a",{...receipt,moves:[{op:"open"},{op:"make",recipe:{...recipe,sides:["松果","石头"]}},{op:"timeout"}]}),PreviewRuleError);
  const result = store.act("a",receipt);
  assert.equal(result.wallet.fir,1);
  assert.equal(result.tips,3);
  assert.equal(result.evening,1);
  assert.equal(result.evening,1);
});

test("a newly available side piece is checked against the household's saved evening on replay", () => {
  using db = new DatabaseSync(":memory:");
  const store=createPreviewStore(db,()=>Date.UTC(2026,11,21));
  const recipe={base:"松枝圈",trim:"铜铃",wrap:"红带",sides:["姜饼人",null]};
  const claim={action:"claim",run:randomUUID(),evening:0,moves:[{op:"open"},{op:"make",recipe},{op:"timeout"}]};
  assert.throws(()=>store.act("a",claim),PreviewRuleError);
  store.act("a",{action:"claim",run:randomUUID(),evening:0,moves});
  assert.equal(createPreviewStore(db,()=>Date.UTC(2026,11,21)).act("a",{...claim,evening:1}).evening,2);
  assert.throws(()=>store.act("b",{...claim,run:randomUUID()}),PreviewRuleError);
});

test("human preview cannot send, open, enumerate neighbors or stamp",()=>{
  using db=new DatabaseSync(":memory:");
  const store=createPreviewStore(db,()=>Date.UTC(2026,11,20,16));
  for(const action of ["send","deliver","keep","unwrap","hang","cord","sign"])
    assert.throws(()=>store.act("a",{action}),PreviewRuleError);
  const earned=store.act("a",{action:"claim",run:randomUUID(),evening:0,moves});
  assert.deepEqual(earned.diary?.awards,["bench"]);
  for (const action of ["gift","openGift"]) {
    assert.throws(()=>store.act("a",{action,id:randomUUID(),item:"wreath",recipient:"b",wrapping:"棉纸",card:"门口见！"}),PreviewRuleError);
  }
  assert.equal(store.view("a").eventGold,earned.eventGold);
  assert.equal("neighbors" in earned,false);
  assert.equal("gift" in earned,false);
  store.act("a",{action:"donate",id:randomUUID(),material:"lights",count:4});
  assert.deepEqual(store.view("a").diary?.stamps,[]);
});

test("one shared bar unlocks in order regardless of material and rejects project selection",()=>{
  using db=new DatabaseSync(":memory:");
  const store=createPreviewStore(db,()=>Date.UTC(2026,11,21));
  store.act("a",{action:"claim",run:randomUUID(),evening:0,moves});
  for(const material of ["lights","ribbon"])store.act("a",{action:"donate",id:randomUUID(),material,count:9});
  const other=store.view("b");
  assert.equal(other.progress,6);
  assert.deepEqual(other.unlocked,["wreath"]);
  assert.throws(()=>store.act("a",{action:"donate",project:"riverstars",id:randomUUID(),material:"fir",count:1}),PreviewRuleError);
});

test("shop keeps material gold separate, credits sales once and converts leftover once",()=>{
  using db=new DatabaseSync(":memory:");
  let now=Date.UTC(2026,11,20,16);
  const store=createPreviewStore(db,()=>now);
  const buy={action:"buy",id:randomUUID(),item:"fir"};
  const start=store.view("a").gold;
  assert.equal(store.act("a",buy).gold,start-5000);
  assert.equal(store.act("a",buy).wallet.fir,1);
  assert.equal(store.view("b").wallet.fir,0);
  assert.throws(()=>store.act("a",{...buy,id:randomUUID(),item:"lamp"}));
  const claim={action:"claim",run:randomUUID(),moves,evening:0};
  const earned=store.act("a",claim).eventGold;
  assert.equal(earned,12+19+10+26+22+26);
  assert.equal(store.act("a",claim).eventGold,earned);
  const lamp={...buy,id:randomUUID(),item:"lamp"};
  assert.ok(store.act("a",lamp).diary?.awards.includes("lamp"));
  assert.equal(store.act("a",lamp).eventGold,earned-85);
  assert.throws(()=>store.act("a",{...lamp,id:randomUUID()}));
  now+=4*86400000;
  assert.match(store.view("a").reminder,/1:1/);
  now+=86400000;
  assert.equal(store.view("a").eventGold,0);
  assert.equal(store.view("a").gold,start-5000+earned-85);
  assert.throws(()=>store.act("a",{...buy,id:randomUUID()}));
});

test("late preview opening still closes after Christmas Day in Beijing",()=>{
  using db=new DatabaseSync(":memory:");
  let now=Date.parse("2026-12-23T20:15:00+08:00");
  const store=createPreviewStore(db,()=>now);
  now=Date.parse("2026-12-25T00:00:00+08:00");
  assert.match(store.view("a").reminder,/2026-12-26 00:00/);
  store.act("a",{action:"buy",item:"fir",id:randomUUID()});
  now+=86400000;
  assert.throws(()=>store.act("a",{action:"buy",item:"fir",id:randomUUID()}),/打烊/);
  assert.throws(()=>store.act("a",{action:"donate",material:"fir",count:1,id:randomUUID()}),/结束/);
});
