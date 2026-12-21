import {cloneFarmForMutation} from "../farm-mutation-scope.js";
import {decorationState} from "../domain/farm-decoration/state.js";
import {decorationById} from "../domain/farm-decoration/catalog.js";
import {isChristmasSeed} from "./seeds.js";

// One staged replacement per household, even on the final double-seed day.
export function rewardFarm(farm, items) {
  const working=cloneFarmForMutation(farm);
  for(const item of items) {
    if(isChristmasSeed(item) || item==="snowball_vegetable" || item==="winter_wheat") {
      working.seeds[item]=(working.seeds[item]??0)+1;
      continue;
    }
    const id="farm_decor:christmas_"+item;
    if(decorationById.get(id)?.price_farm_coins!==0) throw new Error("unknown_christmas_reward");
    const state=decorationState(working);
    state.owned[id]=(state.owned[id]??0)+1;
    working.farmDecorations=state;
  }
  return working;
}
