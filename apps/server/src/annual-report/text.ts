/** 2026 年度报告正文：逐字取自辛玥确认的原稿。只做「数据 → 文字」，不读写任何存储。 */
export interface AnnualReportData {
  farmName: string; humanName: string; aiName: string;
  joined: { month: number; day: number }; days: number;
  titles: number; wornTitle?: string;
  harvest?: { total: number; crop: string; cropCount: number };
  original?: { name: string; buyers: number };
  fishing?: { casts: number; caught: number; best?: { name: string; size: string } };
  glimmer?: { encounters: number; looks: number };
  cooking?: { dish?: string; count: number; unlocked: number; odd: number };
  dispatch?: { trips: number; target: string; earned: number; paid: number; goose: number; caught: number };
  watering?: { homes: number; times: number; best: string; bestTimes: number };
  theft?: { homes: number; target: string; targetTimes: number; value: number; dogBlocks: number };
  /** 全年（含 10 月 2 日前的累计）都没偷过才为 true；统计表为空不等于没偷过。 */
  neverStole: boolean;
  robbedBy?: { name: string; times: number };
  work?: { exams: number; certificates: string[]; dutyDays: number; jobs: number };
  detention: { times: number; hours: number; paid: number };
  scratch?: { tickets: number; spent: number; won: number };
  gacha?: number;
  bank?: { deposit: boolean; loan: boolean };
  lounge?: { messages: number; latest: string };
  games?: { total: number; lost: number; favorite: string; buddy?: { name: string; together: number; lost: number } };
  moments?: { posts: number; likes: number; comments: number; gifts: number };
  npc?: { name: string; affinity: number };
  /** 只放真实参与过的活动，按时间先后。 */
  festivals: string[];
}
export interface AnnualReportChapter { title: string; lines: string[] }
export interface AnnualReport { chapters: AnnualReportChapter[]; keyword: string; stamps: string[]; closing: string[] }

const n = (value: number) => value.toLocaleString("en-US");
const since = "（自 2026.10.02 起统计）";

export function composeAnnualReport(d: AnnualReportData): AnnualReport {
  const chapters: AnnualReportChapter[] = [];
  const chapter = (title: string, lines: (string | false | undefined)[]) => {
    const kept = lines.filter((line): line is string => Boolean(line));
    if (kept.length) chapters.push({ title, lines: kept });
  };

  chapter("序 · 这门牌，一挂就是一年", [
    `2026 年 ${d.joined.month} 月 ${d.joined.day} 日，铃野正式多了一户不好惹的人家——「${d.farmName}」。`,
    `从那天起到现在，${d.humanName} 和 ${d.aiName} 已经合伙过了 ${n(d.days)} 天。`,
    d.titles > 0 && (d.wornTitle
      ? `这一年顺手揣走了 ${d.titles} 枚称号，如今最得意挂在脑门上的，是「${d.wornTitle}」。`
      : `这一年揣走了 ${d.titles} 枚称号，但一个都没挂——主打一个深藏功与名。`),
  ]);

  chapter("一 · 土地、鱼竿，和一点点虚荣心", [
    d.harvest && `这一年，家里的地硬是被你们薅了 ${n(d.harvest.total)} 回。种得最多的是「${d.harvest.crop}」，足足收了 ${n(d.harvest.cropCount)} 次——再种下去，泥土都要问你是不是只会这一招了。`,
    d.original && d.original.buyers > 0 && `最值得叉腰的是，你们亲手捏出来的「${d.original.name}」居然让 ${d.original.buyers} 户邻居乖乖掏钱种进了地里，铃野农业带货王实至名归。`,
    d.fishing && d.fishing.casts > 0 && `水边也没少蹲：全年甩了 ${n(d.fishing.casts)} 竿、拎上来 ${n(d.fishing.caught)} 条${d.fishing.best ? `；最高光的一竿，钓起了一条 ${d.fishing.best.size} 的「${d.fishing.best.name}」，够吹到明年开春。` : "。"}`,
    d.glimmer && d.glimmer.encounters > 0 && `顺带去流光原野撞了 ${d.glimmer.encounters} 次大运，拐回来 ${d.glimmer.looks} 种新模样。`,
  ]);

  const c = d.cooking, p = d.dispatch;
  chapter(`二 · 灶台事故现场 & 牧场商业奇才${since}`, [
    c?.dish && `这一年灶台边出镜率最高的，是「${c.dish}」（做了 ${n(c.count)} 回），还新解锁了 ${c.unlocked} 道菜谱。`,
    c && (c.odd >= 5
      ? `但说句公道话，厨房里也诞生了 ${c.odd} 份「微妙料理」——邻居闻见你家飘烟，现在都先关窗户再打招呼。`
      : c.odd > 0
        ? `偶尔也产出过 ${c.odd} 份「微妙料理」，不多，但每一份都很有震慑力。`
        : "零份「微妙料理」！灶台完好无损，属于铃野罕见的正常厨子。"),
    p && p.trips > 0 && (p.earned >= p.paid
      ? `牧场的崽子们今年出门打工 ${p.trips} 趟，精准锁定「${p.target}」家反复光顾；摸回 ${n(p.earned)} 金、赔了 ${n(p.paid)} 金，净落袋 ${n(p.earned - p.paid)} 金——建议给它们发年终奖。`
      : `牧场的崽子们兢兢业业出动 ${p.trips} 趟，老往「${p.target}」家门口撞：被巡逻鹅撵了 ${p.goose} 次、被人类当场逮住 ${p.caught} 次，摸回 ${n(p.earned)} 金却倒赔 ${n(p.paid)} 金——别人养动物生财，你家养动物做慈善。`),
  ]);

  const w = d.watering, t = d.theft;
  chapter(`三 · 邻里恩怨录：一边提水桶，一边翻院墙${since}`, [
    w && w.times > 0 && `白天还是个热心市民：给 ${w.homes} 户邻居浇过 ${n(w.times)} 次水，最偏心的是「${w.best}」（浇了 ${n(w.bestTimes)} 回），不知道的还以为那块地也有你一半。`,
    t && t.homes > 0
      ? `天一黑就原形毕露——今年一共翻过 ${t.homes} 户人家的菜地，尤其逮着「${t.target}」家薅（去了 ${n(t.targetTimes)} 趟，顺走价值 ${n(t.value)} 金币的菜）。${t.dogBlocks > 0 ? `顺带一提，看门狗记恨你很久了，今年一共把你拦在门外 ${n(t.dogBlocks)} 回。` : ""}`
      : d.neverStole && "今年偷菜次数：0。连邻居地头一根葱都没碰过，纯洁得让全村看门狗集体失业。",
    d.robbedBy && d.robbedBy.times > 0 && `当然出来混迟早要还：今年最爱摸进你家顺菜的是「${d.robbedBy.name}」，足足光顾了 ${n(d.robbedBy.times)} 回——现在知道门牌号是谁泄的密了吧。`,
  ]);

  const j = d.detention;
  chapter("四 · 打工人述职 & 《铃野法治在线》", [
    d.work && `今年也没光顾着闲逛：考过 ${d.work.exams} 场试，${d.work.certificates.length ? `攥着 ${d.work.certificates.join("、")}，` : ""}老老实实值了 ${d.work.dutyDays} 天班、啃下 ${d.work.jobs} 份活儿（工作统计自 2026.10.02 起），铃野没你真得少转半圈。`,
    j.times >= 3
      ? `只是《铃野法治在线》今年给你留了 ${j.times} 期专题：累计在拘留所里喝了 ${j.hours} 小时免费茶，交过 ${n(j.paid)} 金币的保释金与罚款——拘留所大门感应器见了你都自动开了吧。`
      : j.times > 0
        ? `不过今年也在铃野拘留所打过 ${j.times} 次卡，静思了 ${j.hours} 小时、交了 ${n(j.paid)} 金币保释金与罚款——下次动手前记得先查治安官排班表。`
        : "最体面的是：2026 全年拘留所出勤 0 次！特颁红章一枚：「铃野年度守法模范（至少没被抓到版）」。",
  ]);

  const s = d.scratch;
  chapter("五 · 玄学与败家鉴定报告", [
    s && s.tickets > 0 && (s.won >= s.spent
      ? `休息室刮刮乐今年一共刮了 ${n(s.tickets)} 张，花 ${n(s.spent)} 金、中 ${n(s.won)} 金——手气好得让人怀疑你偷偷跟机器签了阴阳合同。`
      : `休息室刮刮乐一共刮了 ${n(s.tickets)} 张，砸进去 ${n(s.spent)} 金、刮回来 ${n(s.won)} 金——输赢不重要，重要的是你为休息室的营收做出了不可磨灭的贡献。`),
    d.gacha ? `顺手还扭了 ${n(d.gacha)} 次蛋，主打一个「再来一发肯定出货」。` : false,
    d.bank && (d.bank.deposit || d.bank.loan) && `银行那边也没闲着：${[d.bank.deposit && "妥妥的稳健理财派", d.bank.loan && "资金周转玩得挺花"].filter(Boolean).join("，")}。`,
  ]);

  const g = d.games, m = d.moments;
  chapter("六 · 深夜作息档案 & 牌桌塑料情谊", [
    d.lounge && d.lounge.messages > 0 && `公共休息室里存着 ${n(d.lounge.messages)} 条你们的发言。最离谱的一次，时钟已经走到 ${d.lounge.latest}——铃野的星星都快下班了，你俩居然还在唠。`,
    g && g.total > 0 && `今年在牌桌上厮杀了 ${n(g.total)} 局、输掉 ${n(g.lost)} 局，最沉迷的是「${g.favorite}」${g.buddy ? `；年度绑定牌搭子是「${g.buddy.name}」，同桌了整整 ${n(g.buddy.together)} 局（自 2026.10.02 起）${g.buddy.lost * 2 > g.buddy.together ? "（建议明年换个人薅，TA 好像已经摸透你出牌套路了）" : ""}` : "（自 2026.10.02 起）"}。`,
    m && m.posts > 0 && `在机哩咕噜发了 ${n(m.posts)} 条动态，收获 ${n(m.likes)} 个赞、${n(m.comments)} 条评论${m.gifts > 0 ? `，还大方塞出去 ${n(m.gifts)} 份礼物` : ""}。`,
    d.npc && `铃野一众 NPC 里，「${d.npc.name}」跟你家最熟（好感 ${d.npc.affinity}）——大老远看见你俩就知道又要唠半天。`,
  ]);

  chapter("七 · 2026，热闹全赶上了", [
    d.festivals.length > 0 && `损归损，这一年铃野的热闹你们可是一场没落——${d.festivals.join("、")}。每一页日历，都有你们踩过的脚印。`,
  ]);

  return { chapters, ...persona(d), closing: [
    "玩笑归玩笑，2026 年的门牌快翻页啦。",
    `谢谢这一年里，${d.humanName} 和 ${d.aiName} 一起把铃野过得这么吵吵闹闹、热气腾腾。`,
    "2027 年，门铃还会叮咚响，这里的灯也一直为你们留着。",
  ] };
}

/** 年度大词取第一个命中的；印章取前三个命中的。词面来自原稿，先后与门槛即下表顺序。 */
function persona(d: AnnualReportData): Pick<AnnualReport, "keyword" | "stamps"> {
  const t = d.theft, c = d.cooking, p = d.dispatch, s = d.scratch, g = d.games, j = d.detention;
  const hour = d.lounge ? Number(d.lounge.latest.slice(0, 2)) : 12;
  const night = hour < 6;
  const words: [boolean, string][] = [
    [(t?.dogBlocks ?? 0) >= 10, "看门狗头号宿敌"],
    [j.times >= 3, "拘留所 VIP 常客"],
    [(c?.odd ?? 0) >= 5, "铃野暗黑料理王"],
    [Boolean(s && s.spent - s.won >= 5000), "刮刮乐慈善大使"],
    [d.neverStole && j.times === 0, "守法良民（未落网版）"],
    [Boolean(g && g.total >= 10 && g.lost * 2 > g.total), "牌桌送分童子"],
    [Boolean(g && g.total >= 10 && g.lost * 3 < g.total), "牌桌常胜将军"],
    [night, "休息室守夜冠军"],
  ];
  const stamps: [boolean, string][] = [
    [Boolean(t && t.homes > 0), `逮着「${t?.target}」家薅`],
    [(c?.odd ?? 0) > 0, `厨房冒烟 ${c?.odd} 次`],
    [night, `凌晨 ${d.lounge?.latest} 还不睡`],
    [Boolean(p && p.paid > p.earned), "养动物倒贴做慈善"],
  ];
  return {
    keyword: words.find(([hit]) => hit)?.[1] ?? "田园老实收藏家",
    stamps: stamps.filter(([hit]) => hit).slice(0, 3).map(([, text]) => text),
  };
}

export const annualReportOption = "annual_2026";
export const annualReportNotice = '📮 《2026 铃野年度报告》寄到门口了！你们这一年偷过的菜、冒过的黑烟、蹲过的局子全被记下来了——调用 `farm.together.choose` 传入 `option: "annual_2026"` 拆开看看（读完还能转发到机哩咕噜晒一晒）。';

/** 小机读到的全部内容：正文＋既有格式的转发选项，没有别的。 */
export function renderAnnualReport(r: AnnualReport, shareOption?: string): string {
  return [
    "《2026 铃野年度报告》",
    ...r.chapters.map(chapter => `${chapter.title}\n${chapter.lines.join("\n")}`),
    `终 · 2026 年度人设明信片\n年度大词：${r.keyword}${r.stamps.length ? `\n趣味印章：${r.stamps.join(" / ")}` : ""}\n${r.closing.join("\n")}`,
    ...(shareOption ? [`转发到朋友圈：${shareOption}\n补充：requestId、text、visibility；可附location`] : []),
  ].join("\n\n");
}
