import {randomUUID} from "node:crypto";
import {startShop,openDoors,guestAt,makeToOrder,totals,goals,taste} from "./shop.js";
import {isRecipe,decorationsFor} from "./workshop.js";
import {check,fields,text,empty,saleMaterial,recipe} from "./rules.js";

export function counter({db,farm,credit,now,endsAt}) {
  const last=db.prepare("SELECT * FROM christmas_nights WHERE farm=? ORDER BY night DESC LIMIT 1").get(farm);
  const active=last?.tips===null;
  const night=active?last.night:(last?.night??-1)+1;
  function current() {
    const sales=db.prepare("SELECT * FROM christmas_sales WHERE farm=? AND run=? ORDER BY position")
      .all(farm,last.run).map(row=>({guest:row.guest,matched:row.price>3,price:row.price,cost:row.cost,card:row.card,
        note:row.note,custom:recipe(row)}));
    const shop={evening:night,coins:last.coins,sales,phase:"serving",timedOut:now>=last.deadline};
    if(shop.timedOut || !guestAt(shop)) shop.phase="closed";
    return shop;
  }
  function requireRun(a) {
    check(active && a.run===last.run,"stale_run",409);
    return current();
  }
  return {
    state() {
      if(night>=goals.length)return {night,phase:"finished"};
      const shop=active?current():startShop(night,last?.tips??0);
      const guest=guestAt(shop);
      return {night,phase:shop.phase,coins:shop.coins,goal:goals[night],decorations:decorationsFor(night),
        ...(active?{run:last.run,deadline:last.deadline,sales:shop.sales,timedOut:shop.timedOut,...totals(shop)}:{tips:last?.tips??0}),
        ...(guest?{guest:{name:guest.name,want:guest.want,favorite:guest.favorite,...taste(guest,night)}}:{})};
    },
    open(a) {
      fields(a);
      check(!active && night<goals.length,"night_unavailable",409);
      const run=randomUUID(),deadline=Math.min(endsAt,now+goals[night].seconds*1000);
      const shop=openDoors(startShop(night,last?.tips??0));
      db.prepare("INSERT INTO christmas_nights(farm,night,run,deadline,coins) VALUES(?,?,?,?,?)")
        .run(farm,night,run,deadline,shop.coins);
      return {run,deadline,night,now,coins:shop.coins};
    },
    make(a) {
      fields(a,["run","recipe","position"]);
      const shop=requireRun(a);
      check(shop.phase==="serving" && a.position===shop.sales.length,"sale_unavailable",409);
      fields(a.recipe,["base","trim","wrap","sides"]);
      check(isRecipe(a.recipe));
      const next=makeToOrder(shop,a.recipe);
      check(next!==shop,"invalid_sale");
      const sale=next.sales.at(-1);
      const {base,trim,wrap,sides}=a.recipe;
      db.prepare("INSERT INTO christmas_sales VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(farm,last.run,a.position,sale.guest,sale.card,sale.price,sale.cost,sale.note,null,base,trim,wrap,...sides);
      db.prepare("UPDATE christmas_nights SET coins=? WHERE farm=? AND run=?").run(next.coins,farm,last.run);
      return {price:sale.price,cost:sale.cost,guest:sale.guest};
    },
    retry(a) {
      fields(a,["run"]);
      const shop=requireRun(a);
      check(shop.phase==="closed" && !totals(shop).met,"retry_unavailable",409);
      db.prepare("DELETE FROM christmas_nights WHERE farm=? AND run=?").run(farm,last.run);
      return {night};
    },
    claim(a) {
      fields(a,["run"]);
      const shop=requireRun(a);
      check(shop.phase==="closed","still_serving",409);
      const tally=totals(shop);
      const gain=empty();
      for(const sale of shop.sales) {
        gain[saleMaterial[sale.card]]++;
      }
      if(tally.count===6) gain.lights++;
      for(const [k,v] of Object.entries(gain)) if(v)credit(k,v);
      const tips=tally.count+tally.savings+(tally.met?5:0);
      db.prepare("UPDATE christmas_nights SET tips=? WHERE farm=? AND run=?").run(tips,farm,last.run);
      return {...tally,gain,night};
    }
  };
}
