import { decorationById, FARM_BOUNDARY_FENCE_ITEM_IDS, ROOF_COLORS } from "./catalog.js";
import { houseState, overlapsHouseExtension, isGroundDecoration, HOUSE_STYLES, houseStyleItem } from "./house.js";
import { snapCells, rectangle, touchedCells } from "./placement-geometry.js";
import { createPlacementTerrain, LAND } from "./placement-terrain.js";
import { DEFAULT_HOUSE_POSITION, canPlaceHouse } from "./house-geometry.js";
import { validFieldLayout, canPlaceField } from "./field-layout.js";
import { canPlaceNativeTrees } from "./native-trees.js";

export const CELL_SIZE = .94;
export const Z_ORIGIN = -1.44;
// Candidate cells expose partial edges; actual placement uses terrain geometry.
export function decorationGrid(farm,housePosition=DEFAULT_HOUSE_POSITION,field) {
  const terrain=createPlacementTerrain(farm.plots??[],housePosition,field);
  const land_cells=[],river_cells=[];
  const maxX=LAND.x*1.045+LAND.riverWidth,maxZ=LAND.z*1.045+LAND.riverWidth;
  for(let col=Math.floor(-maxX/CELL_SIZE);col<=Math.floor(maxX/CELL_SIZE);col++)
  for(let row=Math.floor((-maxZ-Z_ORIGIN)/CELL_SIZE);row<=Math.floor((maxZ-Z_ORIGIN)/CELL_SIZE);row++){
    if(terrain.cellVisible(col,row))land_cells.push([col,row]);
    if(terrain.cellVisible(col,row,true))river_cells.push([col,row]);
  }
  return {cell_size:CELL_SIZE,z_origin:Z_ORIGIN,land_cells,river_cells};
}

export function footprint(pose, cells) {
  if (!pose || ![pose.x, pose.z, pose.rotation].every(Number.isFinite)) return null;
  const turns = pose.rotation / (Math.PI / 4);
  if (Math.abs(turns - Math.round(turns)) > 1e-7) return null;
  // These two trees were sold on an even-cell lattice; keep old centers valid.
  const legacy = ["farm_decor:birch_tree", "farm_decor:osmanthus_tree"].includes(pose.item_id);
  const aligned = size => {
    const [w, d] = snapCells(size, pose.rotation);
    const c = pose.x / CELL_SIZE - w / 2, r = (pose.z - Z_ORIGIN) / CELL_SIZE - d / 2;
    return Math.abs(c - Math.round(c)) <= 1e-7 && Math.abs(r - Math.round(r)) <= 1e-7;
  };
  if (!aligned(cells) && !(legacy && aligned([2, 2]))) return null;
  const used = touchedCells(rectangle(pose, cells));
  return used.length ? used : null;
}
const exactKeys = (object, keys) => object && typeof object === "object" && !Array.isArray(object) && Object.keys(object).length === keys.length && keys.every(k => Object.hasOwn(object, k));

export function validateDecorationLayout(farm, layout, owned) {
  const keys = ["roof", "canopy", "stall", "decorations"];
  if(layout&&Object.hasOwn(layout,"stall_hidden")){if(typeof layout.stall_hidden!=="boolean")return "invalid_layout";keys.push("stall_hidden");}
  if(layout&&Object.hasOwn(layout,"hidden_trees")){
    if(!Array.isArray(layout.hidden_trees)||layout.hidden_trees.length!==2||!layout.hidden_trees.every(v=>typeof v==="boolean"))return "invalid_layout";
    keys.push("hidden_trees");
  }
  if (layout && Object.hasOwn(layout, "house")) keys.push("house");
  if (layout && Object.hasOwn(layout, "boundary_item_id")) keys.push("boundary_item_id");
  if (layout && Object.hasOwn(layout, "field")) keys.push("field");
  if (layout && Object.hasOwn(layout, "trees")) keys.push("trees");
  if (layout && Object.hasOwn(layout, "watering_can")) keys.push("watering_can");
  if (!exactKeys(layout, keys) || !ROOF_COLORS.includes(layout.roof) || !["plain", "floral"].includes(layout.canopy) || !Array.isArray(layout.decorations) || !exactKeys(layout.stall, ["x", "z", "rotation"])) return "invalid_layout";
  if (keys.includes("house") && !exactKeys(layout.house, ["x", "z",...(Object.hasOwn(layout.house??{},"style")?["style"]:[])])) return "invalid_layout";
  if (keys.includes("field") && !validFieldLayout(layout.field,farm.plots??[])) return "invalid_layout";
  if (keys.includes("boundary_item_id")) {
    const boundaryItemId = layout.boundary_item_id;
    if (boundaryItemId !== null && typeof boundaryItemId !== "string") return "invalid_layout";
    if (boundaryItemId !== null) {
      if (!FARM_BOUNDARY_FENCE_ITEM_IDS.includes(boundaryItemId)) return "invalid_layout";
      const boundaryItem = decorationById.get(boundaryItemId);
      if (!boundaryItem || boundaryItem.purchase_mode !== "unlock" || !(owned[boundaryItemId] > 0)) return "decoration_not_owned";
    }
  }
  const housePosition = layout.house ?? DEFAULT_HOUSE_POSITION;
  if(!HOUSE_STYLES.includes(housePosition.style??'classic'))return 'invalid_layout';
  if(housePosition.style&&housePosition.style!=='classic'&&!(owned[houseStyleItem(housePosition.style)]>0))return 'decoration_not_owned';
  const house = houseState(owned, housePosition);
  if (keys.includes("trees")&&!canPlaceNativeTrees(layout.trees,farm.plots??[],housePosition,layout.field,house.level,layout.hidden_trees))return "invalid_layout";
  if (!canPlaceHouse(housePosition, house.level, createPlacementTerrain(farm.plots ?? [], null, layout.field))) return "invalid_layout";
  if (layout.canopy === "floral" && (!house.canopy_unlocked || house.level < 2)) return "decoration_not_owned";
  const terrain = createPlacementTerrain(farm.plots ?? [], housePosition, layout.field);
  if (keys.includes("watering_can")) {
    const can=layout.watering_can;
    if(!exactKeys(can,["x","z","rotation"])||!footprint(can,[1,1])||!terrain.canPlace(rectangle(can,[1,1]))||
       (house.level>=2&&overlapsHouseExtension(can,[1,1],housePosition)))return "invalid_layout";
  }
  if (layout.field) {
    const fixtures=[...layout.stall_hidden?[]:[rectangle(layout.stall,[2,2])],...(layout.watering_can?[rectangle(layout.watering_can,[1,1])]:[]),...layout.decorations.flatMap(item=>{
      const definition=decorationById.get(item.item_id);
      return definition && !item.door?[rectangle(item,definition.cells)]:[];
    })];
    if (!canPlaceField(layout.field,farm.plots??[],createPlacementTerrain([],housePosition),fixtures)) return "invalid_layout";
  }
  const counts = {}, ids = new Set();
  let doorOccupied = false;
  function place(pose, cells, water = false) {
    if (!footprint(pose, cells)) return false;
    const polygon = rectangle(pose, cells);
    if (!terrain.canPlace(polygon, water)) return false;
    return true;
  }
  if (layout.stall_hidden?!footprint(layout.stall,[2,2]):!place(layout.stall, [2, 2])) return "invalid_stall_position";
  if (!layout.stall_hidden && house.level >= 2 && overlapsHouseExtension(layout.stall, [2, 2], housePosition)) return "invalid_stall_position";
  for (const item of layout.decorations) {
    if (!exactKeys(item, ["instance_id", "item_id", "x", "z", "rotation", ...(Object.hasOwn(item??{},"door") ? ["door"] : []), ...(Object.hasOwn(item??{},"mirrored") ? ["mirrored"] : [])]) || typeof item.instance_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.instance_id) || ids.has(item.instance_id)) return "invalid_instance";
    if (Object.hasOwn(item,"mirrored") && (typeof item.mirrored !== "boolean" || !["farm_decor:cat_pumpkin","farm_decor:pumpkin_lamppost"].includes(item.item_id))) return "invalid_instance";
    ids.add(item.instance_id);
    const definition = decorationById.get(item.item_id);
    if (!definition || !(owned[item.item_id] > 0)) return "decoration_not_owned";
    if (definition.layer === "house") return "invalid_decoration_position";
    if (house.level >= 2 && !isGroundDecoration(definition) && overlapsHouseExtension(item, definition.cells, housePosition)) return "invalid_decoration_position";
    counts[item.item_id] = (counts[item.item_id] ?? 0) + 1;
    if (definition.purchase_mode === "unit" && counts[item.item_id] > owned[item.item_id]) return "decoration_quantity_exceeded";
    if (Object.hasOwn(item,"door")) {
      if (item.door !== true || doorOccupied || item.x !== 0 || item.z !== 0 || item.rotation !== 0 ||
          !["christmas_wreath","christmas_stocking","christmas_cookie"].includes(definition.model_id)) return "invalid_decoration_position";
      doorOccupied = true;
      continue;
    }
    if (!place(item, definition.cells, definition.model_id === "waterwheel")) return "invalid_decoration_position";
  }
  return null;
}
