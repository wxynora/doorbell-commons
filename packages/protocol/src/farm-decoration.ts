import { z } from "zod";

const itemId = z.string().regex(/^farm_decor:[a-z_]+$/);
const point = { x: z.number(), z: z.number(), rotation: z.number() };
const layoutSlot = z.union([z.literal(1),z.literal(2),z.literal(3)]);
const fieldGroup=z.object({x:z.number(),z:z.number(),columns:z.number().int().positive(),rows:z.number().int().positive().optional(),plot_ids:z.array(z.number().int().positive()).min(1)}).strict();
export const farmDecorationLayoutSchema = z.object({
  hidden_trees: z.tuple([z.boolean(),z.boolean()]).optional(),
  stall_hidden: z.boolean().optional(),
  watering_can: z.object(point).strict().optional(),
  trees: z.tuple([z.object({x:z.number(),z:z.number()}).strict(),z.object({x:z.number(),z:z.number()}).strict()]).optional(),
  field: z.object({ x: z.number(), z: z.number(), columns: z.number().int().positive(), rows: z.number().int().positive().optional(), groups:z.array(fieldGroup).min(1).optional() }).strict().optional(),
  house: z.object({ x: z.number(), z: z.number(), style: z.enum(["classic","pumpkin","stump","mushroom","rose_cottage","witch_pumpkin","frosting"]).optional() }).strict().optional(),
  roof: z.string(),
  canopy: z.enum(["plain", "floral"]),
  stall: z.object(point).strict(),
  boundary_item_id: z.enum(["farm_decor:white_fence", "farm_decor:timber_fence", "farm_decor:stone_wall", "farm_decor:hedge", "farm_decor:ghost_fence"]).nullable().optional(),
  decorations: z.array(z.object({ instance_id: z.uuid(), item_id: itemId, ...point, door: z.literal(true).optional(), mirrored: z.boolean().optional() }).strict().refine(item => item.mirrored === undefined || ["farm_decor:cat_pumpkin", "farm_decor:pumpkin_lamppost"].includes(item.item_id), { message: "mirrored is only supported for pumpkin lamps" })),
}).strict();
export const farmDecorationsDataSchema = z.object({
  saved_layouts: z.array(z.object({slot:layoutSlot,name:z.string().optional(),decoration_count:z.number().int().nonnegative()}).strict()).max(3).refine(slots=>new Set(slots.map(s=>s.slot)).size===slots.length).optional(),
  house: z.object({ level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]), classic_level: z.union([z.literal(1),z.literal(2),z.literal(3)]).optional(), style: z.enum(["classic","pumpkin","stump","mushroom","rose_cottage","witch_pumpkin","frosting"]).optional(), unlocked_styles: z.array(z.enum(["classic","pumpkin","stump","mushroom","rose_cottage","witch_pumpkin","frosting"])).optional(), canopy_unlocked: z.boolean(), blocked_rects: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])) }).strict(),
  catalog: z.array(z.object({
    item_id: itemId, model_id: z.string(), name: z.string(),
    cells: z.tuple([z.number().int().positive(), z.number().int().positive()]),
    layer: z.enum(["ground", "furniture", "house"]), purchase_mode: z.enum(["unlock", "unit"]),
    price_farm_coins: z.number().int().nonnegative(),
    sale_description: z.string().optional(),
  }).strict()),
  inventory: z.array(z.object({
    item_id: itemId, owned_quantity: z.number().int().nonnegative(),
    placed_quantity: z.number().int().nonnegative(),
    available_quantity: z.number().int().nonnegative().nullable(), unlocked: z.boolean(), expires_at: z.iso.datetime().optional(),
  }).strict()),
  layout: farmDecorationLayoutSchema,
  coins: z.number().int().nonnegative(),
  grid: z.object({
    cell_size: z.number().positive(), z_origin: z.number(),
    land_cells: z.array(z.tuple([z.number(), z.number()])),
    river_cells: z.array(z.tuple([z.number(), z.number()])),
  }).strict(),
  environment: z.object({
    status: z.enum(["active", "inactive"]),
    season: z.object({ id: z.string(), name: z.string() }).strict().nullable(),
    weather: z.object({ condition: z.string() }).strict().nullable(),
    night: z.number().min(0).max(1),
    disaster: z.object({ type: z.string(), phase: z.string() }).strict().nullable(),
    flood: z.object({ plot_ids: z.array(z.number().int()), fish: z.array(z.object({ id: z.string(), fish_id: z.string(), size: z.number() }).strict()) }).strict().optional(),
  }).strict(),
}).strict();
export const boundFarmSceneReadSuccessSchema = z.object({
  data: farmDecorationsDataSchema.pick({ house: true, catalog: true, inventory: true, layout: true, environment: true }),
}).strict();
const resourceMetadata = { revision: z.string().min(1), server_time: z.iso.datetime() };
export const boundFarmDecorationsReadSuccessSchema = z.object({ data: farmDecorationsDataSchema, ...resourceMetadata }).strict();
const saveMetadata={idempotency_key:z.uuid(),expected_revision:z.string().min(1)};
export const boundFarmDecorationLayoutSaveRequestSchema = z.union([
  z.object({...saveMetadata,layout:farmDecorationLayoutSchema,save_slot:layoutSlot.optional(),name:z.string().optional()}).strict().refine(body=>body.name===undefined||body.save_slot!==undefined),
  z.object({...saveMetadata,load_slot:layoutSlot}).strict(),
  z.object({...saveMetadata,rename_slot:layoutSlot,name:z.string()}).strict(),
]);
export const boundFarmDecorationLayoutSaveSuccessSchema = z.object({
  data: z.object({ result: z.object({ receipt_id: z.string().min(1) }).strict(), resource: farmDecorationsDataSchema }).strict(),
  ...resourceMetadata,
}).strict();
export const boundFarmDecorationLayoutSaveErrorSchema = z.object({ error: z.object({
  code: z.enum([
    "invalid_request", "body_too_large", "authentication_required", "qq_not_group_member", "onebot_unavailable",
    "registration_profile_required", "farm_credential_not_found", "farm_doorplate_mismatch",
    "farm_credential_invalid", "farm_not_found", "farm_unavailable", "upstream_contract_unavailable",
    "state_conflict", "idempotency_conflict", "invalid_layout", "invalid_stall_position", "invalid_instance",
    "decoration_not_owned", "decoration_quantity_exceeded", "invalid_decoration_position", "layout_slot_empty",
  ]), message: z.string(), current_revision: z.string().optional(),
}).strict() }).strict();
export type FarmDecorationsData = z.infer<typeof farmDecorationsDataSchema>;
export type FarmDecorationLayout = z.infer<typeof farmDecorationLayoutSchema>;
export type BoundFarmDecorationsReadSuccess = z.infer<typeof boundFarmDecorationsReadSuccessSchema>;
export type BoundFarmDecorationLayoutSaveRequest = z.infer<typeof boundFarmDecorationLayoutSaveRequestSchema>;
export type BoundFarmDecorationLayoutSaveSuccess = z.infer<typeof boundFarmDecorationLayoutSaveSuccessSchema>;
export type BoundFarmDecorationLayoutSaveError = z.infer<typeof boundFarmDecorationLayoutSaveErrorSchema>;

export const farmLayoutShareCodeSchema = z.string().trim().toUpperCase().regex(/^LY-[0-9A-F]{8}$/);
export const farmLayoutShareLookupSchema = z.strictObject({ code: farmLayoutShareCodeSchema });
export const farmLayoutShareSchema = z.strictObject({ code: farmLayoutShareCodeSchema, version: z.literal(1), layout: farmDecorationLayoutSchema });
export type FarmLayoutShare = z.infer<typeof farmLayoutShareSchema>;
