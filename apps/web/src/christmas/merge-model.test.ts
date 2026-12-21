import assert from "node:assert/strict";
import { test } from "node:test";
import { applyShopAction, customQuote, guestAt, openDoors, startShop, totals, type Card } from "./merge-model.ts";
import type { Recipe } from "./workshop.ts";

const gifts: Record<Card,Recipe> = {
  pinecone:{base:"松枝圈",trim:"刺绣贴",wrap:"棉纸",sides:[null,null]},
  bell:{base:"松枝圈",trim:"铜铃",wrap:"棉纸",sides:[null,null]},
  ribbon:{base:"毛毡星",trim:"刺绣贴",wrap:"红带",sides:[null,null]},
  star:{base:"毛毡星",trim:"灯珠",wrap:"棉纸",sides:[null,null]},
  gift:{base:"木底座",trim:"灯珠",wrap:"礼盒",sides:[null,null]},
};

test("one opening, no advance order and six consecutive hand-made deliveries", () => {
  let shop = startShop();
  assert.equal(guestAt(shop),undefined);
  assert.equal(applyShopAction(shop,{op:"make",recipe:gifts.pinecone}),shop);
  shop = openDoors(shop);
  for (const card of ["pinecone","bell","ribbon","star","gift","star"] as const) {
    assert.equal(guestAt(shop)?.favorite,card);
    assert.equal(openDoors(shop),shop);
    const next = applyShopAction(shop,{op:"make",recipe:gifts[card]});
    assert.equal(next.sales.length,shop.sales.length+1);
    assert.equal(next.coins,shop.coins+next.sales.at(-1)!.price-3);
    shop = next;
  }
  assert.equal(shop.phase,"closed");
  assert.equal(guestAt(shop),undefined);
  assert.equal(totals(shop).count,6);
  assert.equal(applyShopAction(shop,{op:"make",recipe:gifts.star}),shop);
});

test("off-request gifts advance the queue at low pay, even with symmetric sides", () => {
  const shop = openDoors(startShop());
  const recipe: Recipe = {...gifts.gift,sides:["雪花","雪花"]};
  assert.equal(customQuote(shop,gifts.gift)?.price,3);
  const next = applyShopAction(shop,{op:"make",recipe});
  assert.equal(totals(next).revenue,3);
  assert.equal(next.coins,shop.coins-2);
  assert.notEqual(guestAt(next),guestAt(shop));
  assert.doesNotMatch(next.sales[0]!.note,/松香/);
});

test("incomplete or unaffordable gifts cannot be delivered", () => {
  const shop = openDoors(startShop());
  assert.equal(applyShopAction(shop,{op:"make",recipe:{base:"松枝圈",trim:"铜铃",wrap:"红带"}}),shop);
  const broke = {...shop,coins:2};
  assert.equal(applyShopAction(broke,{op:"make",recipe:gifts.pinecone}),broke);
  assert.equal(shop.coins,18);
});

test("all five nights can reach the target using just the workbench",()=>{
  for(let evening=0;evening<5;evening++){
    let shop=openDoors(startShop(evening));
    for(let n=0;n<6;n++){
      const guest=guestAt(shop)!;
      const recipe: Recipe={...gifts[guest.favorite],sides:["雪花","雪花"]};
      shop=applyShopAction(shop,{op:"make",recipe});
    }
    assert.equal(shop.phase,"closed");
    assert.equal(totals(shop).met,true);
  }
});

test("later evenings add usable side ornaments and guests can reward the new choices", () => {
  const additions = [["姜饼人","糖果杖"],["金星","蓝彩球"],["圣诞袜","雪人"],["驯鹿","小树"]] as const;
  for (let evening=0; evening<5; evening++) {
    let shop=openDoors(startShop(evening));
    const request=guestAt(shop)!;
    for (const [unlock, pair] of additions.entries()) {
      for (const piece of pair) {
        const recipe: Recipe={...gifts[request.favorite], sides:[piece,null]};
        assert.equal(!!customQuote(shop,recipe), evening>unlock, piece+" night "+(evening+1));
      }
    }
    const rewarded = new Set<string>();
    while (shop.phase==="serving") {
      const guest=guestAt(shop)!;
      for (const piece of additions[evening-1] ?? []) {
        const recipe: Recipe={...gifts[guest.favorite],sides:[null,piece]};
        if (customQuote(shop,recipe)?.accent) rewarded.add(piece);
      }
      shop=applyShopAction(shop,{op:"make",recipe:gifts[guest.favorite]});
    }
    assert.deepEqual(rewarded,new Set(additions[evening-1] ?? []));
  }
  assert.equal(customQuote(openDoors(startShop(5)),{...gifts.pinecone,sides:["驯鹿",null]}),null);
});

test("each night introduces a new face and returning customers keep their own portrait",()=>{
  const faces=new Map<string,string>();
  for(let evening=0;evening<5;evening++){
    let shop=openDoors(startShop(evening));
    for(let i=0;i<6;i++){
      const guest=guestAt(shop)!;
      if(faces.has(guest.name)) assert.equal(faces.get(guest.name),guest.kind);
      faces.set(guest.name,guest.kind);
      shop=applyShopAction(shop,{op:"make",recipe:gifts[guest.favorite]});
    }
    assert.equal(faces.size,6+evening);
    assert.equal(new Set(faces.values()).size,faces.size);
  }
});
