/** 人类端年报：接口数据 → 页面要用的字段。没有记录的页不出现，不补零、不编数。 */
export interface AnnualReportPayload {
  data: {
    farmName: string; humanName: string; aiName: string; joined: { month: number; day: number }; days: number; titles: number; wornTitle?: string;
    harvest?: { total: number; crop: string; cropCount: number }; original?: { name: string; buyers: number };
    fishing?: { casts: number; caught: number; best?: { name: string; size: string } }; glimmer?: { encounters: number; looks: number };
    cooking?: { dish?: string; count: number; unlocked: number; odd: number };
    dispatch?: { trips: number; target: string; earned: number; paid: number; goose: number; caught: number };
    watering?: { homes: number; times: number; best: string; bestTimes: number };
    theft?: { homes: number; target: string; targetTimes: number; value: number; dogBlocks: number }; neverStole: boolean;
    robbedBy?: { name: string; times: number }; work?: { exams: number; certificates: string[]; dutyDays: number; jobs: number };
    detention: { times: number; hours: number; paid: number }; scratch?: { tickets: number; spent: number; won: number }; gacha?: number;
    lounge?: { messages: number; latest: string };
    games?: { total: number; lost: number; favorite: string; buddy?: { name: string; together: number; lost: number } };
    moments?: { posts: number; likes: number; comments: number; gifts: number }; npc?: { name: string; affinity: number };
  };
  events: { endings: string[]; lantern: boolean; mooncakeBoxes: number; candies: number; snowGames: number; christmasSales: number; christmasGifts: number };
  keyword: string; stamps: string[]; popupSeen: boolean; titleClaimed: boolean;
}

/** 页序号与原型一致：0 封面 1 家 2 收成 3 灶台牧场 4 邻里 5 治安 6 手气 7 深夜 8 立体书 9 终章 */
export type AnnualPage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
interface EventText { id: string; tab: string; date: string; title: string; statLabel: string; statValue: string; copy: string }
export interface AnnualEvent extends EventText { tag: string; tint: string; img: string; pos: string; cutout: string }
const eventLook: Record<string, [name: string, tint: string]> = { together: ["铃野共行", "#e9ebf2"], qixi: ["七夕灯河", "#e7eaf4"], mid: ["中秋礼盒", "#f5efe1"],
  halloween: ["糖果工坊", "#eee7f2"], snow: ["雪堡战场", "#eaf0f5"], christmas: ["圣诞集市", "#f4eae6"] };

const n = (value: number) => value.toLocaleString("en-US");
const two = (value: number) => String(value).padStart(2, "0");
const digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

/** 两个字的格子：12 → 十二，8 → 八次，30 → 三十；再多就写「连连」。 */
export function smokeChars(times: number): [string, string] {
  if (times < 10) return [digits[times]!, "次"];
  if (times === 10) return ["十", "次"];
  if (times < 20) return ["十", digits[times % 10]!];
  if (times < 100 && times % 10 === 0) return [digits[times / 10]!, "十"];
  return ["连", "连"];
}

function memories({ data: d, events }: AnnualReportPayload): string[] {
  return [(d.theft?.targetTimes ?? 0) > 0 && "偷过的菜", (d.cooking?.odd ?? 0) > 0 && "冒过的黑烟", d.detention.times > 0 && "蹲过的局子",
    annualEvents(events).length > 0 && "走过的四季活动"].filter((line): line is string => Boolean(line));
}
const list = (parts: string[]) => parts.length > 1 ? `${parts.slice(0, -1).join("、")}和${parts.at(-1)}` : parts[0] ?? "一起过的日子";

export function annualEvents(e: AnnualReportPayload["events"]): AnnualEvent[] {
  const rain = e.endings.includes("雨中同行");
  const christmas = [e.christmasSales > 0 && `卖出 ${n(e.christmasSales)} 单`, e.christmasGifts > 0 && `拆开 ${n(e.christmasGifts)} 份礼物`].filter(Boolean).join(" · ");
  const all: (EventText | false)[] = [
    e.endings.length > 0 && { id: "together", tab: "共行", date: "2026", title: rain ? "雨还没落下来" : "铃野共行", statLabel: "解锁结局",
      statValue: e.endings.map(title => `「${title}」`).join(""), copy: rain ? "在铃野连绵的雨季里和邻居并肩奔波，一路把温暖撑到天晴。" : "" },
    e.lantern && { id: "qixi", tab: "七夕", date: "2026.08.19", title: "灯河有信", statLabel: "收获纪念", statValue: "河灯入水", copy: "河很长，灯很多。好在这一盏，知道该往谁家院口漂。" },
    e.mooncakeBoxes > 0 && { id: "mid", tab: "中秋", date: "2026.09.24", title: "月满心间", statLabel: "亲手打包", statValue: `${n(e.mooncakeBoxes)} 盒月饼礼盒`, copy: "揉皮、压模、写信封箱，把桂花香和圆月一起塞进盒子里。" },
    e.candies > 0 && { id: "halloween", tab: "万圣", date: "2026.10.24", title: "万圣夜糖袋", statLabel: "囤糖战绩", statValue: `${n(e.candies)} 颗古怪糖果`, copy: "不管吃出啥离谱 buff，先把口袋塞得鼓鼓囊囊再说！" },
    e.snowGames > 0 && { id: "snow", tab: "雪堡", date: "2026.10—11", title: "雪堡锦标赛", statLabel: "实战出勤", statValue: `${n(e.snowGames)} 局硬仗`, copy: "顶着风雪排阵推塔，谁往我领子里塞雪我记得清清楚楚。" },
    christmas !== "" && { id: "christmas", tab: "圣诞", date: "2026.12.25", title: "亮灯之夜", statLabel: "集市与礼物", statValue: christmas, copy: "街灯一盏盏亮起来，和全村小伙伴举着仙女棒守进年尾。" },
  ];
  return all.filter((event): event is EventText => Boolean(event)).map((event, i) => {
    const [name, tint] = eventLook[event.id]!;
    return { ...event, tag: `PAGE ${two(i + 1)} · ${name}`, tint, pos: "center 45%", img: `/lingye/annual-2026/lingye-${event.id}.webp`, cutout: `/lingye/annual-2026/lingye-pop-${event.id}.webp` };
  });
}

export function annualPages(payload: AnnualReportPayload): AnnualPage[] {
  const { data: d, events } = payload;
  const shown: [AnnualPage, unknown][] = [[0, true], [1, true], [2, d.harvest], [3, d.cooking ?? d.dispatch], [4, d.watering ?? d.theft ?? d.robbedBy ?? d.neverStole],
    [5, true], [6, d.scratch ?? d.gacha], [7, d.lounge ?? d.games ?? d.moments ?? d.npc], [8, annualEvents(events).length], [9, true]];
  return shown.filter(([, visible]) => Boolean(visible)).map(([page]) => page);
}

/** 只给页面用的展开字段；文字一律是原文，进 HTML 前由 escapeView 转义。 */
export function annualView(payload: AnnualReportPayload) {
  const { data: d } = payload, latest = d.lounge?.latest.split(":").map(Number);
  const remembered = list(memories(payload)), cover = list(memories(payload).filter(text => text !== "走过的四季活动"));
  return {
    ...d, keyword: payload.keyword, stamps: payload.stamps, events: annualEvents(payload.events), pages: annualPages(payload),
    joinedShort: `${two(d.joined.month)}.${two(d.joined.day)}`, annualTitleName: "铃野二〇二六",
    coverLine: `${cover}，全都替你们记着。`, popupLine: `这一年${remembered}，全都收进这册年度展里了。`,
    smoky: (d.cooking?.odd ?? 0) >= 5, thief: Boolean(d.theft), jailed: d.detention.times > 0,
    latestHour: latest?.[0] ?? null, latestMin: latest?.[1] ?? null,
  };
}
export type AnnualView = ReturnType<typeof annualView>;

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** 农场名、作物名、邻居名都由玩家填写。 */
export function escapeView<T>(value: T): T {
  if (typeof value === "string") return value.replace(/[&<>"']/gu, char => entities[char]!) as T;
  if (Array.isArray(value)) return value.map(escapeView) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, escapeView(item)])) as T;
  return value;
}
