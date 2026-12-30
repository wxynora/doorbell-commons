import { cookingRecipes, fishing, getCrop } from "../content.js";
import { readPublicExpeditionWorld, readFarm } from "../store.js";
import { equippedTitle, titleById } from "../titles.js";
import { allUgc } from "../ugc.js";
import { readAnnualCounters } from "./store.js";

const HOUR = 3600000, DAY = 24 * HOUR;
const FISH_RARITY = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];
const CAREERS = { chef: "料理师", agronomist: "农艺师", veterinarian: "动物医生", reporter: "记者", constable: "治安官" };
const count = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const beijingDay = at => Math.floor((at + 8 * HOUR) / DAY);

// Several rows may share one counterpart (one per animal kind).
function busiest(rows, idKey, countKey) {
  const totals = new Map();
  for (const row of rows) totals.set(row[idKey], (totals.get(row[idKey]) ?? 0) + row[countKey]);
  return [...totals].filter(([id, times]) => times > 0 && readFarm(id)?.name)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id, times]) => ({ id, name: readFarm(id).name, times }))[0] ?? null;
}

function harvest(farm) {
  const total = count(farm.harvested);
  const [best] = Object.entries(farm.codex ?? {}).map(([id, entry]) => ({ name: getCrop(id)?.name, times: count(entry?.count) }))
    .filter(crop => crop.name && crop.times).sort((a, b) => b.times - a.times);
  return total && best ? { total, crop: best.name, crop_count: best.times } : null;
}

function original(farm) {
  const [best] = allUgc().filter(crop => crop.designerId === farm.id && !crop.banned)
    .map(crop => ({ name: crop.name, buyers: (crop.buyers ?? []).filter(id => id !== farm.id).length }))
    .sort((a, b) => b.buyers - a.buyers);
  return best?.buyers ? best : null;
}

function fishingRecord(farm) {
  const casts = count(farm.fishing?.stats?.totalCasts);
  if (!casts) return null;
  const [best] = fishing.fish.map(fish => ({ fish, size: Number(farm.fishing.codex?.[fish.id]?.maxSize) || 0 }))
    .filter(row => row.size > 0)
    .sort((a, b) => FISH_RARITY.indexOf(b.fish.rarity) - FISH_RARITY.indexOf(a.fish.rarity) || b.size - a.size);
  return { casts, caught: count(farm.fishing.stats.totalCaught),
    best: best ? { name: best.fish.name, size: `${best.size}${best.fish.size_unit}` } : null };
}

function cooking(database, farm, year) {
  const rows = readAnnualCounters(database, "cooking", farm.id, year);
  if (!rows.some(row => row.cooked || row.unlocked)) return null;
  const nameOf = id => cookingRecipes.find(recipe => recipe.id === id)?.name
    ?? database.prepare("SELECT recipe_name FROM career_chef_original_recipes WHERE recipe_id=?").get(id)?.recipe_name;
  const best = rows.filter(row => row.recipe_id !== "odd_dish" && row.cooked > 0).sort((a, b) => b.cooked - a.cooked)
    .map(row => ({ name: nameOf(row.recipe_id), times: row.cooked })).find(row => row.name) ?? null;
  return { best, unlocked: sum(rows, "unlocked"), odd: sum(rows, "odd") };
}

function dispatch(database, farm, year) {
  const rows = readAnnualCounters(database, "dispatch", farm.id, year), best = busiest(rows, "target_id", "dispatched");
  return best && { trips: sum(rows, "dispatched"), target: best.name, earned: sum(rows, "earned_gold"),
    paid: sum(rows, "compensation_gold"), goose: sum(rows, "goose_blocks"), caught: sum(rows, "caught") };
}

function watering(database, farm, year) {
  const rows = readAnnualCounters(database, "watering", farm.id, year).filter(row => row.target_id !== farm.id && row.actions > 0);
  const best = busiest(rows, "target_id", "actions");
  return best && { homes: rows.length, times: sum(rows, "actions"), best: best.name, best_times: best.times };
}

function theft(database, farm, year) {
  const rows = readAnnualCounters(database, "theft", farm.id, year).filter(row => row.attempts > 0 || row.successes > 0);
  const best = busiest(rows, "target_id", "attempts");
  return {
    // Counters begin on 2026-10-02; the farm's own lifetime total covers the months before.
    never: count(farm.stolen) === 0 && rows.length === 0,
    record: best && { homes: rows.length, target: best.name, target_times: best.times,
      value: rows.find(row => row.target_id === best.id).crop_value, dog_blocks: sum(rows, "dog_blocks") },
  };
}

function robbedBy(database, farm, year) {
  const best = busiest(database.prepare("SELECT actor_id,successes FROM annual_theft_statistics WHERE year=? AND target_id=? AND successes>0")
    .all(year, farm.id), "actor_id", "successes");
  return best && { name: best.name, times: best.times };
}

function work(database, residentId, year, from, until) {
  const rows = readAnnualCounters(database, "work", residentId, year);
  const exams = database.prepare(`SELECT count(*) AS n FROM career_exam_attempts WHERE resident_id=?
    AND registration_status IN ('failed','written_passed','passed') AND ended_at>=? AND ended_at<?`).get(residentId, from, until).n;
  const certificates = database.prepare(`SELECT career FROM career_certificates
    WHERE resident_id=? AND status='active' AND issued_at<? GROUP BY career ORDER BY min(issued_at)`).all(residentId, until)
    .filter(row => CAREERS[row.career]).map(row => `${CAREERS[row.career]}证`);
  const result = { exams, certificates, duty_days: sum(rows, "duty_days"), jobs: sum(rows, "completed_jobs") };
  return exams || certificates.length || result.duty_days || result.jobs ? result : null;
}

function detention(database, residentId, from, until) {
  const rows = database.prepare(`SELECT started_at,scheduled_release_at,released_at,early_release_amount_gold AS early
    FROM security_detentions WHERE resident_id=? AND started_at>=? AND started_at<?`).all(residentId, from, until);
  const fines = database.prepare(`SELECT coalesce(sum(fine.amount_gold),0) AS gold FROM security_fines AS fine
    JOIN security_violations AS violation ON violation.violation_id=fine.violation_id
    WHERE violation.resident_id=? AND fine.paid_at>=? AND fine.paid_at<?`).get(residentId, from, until).gold;
  const served = rows.reduce((ms, row) => ms + Math.max(0, Math.min(row.released_at ?? row.scheduled_release_at, until) - row.started_at), 0);
  return { times: rows.length, hours: Math.round(served / HOUR), paid: rows.reduce((gold, row) => gold + (row.early ?? 0), 0) + fines };
}

function scratch(database, residentId, year) {
  const row = database.prepare(`SELECT count(*) AS tickets,coalesce(sum(cost_gold),0) AS spent,coalesce(sum(prize_gold),0) AS won
    FROM lounge_scratchcard_tickets WHERE resident_id=? AND purchase_day>=? AND purchase_day<=?`)
    .get(residentId, `${year}-01-01`, `${year}-12-31`);
  return row.tickets ? { ...row } : null;
}

function bank(database, residentId, from, until) {
  const days = [residentId, beijingDay(from), beijingDay(until - 1)];
  const has = (table, column, day) => Boolean(database.prepare(`SELECT 1 FROM ${table} WHERE ${column}=? AND ${day}>=? AND ${day}<=? LIMIT 1`).get(...days));
  return { deposit: has("economy_term_deposits", "resident_id", "opened_day"),
    loan: has("economy_system_loans", "borrower_resident_id", "originated_day") || has("economy_player_loans", "borrower_resident_id", "originated_day") };
}

function festivals(database, farm) {
  const amount = (sql, ...values) => database.prepare(sql).get(...values).n;
  // Christmas tables exist only where that event was switched on.
  const christmas = amount("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('christmas_sales','christmas_stall','christmas_gifts')") === 3;
  const world = readPublicExpeditionWorld(), earned = new Set(farm.publicExpeditionRewards?.endings ?? []);
  const endings = [...(world.archives ?? []), world].filter(round => round.endingId && earned.has(round.endingId))
    .map(round => titleById(round.endingTitleId)?.name ?? round.endingTitle).filter(Boolean);
  const lamps = farm.qixiLantern2026?.lamps;
  return {
    endings: [...new Set(endings)],
    lantern: Boolean(lamps?.human?.releasedAt || lamps?.ai?.releasedAt),
    mooncake_boxes: amount("SELECT count(*) AS n FROM mid_autumn_boxes WHERE farm_id=?", farm.id),
    candies: amount("SELECT count(*) AS n FROM halloween_candies WHERE owner_farm_id=?", farm.id),
    christmas_sales: christmas ? amount("SELECT count(*) AS n FROM christmas_sales WHERE farm=?", farm.id)
      + amount("SELECT count(*) AS n FROM christmas_stall WHERE farm=?", farm.id) : 0,
    christmas_gifts: christmas ? amount("SELECT count(*) AS n FROM christmas_gifts WHERE farm=? AND opened IS NOT NULL", farm.id) : 0,
  };
}

/** One farm's year, read from the records each domain already keeps. Writes nothing. */
export function readAnnualReport(database, farm, residentId, year, now) {
  const from = Date.parse(`${year}-01-01T00:00:00+08:00`);
  const until = Math.min(now + 1, Date.parse(`${year + 1}-01-01T00:00:00+08:00`));
  const joined = new Date(farm.createdAt + 8 * HOUR), stolen = theft(database, farm, year);
  const npc = database.prepare(`SELECT npc.name,affinity.affinity_value AS affinity FROM lingye_npc_affinity_projections AS affinity
    JOIN lingye_npcs AS npc ON npc.npc_id=affinity.npc_id WHERE affinity.resident_id=? AND affinity.affinity_value>0
    ORDER BY affinity.affinity_value DESC,npc.npc_id LIMIT 1`).get(residentId);
  const draws = database.prepare(`SELECT coalesce(sum(CASE json_type(result_json,'$.rewards') WHEN 'array'
    THEN json_array_length(result_json,'$.rewards') ELSE 1 END),0) AS n
    FROM farm_action_receipts WHERE farm_id=? AND scope='/doorbellGachaReceipts'`).get(farm.id).n;
  const encounters = count(farm.glimmer?.stats?.encounters);
  return {
    farm_name: farm.name, human_name: farm.humanName || "", ai_name: farm.aiName || "",
    joined: { month: joined.getUTCMonth() + 1, day: joined.getUTCDate() }, days: beijingDay(until - 1) - beijingDay(farm.createdAt) + 1,
    titles: (farm.titles ?? []).length, worn_title: equippedTitle(farm)?.name ?? null,
    harvest: harvest(farm), original: original(farm), fishing: fishingRecord(farm),
    glimmer: encounters ? { encounters, looks: Math.max(count(farm.glimmer.stats.variants), farm.glimmer.unlocked?.length ?? 0) } : null,
    cooking: cooking(database, farm, year), dispatch: dispatch(database, farm, year), watering: watering(database, farm, year),
    theft: stolen.record, never_stole: stolen.never, robbed_by: robbedBy(database, farm, year),
    work: work(database, residentId, year, from, until), detention: detention(database, residentId, from, until),
    scratch: scratch(database, residentId, year), gacha: draws, bank: bank(database, residentId, from, until),
    npc: npc ? { ...npc } : null, festivals: festivals(database, farm),
  };
}
