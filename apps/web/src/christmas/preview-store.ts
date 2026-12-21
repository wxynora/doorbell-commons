import { diaryStore, prices } from "./limited/calendar.ts";
import type { DatabaseSync } from "node:sqlite";
import { isRecipe } from "./workshop.ts";
import { applyShopAction, evenings, totals, startShop, type Card, type ShopAction } from "./merge-model.ts";
import { emptyMaterials, materialNames, districtProgress, residents, type ActivityView, type Material, type Materials, type Resident } from "./activity.ts";

type Payload = Record<string, unknown>;
const rewardedBySale: Record<Card, Material> = { pinecone: "fir", bell: "lights", ribbon: "ribbon", star: "lights", gift: "ribbon" };
const receiptId = /^[a-f0-9-]{36}$/iu;

export class PreviewRuleError extends Error {}

function object(input: unknown): Payload {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new PreviewRuleError("请求内容不正确。");
  return input as Payload;
}

function known<T extends string>(value: unknown, choices: object): value is T {
  return typeof value === "string" && Object.hasOwn(choices, value);
}

export function previewResident(value: unknown): Resident {
  if (value === residents[0] || value === residents[1]) return value;
  throw new PreviewRuleError("请选择一个试玩住户。");
}

function id(value: unknown): string {
  if (typeof value === "string" && receiptId.test(value)) return value;
  throw new PreviewRuleError("操作编号不正确。");
}

function scoreClosing(moves: unknown, state: ActivityView) {
  if (!Array.isArray(moves)) throw new PreviewRuleError("缺少营业记录。");
  let shop = startShop(state.evening, state.tips);
  for (const move of moves) {
    const { op, recipe, parcel } = object(move);
    let action: ShopAction;
    if (op === "open" || op === "timeout") action = { op };
    else if (op === "make" && isRecipe(recipe)) {
      if(parcel!==undefined) throw new PreviewRuleError("营业记录无效。");
      action = {op,recipe};
    } else throw new PreviewRuleError("营业动作不正确。");
    const next = applyShopAction(shop, action);
    if (next === shop) throw new PreviewRuleError("这份营业记录无法按顺序重放。");
    shop = next;
  }
  if (shop.phase !== "closed") throw new PreviewRuleError("店铺打烊后才可以领取材料。");
  const materials = emptyMaterials();
  for (const sale of shop.sales) {
    materials[rewardedBySale[sale.card]]++;
  }
  if (totals(shop).count === 6) materials.lights++;
  return { materials, shop };
}

export function createPreviewStore(db: DatabaseSync, clock:()=>number=Date.now) {
  db.exec("CREATE TABLE IF NOT EXISTS christmas_preview_calendar (singleton INTEGER PRIMARY KEY, opens INTEGER NOT NULL)");
  db.prepare("INSERT OR IGNORE INTO christmas_preview_calendar VALUES(1,?)").run(clock());
  const opens=Number(db.prepare("SELECT opens FROM christmas_preview_calendar WHERE singleton=1").get()!.opens);
  const ends=Date.parse("2026-12-26T00:00:00+08:00");
  const diary=diaryStore(db,opens);
  db.exec(`
    CREATE TABLE IF NOT EXISTS xmas_preview_coins(resident TEXT PRIMARY KEY,gold INTEGER NOT NULL,event INTEGER NOT NULL);
    INSERT OR IGNORE INTO xmas_preview_coins VALUES ('a',50000,0),('b',50000,0);
    CREATE TABLE IF NOT EXISTS xmas_preview_buy(resident TEXT,id TEXT,item TEXT,PRIMARY KEY(resident,id));
    CREATE TABLE IF NOT EXISTS xmas_evening (
      resident TEXT NOT NULL, evening INTEGER NOT NULL, tips INTEGER NOT NULL, run TEXT NOT NULL UNIQUE,
      PRIMARY KEY(resident,evening)
    );
    CREATE TABLE IF NOT EXISTS christmas_preview_wallet (
      resident TEXT NOT NULL, material TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0),
      PRIMARY KEY (resident, material)
    );
    CREATE TABLE IF NOT EXISTS christmas_preview_progress (
      project TEXT NOT NULL, material TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0),
      PRIMARY KEY (project, material)
    );
    CREATE TABLE IF NOT EXISTS christmas_preview_run (
      resident TEXT NOT NULL, run TEXT PRIMARY KEY, fir INTEGER NOT NULL, ribbon INTEGER NOT NULL, lights INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS christmas_preview_submission (
      resident TEXT NOT NULL, id TEXT NOT NULL, project TEXT NOT NULL, material TEXT NOT NULL,
      requested INTEGER NOT NULL, accepted INTEGER NOT NULL, PRIMARY KEY (resident, id)
    );
  `);
  const walletRows = db.prepare("SELECT material, amount FROM christmas_preview_wallet WHERE resident=?");
  const progressTotal = db.prepare("SELECT coalesce(sum(amount),0) AS n FROM christmas_preview_progress");
  const district=()=>districtProgress(Number(progressTotal.get()!.n));
  const available = db.prepare("SELECT amount FROM christmas_preview_wallet WHERE resident=? AND material=?");
  const runById = db.prepare("SELECT resident, fir, ribbon, lights FROM christmas_preview_run WHERE run=?");
  const submissionById = db.prepare("SELECT project, material, requested, accepted FROM christmas_preview_submission WHERE resident=? AND id=?");
  const saveRun = db.prepare("INSERT INTO christmas_preview_run VALUES (?, ?, ?, ?, ?)");
  const saveSubmission = db.prepare("INSERT INTO christmas_preview_submission VALUES (?, ?, ?, ?, ?, ?)");
  const addMaterial = db.prepare(`
    INSERT INTO christmas_preview_wallet VALUES (?, ?, ?)
    ON CONFLICT(resident, material) DO UPDATE SET amount=amount+excluded.amount
  `);
  const deduct = db.prepare("UPDATE christmas_preview_wallet SET amount=amount-? WHERE resident=? AND material=?");
  const addProgress = db.prepare(`
    INSERT INTO christmas_preview_progress VALUES (?, ?, ?)
    ON CONFLICT(project, material) DO UPDATE SET amount=amount+excluded.amount
  `);

  function transaction<T>(operation: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  const latest = db.prepare("SELECT evening,tips FROM xmas_evening WHERE resident=? ORDER BY evening DESC LIMIT 1");
  const recordDay = db.prepare("INSERT INTO xmas_evening VALUES(?,?,?,?)");
  function view(resident: Resident, run?: string): ActivityView {
    const coins=db.prepare("SELECT gold,event FROM xmas_preview_coins WHERE resident=?").get(resident)!;
    const now=clock();
    const reminder=now>=ends-86400000 && now<ends ? "圣诞活动将于 "+new Date(ends+28800000).toISOString().slice(0,16).replace("T"," ")+"（北京时间） 结束。未使用的活动金币将在活动结束后按 1:1 自动结算为铃野金币。" : "";
    if(now>=ends && Number(coins.event)>0){
      db.prepare("UPDATE xmas_preview_coins SET gold=gold+event,event=0 WHERE resident=?").run(resident);
      coins.gold=Number(coins.gold)+Number(coins.event);coins.event=0;
    }
    const wallet = emptyMaterials();
    for (const row of walletRows.all(resident)) wallet[row.material as Material] = Number(row.amount);
    const receipt = run ? runById.get(run) : undefined;
    const claimed = receipt?.resident === resident && receipt
      ? { fir: Number(receipt.fir), ribbon: Number(receipt.ribbon), lights: Number(receipt.lights) }
      : null;
    const last = latest.get(resident);
    const evening = last ? Number(last.evening) + 1 : 0;
    return {
      eventGold:Number(coins.event), gold:Number(coins.gold), reminder,
      diary:diary.read(resident,clock()), wallet, ...district(), claimed, donated: null, evening,
      tips: evening % evenings.length ? Number(last?.tips ?? 0) : 0,
    };
  }

  function claim(resident: Resident, run: string, moves: unknown, evening: unknown): ActivityView {
    return transaction(() => {
      const existing = runById.get(run);
      if (existing && existing.resident !== resident) throw new PreviewRuleError("这轮营业属于另一户试玩居民。");
      if (!existing) {
        const state = view(resident);
        if (evening !== state.evening) throw new PreviewRuleError("这一晚已结算，刷新即可查看回信。");
        const { materials: gain, shop } = scoreClosing(moves, state);
        const closing = totals(shop);
        if(closing.revenue && evening<5 && clock()<ends) db.prepare("UPDATE xmas_preview_coins SET event=event+? WHERE resident=?").run(closing.revenue,resident);
        if(closing.count===6) diary.finish(resident,"bench");
        recordDay.run(resident, evening, closing.count + closing.savings + (closing.met ? 5 : 0), run);
        saveRun.run(resident, run, gain.fir, gain.ribbon, gain.lights);
        for (const [material, count] of Object.entries(gain)) if (count > 0) addMaterial.run(resident, material, count);
      }
      return view(resident, run);
    });
  }

  function donate(resident: Resident, command: Payload): ActivityView {
    const { material, count } = command;
    const operation = id(command.id);
    if ("project" in command || !known<Material>(material, materialNames) ||
      typeof count !== "number" || !Number.isSafeInteger(count) || count < 1) {
      throw new PreviewRuleError("请选择材料和提交数量。");
    }

    return transaction(() => {
      const existing = submissionById.get(resident, operation);
      if (existing) {
        if (existing.project !== "district" || existing.material !== material || existing.requested !== count) {
          throw new PreviewRuleError("这条提交编号已经使用过。");
        }
        return { ...view(resident), donated: Number(existing.accepted) };
      }

      if(clock()>=ends)throw new PreviewRuleError("圣诞活动已经结束。");
      const held = Number(available.get(resident, material)?.amount ?? 0);
      const {goalTotal,progress}=district();
      const accepted = Math.min(count, held, goalTotal-progress);
      if (accepted <= 0) throw new PreviewRuleError("手里没这份材料，或全区材料已收齐。");
      deduct.run(accepted, resident, material);
      addProgress.run("district", material, accepted);
      saveSubmission.run(resident, operation, "district", material, count, accepted);
      return { ...view(resident), donated: accepted };
    });
  }

  function act(resident: Resident, input: unknown) {
    const command = object(input);
    if(command.action==="buy")return transaction(()=>{
      const key=id(command.id),item=command.item;
      const old=db.prepare("SELECT item FROM xmas_preview_buy WHERE resident=? AND id=?").get(resident,key);
      if(old){
        if(old.item!==item)throw new PreviewRuleError("订单内容不一致。");
        return view(resident);
      }
      if(clock()<opens || clock()>=ends)throw new PreviewRuleError("圣诞商店已打烊。");
      if(known<Material>(item,materialNames)){
        if(!db.prepare("UPDATE xmas_preview_coins SET gold=gold-5000 WHERE resident=? AND gold>=5000").run(resident).changes)throw new PreviewRuleError("铃野金币不足。");
        addMaterial.run(resident,item,1);
      }else if(known<keyof typeof prices>(item,prices)){
        const seed=item==="bell_tomato"||item==="star_berry";
        if(!seed&&db.prepare("SELECT 1 FROM christmas_awards WHERE farm=? AND item=?").get(resident,item))throw new PreviewRuleError("这户已经有这件家具了。");
        if(!db.prepare("UPDATE xmas_preview_coins SET event=event-? WHERE resident=? AND event>=?").run(prices[item],resident,prices[item]).changes)throw new PreviewRuleError("活动金币不足。");
        db.prepare("INSERT INTO christmas_awards VALUES(?,?,?)").run(resident,seed?"shop:"+key:"shop",item);
      }else throw new PreviewRuleError("未找到商品。");
      db.prepare("INSERT INTO xmas_preview_buy VALUES(?,?,?)").run(resident,key,item);
      return view(resident);
    });
    if (command.action === "claim") return claim(resident, id(command.run), command.moves, command.evening);
    if (command.action === "donate") return donate(resident, command);
    throw new PreviewRuleError("没有这个活动操作。");
  }

  return {view,act};
}
