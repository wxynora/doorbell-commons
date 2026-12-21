import { createHash } from "node:crypto";
import { currentChampionState, championLease, CHAMPION_FURNITURE_ID } from "./champion-lease.js";
import { isChristmasDecoration, FARM_DECORATION_CATALOG, WITCH_PUMPKIN_DECORATION_ID, decorationById, farmDecorationPrice, farmDecorationSaleDescription, isDecorationSaleOpen } from "./catalog.js";
import { decorationGrid } from "./layout.js";
import { bumpDaily } from "../../daily.js";
import { houseState, housePurchaseError, HOUSE_STYLES, houseStyleItem } from "./house.js";
import { relocateWaterwheels } from "./waterwheel-relocation.js";
import { DEFAULT_HOUSE_POSITION } from "./house-geometry.js";
import { normalizeFieldLayout } from "./field-layout.js";

export function decorationState(farm, now=Date.now()) {
  if (farm.farmDecorations === undefined) return { version: 2, owned: {}, layout: { house: {...DEFAULT_HOUSE_POSITION}, roof: "mint", canopy: "plain", stall: { x: -3.76, z: 2.32, rotation: 0 }, decorations: [] } };
  const state = farm.farmDecorations;
  if (!state || ![1, 2].includes(state.version) || !state.owned || typeof state.owned !== "object" || Array.isArray(state.owned) || !state.layout || !Array.isArray(state.layout.decorations)) throw new Error("Invalid farm decoration state");
  for (const [id, count] of Object.entries(state.owned)) {
    const item = decorationById.get(id);
    if (!item || !Number.isSafeInteger(count) || count < 0 || (item.purchase_mode === "unlock" && count > 1)) throw new Error("Invalid farm decoration holdings");
  }
  const result = structuredClone(state);
  result.layout.canopy ??= "plain";
  result.layout.house ??= {...DEFAULT_HOUSE_POSITION};
  if(result.layout.field)result.layout.field=normalizeFieldLayout(result.layout.field,farm.plots??[]);
  const style=result.layout.house.style??'classic';
  if(!HOUSE_STYLES.includes(style)||(style!=='classic'&&!(result.owned[houseStyleItem(style)]>0)))throw new Error('Invalid farm house style');
  // Project the old yard once; only existing save/buy paths persist the upgrade.
  if (result.version === 1) {
    relocateWaterwheels(result.layout, farm.plots ?? []);
    result.version = 2;
  }
  return currentChampionState(farm,result,now);
}
function decorationCatalogFor(owned, now, saleStartAt) {
  return FARM_DECORATION_CATALOG
    .filter(item => (!isChristmasDecoration(item.item_id) && item.item_id !== WITCH_PUMPKIN_DECORATION_ID) || isDecorationSaleOpen(item, now, saleStartAt) || owned[item.item_id] > 0)
    .map(item => {
      const saleDescription = farmDecorationSaleDescription(item, now, saleStartAt);
      return {
        ...item,
        price_farm_coins: farmDecorationPrice(item, now, saleStartAt),
        ...(saleDescription ? { sale_description: saleDescription } : {}),
      };
    });
}
export function decorationRevision(farm, now = Date.now(), saleStartAt, state = decorationState(farm, now), catalog = decorationCatalogFor(state.owned, now, saleStartAt)) {
  return `farm-decoration-v1:${createHash("sha256").update(JSON.stringify({ coins: farm.coins, state, plots: (farm.plots ?? []).map(plot => plot.id), catalog, saved_layouts:farm.farmDecorationLayouts })).digest("hex")}`;
}
export function decorationResource(farm, now = Date.now(), saleStartAt, state = decorationState(farm, now)) {
  const placedCounts = new Map();
  for (const { item_id } of state.layout.decorations) {
    placedCounts.set(item_id, (placedCounts.get(item_id) ?? 0) + 1);
  }
  const lease = championLease(farm);
  if (!Number.isSafeInteger(farm.coins) || farm.coins < 0) throw new Error("Invalid farm coin balance");
  return {
    catalog: decorationCatalogFor(state.owned, now, saleStartAt),
    house: houseState(state.owned, state.layout.house),
    inventory: FARM_DECORATION_CATALOG.filter(item => item.layer !== "house").map(item => {
      const owned_quantity = state.owned[item.item_id] ?? 0;
      const placed_quantity = placedCounts.get(item.item_id) ?? 0;
      return { item_id: item.item_id, owned_quantity, placed_quantity, available_quantity: item.purchase_mode === "unlock" ? null : owned_quantity - placed_quantity, unlocked: owned_quantity > 0, ...(item.item_id===CHAMPION_FURNITURE_ID && lease ? {expires_at:new Date(lease.expires_at).toISOString()} : {}) };
    }),
    layout: state.layout, coins: farm.coins, grid: decorationGrid(farm, state.layout.house, state.layout.field),
  };
}

// Runs only inside the existing authorized farm.buy / buy-item execution.
// Human layout routes never call this coin writer.
export function buyFarmDecoration(farm, itemId, quantity, now = Date.now(), saleStartAt) {
  if (!itemId.startsWith("farm_decor:")) return { handled: false };
  const reject = error => ({ handled: true, ok: false, error });
  const item = decorationById.get(itemId);
  if (!item) return reject("农场装饰不存在。");
  if (!isDecorationSaleOpen(item, now, saleStartAt)) return reject("农场装饰不存在。");
  if (!Number.isSafeInteger(quantity) || quantity < 1 || (item.purchase_mode === "unlock" && quantity !== 1)) return reject("装饰购买数量无效；永久解锁物品每款购买一次。");
  let state;
  try { state = decorationState(farm); } catch { return reject("农场装饰持有状态无效。"); }
  const owned = state.owned[itemId] ?? 0;
  if (item.purchase_mode === "unlock" && owned) return reject("这款装饰已经永久解锁。");
  const houseError = housePurchaseError(state, itemId, farm.plots ?? []);
  if (houseError) return reject(houseError);
  const cost = farmDecorationPrice(item, now, saleStartAt) * quantity, left = owned + quantity;
  if (!Number.isSafeInteger(cost) || !Number.isSafeInteger(left)) return reject("装饰购买数量无效。");
  if (!Number.isSafeInteger(farm.coins) || farm.coins < cost) return reject(`金币不足，需要 ${cost} 金。`);
  state.owned[itemId] = left;
  // No mutation has happened before every rejection boundary above.
  farm.farmDecorations = state;
  farm.coins -= cost;
  bumpDaily(farm, now, "coinSpend", cost);
  return { handled: true, ok: true, qty: quantity, name: item.name, cost, left };
}
