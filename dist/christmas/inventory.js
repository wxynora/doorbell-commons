import {writeFarmStatePaths} from "../farm-state-writer.js";
import {decorationState} from "../domain/farm-decoration/state.js";
import {decorationById} from "../domain/farm-decoration/catalog.js";
import {isChristmasSeed} from "./seeds.js";

// Join the existing Christmas transaction. Publish only after its COMMIT.
export function stageMomentRewards(db,farm){
  const titles=[...new Set([...(farm.titles??[]),"christmas_2026_lamplighter"])];
  const items=Array(5).fill("bell_tomato").concat(Array(5).fill("star_berry"));
  return stageChristmasRewards(db,farm,items,titles);
}

export function stageChristmasRewards(db, farm, items, titles) {
  const seeds = new Map();
  let furniture;
  for (const item of items) {
    if (isChristmasSeed(item) || item === "snowball_vegetable" || item === "winter_wheat") {
      seeds.set(item, (seeds.get(item) ?? farm.seeds[item] ?? 0) + 1);
      continue;
    }
    const id = "farm_decor:christmas_" + item;
    if (decorationById.get(id)?.price_farm_coins !== 0) throw new Error("unknown_christmas_reward");
    furniture ??= farm.farmDecorations
      ? {...farm.farmDecorations, owned: {...farm.farmDecorations.owned}}
      : decorationState(farm);
    furniture.owned[id] = (furniture.owned[id] ?? 0) + 1;
  }
  const updates = Array.from(seeds, ([item,value]) => ({path:["seeds",item],value}));
  if (furniture) {
    if (!farm.farmDecorations) updates.push({path:["farmDecorations"],value:furniture});
    else for (const [id,value] of Object.entries(furniture.owned)) {
      if (farm.farmDecorations.owned[id] !== value)
        updates.push({path:["farmDecorations","owned",id],value});
    }
  }
  if(titles)updates.push({path:["titles"],value:titles});
  writeFarmStatePaths(db, farm.id, updates);
  return {publish() {
    for (const [item,value] of seeds) farm.seeds[item] = value;
    if(titles)farm.titles=titles;
    if (furniture) farm.farmDecorations = furniture;
  }};
}
