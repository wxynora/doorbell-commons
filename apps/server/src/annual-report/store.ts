import type Database from "better-sqlite3";
import { AnnualGameStatisticsStore } from "../games/annual-statistics-store.js";
import { loungeDisplayName, loungeHumanName } from "../lounge-display-name.js";
import { loungeGameNames } from "../moments/game-activity-source.js";
import type { AnnualReportData } from "./text.js";

export interface AnnualReportEvents {
  endings: string[]; lantern: boolean; mooncakeBoxes: number; candies: number; snowGames: number; christmasSales: number; christmasGifts: number;
}
export interface FrozenAnnualReport { data: AnnualReportData; events: AnnualReportEvents }
export interface AnnualReportRow {
  report: FrozenAnnualReport; generatedAt: number; popupSeenAt: number | null; titleClaimedAt: number | null; residentReadAt: number | null;
}
const BEIJING = 8 * 3_600_000;

/** Shares the community connection. A report is written once and never recalculated. */
export class AnnualReportStore {
  constructor(private readonly database: Database.Database) {}

  find(residentId: string): AnnualReportRow | undefined {
    const row = this.database.prepare("SELECT * FROM annual_reports_2026 WHERE resident_id=?").get(residentId) as {
      report_json: string; generated_at: number; popup_seen_at: number | null; title_claimed_at: number | null; resident_read_at: number | null;
    } | undefined;
    return row && { report: JSON.parse(row.report_json) as FrozenAnnualReport, generatedAt: row.generated_at,
      popupSeenAt: row.popup_seen_at, titleClaimedAt: row.title_claimed_at, residentReadAt: row.resident_read_at };
  }

  save(residentId: string, report: FrozenAnnualReport, at: number): void {
    this.database.prepare("INSERT OR IGNORE INTO annual_reports_2026(resident_id,report_json,generated_at) VALUES(?,?,?)")
      .run(residentId, JSON.stringify(report), at);
  }

  mark(residentId: string, moment: "popup_seen_at" | "title_claimed_at" | "resident_read_at", at: number): void {
    this.database.prepare(`UPDATE annual_reports_2026 SET ${moment}=? WHERE resident_id=? AND ${moment} IS NULL`).run(at, residentId);
  }

  /** The popup and the farm.status notice only need these flags, not the report. */
  flags(residentId: string): { popupSeen: boolean; residentRead: boolean } | undefined {
    const row = this.database.prepare("SELECT popup_seen_at,resident_read_at FROM annual_reports_2026 WHERE resident_id=?")
      .get(residentId) as { popup_seen_at: number | null; resident_read_at: number | null } | undefined;
    return row && { popupSeen: row.popup_seen_at !== null, residentRead: row.resident_read_at !== null };
  }

  joinedBefore(residentId: string, at: number): boolean {
    return Boolean(this.database.prepare("SELECT 1 FROM residents WHERE resident_id=? AND created_at<?").get(residentId, at));
  }

  residentName(residentId: string): string {
    return (this.database.prepare("SELECT resident_name FROM residents WHERE resident_id=?").get(residentId) as { resident_name: string }).resident_name;
  }

  /** The latest hour counts from 06:00, so 02:47 is later than 23:30. */
  lounge(residentId: string, from: number, until: number): AnnualReportData["lounge"] {
    const row = this.database.prepare(`SELECT count(*) AS messages, max((created_at+${BEIJING - 6 * 3_600_000})%86400000) AS latest
      FROM lounge_public_messages WHERE resident_id=? AND withdrawn_at IS NULL AND created_at>=? AND created_at<?`)
      .get(residentId, from, until) as { messages: number; latest: number | null };
    if (row.latest === null) return undefined;
    const minutes = Math.floor(row.latest / 60_000) + 360;
    return { messages: row.messages, latest: `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}` };
  }

  games(residentId: string, year: number): AnnualReportData["games"] {
    const rows = new AnnualGameStatisticsStore(this.database).read(year, `resident:${residentId}`, "resident") as {
      game_kind: keyof typeof loungeGameNames; scope: string; companion_id: string; companion_controller_type: string;
      companion_resident_id: string | null; games: number; losses: number;
    }[];
    const totals = rows.filter(row => row.scope === "total").sort((a, b) => b.games - a.games);
    if (!totals[0]) return undefined;
    const buddies = new Map<string, { residentId: string; human: boolean; together: number; lost: number }>();
    for (const row of rows) {
      if (row.scope !== "companion" || !row.companion_resident_id) continue;
      const key = `${row.companion_controller_type}:${row.companion_id}`;
      const buddy = buddies.get(key) ?? { residentId: row.companion_resident_id, human: row.companion_controller_type === "human", together: 0, lost: 0 };
      buddy.together += row.games; buddy.lost += row.losses; buddies.set(key, buddy);
    }
    const buddy = [...buddies.values()].sort((a, b) => b.together - a.together)[0];
    return { total: totals.reduce((sum, row) => sum + row.games, 0), lost: totals.reduce((sum, row) => sum + row.losses, 0),
      favorite: loungeGameNames[totals[0].game_kind],
      ...(buddy ? { buddy: { name: (buddy.human ? loungeHumanName : loungeDisplayName)(this.residentName(buddy.residentId)), together: buddy.together, lost: buddy.lost } } : {}) };
  }

  /** Reports frozen in the first minutes looked games up by the wrong player ID: add only that missing section. */
  fillMissingGames(year: number): void {
    const rows = this.database.prepare(`SELECT resident_id FROM annual_reports_2026
      WHERE json_extract(report_json,'$.data.games') IS NULL`).all() as { resident_id: string }[];
    for (const { resident_id: residentId } of rows) {
      const games = this.games(residentId, year);
      if (games) this.database.prepare("UPDATE annual_reports_2026 SET report_json=json_set(report_json,'$.data.games',json(?)) WHERE resident_id=?")
        .run(JSON.stringify(games), residentId);
    }
  }

  /** Finished rounds this resident actually commanded: the October war plus the tournament. */
  snowGames(residentId: string): number {
    const war = this.database.prepare(`SELECT count(*) AS n FROM snow_war_series AS series,
      json_each(series.state_json,'$.matches') AS match, json_each(match.value,'$.rounds') AS round
      WHERE json_extract(round.value,'$.winner') IS NOT NULL
        AND ? IN (json_extract(round.value,'$.attackMember'),json_extract(round.value,'$.defendMember'))`).get(residentId) as { n: number };
    const tournament = this.database.prepare(`SELECT count(*) AS n FROM snow_tournament_match_game_results
      WHERE winner_team_id IS NOT NULL AND ? IN (attack_resident_id,defend_resident_id)`).get(residentId) as { n: number };
    return war.n + tournament.n;
  }
}
