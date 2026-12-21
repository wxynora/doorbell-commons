import type { DatabaseSync } from "node:sqlite";

// Local tuning. An award is an event entitlement, never a write to the live farm.
export const days = [
  ["wreath","bell_tomato"], ["stocking","snowball_vegetable"], ["lamp","star_berry"],
  ["cookie","winter_wheat"], ["friends","bell_tomato","star_berry"],
] as const;
export const prices = {wreath:45,stocking:55,lamp:85,cookie:65,friends:110,bell_tomato:8,star_berry:10} as const;
export const finishes = ["bench","mail","sleigh","arch","tree"] as const;
export const shopOnly = ["clock","hearth","house","swing","train"] as const;
export type Task = "sale";
export type Diary = { day:number; stamps:{day:number;task:Task}[]; awards:string[] };
const localDay=(time:number)=>Math.floor((time+8*3600000)/86400000);

export function diaryStore(db: DatabaseSync, opensAt:number) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS christmas_stamps(
      farm TEXT NOT NULL, day INTEGER NOT NULL, task TEXT NOT NULL, earned_at INTEGER NOT NULL, PRIMARY KEY(farm,day));
    CREATE TABLE IF NOT EXISTS christmas_awards(
      farm TEXT NOT NULL, source TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY(farm,source,item));
  `);
  const earned=db.prepare("INSERT OR IGNORE INTO christmas_awards VALUES(?,?,?)");
  const stamps=db.prepare("SELECT day,task FROM christmas_stamps WHERE farm=? ORDER BY day");
  const awards=db.prepare("SELECT item FROM christmas_awards WHERE farm=? ORDER BY rowid");
  function finish(farm:string, item:typeof finishes[number]) {
    earned.run(farm,"finish",item);
  }
  function read(farm:string,now:number):Diary {
    return {day:localDay(now)-localDay(opensAt),
      stamps:stamps.all(farm) as unknown as Diary["stamps"],awards:awards.all(farm).map(r=>String(r.item))};
  }
  return {read,finish};
}
