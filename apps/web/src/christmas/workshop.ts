import type { Card } from "./merge-model.ts";

export const bases = ["松枝圈", "毛毡星", "木底座"] as const;
export const trims = ["铜铃", "灯珠", "刺绣贴"] as const;
export const wraps = ["红带", "棉纸", "礼盒"] as const;
const basics = [...trims, "松果", "冬青果", "雪花"] as const;
export const nightlyArrivals = [
  [],
  ["姜饼人", "糖果杖"],
  ["金星", "蓝彩球"],
  ["圣诞袜", "雪人"],
  ["驯鹿", "小树"],
] as const;
export const decorations = [...basics, ...nightlyArrivals.flat()] as const;
export type Decoration = typeof decorations[number];

export function decorationsFor(evening: number): readonly Decoration[] {
  const day = evening % nightlyArrivals.length;
  return [...basics, ...nightlyArrivals.slice(1, day + 1).flat()];
}

export type Sides = [Decoration | null, Decoration | null];
export interface Recipe {
  sides?: Sides;
  base: typeof bases[number];
  trim: typeof trims[number];
  wrap: typeof wraps[number];
}

export function craftName({ base, trim }: Recipe) {
  const prefix = { 铜铃: "叮当", 灯珠: "星光", 刺绣贴: "绣花" }[trim];
  return prefix + (base === "木底座" ? "木摆件" : base);
}

export function matches(item: Recipe): Card[] {
  const cards: Card[] = [];
  if (item.trim === "铜铃" || item.sides?.includes("铜铃")) cards.push("bell");
  if (item.base === "松枝圈" || item.sides?.includes("松果")) cards.push("pinecone");
  if (item.base === "毛毡星" && (item.trim === "灯珠" || item.sides?.includes("灯珠"))) cards.push("star");
  if (item.wrap === "礼盒") cards.push("gift");
  if (item.wrap === "红带") cards.push("ribbon");
  return cards;
}

export function isRecipe(value: unknown): value is Recipe {
  if (!value || typeof value !== "object") return false;
  const r = value as Recipe;
  if (r.sides !== undefined && (!Array.isArray(r.sides) || r.sides.length !== 2 ||
      !r.sides.every(d => d === null || decorations.includes(d)))) return false;
  return bases.includes(r.base) && trims.includes(r.trim) && wraps.includes(r.wrap);
}
