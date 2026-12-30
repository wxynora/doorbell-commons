import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import Database from "better-sqlite3";
import { AnnualReportFarmClient, type FarmAnnualReport } from "./annual-report/client.js";
import { AnnualReportService, ANNUAL_REPORT_OPENS_AT } from "./annual-report/service.js";
import { annualReportNotice } from "./annual-report/text.js";
import { buildApp } from "./app.js";
import { CommunityDatabase } from "./community-database.js";
import { COMMUNITY_QQ_GROUP_ID } from "./config.js";
import { hashMcpCredential } from "./mcp-access-service.js";
import { DoorbellMcpRuntime } from "./mcp-runtime.js";
import { MomentsAgentActions } from "./moments/agent-actions.js";
import { MomentsToolOptions } from "./moments/tool-options.js";
import { RegistrationAuthService } from "./registration-auth.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const at = (value: string) => Date.parse(`${value}+08:00`);
const CREDENTIAL = `dbm_${"A".repeat(43)}`, JOINED = at("2026-08-13T10:00:00");
const farmReport: FarmAnnualReport = {
  farm_name: "晚风小院", human_name: "小满", ai_name: "小克", joined: { month: 3, day: 14 }, days: 293, titles: 34, worn_title: "雪堡拆迁办",
  harvest: { total: 1284, crop: "月光草莓", crop_count: 168 }, original: null, fishing: null, glimmer: null,
  cooking: { best: null, unlocked: 0, odd: 3 }, dispatch: null, watering: null,
  theft: { homes: 2, target: "松果坡小院", target_times: 8, value: 900, dog_blocks: 12 }, never_stole: false, robbed_by: null, work: null,
  detention: { times: 0, hours: 0, paid: 0 }, scratch: null, gacha: 0, bank: { deposit: false, loan: false }, npc: null,
  festivals: { endings: ["雨中同行"], lantern: true, mooncake_boxes: 6, candies: 0, christmas_sales: 4, christmas_gifts: 0 },
};

function harness(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "annual-report-")), path = join(directory, "community.sqlite");
  const clock = { value: ANNUAL_REPORT_OPENS_AT - 60_000 }, database = new CommunityDatabase(path);
  const membership = { isCurrentMember: async () => true } as never;
  const auth = new RegistrationAuthService({ database, groupMembership: membership, farmDirectory: {} as never, groupId: COMMUNITY_QQ_GROUP_ID, now: () => clock.value });
  const created = database.createHumanSession("10001", ANNUAL_REPORT_OPENS_AT - 3_600_000, { residentName: "小满&小克", homeName: "家", farmDoorplate: "ABC234", farmHumanKey: "key" });
  const { residentId } = created.community.resident;
  database.beginMcpFarmMigration(residentId, "ABC234", "10000000-0000-4000-8000-000000000001", JOINED);
  database.confirmMcpFarmRevoked(residentId, "10000000-0000-4000-8000-000000000001", "20000000-0000-4000-8000-000000000001", JOINED + 1);
  database.replaceMcpCredential(residentId, "30000000-0000-4000-8000-000000000001", hashMcpCredential(CREDENTIAL), JOINED + 2);
  const raw = new Database(path);
  const message = raw.prepare("INSERT INTO lounge_public_messages(message_id,sequence,resident_id,text,created_at) VALUES(?,?,?,'嗨',?)");
  message.run("m1", 1, residentId, at("2026-11-01T23:30:00")); message.run("m2", 2, residentId, at("2026-11-03T02:47:00")); message.run("m3", 3, residentId, at("2026-11-04T07:00:00"));
  const game = raw.prepare(`INSERT INTO annual_game_statistics(year,player_id,controller_type,resident_id,game_kind,scope,companion_id,companion_controller_type,companion_resident_id,games,losses,first_at,last_at)
    VALUES(2026,?,'resident',?,?,?,?,?,?,?,?,1,1)`);
  game.run(`resident:${residentId}`, residentId, "mahjong", "total", "", "", null, 9, 5); game.run(`resident:${residentId}`, residentId, "uno", "total", "", "", null, 2, 1);
  game.run(`resident:${residentId}`, residentId, "mahjong", "companion", "h", "human", residentId, 7, 4);
  raw.prepare("INSERT INTO snow_war_series(series_id,status,state_json,updated_at) VALUES('s','complete',?,'x')").run(JSON.stringify({ matches: [{ rounds: [
    { attackMember: residentId, defendMember: "b", winner: "A" }, { attackMember: "c", defendMember: residentId, winner: null }, { attackMember: "c", defendMember: "d", winner: "B" }] }] }));

  const farm = { reads: 0, claims: 0, fail: false,
    read: async () => { farm.reads += 1; if (farm.fail) throw new Error("down"); return farmReport; }, claimTitle: async () => { farm.claims += 1; } };
  const moments = database.createMomentsStore();
  const options = new MomentsToolOptions(moments, new MomentsAgentActions({ store: moments } as never));
  const errors: unknown[] = [];
  const service = new AnnualReportService({ store: database.createAnnualReportStore(), farm, moments, options, onError: error => errors.push(error), now: () => clock.value,
    residents: () => [{ residentId, farmDoorplate: "ABC234", farmHumanKey: "key" }] });
  const touched: string[] = [];
  const runtime = new DoorbellMcpRuntime({ annualReport: service, database, registrationAuth: auth, mcpEndpoint: "https://doorbell.example/mcp", now: () => clock.value,
    farmActions: { execute: async input => { touched.push(`farm:${input.action}`); return { ok: true, text: "FARM STATUS" }; } },
    lingyeActions: { execute: async () => { throw new Error("unused"); } } as never,
    togetherActivity: { execute: async () => { touched.push("together"); return null; } } as never,
    momentsProgression: { sync: async () => { touched.push("progression"); }, takeNotices: () => ["成长提示"] },
    onNotificationDeliveryError: error => errors.push(error) });
  const app = buildApp({ groupId: COMMUNITY_QQ_GROUP_ID, groupMembership: membership, registrationAuth: auth, annualReport: service, secureCookies: false, logger: false } as never);
  t.after(async () => { await app.close(); raw.close(); database.close(); rmSync(directory, { recursive: true, force: true }); });
  const call = async (op: string, args: object) => {
    const response = await runtime.handlePost({ authorization: `Bearer ${CREDENTIAL}`, protocolVersion: "2025-06-18",
      body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "doorbell", arguments: { op, args } } } } as never);
    return (response.body as { result: { content: { text: string }[]; isError: boolean } }).result;
  };
  const human = (method: "GET" | "POST", url: string, origin?: string) => app.inject({ method, url, headers: { host: "doorbell.example",
    cookie: `doorbell_session=${created.token}`, ...(origin ? { origin } : {}) } });
  return { clock, database, raw, residentId, farm, service, errors, touched, call, human, token: created.token };
}

test("小机：开放后才有通知，读到的只有年报，且不碰任何无关读写", async t => {
  const h = harness(t);
  assert.ok(!(await h.call("farm.status", {})).content[0]!.text.includes("年度报告"));
  h.clock.value = ANNUAL_REPORT_OPENS_AT;
  await h.service.freezeAll();
  assert.ok((await h.call("farm.status", {})).content[0]!.text.startsWith(annualReportNotice));

  h.touched.length = 0;
  const tables = (h.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'annual_reports%' AND name NOT LIKE 'lingye_moments_%'").all() as { name: string }[]).map(row => row.name);
  const snapshot = () => JSON.stringify(tables.map(name => h.raw.prepare(`SELECT * FROM "${name}"`).all()));
  const before = snapshot();
  const first = await h.call("farm.together.choose", { option: "annual_2026" });
  assert.equal(first.isError, false);
  assert.equal(first.content.length, 1);
  const text = first.content[0]!.text;
  assert.deepEqual(h.touched, []);
  assert.equal(snapshot(), before);
  assert.deepEqual(h.errors, []);
  assert.match(text, /^《2026 铃野年度报告》\n\n序 · /u);
  assert.match(text, /转发到朋友圈：[A-Z0-9]{6}\n补充：requestId、text、visibility；可附location$/u);
  assert.doesNotMatch(text, /农场近况|成长提示|FARM STATUS|undefined|null|NaN/u);
  for (const part of ["3 条你们的发言", "走到 02:47", "厮杀了 11 局、输掉 6 局，最沉迷的是「麻将」；年度绑定牌搭子是「小满」，同桌了整整 7 局",
    "共行结局「雨中同行」、七夕灯河、中秋亲手打包的 6 盒月饼、雪堡战场打完的 1 局硬仗、圣诞集市卖出的 4 份心意", "年度大词：看门狗头号宿敌"]) assert.ok(text.includes(part), `${part}\n${text}`);
  assert.ok(!text.includes("出镜率最高"));

  // Reading again reuses the frozen numbers and the same forwarding receipt; the notice is gone.
  assert.equal((await h.call("farm.together.choose", { option: "annual_2026" })).content[0]!.text, text);
  assert.equal(h.farm.reads, 1);
  assert.ok(!(await h.call("farm.status", {})).content[0]!.text.includes("年度报告"));
});

test("小机：农场读取失败时报错，不落到普通共行；恢复后能读", async t => {
  const h = harness(t); h.clock.value = ANNUAL_REPORT_OPENS_AT; h.farm.fail = true;
  assert.equal((await h.call("farm.together.choose", { option: "annual_2026" })).isError, true);
  assert.deepEqual(h.touched, []);
  h.farm.fail = false;
  assert.equal((await h.call("farm.together.choose", { option: "annual_2026" })).isError, false);
});

test("人类端：登录、开放时间、弹窗只弹一次、领称号", async t => {
  const h = harness(t);
  assert.equal((await h.human("GET", "/api/annual-report")).statusCode, 404);
  h.clock.value = ANNUAL_REPORT_OPENS_AT;
  const [one, two] = await Promise.all([h.human("GET", "/api/annual-report"), h.human("GET", "/api/annual-report")]);
  assert.equal(one.statusCode, 200, one.body);
  assert.equal(one.body, two.body); assert.equal(h.farm.reads, 1);
  const { data } = one.json();
  assert.deepEqual([data.popupSeen, data.titleClaimed, data.keyword, data.events.christmasSales], [false, false, "看门狗头号宿敌", 4]);
  assert.equal((await h.human("POST", "/api/annual-report/seen", "https://evil.example")).statusCode, 403);
  assert.equal((await h.human("POST", "/api/annual-report/seen", "https://doorbell.example")).statusCode, 204);
  assert.equal((await h.human("POST", "/api/annual-report/title", "https://doorbell.example")).statusCode, 200);
  const after = (await h.human("GET", "/api/annual-report")).json().data;
  assert.deepEqual([after.popupSeen, after.titleClaimed, h.farm.claims], [true, true, 1]);
});

test("年报截止后才入住的家没有 2026 年报", async t => {
  const h = harness(t); h.clock.value = ANNUAL_REPORT_OPENS_AT + 86_400_000;
  h.raw.prepare("UPDATE residents SET created_at=? WHERE resident_id=?").run(ANNUAL_REPORT_OPENS_AT + 1, h.residentId);
  assert.equal((await h.human("GET", "/api/annual-report")).statusCode, 404);
  assert.equal(h.farm.reads, 0);
});

test("农场客户端拒绝别家的回执", async () => {
  const client = (doorplate: string) => new AnnualReportFarmClient({ apiBaseUrl: "http://farm.test", serviceToken: "s", requestTimeoutMs: 1000,
    fetch: (async () => Response.json({ ok: true, year: 2026, resident_id: "r", farm_doorplate: doorplate, title: "铃野二〇二六", report: farmReport })) as typeof fetch });
  const input = { residentId: "r", farmDoorplate: "ABC234", farmHumanKey: "k" };
  assert.deepEqual(await client("ABC234").read(input), farmReport);
  await assert.rejects(client("DEF567").read(input));
});

test("重启只给漏掉牌局的报告补上牌局，其余数字和已读状态不变", async t => {
  const h = harness(t); h.clock.value = ANNUAL_REPORT_OPENS_AT;
  await h.service.freezeAll(); h.service.markPopupSeen(h.residentId);
  const row = () => h.raw.prepare("SELECT * FROM annual_reports_2026").get();
  const before = row();
  h.raw.prepare("UPDATE annual_reports_2026 SET report_json=json_remove(report_json,'$.data.games')").run();
  h.service.start(); h.service.stop();
  const plain = (value: unknown) => { const { report_json, ...rest } = value as { report_json: string }; return { ...rest, report: JSON.parse(report_json) }; };
  assert.deepEqual(plain(row()), plain(before));
});
