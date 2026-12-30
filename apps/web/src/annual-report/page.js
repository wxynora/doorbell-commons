import { annualView, escapeView, smokeChars } from "./view";

// 接口数据：report 供画布使用（原文），d 进 HTML（已转义）
let report, d;
let titleClaimed = false;
// 当前是第几屏；没有记录的页不存在，页面种类看 pageAt()
let currentSlide = 0;
const pageAt = (i = currentSlide) => d.pages[i];
const lastSlide = () => d.pages.length - 1;
let currentBookPage = 0;
let wheelLockUntil = 0;
let rafId = null;
let fxCanvases = {};
let fwShells = [];
let fwSparks = [];
let clockProgress = 0;

/* =========================================================
   SVG 小动画：每页一个小剧场，点一下会蹦、会冒爱心
   ========================================================= */
const an = (name, t, w = 0, o = "50% 100%", e = "ease-in-out") => `class="an" style="--a:${name};--t:${t}s;--w:${w}s;--o:${o};--e:${e}"`;
const eyes = (x, y, gap = 8, r = 1.6) => `<g ${an("dBlink", 3.6, 0, "50% 50%")}><circle class="ink" cx="${x}" cy="${y}" r="${r}"/><circle class="ink" cx="${x + gap}" cy="${y}" r="${r}"/></g>`;
const face = (x, y, gap = 8) => `${eyes(x, y, gap)}<path class="k" style="stroke-width:1.2" d="M${x + gap / 2 - 2} ${y + 3}q2 2.4 4 0"/><circle class="blush" cx="${x - 3}" cy="${y + 4}" r="2.3"/><circle class="blush" cx="${x + gap + 3}" cy="${y + 4}" r="2.3"/>`;
const leg = (x, y, h, t, w) => `<path class="k an" style="--a:dStep;--t:${t}s;--w:${w}s;--o:50% 0%;stroke-width:2" d="M${x} ${y}v${h}"/>`;
const heart = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" fill="#d9705c" d="M0 4C-7-1-5-7-1.500-6 0-5.600 0-4 0-4S0-5.600 1.500-6C5-7 7-1 0 4Z"/>`;
const star = (x, y, r, c = "#f0c463") => `<path fill="${c}" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
const ground = (seed = 0) => `<path class="k" style="opacity:.45" d="M4 97q40-2 78 0t84-1 70 1 80-1"/>${[[26,1],[118,0],[206,1],[292,0]].map(([x, a]) => `<path class="k" style="opacity:.5;stroke:#7f9a68" d="M${x + seed} 96q-1-5-4-7m4 7q0-6 1-9m-1 9q2-4 5-5${a ? "" : "m8 5q0-4-2-6m2 6q1-3 4-4"}"/>`).join("")}`;
const chick = (x, hat = "") => `<g transform="translate(${x} 0)"><path class="k" d="M-5 90v6m-3 0h5M5 90v6m-2 0h5"/><path class="k" style="fill:#f7d77e" d="M-15 80C-16 64-9 57 0 57S16 64 15 80C14 91-14 91-15 80Z"/><path class="k" style="fill:#edc25c" d="M-14 75q-7 2-6 8q6 1 9-3M14 75q7 2 6 8q-6 1-9-3"/>${eyes(-5, 71, 10)}<path class="k" style="fill:#e58f4a;stroke-width:1.1" d="M-3 74h6l-3 4Z"/><circle class="blush" cx="-9" cy="76" r="2.500"/><circle class="blush" cx="9" cy="76" r="2.500"/>${hat}</g>`;
const partyHat = c => `<path class="k" style="fill:${c}" d="M-7 59 0 42 7 59q-7 3-14 0Z"/><circle class="k" style="fill:#fffaf0" cx="0" cy="41" r="3"/>`;
const dogHead = `<path class="k" style="fill:#e8c288" d="M58 60c0-13 26-14 27 0 6 1 9 4 8 7-1 5-8 6-14 6-13 1-21-3-21-13Z"/><path class="k" style="fill:#b98752" d="M62 53c-7 0-11 9-8 16 5 1 9-4 10-13Z"/><circle class="ink" cx="92" cy="63" r="2.300"/>`;
const dogRun = `<g ${an("dRun", 0.42)}><path class="k an" style="--a:dWag;--t:.24s;--o:100% 100%;stroke-width:3.500;stroke:#b98752" d="M20 74q-8-3-9-12"/><path class="k" style="fill:#e8c288" d="M18 78c0-9 8-11 22-11 13 0 24 0 24 10 0 9-6 11-22 11-15 0-24-1-24-10Z"/>${leg(25, 86, 10, 0.42, 0)}${leg(31, 87, 10, 0.42, -0.21)}${leg(53, 87, 10, 0.42, -0.1)}${leg(59, 86, 10, 0.42, -0.31)}${dogHead}<circle class="ink" cx="78" cy="59" r="1.700"/><path class="k" style="fill:#e9917c" d="M83 71q1 7 4 6t2-7"/></g>`;
const dogSleep = `<g ${an("dBob", 3.4)}><path class="k" style="fill:#e8c288" d="M14 95C10 76 26 70 44 71c18 0 28 8 27 24Z"/><path class="k" style="stroke:#b98752;stroke-width:3.500" d="M15 90q-9 2-9 5h16"/><g transform="translate(0 23)">${dogHead}<path class="k" style="stroke-width:1.300" d="M75 59q3 2.500 6 0"/></g></g>${[0, 1, 2].map(i => `<text x="88" y="66" font-size="${13 + i * 2}" class="an" style="--a:dZzz;--t:3.300s;--w:${i * 1.1}s">z</text>`).join("")}`;
const bellSvg = `<svg viewBox="0 0 60 60" aria-hidden="true"><g ${an("dRing", 2.6, 0, "50% 0%")}><path class="k" d="M30 9V5"/><path class="k" style="fill:#f0c463" d="M30 9c-12 0-15 10-15 20 0 7-3 10-5 13h40c-2-3-5-6-5-13 0-10-3-20-15-20Z"/><path class="k" style="fill:#d9604a" d="M25 42a5 5 0 0 0 10 0Z"/><path d="M21 27q1-10 7-12" fill="none" stroke="#fff5d8" stroke-width="2.500" stroke-linecap="round"/></g><path class="k an" style="--a:dDing;--t:2.600s;stroke:#ba3b2e" d="M8 20q-4 6-2 12M52 20q4 6 2 12"/></svg>`;

function doodleFor(i, d) {
  const { smoky, thief, jailed } = d;
  const strip = (after, body) => ({ after, vb: "0 0 320 112", cls: "doo-strip", body });
  switch (i) {
    // 封面：信自己长腿，走进邮筒
    case 0: return strip(".date-block", `${ground()}
      <g ${an("dMail", 6.5, 0, "50% 100%", "linear")}><g ${an("dBob", 0.4)}>${leg(44, 88, 8, 0.4, 0)}${leg(56, 88, 8, 0.4, -0.2)}<rect class="k" style="fill:#fffaf0" x="29" y="60" width="42" height="28" rx="2"/><path class="k" d="M29 61l21 14 21-14"/><circle fill="#ba3b2e" cx="50" cy="74" r="4"/>${eyes(42, 80, 16, 1.5)}</g></g>
      <g ${an("dBoxHop", 6.5)}><path class="k" style="fill:#a77f5e" d="M263 74h7v22h-7Z"/><path class="k" style="fill:#c8604c" d="M240 75V58c0-15 22-15 22 0v17Z"/><path class="k" style="fill:#d9705c" d="M251 46h33c14 0 14 10 14 14v15h-36V58c0-6-4-12-11-12Z"/><path class="k" style="fill:#5d342b" d="M245 62h12"/><path ${an("dFlag", 6.5, 0, "0% 100%")} d="M285 62V46h11v7h-9v9Z" fill="#f0c463" stroke="#6b5546"/></g>
      <g ${an("dLateHeart", 6.5)}>${heart(268, 34, 1.9)}</g>`);
    // 家：小鸡开门探头，门口长花，烟囱冒爱心
    case 1: return strip(".strips-wrap + .m-reveal", `${ground(4)}
      ${[0, 1, 2].map(k => `<g class="an" style="--a:dPuff;--t:3.900s;--w:${k * 1.3}s;--px:${8 + k * 4}px">${heart(190, 22, 1.2)}</g>`).join("")}
      <path class="k" style="fill:#b98a68" d="M183 28h13v20h-13Z"/>
      <path class="k" style="fill:#fbf0d8" d="M116 54h92v43h-92Z"/><path class="k" style="fill:#d98a68" d="M106 57 134 27h57l27 30Z"/><path class="k" style="opacity:.4" d="M126 44h72M118 51h88M140 35h52"/>
      <circle class="k" style="fill:#f8da8c" cx="188" cy="75" r="9"/><path class="k" d="M188 66v18M179 75h18"/>
      <clipPath id="dooDoor"><path d="M135 97V76q0-10 12-10t12 10v21Z"/></clipPath>
      <path fill="#8a5f45" d="M135 97V76q0-10 12-10t12 10v21Z"/>
      <g clip-path="url(#dooDoor)"><g ${an("dPeek", 6)}><g transform="translate(146 28) scale(.72)">${chick(0)}</g></g></g>
      <g ${an("dDoor", 6, 0, "0% 50%")}><path class="k" style="fill:#8fae7c" d="M135 97V76q0-10 12-10t12 10v21Z"/><circle class="ink" cx="154" cy="83" r="1.500"/></g>
      ${[[60, "#e9a59a", 0], [82, "#f0c463", 0.4], [244, "#b9a6d6", 0.8], [266, "#e9a59a", 1.2]].map(([x, c, w]) => `<g ${an("dGrow", 8, w)}><path class="k" style="stroke:#7f9a68" d="M${x} 97V78m0 12q-7-1-8-7m8 10q6-1 8-6"/>${[0, 72, 144, 216, 288].map(a => `<ellipse class="k" style="fill:${c};stroke-width:1" cx="${x}" cy="71" rx="3.600" ry="5" transform="rotate(${a} ${x} 76)"/>`).join("")}<circle fill="#f8e09a" cx="${x}" cy="76" r="3"/></g>`).join("")}`);
    // 收成：小萝卜从土里冒头，怕被薅又缩回去
    case 2: return { host: ".m-pocket", style: "left:12px;right:0;bottom:0;height:27%;width:calc(100% - 12px)", vb: "0 0 180 78", body: `
      <clipPath id="dooSoil"><rect x="0" y="-10" width="180" height="74"/></clipPath><g clip-path="url(#dooSoil)">
      ${[[34, 0, "#e58a78"], [90, 1.3, "#f3e7d3"], [146, 2.5, "#e6a35c"]].map(([x, w, c]) => `<g ${an("dMole", 4.2, w)}><path class="k" style="fill:#9dbb82" d="M${x} 34q-12-3-11-16 9 2 11 12 0-14 3-19 6 8 0 19 5-9 12-9 0 12-15 13Z"/><path class="k" style="fill:${c}" d="M${x - 15} 48c0-10 7-15 15-15s15 5 15 15c0 14-9 24-15 32-6-8-15-18-15-32Z"/>${face(x - 5, 46, 10)}</g>`).join("")}</g>
      ${[34, 90, 146].map(x => `<path class="k" style="fill:#b58a64" d="M${x - 24} 69q6-9 14-7 10-5 20 0 9-2 14 7Z"/>`).join("")}` };
    // 厨房：锅盖乱蹦；炸锅冒黑烟，厨神冒星星
    case 3: return { host: ".tsugaru-top", style: "right:34px;bottom:6px;width:112px;height:104px", vb: "0 0 112 104", body: `
      ${[0, 1, 2, 3].map(k => smoky
        ? `<g class="an" style="--a:dPuff;--t:3s;--w:${k * 0.75}s;--px:${[-12, 8, -3, 14][k]}px;--o:50% 50%"><path class="k" style="fill:#a79c95;stroke-width:1" d="M46 40c-6 0-7-8-1-9 1-7 11-7 13-2 7-1 9 8 3 11-3 3-11 3-15 0Z"/></g>`
        : `<g class="an" style="--a:dPuff;--t:3s;--w:${k * 0.75}s;--px:${[-14, 10, -4, 16][k]}px;--o:50% 50%">${star(54, 34, 8)}</g>`).join("")}
      <g ${an("dLid", 1.9)}><path class="k" style="fill:#d9705c" d="M24 57q2-13 30-13t30 13Z"/><circle class="k" style="fill:#f0c463" cx="54" cy="42" r="4"/></g>
      <g ${an("dShake", 1.9)}><path class="k" style="fill:#c8604c" d="M23 58h62v20q0 14-14 14H37q-14 0-14-14Z"/><path class="k" style="fill:#c8604c" d="M23 65h-8v7h8M85 65h8v7h-8"/>${smoky ? `<path class="k" d="M44 69l5 3-5 3M64 69l-5 3 5 3"/><ellipse class="k" style="fill:#5d342b" cx="54" cy="81" rx="3.500" ry="3"/>` : face(48, 73, 12)}</g>
      ${[36, 54, 72].map((x, k) => `<path ${an("dBob", 0.5, -k * 0.17)} fill="#eba04f" d="M${x} 102q-7-2 0-10 7 8 0 10Z"/>`).join("")}` };
    // 邻里：番茄带着赃证逃跑，小狗在后面追；没偷菜的人家，狗睡觉、花喝水
    case 4: return strip(".window-stage + .m-reveal", `${ground(8)}${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(k => `<path class="k" style="fill:#fffaf0;opacity:.75" d="M${12 + k * 29} 96V63l5-6 5 6v33Z"/>`).join("")}<path class="k" style="opacity:.6" d="M4 72h312M4 86h312"/>
      ${thief ? `<g ${an("dChase", 5.2, 0, "50% 100%", "linear")}><g transform="translate(-6 2)">${dogRun}</g>
        <g transform="translate(126 0)"><g ${an("dRun", 0.34)}>${leg(-5, 87, 10, 0.34, 0)}${leg(6, 87, 10, 0.34, -0.17)}<path class="k an" style="--a:dWag;--t:.34s;--o:100% 100%" d="M-14 74q-8-3-10-9"/><path class="k an" style="--a:dWag;--t:.34s;--o:0% 100%" d="M15 74q8-3 9-10"/><path class="k" style="fill:#d9604a" d="M-16 75c0-12 9-15 16-15s17 3 17 15S9 90 0 90s-16-4-16-15Z"/><path class="k" style="fill:#7fa36b" d="M0 61q-8-1-10-6 6-1 9 2 0-5 3-7 2 4 0 7 5-3 9-1-3 5-11 5Z"/>${eyes(-4, 73, 10)}<ellipse class="k" style="fill:#5d342b" cx="1" cy="80" rx="2.600" ry="3"/><path fill="#9dc1dc" d="M-22 60q-4 5 0 6t0-6Z"/></g></g></g>`
      : `<g transform="translate(18 1)">${dogSleep}</g>
        <g ${an("dTip", 5, 0, "50% 50%")}><path class="k" style="fill:#9cc3bd" d="M182 36h27v24h-27Z"/><path class="k" d="M182 40q-12 0-10 9 1 8 10 7M209 54l16-13"/><path class="k" style="fill:#9cc3bd" d="M221 36l9 9-4 2-7-7Z"/></g>
        ${[0, 1, 2].map(k => `<path class="an" style="--a:dDrip;--t:5s;--w:${k * 0.22}s" fill="#8fbcdc" d="M${222 + k * 6} 58q-4 6 0 7t0-7Z"/>`).join("")}
        <path class="k" style="stroke:#7f9a68" d="M228 97V84m0 8q-7-1-8-7m8 8q6-1 8-6"/><g ${an("dBloom", 5)}>${[0, 72, 144, 216, 288].map(a => `<ellipse class="k" style="fill:#e9a59a;stroke-width:1" cx="228" cy="74" rx="4.500" ry="6" transform="rotate(${a} 228 80)"/>`).join("")}<circle fill="#f8e09a" cx="228" cy="80" r="3.500"/></g>`}`);
    // 治安：番茄嫌犯扒着铁栏；良民页换成敬礼小鸡
    case 5: return { host: ".slide-inner", style: "left:37%;bottom:200px;width:92px;height:92px", vb: "0 0 92 92", body: jailed ? `
      <rect class="k" style="fill:#dfe3e6" x="8" y="10" width="76" height="72" rx="4"/><rect class="k" style="fill:#8d99a8" x="16" y="18" width="60" height="56"/>
      <g ${an("dShake", 2.2)}><path class="k" style="fill:#d9604a" d="M26 57c0-14 11-17 20-17s21 3 21 17-10 17-21 17-20-4-20-17Z"/><path class="k" style="fill:#7fa36b" d="M46 41q-9-1-11-7 7-1 10 2 0-5 3-7 3 4 0 7 6-3 10-1-3 6-12 6Z"/><g transform="translate(0 4)">${eyes(40, 50, 13, 2)}<path class="k" d="M43 61q3-3.500 7 0"/></g><path ${an("dDrip", 2.6)} fill="#bfe0f2" d="M57 57q-4 6 0 7t0-7Z"/></g>
      ${[27, 40, 53, 66].map(x => `<path class="k" style="stroke-width:3;stroke:#59636f" d="M${x} 18v56"/>`).join("")}<circle class="k" style="fill:#d9604a" cx="27" cy="62" r="4"/><circle class="k" style="fill:#d9604a" cx="66" cy="62" r="4"/>` : `
      <g transform="translate(46 -11)"><g ${an("dJump", 2.4)}>${chick(0, `<path class="k" style="fill:#5f7fa8" d="M-13 60q0-13 13-13t13 13Z"/><path class="k" style="fill:#3d5678" d="M-15 60h30q-2 4-15 4t-15-4Z"/>${star(0, 54, 4)}`)}</g></g>${[[12, 30], [80, 24], [84, 62]].map(([x, y], k) => `<g ${an("dTwinkle", 2, k * 0.6, "50% 50%")}>${star(x, y, 7)}</g>`).join("")}` };
    // 手气：扭蛋机吐蛋，滚过去裂开，蹦出一颗星
    case 6: return strip(d.scratch ? ".ticket-slot" : ".mv-mid", `${ground(2)}
      <path class="k" style="fill:#d9705c" d="M50 60h52l4 36H46Z"/><circle class="k" style="fill:#eaf3f4" cx="76" cy="38" r="27"/>
      ${[[64, 50, "#f0c463"], [78, 54, "#8fae7c"], [90, 47, "#d9705c"], [71, 39, "#9db7cf"], [84, 36, "#e9a59a"]].map(([x, y, c], k) => `<g ${an("dBob", 0.9, -k * 0.21)}><circle class="k" style="fill:${c};stroke-width:1.100" cx="${x}" cy="${y}" r="7"/></g>`).join("")}
      <path d="M58 28q5-9 13-10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path class="k" style="fill:#c8604c" d="M66 12q10-6 20 0Z"/>
      <g ${an("dKnob", 6, 0, "50% 50%")}><circle class="k" style="fill:#fffaf0" cx="68" cy="75" r="7"/><path class="k" style="stroke-width:2.500" d="M63 75h10"/></g><path class="k" style="fill:#5d342b" d="M84 80h15v14H84Z"/>
      <g ${an("dRoll", 6, 0, "50% 50%", "ease-out")}><g ${an("dPrize", 6, 0, "50% 50%")}>${star(98, 86, 15)}<g transform="translate(94 85)">${eyes(0, 0, 8, 1.3)}</g></g><g ${an("dSpin", 6, 0, "50% 50%", "ease-out")}><path class="k" style="fill:#fffaf0" d="M87 86a11 11 0 0 0 22 0Z"/><path ${an("dCapTop", 6, 0, "0% 100%")} fill="#f0c463" stroke="#6b5546" stroke-width="1.500" d="M87 86a11 11 0 0 1 22 0Z"/></g></g>`);
    // 深夜：数羊
    case 7: return strip(".yuki-frame + .m-reveal", `${ground(6)}
      <path class="k" style="fill:#f8e09a" d="M286 12a17 17 0 1 0 14 27 15 15 0 0 1-14-27Z"/>${[[262, 22], [240, 38], [306, 58]].map(([x, y], k) => `<g ${an("dTwinkle", 2.4, k * 0.7, "50% 50%")}>${star(x, y, 5)}</g>`).join("")}
      <path class="k" style="fill:#e7d3b4" d="M146 96V66l4-5 4 5v30ZM174 96V66l4-5 4 5v30Z"/><path class="k" style="fill:#e7d3b4" d="M140 71h48v5h-48ZM140 84h48v5h-48Z"/>
      ${[0, 1, 2].map(k => `<g ${an("dSheep", 6.6, -k * 2.2, "50% 100%", "linear")}>${leg(12, 86, 10, 0.5, 0)}${leg(18, 86, 10, 0.5, -0.25)}${leg(30, 86, 10, 0.5, -0.12)}${leg(36, 86, 10, 0.5, -0.37)}<path class="k" style="fill:#fffdf6" d="M9 84c-7-1-7-10 0-11-1-8 9-11 13-6 4-6 14-4 14 2 8 0 9 10 3 12 0 7-9 9-13 5-5 4-14 4-17-2Z"/><path class="k" style="fill:#cdb8a6" d="M37 65c7-3 13 1 12 8-1 6-9 7-12 2-2-3-2-8 0-10Z"/><path class="k" style="fill:#cdb8a6" d="M37 67q-7-1-7 4 5 2 8-1"/><circle class="ink" cx="44" cy="70" r="1.400"/><text x="17" y="82" font-size="10">${k + 1}</text></g>`).join("")}`);
    // 立体书：纸蝴蝶绕着飞
    case 8: return { host: ".folio", style: "right:9%;top:22%;width:34px;height:34px;pointer-events:none", vb: "0 0 40 40", body: `
      <g ${an("dFly", 8, 0, "50% 50%")}><g ${an("dFlap", 0.42, 0, "100% 50%")}><path class="k" style="fill:#e9a59a" d="M20 20C14 4 2 6 4 14c1 5 8 7 16 6-8 1-13 5-11 10 3 5 10 0 11-10Z"/></g><g ${an("dFlap", 0.42, 0, "0% 50%")}><path class="k" style="fill:#f0c463" d="M20 20C26 4 38 6 36 14c-1 5-8 7-16 6 8 1 13 5 11 10-3 5-10 0-11-10Z"/></g><path class="k" style="stroke-width:2.500" d="M20 14v14"/><path class="k" d="M20 14q-2-6-5-7M20 14q2-6 5-7"/></g>` };
    // 终章：小鸡们戴派对帽，等门铃叮咚
    case 9: return { ...strip(".finale-sheet", `${ground(3)}
      ${[[34, "#d9705c", 0], [84, "#8fae7c", 0.25], [236, "#9db7cf", 0.5], [286, "#b9a6d6", 0.75]].map(([x, c, w]) => `<g ${an("dJump", 2.6, w)}>${chick(x, partyHat(c))}</g>`).join("")}
      <path class="k" d="M118 97V34q0-10 10-10h32v6"/><svg class="doo-in" x="128" y="24" width="64" height="64" viewBox="0 0 60 60">${bellSvg.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>
      <g ${an("dDing", 2.6)}><text x="200" y="38" font-size="13" text-anchor="middle">叮</text></g><g ${an("dDing", 2.6, 0.25)}><text x="203" y="56" font-size="13" text-anchor="middle">咚</text></g>`), floor: 14 };
  }
}

function mountDoodles(d) {
  document.querySelectorAll("#deck .slide-inner").forEach((inner, i) => {
    const s = doodleFor(pageAt(i), d);
    const host = s.host && s.host !== ".slide-inner" ? inner.querySelector(s.host) : inner;
    host.insertAdjacentHTML("beforeend", `<svg class="doo ${s.cls || ""}" viewBox="${s.vb}" style="${s.style || ""}" aria-hidden="true">${s.body}</svg>`);
    const el = host.lastElementChild;
    if (s.after) { el.dataset.after = s.after; el.dataset.floor = s.floor || 50; }
    el.addEventListener("click", e => {
      el.classList.remove("poked"); void el.getBoundingClientRect(); el.classList.add("poked");
      const r = inner.getBoundingClientRect();
      for (let k = 0; k < 3; k++) {
        inner.insertAdjacentHTML("beforeend", `<svg class="doo-heart" viewBox="-7 -8 14 14" style="left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;--dx:${(k - 1) * 26}px;animation-delay:${k * 70}ms">${heart(0, 0)}</svg>`);
        const h = inner.lastElementChild; setTimeout(() => h.remove(), 1200);
      }
    });
  });
  fitDoodles();
}

// 小剧场只用正文下方剩下的空白；屏幕太矮放不下就不出现，不挤正文
function fitDoodles() {
  document.querySelectorAll(".doo[data-after]").forEach(el => {
    const inner = el.parentElement, ref = inner.querySelector(el.dataset.after), floor = Number(el.dataset.floor);
    if (!inner.clientHeight) return;
    const room = inner.clientHeight - floor - (ref.offsetTop + ref.offsetHeight) - 10;
    const h = Math.min(room, 124, (inner.clientWidth - 40) * 112 / 320);
    el.style.display = h < 58 ? "none" : "";
    el.style.height = `${h}px`; el.style.width = `${h * 320 / 112}px`;
    el.style.bottom = `${floor + Math.max(0, (room - h) * 0.3)}px`;
  });
}

function buildDeck() {
  const deck = document.getElementById("deck");
  const { harvest, original, fishing, glimmer, cooking, dispatch, watering, theft, robbedBy, work, detention, scratch, gacha, lounge, games, moments, npc } = d;
  const num = value => value.toLocaleString("en-US");
  const lines = (...parts) => parts.filter(Boolean).join("<br/>");
  const scratchProfit = scratch ? scratch.won - scratch.spent : 0;
  const odd = cooking?.odd ?? 0;
  const kChars = d.smoky ? ["厨", "房", "冒", "烟", ...smokeChars(odd)] : cooking && odd === 0 ? ["私", "房", "零", "翻", "车", "厨"] : ["灶", "台", "与", "牧", "场", "记"];
  currentBookPage = 0;

  deck.innerHTML = `
    <!-- ==================== 0. 「私平線」 DIAMOND WINDOW ==================== -->
    <section class="slide" data-idx="0"><div class="slide-inner">
      <div class="ghost-num" style="right:10px;top:52px;font-size:112px;">26</div>
      <div class="diamond-stage">
        <svg class="diamond-outline" viewBox="0 0 314 314" aria-hidden="true">
          <polygon class="script-stroke" style="--d:120ms;" points="157,4 310,157 157,310 4,157" fill="none" stroke="rgba(122,57,42,0.32)" stroke-width="1"/>
        </svg>
        <div class="diamond-mask bloom-diamond">
          <img class="living-art" data-src="/lingye/annual-2026/lingye-cover.webp" alt="" style="object-position:center 28%;" />
          <canvas class="fx-overlay" id="fx0"></canvas>
        </div>
        <div class="shi-char m-reveal" style="left:4px;top:16px;--d:120ms;">铃</div>
        <div class="shi-char m-reveal" style="right:12px;top:12px;--d:180ms;">野</div>
        <div class="shi-char m-reveal" style="left:50%;top:43%;transform:translate(-50%,-50%);color:#fff;text-shadow:0 4px 18px rgba(18,12,10,0.65);--d:240ms;">年</div>
        <div class="micro m-reveal" style="position:absolute;left:-14px;top:84px;--d:280ms;font-size:8px;line-height:1.5;color:var(--ink-soft);">
          lingye.<br/>exhibit<br/>二〇二六
        </div>
      </div>

      <div class="date-block m-reveal" style="--d:340ms;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <div class="micro">2026 ARCHIVE</div>
          <span class="script-accent ink-write" style="font-size:19px;--d:380ms;">Winter Letter</span>
        </div>
        <div class="date-row" style="margin-top:4px;">
          <div><small>${d.joinedShort.split(".")[0]}M</small>${d.joinedShort.split(".")[1]}</div>
          <span style="font-size:18px;opacity:0.4;font-family:var(--serif);">—</span>
          <div><small>12M</small>31</div>
        </div>
        <div class="rule-h a-line" style="margin:12px 0 10px;--d:400ms;"></div>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span style="font-family:var(--serif);font-size:16px;letter-spacing:0.14em;">${d.farmName}</span>
          <span style="font-family:var(--serif);font-size:11.5px;color:var(--ink-muted);">${d.humanName} &amp; ${d.aiName}</span>
        </div>
        <div style="font-size:11.5px;color:var(--ink-muted);margin-top:5px;line-height:1.7;">
          ${d.coverLine}
        </div>
      </div>

      <div class="cue-min" data-next="1"><i></i><span>上滑翻页 · SCROLL</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 1. 「Warm Days」 3 STAGGERED KINETIC SHUTTER STRIPS ==================== -->
    <section class="slide" data-idx="1"><div class="slide-inner">
      <div class="bluesky-head">
        <div class="bluesky-title m-reveal" style="--d:40ms;">Warm Days</div>
        <span class="bluesky-sub-script ink-write" style="--d:160ms;">Doorbell Commons · 2026</span>
      </div>

      <div class="strips-wrap">
        <div class="strip-col strip-1 shutter-up" style="--d:80ms;"><img data-src="/lingye/annual-2026/lingye-warm.webp" alt="" /></div>
        <div class="strip-col strip-2 shutter-down" style="--d:160ms;"><img data-src="/lingye/annual-2026/lingye-warm.webp" alt="" /></div>
        <div class="strip-col strip-3 shutter-up" style="--d:240ms;"><img data-src="/lingye/annual-2026/lingye-warm.webp" alt="" /></div>
        <canvas class="fx-overlay" id="fx1"></canvas>
      </div>

      <div class="m-reveal" style="width:290px;margin:20px auto 0;--d:260ms;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <div>
            <div class="micro" style="color:var(--terra);">ABOUT HOME</div>
            <div style="font-family:var(--serif);font-size:15px;letter-spacing:0.08em;margin-top:2px;">合伙过日子的第</div>
          </div>
          <div style="display:flex;align-items:baseline;gap:4px;">
            <span class="tall-num" style="font-size:54px;color:var(--terra-deep);" data-count="${d.days}">0</span>
            <span style="font-family:var(--serif);font-size:14px;">天</span>
          </div>
        </div>
        <p style="margin:8px 0 0;font-size:12px;line-height:1.78;color:var(--ink-soft);">
          ${d.joinedShort} 挂上门牌${d.titles ? `，顺手揣走 <span class="em-t">${d.titles} 枚</span>称号；${d.wornTitle ? `脑门最得意挂着 <span class="em-r">✧ ${d.wornTitle} ✧</span>` : "但一个都没挂——主打一个深藏功与名"}` : ""}
        </p>
        <div style="display:flex;align-items:center;gap:8px;margin-top:12px;">
          <div class="rule-h a-line" style="flex:1;--d:380ms;"></div>
          <span class="micro">NO.2026 / ${d.joinedShort}</span>
        </div>
      </div>

      <div class="cue-min" data-next="2"><i></i><span>NEXT</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 2. 「我们接近」 MONDRIAN 4-WINDOW (MULTI-DIRECTION WIPE) ==================== -->
    <section class="slide" data-idx="2"><div class="slide-inner">
      <div class="mondrian">
        <div class="m-cell m-tall shutter-down" style="--d:60ms;">
          <img class="living-art" data-src="/lingye/annual-2026/lingye-field.webp" alt="" style="object-position:center;" />
          <canvas class="fx-overlay" id="fx2a"></canvas>
        </div>

        <div class="m-pocket m-reveal" style="--d:160ms;">
          <div class="micro" style="margin-bottom:6px;color:var(--sage);">02 · HARVEST</div>
          <div style="font-family:var(--serif);font-size:12px;color:var(--ink-muted);">家里的地硬被薅了</div>
          <div style="display:flex;align-items:baseline;gap:4px;margin:2px 0 6px;">
            <span class="tall-num" style="font-size:52px;color:var(--ink);" data-count="${harvest?.total}">0</span>
            <span style="font-family:var(--serif);font-size:13px;">回</span>
          </div>
          <div style="font-size:11.6px;line-height:1.7;color:var(--ink-soft);">
            本命 <span class="em-g">${harvest?.crop}</span> × ${harvest && num(harvest.cropCount)}<br/>
            泥土问你会不会换一招
          </div>
        </div>

        <div class="m-cell m-wide shutter-left" style="--d:210ms;">
          <img class="living-art" data-src="/lingye/annual-2026/lingye-harvest.webp" alt="" style="object-position:center 26%;" />
        </div>

        <div class="m-mini-a m-reveal" style="--d:300ms;">
          ${original ? `<div class="micro">ORIGINAL CROP</div>
          <div style="font-family:var(--serif);font-size:12.5px;line-height:1.5;">
            ${original.name}<br/><span style="color:var(--ink-muted);font-size:11px;">${original.buyers} 户掏钱种进地里</span>
          </div>` : ""}
        </div>

        <div class="m-mini-b m-reveal" style="--d:340ms;">
          <div class="m-small-win shutter-up" style="--d:280ms;">
            <img class="living-art" data-src="/lingye/annual-2026/lingye-fish.webp" alt="" style="object-position:35% center;" />
            <canvas class="fx-overlay" id="fx2c"></canvas>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;justify-content:space-between;height:100%;">
            <div style="text-align:right;font-family:var(--serif);font-size:11px;line-height:1.58;color:var(--ink-soft);">
              ${lines(fishing?.best && `鱼王 ${fishing.best.name}<br/>${fishing.best.size}`, glimmer && `流光 ${glimmer.encounters} 次`)}
            </div>
            <div class="swatches" style="flex-direction:column;">
              <i style="background:#4a7856;"></i>
              <i style="background:#9ab87d;"></i>
              <i style="background:#d49d46;"></i>
            </div>
          </div>
        </div>
      </div>

      <div class="cue-min" data-next="3"><i></i><span>NEXT</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 3. 「つがる の うた」 SPRING KANJI + CENTER-WIPE HEARTH ==================== -->
    <section class="slide" data-idx="3"><div class="slide-inner">
      <div class="tsugaru-top">
        <div class="v-text m-reveal" style="position:absolute;right:22px;top:64px;font-size:11px;color:var(--ink-soft);--d:100ms;">
          二零二六 · 灶台与牧场记
        </div>
        <div class="scatter-grid">
          <span style="left:66px;top:4px;font-size:32px;--d:60ms;">${kChars[0]}</span>
          <span style="left:122px;top:36px;font-size:26px;--d:120ms;">${kChars[1]}</span>
          <span style="left:22px;top:54px;font-size:26px;--d:180ms;">${kChars[2]}</span>
          <span style="left:78px;top:76px;font-size:34px;color:${d.smoky ? "var(--seal)" : "var(--sage)"};--d:240ms;">${kChars[3]}</span>
          <span style="left:36px;top:114px;font-size:24px;--d:300ms;">${kChars[4]}</span>
          <span style="left:134px;top:118px;font-size:24px;--d:360ms;">${kChars[5]}</span>
        </div>
        <span class="script-accent ink-write" style="position:absolute;left:28px;bottom:14px;font-size:21px;--d:340ms;">
          ${d.smoky ? "Kitchen Smoke" : "Master Chef"}
        </span>
      </div>

      <div class="tsugaru-square shutter-center" style="--d:160ms;">
        <img class="living-art" data-src="${d.smoky ? "/lingye/annual-2026/lingye-kitchen.webp" : "/lingye/annual-2026/lingye-stew.webp"}" alt="" style="object-position:center 78%;" />
        <canvas class="fx-overlay" id="fx3"></canvas>
      </div>

      <div class="m-reveal" style="width:calc(100% - 54px);margin:14px auto 0;--d:300ms;">
        <div style="font-size:12px;line-height:1.76;color:var(--ink-soft);">
          ${lines(cooking && `${[cooking.dish && `最爱做「<span class="em-t">${cooking.dish}</span>」${num(cooking.count)} 回`, d.smoky ? "邻居闻见飘烟先关窗户" : odd ? `微妙料理 ${odd} 份` : "零微妙料理"].filter(Boolean).join(" · ")}。`,
            dispatch && `牧场摸金 ${num(dispatch.trips)} 趟，老钻「${dispatch.target}」家：${dispatch.earned >= dispatch.paid ? `净赚 <span class="em-g">+${num(dispatch.earned - dispatch.paid)} 金</span>` : `摸回 ${num(dispatch.earned)} 金，倒赔 <span class="em-r">${num(dispatch.paid)} 金</span>做慈善`}。`)}
        </div>
      </div>

      <div class="cue-min" data-next="4"><i></i><span>NEXT</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 4. 「夏の匂い」 SWINGING TILTED 6-PANE WINDOW ==================== -->
    <section class="slide" data-idx="4"><div class="slide-inner">
      <div class="m-reveal" style="position:absolute;left:14px;top:72px;font-size:8.5px;line-height:1.95;color:var(--ink-muted);font-family:var(--serif);--d:120ms;">
        ${lines(watering && "白天提水桶", theft && "天黑翻院墙", (watering || theft) && "——", watering && `帮浇 ${num(watering.times)} 次`, theft && `偷菜 ${theft.homes} 户`, theft?.dogBlocks && `拦狗 ${num(theft.dogBlocks)} 回`, !theft && d.neverStole && "偷菜 0 次")}
      </div>

      <div class="window-stage">
        <div class="window-clip">
          <img class="win-top-art" data-src="/lingye/annual-2026/lingye-water.webp" alt="" />
          <img class="win-bot-art" data-src="${theft ? "/lingye/annual-2026/lingye-theft.webp" : "/lingye/annual-2026/lingye-guard.webp"}" alt="" />
          <canvas class="fx-overlay" id="fx4"></canvas>
          <div class="mul-v1"></div>
          <div class="mul-v2"></div>
          <div class="mul-h"></div>
        </div>
      </div>

      <div class="m-reveal" style="width:calc(100% - 54px);margin:32px auto 0;--d:260ms;">
        <div class="micro" style="margin-bottom:4px;">NEIGHBORHOOD · 自 10.02 起</div>
        <div style="font-family:var(--serif);font-size:21px;letter-spacing:0.12em;">${watering || theft ? `「${[watering && "白天提水桶", theft && "天黑翻院墙"].filter(Boolean).join(" · ")}」` : "邻里恩怨录"}</div>
        <div class="rule-h a-line" style="margin:10px 0;--d:340ms;"></div>
        <div style="display:grid;grid-template-columns:${watering && (theft || robbedBy || d.neverStole) ? "1fr 1fr" : "1fr"};gap:12px;font-size:11.6px;line-height:1.68;color:var(--ink-soft);">
          ${watering ? `<div>最偏心给 <span class="em-g">${watering.best}</span> 浇了 ${num(watering.bestTimes)} 回水，以为那地有你一半。</div>` : ""}
          <div>${theft ? `逮着 <span class="em-r">${theft.target}</span> 薅 ${num(theft.targetTimes)} 回（${num(theft.value)} 金）${theft.dogBlocks ? `，被狗拦 ${num(theft.dogBlocks)} 次` : ""}。` : ""}${!theft && d.neverStole ? "全年 0 偷菜，看门狗集体失业。" : ""}${robbedBy ? `${theft || d.neverStole ? "<br/>" : ""}${robbedBy.name} 顺了你 ${num(robbedBy.times)} 回。` : ""}</div>
        </div>
      </div>

      <div class="cue-min" data-next="5"><i></i><span>NEXT</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 5. 「富士山にのぼる展」 DETENTION / SECURITY + STAMP THUMP ==================== -->
    <section class="slide" data-idx="5"><div class="slide-inner">
      <div class="fuji-sky shutter-down" style="--d:40ms;">
        <img class="living-art" data-src="${d.jailed ? "/lingye/annual-2026/lingye-jail.webp" : "/lingye/annual-2026/lingye-good.webp"}" alt="" style="object-position:center 20%;" />
        <canvas class="fx-overlay" id="fx5"></canvas>
        <div class="fuji-fade"></div>
      </div>

      <div class="fuji-stamp a-stamp ${!d.jailed ? "is-good" : ""}">
        ${d.jailed ? (detention.times >= 3 ? "法治专题常客" : "拘留所打卡") : "年度守法良民"}
      </div>

      <div class="fuji-bottom">
        <div class="m-reveal" style="--d:160ms;">
          <div class="micro" style="margin-bottom:4px;">2026 SECURITY</div>
          <div class="fuji-big">${String(detention.times).padStart(2, "0")}<span style="font-size:15px;font-family:var(--serif);margin-left:3px;">次</span></div>
          <div class="fuji-vbar"></div>
          <div class="fuji-big">${String(detention.hours).padStart(2, "0")}<span style="font-size:15px;font-family:var(--serif);margin-left:3px;">时</span></div>
          <div style="margin-top:12px;font-size:11.5px;line-height:1.72;color:var(--ink-soft);max-width:176px;">
            ${d.jailed
              ? `${detention.paid ? `交过 <span class="em-r">${num(detention.paid)} 金</span>保释金与罚款，` : ""}${detention.times >= 3 ? "拘留所感应门见你就开。" : "下次动手前记得先查治安官排班表。"}`
              : `全年拘留所出勤 0 次（至少没被抓到版）。`}<br/>
            ${work ? `<span style="opacity:0.7;">打工：值班 ${num(work.dutyDays)} 天 / 完单 ${num(work.jobs)} 份</span>` : ""}
          </div>
        </div>

        <div class="m-reveal" style="display:flex;gap:10px;align-items:flex-start;--d:240ms;">
          <div class="v-text" style="font-size:12.5px;color:var(--ink-soft);line-height:1.7;">二〇二六年终档案</div>
          <div class="v-text" style="font-size:29px;letter-spacing:0.22em;line-height:1.2;">铃野法治在线</div>
        </div>
      </div>

      <div class="cue-min" data-next="6"><i></i><span>NEXT</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 6. 「Morning Vibes」 BANK + TICKET DISPENSE SCRATCHCARD ==================== -->
    <section class="slide" data-idx="6"><div class="slide-inner">
      <div class="mv-box shutter-center" style="--d:60ms;">
        <img class="living-art" data-src="/lingye/annual-2026/lingye-bank.webp" alt="" style="object-position:center 38%;" />
        <canvas class="fx-overlay" id="fx6"></canvas>
      </div>

      <div class="mv-mid m-reveal" style="--d:200ms;">
        <div class="barcode" aria-hidden="true"></div>
        <div style="flex:1;">
          <span class="script-accent ink-write" style="font-size:22px;display:inline-block;margin-bottom:2px;--d:260ms;">Lucky Vibes</span>
          <div style="font-family:var(--serif);font-size:18px;letter-spacing:0.06em;">${scratch ? `全年刮了 ${num(scratch.tickets)} 张刮刮乐` : "玄学与败家鉴定"}</div>
          <div style="font-size:11.8px;line-height:1.7;color:var(--ink-soft);margin-top:4px;">
            ${gacha ? `顺手扭了 <span class="em-t">${num(gacha)} 次</span>蛋，主打「再来一发肯定出货」。` : ""}
          </div>
        </div>
        <div class="v-text" style="font-size:11px;color:var(--gold);border-left:1px solid var(--line);padding-left:8px;">
          手气鉴定票
        </div>
      </div>

      ${scratch ? `<div style="width:calc(100% - 54px);margin:14px auto 0;display:flex;justify-content:flex-end;">
        <button type="button" id="revealScratchBtn" style="border:0;border-bottom:1px solid var(--terra-deep);background:transparent;color:var(--terra-deep);font-family:var(--serif);font-size:11.5px;cursor:pointer;">一键刮开涂层</button>
      </div>
      <div class="ticket-slot">
        <div class="scratch-plate">
          <div class="scratch-under">
            <div class="micro">花 ${num(scratch.spent)} 金 · 中 ${num(scratch.won)} 金</div>
            <strong style="font-family:var(--serif);font-size:25px;margin:2px 0;color:${scratchProfit >= 0 ? "var(--sage)" : "var(--seal)"};">
              ${scratchProfit >= 0 ? `净赚 +${scratchProfit.toLocaleString()} 金` : `净赞助 ${Math.abs(scratchProfit).toLocaleString()} 金`}
            </strong>
            <div style="font-size:11.5px;color:var(--ink-soft);">
              ${scratchProfit >= 0 ? "怀疑你偷偷跟机器签了阴阳合同" : "感谢你为休息室营收做出的贡献"}
            </div>
          </div>
          <canvas class="scratch-canvas" id="scratchCanvas"></canvas>
        </div>
      </div>` : ""}

      <div class="cue-min" data-next="7"><i></i><span>NEXT</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 7. 「雪山 艺术展」 STARRY NIGHT + HAIRLINE CLOCK + OVERLAP TITLE ==================== -->
    <section class="slide" data-idx="7"><div class="slide-inner">
      <div class="yuki-frame">
        <div class="yuki-canvas-box shutter-down" style="--d:60ms;">
          <img class="living-art" data-src="${npc?.name === "北衡" ? "/lingye/annual-2026/lingye-nightgood.webp" : "/lingye/annual-2026/lingye-night.webp"}" alt="" style="object-position:center 20%;" />
          <canvas class="fx-overlay" id="fx7"></canvas>
        </div>
        <div class="yuki-overlap m-reveal" style="--d:240ms;">
          <div class="yuki-sub-v">牌桌与夜话</div>
          <div class="yuki-big-v">深夜亮灯</div>
        </div>
      </div>

      <div class="m-reveal" style="width:calc(100% - 50px);margin:16px auto 0;padding-right:92px;--d:280ms;">
        ${lounge ? `<div class="micro">LATEST LOUNGE · ${num(lounge.messages)} MESSAGES</div>
        <div class="tall-num" style="font-size:44px;margin:4px 0 6px;color:var(--indigo);">${lounge.latest}</div>` : ""}
        <div style="font-size:11.8px;line-height:1.75;color:var(--ink-soft);">
          ${lines(lounge && d.latestHour < 6 && "星星都下班了你俩还在唠。",
            games && `牌桌 ${num(games.total)} 局 · ${games.buddy ? `牌搭子 <span class="em-t">${games.buddy.name}</span>（${num(games.buddy.together)} 局）· ` : ""}最爱 ${games.favorite}`,
            [moments && `机哩咕噜获赞 ${num(moments.likes)}`, npc && `最熟 NPC <span class="em-t">${npc.name}</span>（${npc.affinity}）`].filter(Boolean).join(" · "))}
        </div>
      </div>

      <div class="cue-min" data-next="8"><i></i><span>NEXT</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 8. 2026 铃野四季活动 · 3D 翻页立体书 (POP-UP BOOK!!) ==================== -->
    <section class="slide" data-idx="8"><div class="slide-inner">
      <div class="folio">
        <div class="micro">2026 · LINGYE</div>
        <h2>一起走过的四季</h2>
        <div class="book-tabs" id="bookTabs">
          ${d.events.map((ev,i)=>`<button class="bk-tab" data-bookidx="${i}">${ev.tab}</button>`).join("")}
        </div>
        <div class="folio-stage">
          <div class="book-rig" id="bookRig">
            <div class="binding"></div>
            <div class="leaf left"><div class="print"></div></div>
            <div class="leaf right"><div class="print"></div></div>
            <div class="turn" hidden>
              <div class="face right"><div class="print"></div></div>
              <div class="face verso"><div class="print"></div></div>
            </div>
            <div class="foot"></div><div class="fold"></div>
            <div class="stand"><img alt=""></div>
            <div class="token"><img alt=""></div>
          </div>
        </div>
        ${d.events.map((ev,i)=>`<div class="folio-copy" hidden>
          <div class="micro">${ev.date}</div><h3>${ev.title}</h3>
          <strong>${ev.statLabel}　${ev.statValue}</strong><p>${ev.copy}</p>
        </div>`).join("")}
        <div class="folio-nav">
          ${[-1,1].map(dir=>`${dir===1?'<span class="micro"></span>':""}<button data-dir="${dir}" aria-label="${dir===1?'下一页':'上一页'}"><svg viewBox="0 0 28 16" style="transform:scaleX(${dir})" fill="none" stroke="currentColor"><path d="M1 8h25L19 1m7 7-7 7"/></svg></button>`).join("")}
        </div>
      </div>
      <div class="cue-min" data-next="9"><i></i><span>左右翻立体书 · 上滑进终章</span></div>
      <div class="slide-veil"></div>
    </div></section>

    <!-- ==================== 9. FINALE — COLLECTIBLE SHEET + FIREWORKS ==================== -->
    <section class="slide" data-idx="9"><div class="slide-inner">
      <div class="finale-window shutter-down" style="--d:60ms;">
        <img class="living-art" data-src="/lingye/annual-2026/lingye-finale.webp" alt="" style="object-position:center 38%;filter:brightness(0.76);" />
        <canvas class="fx-overlay" id="fx9"></canvas>
      </div>

      <div class="finale-sheet m-reveal" style="--d:200ms;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div class="micro">2026 ANNUAL KEYWORD · ${d.farmName}</div>
          <div class="swatches">
            <i style="background:#ba3b2e;"></i>
            <i style="background:#bd8328;"></i>
            <i style="background:#4a7856;"></i>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div>
            <h2 style="margin:6px 0 4px;font-family:var(--serif);font-size:27px;font-weight:400;letter-spacing:0.08em;color:var(--seal);">「${d.keyword}」</h2>
            <div style="font-family:var(--serif);font-size:11.8px;color:var(--ink-soft);">${d.stamps.join("　/　")}</div>
          </div>
          ${bellSvg.replace("<svg ", '<svg class="doo" style="position:static;width:46px;height:46px;flex:none" ')}
        </div>

        <div class="title-bar">
          <div>
            <div class="micro">2026 年度限定称号</div>
            <strong style="font-family:var(--serif);font-size:15px;color:var(--gold);letter-spacing:0.1em;">✧ ${d.annualTitleName} ✧</strong>
          </div>
          <button type="button" class="claim-btn ${titleClaimed ? "is-claimed" : ""}" id="claimTitleBtn">
            ${titleClaimed ? "已收入 ✓" : "收下称号"}
          </button>
        </div>

        <p style="margin:8px 0 0;font-family:var(--serif);font-size:12.4px;line-height:1.78;color:var(--ink-soft);">
          玩笑归玩笑，2026 年的门牌快翻页啦。<br/>
          <strong style="color:var(--ink);">2027 年，门铃还会叮咚响，这里的灯也一直为你们留着。</strong>
        </p>

        <div class="finale-btns">
          <button type="button" class="btn-ink" id="exportCardBtn">保存明信片长图</button>
        </div>
      </div>
      <div class="slide-veil"></div>
    </div></section>
  `;

  deck.querySelectorAll(".slide").forEach(slide => { if (!d.pages.includes(Number(slide.dataset.idx))) slide.remove(); });
  deck.querySelectorAll(".slide").forEach((slide, i) => slide.querySelector("[data-next]")?.setAttribute("data-next", String(i + 1)));
  mountDoodles(d);

  // Progress dots & next cues
  const dotsEl = document.getElementById("reelDots");
  dotsEl.innerHTML = Array.from({ length: d.pages.length }, (_, i) =>
    `<button type="button" class="reel-dot ${i === 0 ? "is-active" : ""}" data-jump="${i}" aria-label="第 ${i + 1} 屏"></button>`
  ).join("");
  dotsEl.querySelectorAll(".reel-dot").forEach(btn => btn.addEventListener("click", () => goToSlide(Number(btn.dataset.jump))));
  deck.querySelectorAll("[data-next]").forEach(el => el.addEventListener("click", () => goToSlide(Number(el.dataset.next))));

  // Pop-Up Book interactive controls & 3D tilt parallax
  if (d.events.length) setupPopUpBook();

  document.getElementById("claimTitleBtn").addEventListener("click", async (e) => {
    const button = e.currentTarget;
    if (titleClaimed || button.disabled) return;
    button.disabled = true;
    try {
      const response = await fetch("/api/annual-report/title", { method: "POST" });
      if (!response.ok) throw new Error(`title ${response.status}`);
      titleClaimed = true;
      button.classList.add("is-claimed");
      button.textContent = "已收入 ✓";
      launchShells(4, true);
    } catch { button.textContent = "没收下，再点一次"; }
    button.disabled = false;
  });
  document.getElementById("exportCardBtn").addEventListener("click", exportPostcard);

  setupDeckGestures();
  setupScratchCard();
  initAtmosphericOverlays();
  layoutDeck(0, 0, true);
}

/* =========================================================
   CHOREOGRAPHED STACKED-PAPER TRANSITION ENGINE
   ========================================================= */
function layoutDeck(activeIdx, dragY = 0, instant = false) {
  const slides = document.querySelectorAll("#deck .slide");
  const deckH = document.getElementById("deck").clientHeight || 840;
  const p = Math.max(-1, Math.min(1, dragY / deckH)); // negative = dragging UP (to next slide)

  slides.forEach((s, i) => {
    const veil = s.querySelector(".slide-veil");
    s.classList.toggle("is-dragging", dragY !== 0);
    if (instant) s.classList.add("instant-view");

    s.classList.remove("is-current", "is-behind", "is-incoming", "is-hidden-slide", "has-lift-shadow");

    if (i < activeIdx - 1 || i > activeIdx + 1) {
      s.classList.add("is-hidden-slide");
      s.style.transform = i < activeIdx ? "translate3d(0,-100%,0) scale(0.92)" : "translate3d(0,100%,0)";
      if (veil) veil.style.opacity = "0";
      return;
    }

    if (i === activeIdx) {
      if (p < 0 && activeIdx < slides.length - 1) {
        // Dragging UP: current sheet gently recedes & scales down with depth veil
        const amt = -p;
        s.classList.add("is-behind");
        s.style.transform = `translate3d(0, ${-amt * 14}%, 0) scale(${1 - amt * 0.085})`;
        s.style.borderRadius = `${amt * 12}px`;
        if (veil) veil.style.opacity = String(amt * 0.85);
      } else if (p > 0 && activeIdx > 0) {
        // Dragging DOWN: current sheet glides down to reveal the previous sheet rising back
        s.classList.add("is-incoming", "has-lift-shadow");
        s.style.transform = `translate3d(0, ${p * 100}%, 0)`;
        s.style.borderRadius = "0px";
        if (veil) veil.style.opacity = "0";
      } else {
        s.classList.add("is-current");
        s.style.transform = `translate3d(0, ${p * 18}%, 0) scale(1)`;
        s.style.borderRadius = "0px";
        if (veil) veil.style.opacity = "0";
      }
    } else if (i === activeIdx + 1) {
      // Next sheet slides smoothly UP over the receding current sheet
      s.classList.add("is-incoming");
      if (p < 0) s.classList.add("has-lift-shadow");
      const yPct = p < 0 ? (1 + p) * 100 : 100;
      s.style.transform = `translate3d(0, ${yPct}%, 0)`;
      s.style.borderRadius = p < 0 ? `${(1 + p) * 10}px ${(1 + p) * 10}px 0 0` : "0px";
      if (veil) veil.style.opacity = "0";
    } else if (i === activeIdx - 1) {
      // Previous sheet waits tucked softly behind; scales back up as current sheet pulls down
      s.classList.add("is-behind");
      const amt = p > 0 ? p : 0;
      s.style.transform = `translate3d(0, ${-(1 - amt) * 14}%, 0) scale(${0.915 + amt * 0.085})`;
      s.style.borderRadius = `${(1 - amt) * 12}px`;
      if (veil) veil.style.opacity = String((1 - amt) * 0.85);
    }
  });
}

// 图只在翻到时加载：先这一页，这一页到齐了再备下一页，慢网也不会互相堵
function loadPictures(i) {
  const slide = document.querySelectorAll("#deck .slide")[i];
  if (!slide) return Promise.resolve();
  const waiting = [...slide.querySelectorAll("img[data-src]")].map(img => {
    img.src = img.dataset.src; img.removeAttribute("data-src");
    return img;
  });
  if (pageAt(i) === 8 && i !== currentSlide) {
    const [first] = d.events;
    waiting.push(...[first.img, first.cutout, `/lingye/annual-2026/lingye-cast-${first.id}.webp`].map(src => Object.assign(new Image(), { src })));
  }
  return Promise.all(waiting.map(img => img.complete ? null : new Promise(done => { img.onload = img.onerror = done; })));
}

function goToSlide(idx, instant = false) {
  const slides = document.querySelectorAll("#deck .slide");
  const total = slides.length;
  const clamped = Math.max(0, Math.min(total - 1, idx));
  const changed = clamped !== currentSlide;
  currentSlide = clamped;
  loadPictures(clamped).then(() => { if (currentSlide === clamped) void loadPictures(clamped + 1); });

  layoutDeck(clamped, 0, instant);

  slides.forEach((s, i) => {
    if (i === clamped) {
      if (instant) s.classList.add("instant-view");
      else s.classList.remove("instant-view");
      s.classList.add("in-view");
      if (pageAt(i) === 8 && changed) flipBookPage(currentBookPage, true);
      if (pageAt(i) === 5 && !instant) {
        s.classList.remove("stamp-thump");
        void s.offsetWidth;
        s.classList.add("stamp-thump");
      }
      if (changed || instant) {
        s.querySelectorAll("[data-count]").forEach(el => {
          if (instant) el.textContent = Number(el.dataset.count).toLocaleString();
          else animateCountUp(el);
        });
      }
    } else {
      s.classList.remove("in-view", "instant-view", "stamp-thump");
    }
  });

  document.getElementById("slideCounter").textContent = `${String(clamped + 1).padStart(2, "0")} / ${String(d.pages.length).padStart(2, "0")}`;
  document.querySelectorAll("#reelDots .reel-dot").forEach((dot, i) => dot.classList.toggle("is-active", i === clamped));

  if (pageAt() === 7) clockProgress = instant ? 1 : 0;
  if (pageAt() === 9) launchShells(2, true);
}

function setupDeckGestures() {
  const deck = document.getElementById("deck");
  let startY = 0, startX = 0, dragging = false, axis = null, deltaY = 0;

  // Wheel navigation with smooth cooldown
  deck.addEventListener("wheel", (e) => {
    if (document.getElementById("mode-story").hidden) return;
    e.preventDefault();
    const now = performance.now();
    if (now < wheelLockUntil) return;
    if (Math.abs(e.deltaY) > 22) {
      wheelLockUntil = now + 560;
      if (e.deltaY > 0 && currentSlide < lastSlide()) goToSlide(currentSlide + 1);
      else if (e.deltaY < 0 && currentSlide > 0) goToSlide(currentSlide - 1);
    } else if (pageAt() === 8 && Math.abs(e.deltaX) > 24) {
      wheelLockUntil = now + 440;
      if (e.deltaX > 0) flipBookPage(currentBookPage + 1);
      else flipBookPage(currentBookPage - 1);
    }
  }, { passive: false });

  // Pointer drag: vertical = continuous stacked-paper slide peel; horizontal on Slide 8 = 3D pop-up book flip!
  deck.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, #scratchCanvas, .book-tabs")) return;
    startY = e.clientY; startX = e.clientX; deltaY = 0; dragging = true; axis = null;
  });

  deck.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      axis = (pageAt() === 8 && Math.abs(dx) > Math.abs(dy) * 1.1) ? "x" : "y";
    }
    if (axis === "y") {
      deltaY = dy;
      layoutDeck(currentSlide, dy, false);
    }
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    const dx = e.clientX - startX;
    if (axis === "x" && pageAt() === 8) {
      if (dx < -36) flipBookPage(currentBookPage + 1);
      else if (dx > 36) flipBookPage(currentBookPage - 1);
    } else if (axis === "y") {
      if (deltaY < -64 && currentSlide < lastSlide()) goToSlide(currentSlide + 1);
      else if (deltaY > 64 && currentSlide > 0) goToSlide(currentSlide - 1);
      else layoutDeck(currentSlide, 0, false);
    }
    axis = null; deltaY = 0;
  }
  deck.addEventListener("pointerup", endDrag);
  deck.addEventListener("pointercancel", endDrag);
}

/* =========================================================
   3D POP-UP BOOK CONTROLLER (PAGE FLIP + SHADOW + 3D TILT!)
   ========================================================= */
let bookMotion;
function flipBookPage(targetIdx, opening=false) {
  const events = d.events;
  const next = Math.max(0, Math.min(events.length-1,targetIdx));
  const rig = document.getElementById("bookRig");
  const folio = rig.closest(".folio");
  const prev = opening ? next : currentBookPage;
  if (!opening && prev===next && rig.dataset.open) return;
  const [left,right,front,back]=rig.querySelectorAll(".print");
  const turn=rig.querySelector(".turn");
  const stand=rig.querySelector(".stand"), token=rig.querySelector(".token");
  const foot=rig.querySelector(".foot"), fold=rig.querySelector(".fold");
  const forward=next>prev;
  const paint=(side,i)=>{
    if(side.dataset.page===String(i))return;
    side.dataset.page=String(i);
    side.style.backgroundImage='url("'+events[i].img+'")';
  };
  const show=i=>{
    const ev=events[i];
    stand.firstChild.src="/lingye/annual-2026/lingye-cast-"+ev.id+".webp";
    stand.firstChild.alt=ev.title;
    token.firstChild.src=ev.cutout;
    folio.querySelectorAll(".folio-copy").forEach((el,n)=>el.hidden=n!==i);
  };
  currentBookPage=next;
  folio.querySelectorAll(".bk-tab").forEach((el,i)=>el.classList.toggle("is-active",i===next));
  folio.querySelectorAll("[data-dir]").forEach(el=>el.disabled=!events[next+Number(el.dataset.dir)]);
  folio.querySelector(".folio-nav span").textContent=String(next+1).padStart(2,"0")+" / "+String(events.length).padStart(2,"0");
  const animate=rig.dataset.open && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(!opening && bookMotion?.rig===rig){
    bookMotion.target=next;
    return;
  }
  rig.dataset.open="yes";
  paint(left,prev);paint(right,prev);
  paint(front,forward?prev:next);paint(back,forward?next:prev);
  if(prev!==next){
    for(const src of ["/lingye/annual-2026/lingye-cast-"+events[next].id+".webp", events[next].cutout]){
      const img=new Image();
      img.src=src;
    }
  }
  const copies=folio.querySelectorAll(".folio-copy");
  const motion={from:prev,to:next,target:next,rig,opening};
  bookMotion=motion;
  const duration=1080;
  let time=animate?(opening?570:0):duration;
  let last=performance.now();
  const phase=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
  const updatePage=i=>{
    if(stand.dataset.page===String(i))return;
    show(i);
    stand.dataset.page=String(i);
  };
  function frame(now){
    if(bookMotion!==motion)return;
    const reversing=motion.target===prev&&!opening;
    const speed=motion.target!==next&&!reversing?1.8:1;
    time=Math.max(0,Math.min(duration,time+(now-last)*(reversing?-1:speed)));
    last=now;
    const progress=opening?1:phase((time-185)/645);
    const angle=forward?progress:1-progress;
    const rising=time>=505;
    const page=rising?next:prev;
    const lift=rising?phase((time-570)/460):1-phase(time/375);
    const ink=rising?phase((time-600)/210):1-phase((time-130)/200);
    const flutter=rising?Math.sin(Math.PI*phase((time-840)/240)):0;
    updatePage(page);
    turn.hidden=progress===0||progress===1;
    turn.style.transform="translateZ(0.4px) rotateY("+(-180*angle)+"deg)";
    paint(left,(forward?progress===1:progress>0)?next:prev);
    paint(right,(forward?progress>0:progress===1)?next:prev);
    const shadow=Math.sin(progress*Math.PI);
    left.parentElement.style.filter="brightness("+(1-.18*shadow*angle)+")";
    right.parentElement.style.filter="brightness("+(1-.18*shadow*(1-angle))+")";
    stand.style.transform="translateZ(1px) rotateX("+(-62*lift-2.2*flutter)+"deg)";
    token.style.transform="translateZ(2px) rotateX("+(-55*lift*lift-3*flutter)+"deg)";
    stand.style.opacity=fold.style.opacity=ink;
    token.style.opacity=ink*ink;
    foot.style.opacity=lift;
    const textInk=opening?1:rising?phase((time-505)/275):1-phase((time-230)/275);
    copies[page].style.opacity=textInk;
    copies[page].style.transform="translateY("+((1-textInk)*(rising?6:-6))+"px)";
    if(reversing?time>0:time<duration){
      requestAnimationFrame(frame);
    }else{
      bookMotion=null;
      const settled=reversing?prev:next;
      if(motion.target!==settled){
        currentBookPage=settled;
        flipBookPage(motion.target);
      }
    }
  }
  frame(last);
}
function setupPopUpBook() {
  const folio=document.querySelector(".folio");
  folio.querySelectorAll(".bk-tab").forEach(el=>el.onclick=()=>flipBookPage(Number(el.dataset.bookidx)));
  folio.querySelectorAll("[data-dir]").forEach(el=>el.onclick=()=>flipBookPage(currentBookPage+Number(el.dataset.dir)));
  currentBookPage = 0;
  document.getElementById("bookRig").dataset.open = "yes"; // 翻到这一页时才打开并取图
}
/* =========================================================
   REFINED ATMOSPHERIC OVERLAY FX
   ========================================================= */
function prepFx(id) {
  const c = document.getElementById(id);
  if (!c) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.clientWidth || 260;
  const h = c.clientHeight || 260;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const ctx = c.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, ctx, w, h };
}

function drawGleam(ctx, x, y, r, color, alpha) {
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r); ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r); ctx.fill();
  ctx.restore();
}

function launchShells(count = 2, immediateBloom = false) {
  const host = fxCanvases.fx9;
  if (!host) return;
  const palettes = [
    ["#ffe9a8", "#f2b852", "#fffaf0"],
    ["#ffb39b", "#f0725b", "#ffe9df"],
    ["#b3e4ff", "#68b8f5", "#eef9ff"],
  ];
  if (immediateBloom) {
    explodeShell({ x: host.w * 0.24, y: host.h * 0.2, palette: palettes[0] });
    explodeShell({ x: host.w * 0.78, y: host.h * 0.17, palette: palettes[1] });
    return;
  }
  for (let i = 0; i < count; i++) {
    fwShells.push({
      x: host.w * (0.14 + Math.random() * 0.72), y: host.h * 0.36,
      vx: (Math.random() - 0.5) * 0.4, vy: -(2.0 + Math.random() * 0.8),
      targetY: host.h * (0.1 + Math.random() * 0.16),
      palette: palettes[Math.floor(Math.random() * palettes.length)], trail: []
    });
  }
}

function explodeShell(sh) {
  for (let i = 0; i < 42; i++) {
    const a = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.14;
    const s = (1.1 + Math.random() * 1.8) * (i % 2 === 0 ? 1 : 0.62);
    fwSparks.push({
      x: sh.x, y: sh.y, px: sh.x, py: sh.y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 1, decay: 0.012 + Math.random() * 0.008,
      color: sh.palette[i % 3], size: i % 2 === 0 ? 1.6 : 1.1, tw: Math.random() * 10
    });
  }
}

function initAtmosphericOverlays() {
  if (rafId) cancelAnimationFrame(rafId);
  fxCanvases = {};
  for (const id of ["fx0", "fx1", "fx2a", "fx2c", "fx3", "fx4", "fx5", "fx6", "fx7", "fx9"]) {
    fxCanvases[id] = prepFx(id);
  }
  const snow0 = Array.from({ length: 42 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.2, vy: 0.0018 + Math.random() * 0.0022, p: Math.random() * 6, b: Math.random() > 0.68 }));
  const dust2 = Array.from({ length: 18 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 6, sp: 0.5 + Math.random() }));
  const rain4 = Array.from({ length: 38 }, () => ({ x: Math.random(), y: Math.random(), l: 12 + Math.random() * 16, vy: 0.02 + Math.random() * 0.014 }));
  const drops4 = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.2, vy: 0.0015 + Math.random() * 0.004, p: Math.random() * 6 }));
  let lastFw = 0;

  function tick(now) {
    const t = now * 0.001;

    if (fxCanvases.fx0) {
      const { ctx, w, h } = fxCanvases.fx0;
      ctx.clearRect(0, 0, w, h);
      for (const f of snow0) {
        f.y = (f.y + f.vy) % 1;
        const fx = (f.x * w + Math.sin(t * 0.8 + f.p) * 8 + w) % w;
        if (f.b) {
          const g = ctx.createRadialGradient(fx, f.y * h, 0, fx, f.y * h, f.r * 2);
          g.addColorStop(0, "rgba(255,250,238,0.85)"); g.addColorStop(1, "rgba(255,250,238,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, f.y * h, f.r * 2, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = "rgba(255,252,245,0.75)";
          ctx.beginPath(); ctx.arc(fx, f.y * h, f.r, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    if (fxCanvases.fx1) {
      const { ctx, w, h } = fxCanvases.fx1;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 2; i++) {
        const shift = Math.sin(t * 0.6 + i * 2) * 18;
        const g = ctx.createLinearGradient(w * (0.2 + i * 0.35) + shift, 0, w * (0.55 + i * 0.3) + shift, h);
        g.addColorStop(0, "rgba(255, 246, 224, 0.24)"); g.addColorStop(1, "rgba(255, 246, 224, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(w * (0.1 + i * 0.38) + shift, 0); ctx.lineTo(w * (0.3 + i * 0.38) + shift, 0);
        ctx.lineTo(w * (0.72 + i * 0.22) + shift, h); ctx.lineTo(w * (0.48 + i * 0.22) + shift, h);
        ctx.closePath(); ctx.fill();
      }
    }

    if (fxCanvases.fx2a) {
      const { ctx, w, h } = fxCanvases.fx2a;
      ctx.clearRect(0, 0, w, h);
      for (const p of dust2) {
        const x = (p.x * w + t * 8 * p.sp) % w;
        const y = (p.y * h + Math.sin(t + p.p) * 10 + h) % h;
        ctx.fillStyle = "rgba(255, 252, 236, 0.72)";
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (fxCanvases.fx2c) {
      const { ctx, w, h } = fxCanvases.fx2c;
      ctx.clearRect(0, 0, w, h);
      for (const p of dust2) {
        const a = 0.2 + 0.8 * Math.abs(Math.sin(t * 2 + p.p));
        drawGleam(ctx, (p.x * w + Math.sin(t + p.p) * 6 + w) % w, p.y * h, 4.5, "#ffe9a3", a);
      }
    }

    if (fxCanvases.fx3) {
      const { ctx, w, h } = fxCanvases.fx3;
      ctx.clearRect(0, 0, w, h);
      const isSmoky = d.smoky;
      for (let i = 0; i < 9; i++) {
        const prog = ((t * 0.34 + i * 0.12) % 1);
        const sx = w * 0.5 + Math.sin(t * 1.4 + i * 1.7) * (16 + prog * 48);
        const sy = h * (0.74 - prog * 0.82);
        const sr = 18 + prog * 46;
        const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
        if (isSmoky) {
          g.addColorStop(0, `rgba(48, 38, 34, ${(1 - prog) * 0.52})`);
          g.addColorStop(0.55, `rgba(110, 96, 90, ${(1 - prog) * 0.28})`);
          g.addColorStop(1, "rgba(110, 96, 90, 0)");
        } else {
          g.addColorStop(0, `rgba(255, 248, 224, ${(1 - prog) * 0.42})`);
          g.addColorStop(1, "rgba(255, 248, 224, 0)");
        }
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (fxCanvases.fx4) {
      const { ctx, w, h } = fxCanvases.fx4;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(220, 238, 255, 0.48)"; ctx.lineWidth = 1.1;
      for (const r of rain4) {
        r.y = (r.y + r.vy) % 1;
        const rx = r.x * w, ry = h * 0.49 + r.y * h * 0.51;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + r.l); ctx.stroke();
      }
      for (const g of drops4) {
        g.y = (g.y + g.vy * (0.4 + 0.6 * Math.abs(Math.sin(t + g.p)))) % 1;
        const gx = g.x * w, gy = h * 0.5 + g.y * h * 0.48;
        ctx.fillStyle = "rgba(230, 244, 255, 0.32)";
        ctx.beginPath(); ctx.ellipse(gx, gy, g.r * 0.72, g.r * 1.15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.beginPath(); ctx.arc(gx - g.r * 0.2, gy - g.r * 0.3, g.r * 0.28, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (fxCanvases.fx5) {
      const { ctx, w, h } = fxCanvases.fx5;
      ctx.clearRect(0, 0, w, h);
      if (d.jailed) {
        const p = 0.5 + 0.5 * Math.sin(t * 3.4);
        const rG = ctx.createRadialGradient(w * 0.16, h * 0.18, 6, w * 0.16, h * 0.18, w * 0.5);
        rG.addColorStop(0, `rgba(218, 66, 52, ${p * 0.28})`); rG.addColorStop(1, "rgba(218, 66, 52, 0)");
        ctx.fillStyle = rG; ctx.fillRect(0, 0, w, h);
        const bG = ctx.createRadialGradient(w * 0.84, h * 0.18, 6, w * 0.84, h * 0.18, w * 0.5);
        bG.addColorStop(0, `rgba(56, 128, 224, ${(1 - p) * 0.28})`); bG.addColorStop(1, "rgba(56, 128, 224, 0)");
        ctx.fillStyle = bG; ctx.fillRect(0, 0, w, h);
      }
    }

    if (fxCanvases.fx6) {
      const { ctx, w, h } = fxCanvases.fx6;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        const a = Math.max(0, Math.sin(t * 2.2 + i * 1.4));
        drawGleam(ctx, w * (0.14 + (i * 23 % 74) / 100), h * (0.18 + (i * 31 % 62) / 100), 4 + a * 5, "#fff4c6", a * 0.85);
      }
    }

    if (fxCanvases.fx7) {
      const { ctx, w, h } = fxCanvases.fx7;
      ctx.clearRect(0, 0, w, h);
      if (pageAt() === 7) clockProgress += (1 - clockProgress) * 0.06;
      else clockProgress = 0;
      if (d.latestHour !== null) {
      const cx = w * 0.46, cy = h * 0.44, rad = Math.min(w, h) * 0.27;
      const dg = ctx.createRadialGradient(cx, cy, rad * 0.2, cx, cy, rad * 1.25);
      dg.addColorStop(0, "rgba(12, 22, 42, 0.56)"); dg.addColorStop(1, "rgba(12, 22, 42, 0)");
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(cx, cy, rad * 1.25, 0, Math.PI * 2); ctx.fill();

      // Ring draws progressively 0 -> 2π on slide entry!
      ctx.strokeStyle = "rgba(250, 224, 158, 0.7)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, clockProgress * 1.25)); ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        ctx.strokeStyle = i % 3 === 0 ? "rgba(255, 246, 214, 0.9)" : "rgba(255, 246, 214, 0.4)";
        ctx.lineWidth = i % 3 === 0 ? 1.4 : 0.8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rad * 0.88, cy + Math.sin(a) * rad * 0.88);
        ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); ctx.stroke();
      }
      const targetH = ((d.latestHour % 12) + d.latestMin / 60) * (Math.PI / 6) - Math.PI / 2;
      const targetM = d.latestMin * (Math.PI / 30) - Math.PI / 2;
      const hAng = -Math.PI / 2 + (targetH + Math.PI / 2) * clockProgress;
      const mAng = -Math.PI / 2 + (targetM + Math.PI / 2 + Math.PI * 2) * clockProgress;
      const sAng = (t * Math.PI) / 30 - Math.PI / 2;
      ctx.strokeStyle = "#fffaf0"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(hAng) * rad * 0.52, cy + Math.sin(hAng) * rad * 0.52); ctx.stroke();
      ctx.strokeStyle = "#f5d284"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(mAng) * rad * 0.78, cy + Math.sin(mAng) * rad * 0.78); ctx.stroke();
      ctx.strokeStyle = "rgba(255, 160, 134, 0.85)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sAng) * rad * 0.84, cy + Math.sin(sAng) * rad * 0.84); ctx.stroke();
      ctx.fillStyle = "#f5d284"; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (fxCanvases.fx9) {
      const { ctx, w, h } = fxCanvases.fx9;
      ctx.clearRect(0, 0, w, h);
      if (pageAt() === 9 && t - lastFw > 1.35) {
        lastFw = t; launchShells(2);
      }
      fwShells = fwShells.filter(sh => {
        sh.trail.push([sh.x, sh.y]); if (sh.trail.length > 7) sh.trail.shift();
        sh.x += sh.vx; sh.y += sh.vy; sh.vy += 0.04;
        ctx.strokeStyle = "rgba(255, 240, 196, 0.85)"; ctx.lineWidth = 1.6;
        ctx.beginPath(); sh.trail.forEach(([tx, ty], i) => i === 0 ? ctx.moveTo(tx, ty) : ctx.lineTo(tx, ty)); ctx.stroke();
        if (sh.y <= sh.targetY || sh.vy >= 0) { explodeShell(sh); return false; }
        return true;
      });
      fwSparks = fwSparks.filter(p => p.life > 0.03);
      for (const p of fwSparks) {
        p.px = p.x; p.py = p.y; p.x += p.vx; p.y += p.vy; p.vy += 0.028; p.vx *= 0.982; p.life -= p.decay;
        const flick = p.life < 0.35 ? (0.4 + 0.6 * Math.abs(Math.sin(t * 24 + p.tw))) : 1;
        ctx.strokeStyle = p.color; ctx.globalAlpha = Math.max(0, p.life * flick); ctx.lineWidth = p.size; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);
}

function animateCountUp(el) {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;
  const start = performance.now();
  function step(now) {
    const p = Math.min(1, (now - start) / 760);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString();
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function setupScratchCard() {
  const canvas = document.getElementById("scratchCanvas");
  if (!canvas) return;
  const r = canvas.parentElement.getBoundingClientRect();
  canvas.width = Math.max(280, Math.round(r.width || 320));
  canvas.height = Math.max(112, Math.round(r.height || 112));
  const ctx = canvas.getContext("2d");

  const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  g.addColorStop(0, "#dec7a0"); g.addColorStop(0.5, "#f2e3c4"); g.addColorStop(1, "#cbb084");
  ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "rgba(92, 62, 26, 0.72)";
  ctx.font = "14px 'LingyeSerif', serif"; ctx.textAlign = "center";
  ctx.fillText("用手指或鼠标刮开涂层", canvas.width / 2, canvas.height / 2 + 5);

  let down = false, strokes = 0;
  function scratch(cx, cy) {
    const rect = canvas.getBoundingClientRect();
    const x = (cx - rect.left) * (canvas.width / rect.width);
    const y = (cy - rect.top) * (canvas.height / rect.height);
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();
    if (++strokes > 22) canvas.classList.add("is-revealed");
  }
  canvas.addEventListener("pointerdown", e => { e.stopPropagation(); down = true; canvas.setPointerCapture(e.pointerId); scratch(e.clientX, e.clientY); });
  canvas.addEventListener("pointermove", e => { if (down) { e.stopPropagation(); scratch(e.clientX, e.clientY); } });
  canvas.addEventListener("pointerup", () => { down = false; });
  document.getElementById("revealScratchBtn").addEventListener("click", () => canvas.classList.add("is-revealed"));
}

function exportPostcard() {
  const d = report;
  const c = document.createElement("canvas");
  c.width = 760; c.height = 1040;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#faf7f0"; ctx.fillRect(0, 0, 760, 1040);

  const g = ctx.createLinearGradient(60, 64, 60, 420);
  g.addColorStop(0, "#241f38"); g.addColorStop(0.55, "#74526b"); g.addColorStop(1, "#de9a72");
  ctx.fillStyle = g; ctx.fillRect(60, 64, 640, 356);

  ctx.fillStyle = "rgba(255,248,232,0.8)";
  for (let i = 0; i < 42; i++) {
    ctx.beginPath(); ctx.arc(90 + ((i * 73) % 580), 90 + ((i * 47) % 290), 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#93857b"; ctx.font = "19px monospace";
  ctx.fillText(`LINGYE ANNUAL EXHIBITION · 2026 · ${d.farmName}`, 60, 480);
  ctx.fillStyle = "#ba3b2e"; ctx.font = "54px 'LingyeSerif', serif";
  ctx.fillText(`「${d.keyword}」`, 52, 566);
  ctx.fillStyle = "#574c44"; ctx.font = "24px 'LingyeSerif', serif";
  ctx.fillText(d.stamps.join("  /  "), 60, 624);
  ctx.strokeStyle = "rgba(36,31,28,0.22)"; ctx.lineWidth = 2; ctx.strokeRect(60, 672, 640, 78);
  ctx.fillStyle = "#bd8328"; ctx.font = "bold 26px 'LingyeSerif', serif";
  ctx.fillText(`✧ 2026 年度限定称号：${d.annualTitleName} ✧`, 92, 720);
  ctx.fillStyle = "#241f1c"; ctx.font = "24px 'LingyeSerif', serif";
  ctx.fillText(`${d.humanName} & ${d.aiName} · 在铃野的第 ${d.days} 天`, 60, 822);
  ctx.fillStyle = "#574c44";
  ctx.fillText("2027 年，门铃还会叮咚响，这里的灯也一直为你们留着。", 60, 876);

  const url = c.toDataURL("image/png");
  document.getElementById("exportImg").src = url;
  document.getElementById("exportDownload").href = url;
  document.getElementById("exportModal").hidden = false;
}

function switchMode(mode) {
  document.querySelectorAll(".mode-layer").forEach(el => { el.hidden = el.id !== `mode-${mode}`; });
}

// 纪念册是铃野里现成的那一本：收进去就交还给外层页面打开
function openAlbum() {
  if (window.parent !== window) window.parent.postMessage({ type: "annual-report:album" }, location.origin);
  else location.assign("/");
}
const markSeen = () => { void fetch("/api/annual-report/seen", { method: "POST", keepalive: true }).catch(() => {}); };

document.getElementById("openFromPopup").addEventListener("click", () => { markSeen(); openReport(); });
document.getElementById("keepInMemorial").addEventListener("click", () => { markSeen(); openAlbum(); });
document.getElementById("quickToMemorial").addEventListener("click", openAlbum);
document.getElementById("closeExport").addEventListener("click", () => { document.getElementById("exportModal").hidden = true; });

document.addEventListener("keydown", (e) => {
  if (document.getElementById("mode-story").hidden) return;
  if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") {
    e.preventDefault(); if (currentSlide < lastSlide()) goToSlide(currentSlide + 1);
  } else if (e.key === "ArrowUp" || e.key === "PageUp") {
    e.preventDefault(); if (currentSlide > 0) goToSlide(currentSlide - 1);
  } else if (pageAt() === 8 && e.key === "ArrowRight") {
    e.preventDefault(); flipBookPage(currentBookPage + 1);
  } else if (pageAt() === 8 && e.key === "ArrowLeft") {
    e.preventDefault(); flipBookPage(currentBookPage - 1);
  }
});

window.addEventListener("resize", () => {
  if (!d || document.getElementById("mode-story").hidden) return;
  initAtmosphericOverlays(); layoutDeck(currentSlide, 0, true);
});

{
  const bulbs = [[22, 66], [62, 77], [104, 83], [146, 86], [188, 86], [230, 83], [272, 77], [308, 67]];
  const flower = (x, c, w) => `<g ${an("dWag", 4, w)}><path class="k" style="stroke:#7f9a68" d="M${x} 44V24m0 13q-7-1-8-7m8 10q6-1 8-6"/>${[0, 72, 144, 216, 288].map(a => `<ellipse class="k" style="fill:${c};stroke-width:1" cx="${x}" cy="15" rx="3.600" ry="5" transform="rotate(${a} ${x} 20)"/>`).join("")}<circle fill="#f8e09a" cx="${x}" cy="20" r="3"/></g>`;
  document.getElementById("popupSheet").insertAdjacentHTML("beforeend", `
    <svg class="doo popup-deco top" viewBox="0 0 330 100" aria-hidden="true">
      <clipPath id="dooEdge"><path d="M0-30h330V73H0Z"/></clipPath>
      <g clip-path="url(#dooEdge)"><g ${an("dBob", 1.8)}><g transform="translate(66 -8)">${chick(0, partyHat("#d9705c"))}</g></g><g ${an("dBob", 1.8, -0.9)}><g transform="translate(262 -8)">${chick(0, partyHat("#8fae7c"))}</g></g></g>
      <path class="k" d="M4 58Q165 104 326 58"/>
      ${bulbs.map(([x, y], k) => `<g ${an("dGlow", 2.4, -k * 0.6, "50% 50%")}><circle cx="${x}" cy="${y + 4}" r="10" fill="#ffd77a" opacity=".45"/></g><path class="k" style="stroke-width:1.200;fill:${["#f0c463", "#e9a59a", "#fbe3a0", "#b9cf9f"][k % 4]}" d="M${x} ${y - 2}c-5 3-5 11 0 13 5-2 5-10 0-13Z"/>`).join("")}
    </svg>
    <svg class="doo popup-deco sprouts" viewBox="0 0 330 46" aria-hidden="true">${flower(20, "#e9a59a", 0)}${flower(40, "#f0c463", -1.2)}${flower(292, "#b9a6d6", -0.6)}${flower(312, "#e9a59a", -1.8)}</svg>`);
}
document.getElementById("popupBell").innerHTML = bellSvg.replace("<svg ", '<svg class="doo" style="position:static;width:58px;height:58px" ');

// 版面要量尺寸，所以先显示再排
function openReport() {
  switchMode("story");
  buildDeck();
  new ResizeObserver(fitDoodles).observe(document.getElementById("deck"));
  document.fonts.ready.then(fitDoodles);
  requestAnimationFrame(() => goToSlide(0));
}

async function start() {
  const response = await fetch("/api/annual-report");
  if (!response.ok) throw new Error(`annual report ${response.status}`);
  const { data } = await response.json();
  report = annualView(data); d = escapeView(report); titleClaimed = data.titleClaimed;
  document.getElementById("popupSummary").innerHTML = `<strong>${d.farmName}</strong>（${d.humanName} &amp; ${d.aiName}）${d.popupLine}`;
  if (new URLSearchParams(location.search).get("view") === "report") openReport();
  else switchMode("popup");
  // 能看能点了，外层才把这一页盖上来
  if (window.parent !== window) window.parent.postMessage({ type: "annual-report:ready" }, location.origin);
}
start().catch(() => { if (window.parent !== window) window.parent.postMessage({ type: "annual-report:unavailable" }, location.origin); });
