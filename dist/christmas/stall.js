import {guestAt,customQuote,goals} from "./shop.js";
import {isRecipe,decorations} from "./workshop.js";
import {check,saleMaterial} from "./rules.js";
import {earn,balance} from "./store.js";

function customer(day,sold){
  return guestAt({phase:"serving",evening:day,sales:{length:sold}});
}
function today(db,farm,day){
  return db.prepare("SELECT count(*) sold,coalesce(sum(price),0) revenue FROM christmas_stall WHERE farm=? AND day=?").get(farm,day);
}
export function overview(db,farm,day){
  const row=today(db,farm,day);
  return {...row,target:goals[day].target,eventGold:balance(db,farm),guest:customer(day,row.sold)};
}
export function sell({db,farm,credit},day,item){
  check(isRecipe(item) && item.sides);
  const {sold,revenue}=today(db,farm,day);
  const guest=customer(day,sold);
  check(guest,"stall_closed",409);
  const {price,card}=customQuote({phase:"serving",evening:day,sales:{length:sold}},item,decorations);
  db.prepare("INSERT INTO christmas_stall VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(farm,day,sold,guest.name,price,item.base,item.trim,item.wrap,...item.sides);
  const material=saleMaterial[card];
  credit(material,1);
  earn(db,farm,price);
  return {revenue:revenue+price,target:goals[day].target,buyer:guest.name,price,material,next:customer(day,sold+1)};
}
