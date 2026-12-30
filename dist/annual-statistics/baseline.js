import { farmResidentId } from "../career/farm-benefits.js";
import { runLingyeWorldTransaction } from "../lingye-world-database.js";
import { playerFarms } from "../store.js";
import { allUgc } from "../ugc.js";

// Theft, watering, cooking, dispatch and work already carry their year, and detention, exams, bank and
// scratchcards carry dates. Everything here only ever grows, so each year end needs its own reading.
const FIRST_YEAR = 2026;
const HOUR = 3600000, DAY = 24 * HOUR;
const yearStart = year => Date.parse(`${year}-01-01T00:00:00+08:00`);

function install(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS annual_baseline_runs (year INTEGER PRIMARY KEY, captured_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS annual_baselines (
      year INTEGER NOT NULL REFERENCES annual_baseline_runs(year), farm_id TEXT NOT NULL,
      metric TEXT NOT NULL, item TEXT NOT NULL DEFAULT '', value REAL NOT NULL,
      PRIMARY KEY (year, farm_id, metric, item)
    ) WITHOUT ROWID;`);
}

function* readings(database, farm, christmas) {
  const count = (sql, ...values) => database.prepare(sql).get(...values).n;
  yield ["harvested", "", farm.harvested];
  yield ["stolen", "", farm.stolen];
  for (const [id, entry] of Object.entries(farm.codex ?? {})) yield ["crop", id, entry?.count];
  for (const crop of allUgc()) if (crop.designerId === farm.id)
    yield ["original_buyers", crop.id, (crop.buyers ?? []).filter(id => id !== farm.id).length];
  yield ["fish_casts", "", farm.fishing?.stats?.totalCasts];
  yield ["fish_caught", "", farm.fishing?.stats?.totalCaught];
  for (const [id, entry] of Object.entries(farm.fishing?.codex ?? {})) {
    yield ["fish", id, entry?.count];
    yield ["fish_size", id, entry?.maxSize];
  }
  yield ["glimmer_encounters", "", farm.glimmer?.stats?.encounters];
  yield ["glimmer_looks", "", Math.max(farm.glimmer?.stats?.variants ?? 0, farm.glimmer?.unlocked?.length ?? 0)];
  for (const id of farm.titles ?? []) yield ["title", id, 1];
  for (const id of farm.publicExpeditionRewards?.endings ?? []) yield ["ending", id, 1];
  yield ["gacha", "", count(`SELECT coalesce(sum(CASE json_type(result_json,'$.rewards') WHEN 'array'
    THEN json_array_length(result_json,'$.rewards') ELSE 1 END),0) AS n
    FROM farm_action_receipts WHERE farm_id=? AND scope='/doorbellGachaReceipts'`, farm.id)];
  yield ["mooncake_boxes", "", count("SELECT count(*) AS n FROM mid_autumn_boxes WHERE farm_id=?", farm.id)];
  yield ["candies", "", count("SELECT count(*) AS n FROM halloween_candies WHERE owner_farm_id=?", farm.id)];
  if (christmas) {
    yield ["christmas_sales", "", count("SELECT count(*) AS n FROM christmas_sales WHERE farm=?", farm.id)
      + count("SELECT count(*) AS n FROM christmas_stall WHERE farm=?", farm.id)];
    yield ["christmas_gifts", "", count("SELECT count(*) AS n FROM christmas_gifts WHERE farm=? AND opened IS NOT NULL", farm.id)];
  }
  const residentId = farmResidentId(database, farm);
  if (residentId) for (const row of database.prepare("SELECT npc_id,affinity_value FROM lingye_npc_affinity_projections WHERE resident_id=?").all(residentId))
    yield ["npc_affinity", row.npc_id, row.affinity_value];
}

/** Records every farm's running totals once per finished year. Returns the year captured, or null when nothing was due. */
export function captureYearEndBaseline(database, now) {
  const year = new Date(now + 8 * HOUR).getUTCFullYear() - 1;
  if (year < FIRST_YEAR || database.prepare("SELECT 1 FROM annual_baseline_runs WHERE year=?").get(year)) return null;
  const christmas = database.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE type='table'
    AND name IN ('christmas_sales','christmas_stall','christmas_gifts')`).get().n === 3;
  runLingyeWorldTransaction(database, () => {
    database.prepare("INSERT INTO annual_baseline_runs(year,captured_at) VALUES(?,?)").run(year, now);
    const write = database.prepare("INSERT OR REPLACE INTO annual_baselines(year,farm_id,metric,item,value) VALUES(?,?,?,?,?)");
    for (const farm of playerFarms()) {
      if (farm.createdAt >= yearStart(year + 1)) continue;
      for (const [metric, item, value] of readings(database, farm, christmas))
        if (Number.isFinite(value) && value !== 0) write.run(year, farm.id, metric, item, value);
    }
  });
  return year;
}

/** Checks at startup and at every Beijing midnight, so a restart across New Year still gets its reading. */
export function startYearEndBaselines(database) {
  install(database);
  let timer;
  const tick = () => {
    try {
      const year = captureYearEndBaseline(database, Date.now());
      if (year) console.log(JSON.stringify({ event: "annual_baseline_captured", year }));
    } catch (error) { console.error("[annual-baseline] capture failed", error); }
    const now = Date.now();
    timer = setTimeout(tick, (Math.floor((now + 8 * HOUR) / DAY) + 1) * DAY - 8 * HOUR - now);
    timer.unref();
  };
  tick();
  return () => clearTimeout(timer);
}
