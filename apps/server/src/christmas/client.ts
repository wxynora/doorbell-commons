import { z } from "zod";

const id = z.string().trim().min(1);
const empty = z.object({}).strict();
const write = { request_id: id };
const run = z.object({ run: id }).strict();
const recipe = z.object({
  base: id, trim: id, wrap: id, sides: z.tuple([id.nullable(), id.nullable()]),
}).strict();
export const humanCommand = z.union([
  z.object({op:z.literal("buy"),args:z.object({item:z.enum(["fir","ribbon","lights","wreath","stocking","lamp","cookie","friends","bell_tomato","star_berry"])}).strict(),...write}).strict(),
  z.object({ op: z.enum(["notice","view","district","postcard"]), args: empty }).strict(),
  z.object({ op: z.literal("open"), args: empty, ...write }).strict(),
  z.object({ op: z.enum(["claim", "retry"]), args: run, ...write }).strict(),
  z.object({
    op: z.literal("make"), ...write,
    args: run.extend({ position: z.number().int().nonnegative(), recipe }).strict(),
  }).strict(),
  z.object({
    op: z.literal("donate"), ...write,
    args: z.object({ material: z.enum(["fir", "ribbon", "lights"]), count: z.number().int().positive() }).strict(),
  }).strict(),
]);

const success = z.object({ok:z.literal(true),data:z.record(z.string(),z.unknown())}).strict();
const failure = z.object({ok:z.literal(false),error:z.object({code:id}).strict()}).strict();

export function christmasClient(config: {
  apiBaseUrl: string;
  serviceToken: string;
  requestTimeoutMs: number;
}) {
  const base = new URL(config.apiBaseUrl);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  const endpoint = new URL("internal/doorbell/christmas/human", base);
  return async (command: z.infer<typeof humanCommand>, doorplate: string, humanKey: string) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${config.serviceToken}`, "content-type": "application/json" },
      body: JSON.stringify({...command, farm_human_key: humanKey, expected_farm_doorplate: doorplate}),
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
    const payload: unknown = await response.json();
    const result = (response.ok ? success : failure).safeParse(payload);
    if (!result.success) throw new Error("upstream_contract_unavailable");
    return { status: response.status, body: result.data };
  };
}
export type ChristmasClient = ReturnType<typeof christmasClient>;
