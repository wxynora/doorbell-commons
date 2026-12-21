import {randomUUID} from "node:crypto";
import {check,fields,materials} from "./rules.js";

export const prices={wreath:45,stocking:55,lamp:85,cookie:65,friends:110,bell_tomato:8,star_berry:10};
export function balance(db,farm){
  return db.prepare("SELECT amount FROM christmas_coins WHERE farm=?").get(farm)?.amount??0;
}
export function earn(db,farm,amount){
  if(amount)db.prepare("INSERT INTO christmas_coins VALUES(?,?) ON CONFLICT(farm) DO UPDATE SET amount=amount+excluded.amount").run(farm,amount);
}
export function buy({db,farm,credit},args,requestId,ledger){
  fields(args,["item"]);
  const {item}=args;
  check(typeof item==="string");
  if(materials.includes(item)){
    check(ledger,"ledger_unavailable",503);
    ledger.charge(farm,5000,requestId);
    credit(item,1);
    return {item,goldSpent:5000};
  }
  check(Object.hasOwn(prices,item));
  const seed=item==="bell_tomato" || item==="star_berry";
  if(!seed)check(!reserved(db,farm,item) && !db.prepare("SELECT 1 FROM christmas_awards WHERE farm=? AND item=?").get(farm,item),"already_owned",409);
  const price=prices[item];
  check(db.prepare("UPDATE christmas_coins SET amount=amount-? WHERE farm=? AND amount>=?").run(price,farm,price).changes===1,"event_gold_insufficient",409);
  db.prepare("INSERT INTO christmas_awards VALUES(?,?,?)").run(farm,seed?"shop:"+requestId:"shop",item);
  return {item,eventGoldSpent:price};
}

function reserved(db,farm,item){
  return db.prepare("SELECT 1 FROM christmas_gifts WHERE farm=? AND opened IS NULL AND item=?").get(farm,item);
}
export function gift({db,farm},args,eligible){
  fields(args,["recipient","item","wrapping","card"]);
  const {recipient,item,wrapping,card}=args;
  check(typeof recipient==="string" && recipient!==farm && eligible(recipient),"invalid_neighbor");
  check(typeof item==="string" && Object.hasOwn(prices,item));
  check(["红带","棉纸","礼盒"].includes(wrapping) && typeof card==="string");
  if(!["bell_tomato","star_berry"].includes(item))
    check(!reserved(db,recipient,item) && !db.prepare("SELECT 1 FROM christmas_awards WHERE farm=? AND item=?").get(recipient,item),"already_owned",409);
  check(db.prepare("UPDATE christmas_coins SET amount=amount-? WHERE farm=? AND amount>=?").run(prices[item],farm,prices[item]).changes===1,"event_gold_insufficient",409);
  db.prepare("INSERT INTO christmas_gifts(id,sender,sender_name,farm,item,wrapping,card) VALUES(?,?,?,?,?,?,?)")
    .run(randomUUID(),farm,farm+" 号小屋",recipient,item,wrapping,card);
  return {item,eventGoldSpent:prices[item]};
}
export function openGift({db,farm,now},args){
  fields(args);
  const gift=db.prepare(`UPDATE christmas_gifts SET opened=? WHERE id=(
    SELECT id FROM christmas_gifts WHERE farm=? AND opened IS NULL ORDER BY rowid LIMIT 1
  ) RETURNING id,sender_name AS sender,item,wrapping,card`).get(now,farm);
  if(!gift)return null;
  db.prepare("INSERT INTO christmas_awards VALUES(?,?,?)").run(farm,"gift:"+gift.id,gift.item);
  return gift;
}
