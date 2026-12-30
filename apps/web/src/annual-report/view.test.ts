import assert from "node:assert/strict";
import { test } from "node:test";
import { annualEvents, annualPages, annualView, escapeView, smokeChars, type AnnualReportPayload } from "./view";

const none = { endings: [], lantern: false, mooncakeBoxes: 0, candies: 0, snowGames: 0, christmasSales: 0, christmasGifts: 0 };
const bare: AnnualReportPayload = { data: { farmName: "新芽", humanName: "甲", aiName: "乙", joined: { month: 12, day: 20 }, days: 12, titles: 0, neverStole: false,
  detention: { times: 0, hours: 0, paid: 0 } }, events: none, keyword: "田园老实收藏家", stamps: [], popupSeen: false, titleClaimed: false };

test("没有记录的页不出现，封面不提没发生过的事", () => {
  assert.deepEqual(annualPages(bare), [0, 1, 5, 9]);
  assert.equal(annualView(bare).coverLine, "一起过的日子，全都替你们记着。");
  assert.doesNotMatch(JSON.stringify(annualView(bare)), /偷过的菜|局子/u);
});
test("立体书只放真实参与过的活动", () => {
  assert.deepEqual(annualEvents({ ...none, candies: 3, christmasGifts: 2 }).map(event => [event.id, event.statValue]), [["halloween", "3 颗古怪糖果"], ["christmas", "拆开 2 份礼物"]]);
});
test("厨房冒烟的格子写真实次数", () => {
  assert.deepEqual([5, 10, 12, 30, 47].map(times => smokeChars(times).join("")), ["五次", "十次", "十二", "三十", "连连"]);
});
test("玩家起的名字进页面前转义", () => {
  assert.equal(escapeView({ list: ['<img src=x onerror="1">'] }).list[0], "&lt;img src=x onerror=&quot;1&quot;&gt;");
});
