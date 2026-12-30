import type { AnnualMomentsSummary, MomentActor } from "../moments/types.js";
import type { MomentsStore } from "../moments/store.js";
import type { MomentsToolOptions } from "../moments/tool-options.js";
import { loungeDisplayName, loungeHumanName } from "../lounge-display-name.js";
import type { AnnualReportFarm, AnnualReportFarmInput, FarmAnnualReport } from "./client.js";
import type { AnnualReportEvents, AnnualReportRow, AnnualReportStore, FrozenAnnualReport } from "./store.js";
import { annualReportNotice, composeAnnualReport, renderAnnualReport, type AnnualReportData } from "./text.js";

const YEAR = 2026;
export const ANNUAL_REPORT_OPENS_AT = Date.parse("2026-12-30T21:30:00+08:00");
const YEAR_START = Date.parse("2026-01-01T00:00:00+08:00");
const YEAR_END = Date.parse("2027-01-01T00:00:00+08:00");
const SHARE_TITLE = "2026 铃野年度报告";

export interface AnnualReportServiceOptions {
  store: AnnualReportStore;
  farm: AnnualReportFarm;
  moments: Pick<MomentsStore, "annualSummary" | "recordReceipt">;
  options: Pick<MomentsToolOptions, "issue">;
  residents: () => AnnualReportFarmInput[];
  onError: (error: unknown) => void;
  now?: () => number;
}

export class AnnualReportService {
  readonly #now: () => number;
  readonly #generating = new Map<string, Promise<AnnualReportRow | undefined>>();
  #timer: NodeJS.Timeout | undefined;

  constructor(private readonly options: AnnualReportServiceOptions) { this.#now = options.now ?? Date.now; }

  isOpen(): boolean { return this.#now() >= ANNUAL_REPORT_OPENS_AT; }

  /** Freezes every home at the opening moment; a restart afterwards only fills in missing ones. */
  start(): void {
    this.options.store.fillMissingGames(YEAR);
    this.#timer = setTimeout(() => void this.freezeAll(), Math.max(0, ANNUAL_REPORT_OPENS_AT - this.#now()));
    this.#timer.unref();
  }
  stop(): void { clearTimeout(this.#timer); }

  async freezeAll(): Promise<void> {
    if (!this.isOpen()) return;
    for (const resident of this.options.residents()) {
      try { if (!this.options.store.flags(resident.residentId)) await this.read(resident); }
      catch (error) { this.options.onError(error); }
    }
  }

  /** undefined: not open yet, or this resident moved in after the year's report closed. */
  read(resident: AnnualReportFarmInput): Promise<AnnualReportRow | undefined> {
    const { store } = this.options, { residentId } = resident;
    if (!this.isOpen()) return Promise.resolve(undefined);
    const frozen = store.find(residentId);
    if (frozen) return Promise.resolve(frozen);
    if (!store.joinedBefore(residentId, ANNUAL_REPORT_OPENS_AT)) return Promise.resolve(undefined);
    const pending = this.#generating.get(residentId);
    if (pending) return pending;
    const task = this.options.farm.read(resident).then(farm => {
      store.save(residentId, this.#collect(residentId, farm), this.#now());
      return store.find(residentId);
    }).finally(() => this.#generating.delete(residentId));
    this.#generating.set(residentId, task);
    return task;
  }

  /** The complete MCP receipt: the report and its forwarding option, nothing else. */
  async readForResident(resident: AnnualReportFarmInput): Promise<string | undefined> {
    const row = await this.read(resident);
    if (!row) return undefined;
    const report = composeAnnualReport(row.report.data);
    let option: string | undefined;
    try {
      const receiptId = this.options.moments.recordReceipt({ residentId: resident.residentId, source: "annual-report", sourceId: String(YEAR),
        kind: "annual-report", title: SHARE_TITLE, summary: "", occurredAt: row.generatedAt, facts: [{ label: "年度大词", value: report.keyword }] });
      option = this.options.options.issue({ residentId: resident.residentId }, "share", receiptId);
    } catch (error) { this.options.onError(error); }
    this.options.store.mark(resident.residentId, "resident_read_at", this.#now());
    return renderAnnualReport(report, option);
  }

  statusNotice(residentId: string): string | undefined {
    if (!this.isOpen()) return undefined;
    const flags = this.options.store.flags(residentId);
    return flags && !flags.residentRead ? annualReportNotice : undefined;
  }

  async claimTitle(resident: AnnualReportFarmInput): Promise<boolean> {
    if (!await this.read(resident)) return false;
    await this.options.farm.claimTitle(resident);
    this.options.store.mark(resident.residentId, "title_claimed_at", this.#now());
    return true;
  }

  markPopupSeen(residentId: string): void { this.options.store.mark(residentId, "popup_seen_at", this.#now()); }

  #collect(residentId: string, farm: FarmAnnualReport): FrozenAnnualReport {
    const { store } = this.options, name = store.residentName(residentId);
    const until = Math.min(this.#now() + 1, YEAR_END);
    const actor: MomentActor = { kind: "resident", residentId };
    const moments = this.options.moments.annualSummary(actor, YEAR), lounge = store.lounge(residentId, YEAR_START, until), games = store.games(residentId, YEAR);
    const { festivals } = farm;
    const events: AnnualReportEvents = { endings: festivals.endings, lantern: festivals.lantern, mooncakeBoxes: festivals.mooncake_boxes,
      candies: festivals.candies, snowGames: store.snowGames(residentId), christmasSales: festivals.christmas_sales, christmasGifts: festivals.christmas_gifts };
    const { cooking: c, watering: w, theft: t, work: k } = farm;
    const data: AnnualReportData = {
      farmName: farm.farm_name, humanName: farm.human_name || loungeHumanName(name), aiName: farm.ai_name || loungeDisplayName(name),
      joined: farm.joined, days: farm.days, titles: farm.titles, ...(farm.worn_title ? { wornTitle: farm.worn_title } : {}),
      ...(farm.harvest ? { harvest: { total: farm.harvest.total, crop: farm.harvest.crop, cropCount: farm.harvest.crop_count } } : {}),
      ...(farm.original ? { original: farm.original } : {}),
      ...(farm.fishing ? { fishing: { casts: farm.fishing.casts, caught: farm.fishing.caught, ...(farm.fishing.best ? { best: farm.fishing.best } : {}) } } : {}),
      ...(farm.glimmer ? { glimmer: farm.glimmer } : {}),
      ...(c ? { cooking: { ...(c.best ? { dish: c.best.name } : {}), count: c.best?.times ?? 0, unlocked: c.unlocked, odd: c.odd } } : {}),
      ...(farm.dispatch ? { dispatch: farm.dispatch } : {}),
      ...(w ? { watering: { homes: w.homes, times: w.times, best: w.best, bestTimes: w.best_times } } : {}),
      ...(t ? { theft: { homes: t.homes, target: t.target, targetTimes: t.target_times, value: t.value, dogBlocks: t.dog_blocks } } : {}),
      neverStole: farm.never_stole, ...(farm.robbed_by ? { robbedBy: farm.robbed_by } : {}),
      ...(k ? { work: { exams: k.exams, certificates: k.certificates, dutyDays: k.duty_days, jobs: k.jobs } } : {}),
      detention: farm.detention, ...(farm.scratch ? { scratch: farm.scratch } : {}), ...(farm.gacha ? { gacha: farm.gacha } : {}), bank: farm.bank,
      ...(lounge ? { lounge } : {}), ...(games ? { games } : {}), ...(farm.npc ? { npc: farm.npc } : {}),
      ...momentsOf(moments), festivals: festivalLines(events),
    };
    return { data, events };
  }
}

function momentsOf({ sent, received }: AnnualMomentsSummary): Pick<AnnualReportData, "moments"> {
  return sent.posts ? { moments: { posts: sent.posts, likes: received.likes, comments: received.comments, gifts: sent.gifts.quantity } } : {};
}

function festivalLines(e: AnnualReportEvents): string[] {
  const christmas = [e.christmasSales && `卖出的 ${e.christmasSales} 份心意`, e.christmasGifts && `拆开的 ${e.christmasGifts} 份礼物`].filter(Boolean).join("与");
  return [
    e.endings.length && `共行结局${e.endings.map(title => `「${title}」`).join("")}`,
    e.lantern && "七夕灯河",
    e.mooncakeBoxes && `中秋亲手打包的 ${e.mooncakeBoxes} 盒月饼`,
    e.candies && `万圣节囤下的 ${e.candies} 颗糖果`,
    e.snowGames && `雪堡战场打完的 ${e.snowGames} 局硬仗`,
    christmas && `圣诞集市${christmas}`,
  ].filter((line): line is string => Boolean(line));
}
