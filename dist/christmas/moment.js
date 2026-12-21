// One process serves one Farm world. Restore once at boot, publish only after COMMIT.
let started;
const duration=86400000;
const rates={cropValue:1.15,dishValue:1.1,fishingRareWeight:1.5,fishingJunk:.5};
export function restoreMoment(db){
  started=db?.prepare("SELECT started FROM christmas_moment WHERE event=2026").get()?.started;
}
export function stageMoment(db,now,homes,readFarm,grant){
  db.prepare("INSERT INTO christmas_moment(event,started) VALUES(2026,?)").run(now);
  const rewards=homes().map(({farm})=>grant(db,readFarm(farm)));
  return ()=>{
    started=now;
    for(const reward of rewards)reward.publish();
  };
}
const active=now=>now>=started && now<started+duration;
export function momentMultiplier(kind,now){
  return active(now) ? rates[kind]??1 : 1;
}
export function momentNotice(now){
  if(!active(now))return "";
  const end=new Date(started+duration+8*3600000);
  return "🎄 圣诞时刻已开启！种地收成价值 +15%，正常料理锁价 +10%，钓鱼稀有及以上权重 ×1.5、垃圾率减半。可与流光时刻叠加，原每日上限不变。至北京时间 "+
    (end.getUTCMonth()+1)+"月"+end.getUTCDate()+"日 "+end.toISOString().slice(11,19)+"。";
}
