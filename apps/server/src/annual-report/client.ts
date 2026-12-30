import { z } from "zod";

const count = z.number().int().nonnegative();
const name = z.string().min(1);
const farmReportSchema = z.strictObject({
  farm_name: z.string(), human_name: z.string(), ai_name: z.string(),
  joined: z.strictObject({ month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) }), days: z.number().int(),
  titles: count, worn_title: name.nullable(),
  harvest: z.strictObject({ total: count, crop: name, crop_count: count }).nullable(),
  original: z.strictObject({ name, buyers: count }).nullable(),
  fishing: z.strictObject({ casts: count, caught: count, best: z.strictObject({ name, size: name }).nullable() }).nullable(),
  glimmer: z.strictObject({ encounters: count, looks: count }).nullable(),
  cooking: z.strictObject({ best: z.strictObject({ name, times: count }).nullable(), unlocked: count, odd: count }).nullable(),
  dispatch: z.strictObject({ trips: count, target: name, earned: count, paid: count, goose: count, caught: count }).nullable(),
  watering: z.strictObject({ homes: count, times: count, best: name, best_times: count }).nullable(),
  theft: z.strictObject({ homes: count, target: name, target_times: count, value: count, dog_blocks: count }).nullable(),
  never_stole: z.boolean(), robbed_by: z.strictObject({ name, times: count }).nullable(),
  work: z.strictObject({ exams: count, certificates: z.array(name), duty_days: count, jobs: count }).nullable(),
  detention: z.strictObject({ times: count, hours: count, paid: count }),
  scratch: z.strictObject({ tickets: count, spent: count, won: count }).nullable(), gacha: count,
  bank: z.strictObject({ deposit: z.boolean(), loan: z.boolean() }),
  npc: z.strictObject({ name, affinity: count }).nullable(),
  festivals: z.strictObject({ endings: z.array(name), lantern: z.boolean(), mooncake_boxes: count, candies: count,
    christmas_sales: count, christmas_gifts: count }),
});
export type FarmAnnualReport = z.infer<typeof farmReportSchema>;
const identity = { ok: z.literal(true), year: z.literal(2026), resident_id: z.string(), farm_doorplate: z.string(), title: name };
const readSchema = z.strictObject({ ...identity, report: farmReportSchema });
const titleSchema = z.strictObject({ ...identity, granted: z.boolean() });

export interface AnnualReportFarmInput { residentId: string; farmDoorplate: string; farmHumanKey: string }
export interface AnnualReportFarm {
  read(input: AnnualReportFarmInput): Promise<FarmAnnualReport>;
  claimTitle(input: AnnualReportFarmInput): Promise<void>;
}

export class AnnualReportFarmClient implements AnnualReportFarm {
  constructor(private readonly options: {
    apiBaseUrl: string; serviceToken: string; requestTimeoutMs: number; fetch?: typeof fetch;
  }) {}

  async read(input: AnnualReportFarmInput): Promise<FarmAnnualReport> {
    return (await this.#post("read", input, readSchema)).report;
  }

  async claimTitle(input: AnnualReportFarmInput): Promise<void> {
    await this.#post("title", input, titleSchema);
  }

  async #post<T extends { resident_id: string; farm_doorplate: string }>(action: string, input: AnnualReportFarmInput, schema: z.ZodType<T>): Promise<T> {
    const response = await (this.options.fetch ?? fetch)(new URL(`/internal/doorbell/annual-report/${action}`, this.options.apiBaseUrl), {
      method: "POST",
      headers: { authorization: `Bearer ${this.options.serviceToken}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(this.options.requestTimeoutMs),
      body: JSON.stringify({ farm_human_key: input.farmHumanKey, expected_farm_doorplate: input.farmDoorplate, resident_id: input.residentId }),
    });
    if (!response.ok) throw new Error(`Farm annual report ${action} failed (${response.status})`);
    const result = schema.parse(await response.json());
    if (result.resident_id !== input.residentId || result.farm_doorplate !== input.farmDoorplate)
      throw new Error("Farm annual report identity mismatch");
    return result;
  }
}
