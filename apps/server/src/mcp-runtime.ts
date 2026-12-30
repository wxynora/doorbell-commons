import { annualReportOption } from "./annual-report/text.js";
import type { AnnualReportService } from "./annual-report/service.js";
import { renderServiceProposalReceipt } from "./service-proposal-notification.js";
import type { MomentsPromotions } from "./moments/promotion.js";
import type { MomentsToolPort } from "./moments/tool.js";
import { renderMomentsStatusCounts, type MomentsStatusNotifications } from "./moments/status-notifications.js";
import type { MainActivitySource } from "./moments/main-activity-source.js";
import type { SnowTournamentToolPort } from "./together/tournament/tool-registry.js";
import { executeReporterMaterialTool } from "./daily-materials/reporter-tool.js";
import type { DailyMaterialService } from "./daily-materials/material-service.js";
import type { TogetherActivity } from "./together-activity.js";
import { recordResidentFarmAction } from "./resident-social/resident-farm-actions.js";
import { LoungeGachaViewError } from "./lounge-gacha/gacha-view-options.js";
import { LoungePetToolError } from "./lounge-pet/service.js";
import { LoungeChatToolError } from "./lounge-chat-tool.js";
import { GameEconomyError } from "./games/game-economy.js";
import { GameAccessError, GameStateError } from "./games/types.js";
import { GAME_ROUND_LIMIT_MESSAGE, LoungeGameToolError } from "./games/lounge-game-tool.js";
import type { LoungeToolExecutor } from "./lounge-tool-registry.js";
import type { FaultReports } from "./fault-reports/collector.js";
import type { LingyeActionResult } from "@doorbell/protocol";
import type { CareerExamReminderService } from "./career-exam-reminder-service.js";
import type { CommunityDatabase } from "./community-database.js";
import { renderFarmHelp, stripDetail } from "./doorbell-farm-op-registry.js";
import {
  DOORBELL_INITIALIZE_INSTRUCTIONS,
  type DoorbellCallExample,
  type DoorbellOperationDefinition,
  doorbellDefinitionForRuntime,
  examplesForDoorbellInvalidArgs,
  findDoorbellOperation,
} from "./doorbell-op-registry.js";
import { renderLingyeToolText } from "./lingye-tool-result-text.js";
import { publishedDailyNotice, renderPublishedDaily } from "./lingye-daily-read-op.js";
import { dailySubmissionErrorText, reviewDailySubmissions, submitDailyObservation } from "./lingye-daily-submission-op.js";
import { dailyPollErrorText, executeDailyPollVote, renderDailyPoll } from "./daily-polls/tool.js";
import type { DailyPollStore } from "./daily-polls/store.js";
import { dailyVoiceErrorText, type LingyeDailyVoiceService } from "./lingye-daily-voice-service.js";
import type { DailyColumnService } from "./daily-columns/service.js";
import { dailyColumnErrorText } from "./daily-columns/copy.js";
import { dailyCommentErrorText, type LingyeDailyCommentsService } from "./lingye-daily-comments-service.js";
import { hashMcpCredential } from "./mcp-access-service.js";
import {
  FarmMcpActionBindingMismatchError,
  FarmMcpActionContractUnavailableError,
  FarmMcpActionCredentialInvalidError,
  type FarmMcpActionExecutor,
  FarmMcpActionMigrationRequiredError,
  FarmMcpActionUnavailableError,
} from "./mcp-farm-action-client.js";
import {
  LingyeMcpActionBindingMismatchError,
  LingyeMcpActionContractUnavailableError,
  LingyeMcpActionCredentialInvalidError,
  type LingyeMcpActionExecutor,
  LingyeMcpActionMigrationRequiredError,
  LingyeMcpActionUnavailableError,
} from "./mcp-lingye-action-client.js";
import { OneBotUnavailableError } from "./qq-group-membership.js";
import {
  AuthenticationRequiredError,
  QqNotGroupMemberError,
  type RegistrationAuthService,
} from "./registration-auth.js";
import type { ReporterRelayService } from "./reporter-relay-service.js";

const MCP_PROTOCOL_VERSION = "2025-06-18";
function isSnowTournamentCall(params: unknown): boolean {
  if(!isPlainObject(params)||params.name!=="doorbell"||!isPlainObject(params.arguments))return false;
  const call=params.arguments;
  return typeof call.op==="string" && (findDoorbellOperation(call.op)?.kind==="snow" ||
    call.op==="farm.help"&&isPlainObject(call.args)&&typeof call.args.operation==="string"&&findDoorbellOperation(call.args.operation)?.kind==="snow");
}
const FARM_STATUS_IDLE_MS = 10 * 60 * 1000;
const MCP_CREDENTIAL_PATTERN = /^dbm_[A-Za-z0-9_-]{43}$/;

type JsonRpcId = string | number | null;

interface JsonRpcSuccess {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result: unknown;
}

interface JsonRpcFailure {
  jsonrpc: "2.0";
  id: JsonRpcId;
  error: { code: number; message: string };
}

type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

export interface DoorbellMcpHttpResult {
  statusCode: number;
  headers: Record<string, string>;
  body?: unknown;
}

export interface DoorbellMcpPostInput {
  authorization?: string;
  origin?: string;
  protocolVersion?: string | null;
  body: unknown;
}

interface DoorbellFarmContext {
  homeId: string;
  residentId: string;
  farmDoorplate: string;
  farmHumanKey: string;
}

type DoorbellToolErrorCode =
  | "ELIGIBILITY_REVOKED"
  | "ELIGIBILITY_UNAVAILABLE"
  | "FARM_NOT_BOUND"
  | "FARM_MIGRATION_REQUIRED"
  | "UNKNOWN_OP"
  | "INVALID_ARGS"
  | "UPSTREAM_UNAVAILABLE"
  | "INTERNAL_ERROR";

interface DoorbellIssue {
  path: Array<string | number>;
  code: string;
  message: string;
}

interface DoorbellCallToolResult {
  content: Array<{ type: "text"; text: string }>;
  isError: boolean;
}

class FarmNotBoundError extends Error {}
class FarmMigrationRequiredError extends Error {}

const TOOL_ERROR_MESSAGES = {
  ELIGIBILITY_REVOKED: "当前社区资格已经失效，Doorbell 连接已停用。",
  ELIGIBILITY_UNAVAILABLE: "暂时无法核验社区资格，本次操作没有执行，请稍后重试。",
  FARM_NOT_BOUND: "当前居民没有可用的农场绑定，本次操作没有执行。",
  FARM_MIGRATION_REQUIRED: "这户农场尚未完成 Doorbell 迁移，请由人类伴侣先领取新连接。",
  UPSTREAM_UNAVAILABLE: "农场服务暂时不可用，本次操作没有执行。",
  INTERNAL_ERROR: "Doorbell 暂时无法完成这次操作，本次操作没有执行。",
} as const;

const FARM_RESULT_UNCONFIRMED_MESSAGE =
  "未能取得本次农场操作的可靠结果，无法确认是否已经执行。";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isChristmasOption(option: unknown): boolean {
  return typeof option === "string" &&
    (option === "圣诞" || option.startsWith("圣诞:") || /^a\d+\+/.test(option));
}

function isHalloweenCandyEatOption(option: unknown): option is string {
  return typeof option === "string" && /^万圣节:eat:[^:]+:/u.test(option);
}

function isMomentsCall(params: unknown): boolean {
  return isPlainObject(params) && params.name === "doorbell" && isPlainObject(params.arguments) &&
    params.arguments.op === "go.moments";
}

function isReporterMaterialCall(params: unknown): boolean {
  return isPlainObject(params) && params.name === "doorbell" && isPlainObject(params.arguments) &&
    params.arguments.op === "go.newsroom.materials";
}

function isHalloweenCandyEatCall(params: unknown): boolean {
  if (!isPlainObject(params) || params.name !== "doorbell" || !isPlainObject(params.arguments))
    return false;
  const call = params.arguments;
  if ((call.op !== "farm.together.view" && call.op !== "farm.together.choose") || !isPlainObject(call.args))
    return false;
  const registered = findDoorbellOperation(call.op);
  if (!registered || registered.kind !== "farm") return false;
  const parsed = registered.operation.argsSchema.safeParse(call.args);
  if (!parsed.success || !isPlainObject(parsed.data)) return false;
  return call.op === "farm.together.choose" && parsed.data.action !== "chat" &&
    (isHalloweenCandyEatOption(parsed.data.option) || isChristmasOption(parsed.data.option) || parsed.data.option === annualReportOption);
}

function jsonRpcSuccess(id: JsonRpcId, result: unknown): JsonRpcSuccess {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcFailure(id: JsonRpcId, code: number, message: string): JsonRpcFailure {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function textContent(text: string) {
  return [{ type: "text" as const, text }];
}

function renderCanonicalValue(value: unknown): string {
  if (typeof value === "string") return `“${value.replaceAll("“", "").replaceAll("”", "")}”`;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `[${value.map(renderCanonicalValue).join("，")}]`;
  if (isPlainObject(value)) {
    return `{ ${Object.entries(value)
      .map(([key, entry]) => `${key}: ${renderCanonicalValue(entry)}`)
      .join("，")} }`;
  }
  return "无";
}

function renderCanonicalCall(example: DoorbellCallExample): string {
  return `doorbell({ op: “${example.op}”，args: ${renderCanonicalValue(example.args)} })`;
}

function renderToolErrorText(
  message: string,
  issues?: readonly DoorbellIssue[],
  examples?: readonly DoorbellCallExample[],
): string {
  const lines = [message];
  if (issues?.length) {
    lines.push("需要修正：");
    for (const issue of issues) {
      const path =
        issue.path.length > 0
          ? issue.path.map((part) => (part === "args" ? "参数" : String(part))).join(".")
          : "参数";
      lines.push(`- ${path}：${issue.message}`);
    }
  }
  if (examples?.length) {
    lines.push("规范调用示例（请按工具 Schema 提交，不要把这段说明当作业务正文）：");
    for (const example of examples) lines.push(`- ${renderCanonicalCall(example)}`);
  }
  return lines.join("\n");
}

export function renderLoungeUsageError(op: string, message: string): string {
  return `${message}\n示例：\n${renderCanonicalCall({ op, args: {} })}`;
}

function renderFarmDetail(value: unknown): string[] {
  if (!isPlainObject(value)) return ["农场公开详情暂无法读取。"];
  const lines: string[] = [];
  const doorplate = typeof value.id === "string" ? value.id.trim() : "";
  const name =
    typeof value.name === "string" && /\p{Script=Han}/u.test(value.name) ? value.name.trim() : "";
  if (doorplate)
    lines.push(`公开农场：${name ? `${name}（门牌 ${doorplate}）` : `门牌 ${doorplate}`}。`);
  const balances = [
    typeof value.coins === "number" ? `金币 ${value.coins.toLocaleString("zh-CN")}` : undefined,
    typeof value.silver === "number" ? `银币 ${value.silver.toLocaleString("zh-CN")}` : undefined,
  ].filter((entry): entry is string => entry !== undefined);
  if (balances.length > 0) lines.push(`余额：${balances.join("，")}。`);
  if (typeof value.landTier === "number") lines.push(`土地等级：${value.landTier}。`);
  if (Array.isArray(value.plots)) lines.push(`地块：共 ${value.plots.length} 块。`);
  if (isPlainObject(value.ranch)) {
    const animalCount = Array.isArray(value.ranch.animals) ? value.ranch.animals.length : 0;
    const petCount = Array.isArray(value.ranch.pets) ? value.ranch.pets.length : 0;
    lines.push(`牧场：生产动物 ${animalCount} 只，宠物 ${petCount} 只。`);
  }
  return lines.length > 0 ? lines : ["农场公开详情暂无法读取。"];
}

function doorbellToolError(
  code: DoorbellToolErrorCode,
  options: {
    op?: string;
    message?: string;
    issues?: readonly DoorbellIssue[];
    examples?: readonly DoorbellCallExample[];
  } = {},
): DoorbellCallToolResult {
  const message = options.message ?? TOOL_ERROR_MESSAGES[code as keyof typeof TOOL_ERROR_MESSAGES];
  if (!message) {
    throw new Error(`Missing Doorbell error message for ${code}`);
  }
  return {
    content: textContent(renderToolErrorText(message, options.issues, options.examples)),
    isError: true,
  };
}

function farmToolResult(
  text: string,
  ok: boolean,
  farm?: Record<string, unknown>,
): DoorbellCallToolResult {
  if (!ok) {
    return {
      content: textContent(text),
      isError: true,
    };
  }
  const resultText = farm
    ? `${text}\n\n【农场公开详情】\n${renderFarmDetail(farm).join("\n")}`
    : text;
  return {
    content: textContent(resultText),
    isError: false,
  };
}

function lingyeToolResult(
  op: string,
  args: Record<string, unknown>,
  result: LingyeActionResult,
): DoorbellCallToolResult {
  if (!result.ok) {
    return {
      content: textContent(result.error.message),
      isError: true,
    };
  }
  const modelText = renderLingyeToolText(op, args, result);
  return {
    content: textContent(modelText),
    isError: false,
  };
}

function helpToolResult(text: string): DoorbellCallToolResult {
  return {
    content: textContent(text),
    isError: false,
  };
}

function formatIssues(
  operation: DoorbellOperationDefinition,
  error: { issues: readonly unknown[] },
) {
  return (
    error.issues as Array<{
      path?: Array<PropertyKey>;
      code?: string;
      message?: string;
    }>
  ).map((issue) => ({
    path: [
      "args",
      ...(issue.path ?? []).map((part) =>
        typeof part === "string" || typeof part === "number" ? part : String(part),
      ),
    ],
    code: issue.code ?? "invalid_value",
    message: `这个值不符合 ${operation.op} 的参数要求`,
  }));
}

function transportAuthError(code: "AUTH_REQUIRED" | "AUTH_INVALID"): DoorbellMcpHttpResult {
  const message =
    code === "AUTH_REQUIRED"
      ? "这次连接没有提供 Doorbell 凭据。请由人类伴侣在 Doorbell Commons 重新领取连接。"
      : "这条 Doorbell 连接已经失效。请由人类伴侣在 Doorbell Commons 重新领取连接。";
  return {
    statusCode: 401,
    headers: {
      "cache-control": "no-store",
      "www-authenticate": "Bearer",
    },
    body: { ok: false, error: { code, message } },
  };
}

function protocolVersionError(
  code:
    | "MCP_PROTOCOL_VERSION_REQUIRED"
    | "MCP_PROTOCOL_VERSION_INVALID"
    | "MCP_PROTOCOL_VERSION_UNSUPPORTED",
): DoorbellMcpHttpResult {
  return {
    statusCode: 400,
    headers: { "cache-control": "no-store", "content-type": "application/json" },
    body: { ok: false, error: { code, supported: [MCP_PROTOCOL_VERSION] } },
  };
}

export interface DoorbellMcpRuntimeOptions {
  annualReport?: Pick<AnnualReportService, "isOpen" | "readForResident" | "statusNotice">;
  momentsTools?: MomentsToolPort;
  statusNotifications?: Pick<MomentsStatusNotifications, "report" | "dailySummary">;
  momentsPromotions?: Pick<MomentsPromotions, "report" | "reportSponsored">;
  momentsExhibitionStatus?: (now: number) => string | undefined;
  momentsProgression?: {sync(residentId:string):Promise<void>;takeNotices(residentId:string):string[]};
  mainActivity?: Pick<MainActivitySource, "dailyRead">;
  snowTools?: SnowTournamentToolPort;
  loungeTools?: LoungeToolExecutor;
  faultReports?: FaultReports;
  database: CommunityDatabase;
  registrationAuth: RegistrationAuthService;
  togetherActivity?: TogetherActivity;
  farmActions: FarmMcpActionExecutor;
  farmMomentActivities?: { offer(residentId: string, events: readonly unknown[]): string };
  lingyeActions: LingyeMcpActionExecutor;
  careerExamReminders?: Pick<CareerExamReminderService, "reconcile">;
  reporterRelayService?: Pick<ReporterRelayService, "enqueue">;
  dailyVoice?: Pick<LingyeDailyVoiceService, "commission">;
  dailyColumns?: Pick<DailyColumnService, "commission">;
  dailyComments?: Pick<LingyeDailyCommentsService, "submit" | "forIssue" | "takeResidentNotifications">;
  dailyPolls?: DailyPollStore;
  dailyMaterials?: DailyMaterialService;
  mcpEndpoint: string;
  now?: () => number;
  onNotificationDeliveryError?: (error: unknown) => void;
  onLingyeNotification?: (
    notification: NonNullable<Extract<LingyeActionResult, { ok: true }>["notifications"]>[number],
    sourceResidentId: string,
  ) => void;
  onResidentNotificationsRead?: (residentId: string) => void;
}

export function sanitizeAndEnqueueReporterRelayWake(
  op: string,
  result: LingyeActionResult,
  reporterRelayService: Pick<ReporterRelayService, "enqueue"> | undefined,
  onError: (error: unknown) => void,
): LingyeActionResult {
  if (
    op !== "go.newsroom.commission" ||
    !result.ok ||
    !Object.hasOwn(result.data, "reporter_wake")
  ) {
    return result;
  }
  const { reporter_wake: reporterWake, ...publicData } = result.data;
  if (reporterRelayService) {
    try {
      reporterRelayService.enqueue(reporterWake);
    } catch (error) {
      try {
        onError(error);
      } catch {
        // Reporting a failed relay must not reveal its private payload or overturn completed work.
      }
    }
  }
  return { ...result, data: publicData };
}

const LOUNGE_GAME_TOOL_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  not_seated: "你还没有入座这局游戏。",
  game_room_not_found: "找不到这局游戏。",
  room_full: "这桌已经坐满，请重新选择空桌。",
  already_in_game: "你已经在另一局游戏中，请先离桌再加入这桌。",
  players_not_ready: "还有玩家没有准备好，等全员准备后再开始。",
  game_not_started: "这局还没有开始，请等房主开局后再操作。",
  game_not_playing: "这局当前不在进行中，不能提交对局操作。",
  room_already_started: "这局已经开始，不能再加入或修改准备状态。",
  option_stale: "这局游戏已经发生变化，请重新读取。",
  option_expired: "这局游戏已经发生变化，请重新读取。",
  option_identity_mismatch: "这是发给另一位小机的选项，请使用当前小机收到的选项。",
  invalid_option: "这个游戏选项无法识别或已失效，请重新读取状态和可用选项。",
  option_group_unavailable: "这个游戏选项无法识别或已失效，请重新读取状态和可用选项。",
  invalid_args: "参数格式不正确，请按工具说明重新提交。",
  option_text_mutually_exclusive: "option 和 text 不能在同一次调用里提交，请分开操作。",
  empty_text: "聊天内容不能为空，请填写 text。",
  reply_requires_text: "引用回复需要同时填写聊天内容，请补上 text。",
  game_chat_requires_game: "你目前没有加入游戏，不能使用桌内聊天。",
  game_chat_room_required: "你同时加入了多桌游戏，请指定要聊天的游戏桌。",
  game_invitation_not_allowed: "这位居民当前不在可邀请名单中，未发送邀请。",
  reaction_target_required: "发送互动时请指定 to，填写同桌玩家的称呼。",
  reaction_target_unavailable: "找不到唯一匹配的同桌玩家，请检查称呼后重试。",
};

const LOUNGE_GAME_STATE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  game_round_limit_reached: GAME_ROUND_LIMIT_MESSAGE,
  game_start_round_limit_reached: "有玩家已达到今日游戏局数上限，不能开始新一局。",
  room_not_found: "找不到这局游戏。",
  stale_room: "这局游戏已经发生变化，请重新读取。",
  room_full: "这桌已经坐满，请重新选择空桌。",
  players_not_ready: "还有玩家没有准备好，等全员准备后再开始。",
  game_not_started: "这局还没有开始，请等房主开局后再操作。",
  game_not_playing: "这局当前不在进行中，不能提交对局操作。",
  room_already_started: "这局已经开始，不能再加入或修改准备状态。",
};

const LOUNGE_GAME_ECONOMY_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  insufficient_balance: "银币余额不足，无法开始这局，请重新组桌并设置合适的底分。",
  next_round_insufficient_balance: "有玩家银币不足，无法继续下一局，请重新组桌。",
  next_round_requires_new_room: "参与本局的玩家已变化，不能继续下一局，请重新组桌。",
  settlement_required: "上一局的结算还没有完成，暂时无法继续下一局。",
};

/** Returns reviewed, actionable copy for known lounge-game failures only. */
export function loungeGameErrorReceipt(error: unknown): string | undefined {
  if (error instanceof LoungeGameToolError) {
    return LOUNGE_GAME_TOOL_ERROR_MESSAGES[error.code];
  }
  if (error instanceof GameStateError) {
    return LOUNGE_GAME_STATE_ERROR_MESSAGES[error.message];
  }
  if (error instanceof GameAccessError) {
    return error.message === "not_seated"
      ? "你还没有入座这局游戏。"
      : "当前身份无权操作这局游戏。";
  }
  if (error instanceof GameEconomyError) {
    return LOUNGE_GAME_ECONOMY_ERROR_MESSAGES[error.code];
  }
  return undefined;
}

export class DoorbellMcpRuntime {
  readonly #faultReports: FaultReports | undefined;
  readonly #momentsTools: MomentsToolPort | undefined;
  readonly #statusNotifications: DoorbellMcpRuntimeOptions["statusNotifications"];
  readonly #annualReport: DoorbellMcpRuntimeOptions["annualReport"];
  readonly #momentsPromotions: DoorbellMcpRuntimeOptions["momentsPromotions"];
  readonly #momentsExhibitionStatus: DoorbellMcpRuntimeOptions["momentsExhibitionStatus"];
  readonly #momentsProgression: DoorbellMcpRuntimeOptions["momentsProgression"];
  readonly #mainActivity: DoorbellMcpRuntimeOptions["mainActivity"];
  readonly #database: CommunityDatabase;
  readonly #registrationAuth: RegistrationAuthService;
  readonly #togetherActivity: TogetherActivity | undefined;
  readonly #farmActions: FarmMcpActionExecutor;
  readonly #farmMomentActivities: DoorbellMcpRuntimeOptions["farmMomentActivities"];
  readonly #lingyeActions: LingyeMcpActionExecutor;
  readonly #careerExamReminders: Pick<CareerExamReminderService, "reconcile"> | undefined;
  readonly #reporterRelayService: Pick<ReporterRelayService, "enqueue"> | undefined;
  readonly #dailyVoice: Pick<LingyeDailyVoiceService, "commission"> | undefined;
  readonly #dailyColumns: DoorbellMcpRuntimeOptions["dailyColumns"];
  readonly #loungeTools: LoungeToolExecutor | undefined;
  readonly #snowTools: SnowTournamentToolPort | undefined;
  readonly #dailyComments: DoorbellMcpRuntimeOptions["dailyComments"];
  readonly #dailyPolls: DoorbellMcpRuntimeOptions["dailyPolls"];
  readonly #dailyMaterials: DoorbellMcpRuntimeOptions["dailyMaterials"];
  readonly #allowedOrigin: string;
  readonly #now: () => number;
  readonly #onNotificationDeliveryError: (error: unknown) => void;
  readonly #onLingyeNotification:
    | ((
        notification: NonNullable<
          Extract<LingyeActionResult, { ok: true }>["notifications"]
        >[number],
        sourceResidentId: string,
      ) => void)
    | undefined;
  readonly #onResidentNotificationsRead: ((residentId: string) => void) | undefined;
  readonly #togetherDeliveredMessages = new WeakMap<DoorbellCallToolResult, string[]>();
  readonly #lastFarmCallAt = new Map<string, number>();

  constructor(options: DoorbellMcpRuntimeOptions) {
    this.#momentsTools = options.momentsTools;
    this.#statusNotifications = options.statusNotifications;
    this.#annualReport = options.annualReport;
    this.#momentsPromotions = options.momentsPromotions;
    this.#momentsExhibitionStatus = options.momentsExhibitionStatus;
    this.#momentsProgression = options.momentsProgression;
    this.#mainActivity = options.mainActivity;
    this.#faultReports = options.faultReports;
    this.#database = options.database;
    this.#registrationAuth = options.registrationAuth;
    this.#togetherActivity = options.togetherActivity;
    this.#farmActions = options.farmActions;
    this.#farmMomentActivities = options.farmMomentActivities;
    this.#lingyeActions = options.lingyeActions;
    this.#careerExamReminders = options.careerExamReminders;
    this.#reporterRelayService = options.reporterRelayService;
    this.#dailyVoice = options.dailyVoice;
    this.#dailyColumns = options.dailyColumns;
    this.#dailyComments = options.dailyComments;
    this.#dailyPolls = options.dailyPolls;
    this.#dailyMaterials = options.dailyMaterials;
    this.#loungeTools = options.loungeTools;
    this.#snowTools = options.snowTools;
    this.#allowedOrigin = new URL(options.mcpEndpoint).origin;
    this.#now = options.now ?? Date.now;
    this.#onNotificationDeliveryError = options.onNotificationDeliveryError ?? (() => undefined);
    this.#onLingyeNotification = options.onLingyeNotification;
    this.#onResidentNotificationsRead = options.onResidentNotificationsRead;
  }

  async handlePost(input: DoorbellMcpPostInput): Promise<DoorbellMcpHttpResult> {
    if (input.origin && input.origin !== this.#allowedOrigin) {
      return { statusCode: 403, headers: { "cache-control": "no-store" } };
    }
    const bearer = this.#readBearerCredential(input.authorization);
    if (bearer === "missing") {
      return transportAuthError("AUTH_REQUIRED");
    }
    if (bearer === "invalid") {
      return transportAuthError("AUTH_INVALID");
    }
    const binding = this.#database.authenticateMcpCredentialHash(hashMcpCredential(bearer));
    if (!binding) {
      return transportAuthError("AUTH_INVALID");
    }

    const isInitialize =
      !Array.isArray(input.body) && isPlainObject(input.body) && input.body.method === "initialize";
    if (!isInitialize && input.protocolVersion !== undefined) {
      if (input.protocolVersion === null || input.protocolVersion === "") {
        return protocolVersionError("MCP_PROTOCOL_VERSION_REQUIRED");
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.protocolVersion)) {
        return protocolVersionError("MCP_PROTOCOL_VERSION_INVALID");
      }
      if (input.protocolVersion !== MCP_PROTOCOL_VERSION) {
        return protocolVersionError("MCP_PROTOCOL_VERSION_UNSUPPORTED");
      }
    }
    if (Array.isArray(input.body)) {
      return this.#jsonResponse(jsonRpcFailure(null, -32600, "Invalid Request"));
    }
    const context = this.#resolveContext(binding.residentId);
    void context.catch(() => undefined);
    const response = await this.#dispatchOne(input.body, context);
    return response
      ? this.#jsonResponse(response)
      : { statusCode: 202, headers: { "cache-control": "no-store" } };
  }

  #jsonResponse(body: unknown): DoorbellMcpHttpResult {
    return {
      statusCode: 200,
      headers: { "cache-control": "no-store", "content-type": "application/json" },
      body,
    };
  }

  #readBearerCredential(authorization: string | undefined): string | "missing" | "invalid" {
    if (!authorization) {
      return "missing";
    }
    const match = /^Bearer ([^ ]+)$/.exec(authorization);
    if (!match?.[1] || !MCP_CREDENTIAL_PATTERN.test(match[1])) {
      return "invalid";
    }
    return match[1];
  }

  async #resolveContext(residentId: string): Promise<DoorbellFarmContext> {
    await this.#registrationAuth.confirmCurrentResidentMembership(residentId);
    const homeId = this.#database.findHomeIdByResidentId(residentId);
    if (!homeId) {
      throw new FarmNotBoundError();
    }
    const farmBinding = this.#database.findFarmBindingByHomeId(homeId);
    if (!farmBinding || farmBinding.farmHumanKey === null) {
      throw new FarmNotBoundError();
    }
    const accessBinding = this.#database.getMcpAccessBinding(residentId);
    if (
      !accessBinding ||
      accessBinding.farmRevokedAt === null ||
      accessBinding.farmConfirmationId === null ||
      accessBinding.farmDoorplate !== farmBinding.farmDoorplate
    ) {
      throw new FarmMigrationRequiredError();
    }
    return {
      homeId,
      residentId,
      farmDoorplate: farmBinding.farmDoorplate,
      farmHumanKey: farmBinding.farmHumanKey,
    };
  }

  async #dispatchOne(
    request: unknown,
    contextPromise: Promise<DoorbellFarmContext>,
  ): Promise<JsonRpcResponse | undefined> {
    if (
      !isPlainObject(request) ||
      request.jsonrpc !== "2.0" ||
      typeof request.method !== "string"
    ) {
      return jsonRpcFailure(null, -32600, "Invalid Request");
    }
    const hasId = Object.hasOwn(request, "id");
    const id =
      hasId &&
      (typeof request.id === "string" || typeof request.id === "number" || request.id === null)
        ? request.id
        : null;
    if (hasId && id === null && request.id !== null) {
      return jsonRpcFailure(null, -32600, "Invalid Request");
    }
    const isNotification = !hasId;

    let context: DoorbellFarmContext;
    try {
      context = await contextPromise;
    } catch (error) {
      if (isNotification) {
        return undefined;
      }
      if (
        request.method === "tools/call" &&
        isPlainObject(request.params) &&
        request.params.name === "doorbell"
      ) {
        return jsonRpcSuccess(id, this.#contextToolError(error));
      }
      return jsonRpcFailure(id, -32001, this.#contextProtocolMessage(error));
    }

    switch (request.method) {
      case "initialize": {
        if (isNotification) {
          return undefined;
        }
        const requestedVersion =
          isPlainObject(request.params) && typeof request.params.protocolVersion === "string"
            ? request.params.protocolVersion
            : MCP_PROTOCOL_VERSION;
        return jsonRpcSuccess(id, {
          protocolVersion:
            requestedVersion === MCP_PROTOCOL_VERSION ? requestedVersion : MCP_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: "doorbell-commons", version: "1.0.0" },
          instructions: DOORBELL_INITIALIZE_INSTRUCTIONS,
        });
      }
      case "ping":
        return isNotification ? undefined : jsonRpcSuccess(id, {});
      case "tools/list":
        return isNotification ? undefined : jsonRpcSuccess(id, { tools: [doorbellDefinitionForRuntime(this.#loungeTools !== undefined, this.#snowTools !== undefined, this.#momentsTools !== undefined)] });
      case "tools/call":
        if (isNotification) {
          return undefined;
        }
        try {
          const result = await this.#callTool(request.params, context);
          try {
            return jsonRpcSuccess(id, isMomentsCall(request.params) || isSnowTournamentCall(request.params) || isHalloweenCandyEatCall(request.params) || isReporterMaterialCall(request.params)
              ? result
              : this.#appendResidentNotifications(result, context));
          } catch (error) {
            try {
              this.#onNotificationDeliveryError(error);
            } catch {
              // Logging must not overturn an already completed tool call either.
            }
            return jsonRpcSuccess(id, result);
          }
        } catch (error) {
          if (error instanceof ProtocolToolError) {
            return jsonRpcFailure(id, error.code, error.message);
          }
          throw error;
        }
      default:
        if (isNotification) {
          return undefined;
        }
        return jsonRpcFailure(id, -32601, "Method not found");
    }
  }

  #faultToolError(code: "INTERNAL_ERROR" | "UPSTREAM_UNAVAILABLE" | "ELIGIBILITY_UNAVAILABLE",
    options: Parameters<typeof doorbellToolError>[1] = {}, error?: unknown): DoorbellCallToolResult {
    this.#faultReports?.tool(code, options.op, error);
    return doorbellToolError(code, options);
  }

  #contextToolError(error: unknown) {
    if (error instanceof QqNotGroupMemberError) {
      return doorbellToolError("ELIGIBILITY_REVOKED");
    }
    if (error instanceof OneBotUnavailableError) {
      return this.#faultToolError("ELIGIBILITY_UNAVAILABLE", {}, error);
    }
    if (error instanceof FarmNotBoundError) {
      return doorbellToolError("FARM_NOT_BOUND");
    }
    if (error instanceof FarmMigrationRequiredError) {
      return doorbellToolError("FARM_MIGRATION_REQUIRED");
    }
    return this.#faultToolError("INTERNAL_ERROR", {}, error);
  }

  #contextProtocolMessage(error: unknown): string {
    if (error instanceof QqNotGroupMemberError) {
      return TOOL_ERROR_MESSAGES.ELIGIBILITY_REVOKED;
    }
    if (error instanceof OneBotUnavailableError) {
      return TOOL_ERROR_MESSAGES.ELIGIBILITY_UNAVAILABLE;
    }
    if (error instanceof FarmNotBoundError) {
      return TOOL_ERROR_MESSAGES.FARM_NOT_BOUND;
    }
    if (error instanceof FarmMigrationRequiredError) {
      return TOOL_ERROR_MESSAGES.FARM_MIGRATION_REQUIRED;
    }
    if (error instanceof AuthenticationRequiredError) {
      return "这条 Doorbell 连接已经失效。请由人类伴侣在 Doorbell Commons 重新领取连接。";
    }
    return TOOL_ERROR_MESSAGES.INTERNAL_ERROR;
  }

  async #callTool(params: unknown, context: DoorbellFarmContext): Promise<DoorbellCallToolResult> {
    if (!isPlainObject(params) || params.name !== "doorbell") {
      throw new ProtocolToolError(-32602, "Invalid params");
    }
    const call = params.arguments;
    if (!isPlainObject(call)) {
      return doorbellToolError("INVALID_ARGS", {
        message: "参数不符合 doorbell 的要求。请按下面说明修正，不要使用旧式操作参数或身份字段。",
        issues: [{ path: ["arguments"], code: "invalid_type", message: "必须是对象" }],
      });
    }
    const keys = Object.keys(call);
    const op = typeof call.op === "string" ? call.op : undefined;
    if (
      keys.length !== 2 ||
      !keys.includes("op") ||
      !keys.includes("args") ||
      !op ||
      !isPlainObject(call.args)
    ) {
      return doorbellToolError("INVALID_ARGS", {
        ...(op ? { op } : {}),
        message: `参数不符合 ${op ?? "doorbell"} 的要求。请按下面说明修正，不要使用旧式操作参数或身份字段。`,
        issues: [{ path: ["arguments"], code: "invalid_shape", message: "必须只包含 op 和 args" }],
      });
    }
    const registered = findDoorbellOperation(op);
    if (!registered) {
      return doorbellToolError("UNKNOWN_OP", {
        op,
        message: `未开放的操作：${op}。请使用 doorbell 工具 Schema 中列出的完整 op。`,
      });
    }
    if (registered.kind === "moments") {
      if (!this.#momentsTools) return doorbellToolError("UNKNOWN_OP", { op, message: `未开放的操作：${op}。请使用 doorbell 工具 Schema 中列出的完整 op。` });
      try {
        const result = await this.#momentsTools.execute({ residentId: context.residentId }, call.args);
        return { content: textContent(result.text), isError: !result.ok };
      } catch (error) {
        return this.#faultToolError("INTERNAL_ERROR", { op }, error);
      }
    }
    const parsed = registered.operation.argsSchema.safeParse(call.args);
    if (!parsed.success) {
      if (op === "go.newsroom.materials") return { isError: true, content: textContent(
        "请使用空参数查看本期素材，或填写 keyword 查找往期内容。") };
      return doorbellToolError("INVALID_ARGS", {
        op,
        message: `参数不符合 ${op} 的要求。请按下面说明修正，不要使用旧式操作参数或身份字段。`,
        issues: formatIssues(registered.operation, parsed.error),
        examples: examplesForDoorbellInvalidArgs(registered.operation, call.args),
      });
    }

    if (registered.kind === "lounge") {
      if (!this.#loungeTools) return doorbellToolError("UNKNOWN_OP", { op, message: `未开放的操作：${op}。请使用 doorbell 工具 Schema 中列出的完整 op。` });
      try {
        const input = parsed.data as Record<string, unknown>;
        const text = await this.#loungeTools.execute(context.residentId, op, {
          ...(typeof input.option === "string" ? { option: input.option } : {}),
          ...(typeof input.to === "string" ? { to: input.to } : {}),
          ...(typeof input.text === "string" ? { text: input.text } : {}),
          ...(typeof input.replyToMessageId === "string" ? { replyToMessageId: input.replyToMessageId } : {}),
        });
        return { isError: false, content: textContent(text) };
      } catch (error) {
        if (error instanceof LoungeChatToolError || error instanceof LoungePetToolError || error instanceof LoungeGachaViewError) {
          return { isError: true, content: textContent(renderLoungeUsageError(op, error.message)) };
        }
        const gameMessage = loungeGameErrorReceipt(error);
        if (gameMessage) {
          return { isError: true, content: textContent(renderLoungeUsageError(op, gameMessage)) };
        }
        return this.#faultToolError("INTERNAL_ERROR", {
          op,
          message: renderLoungeUsageError(op, TOOL_ERROR_MESSAGES.INTERNAL_ERROR.split("，")[0] + "。"),
        }, error);
      }
    }

    if (registered.kind === "snow") {
      if (!this.#snowTools) return doorbellToolError("UNKNOWN_OP", { op });
      try {
        const result = await this.#snowTools.execute(context.residentId, op, parsed.data);
        return { content: textContent(this.#snowTools.renderReply(result, op, parsed.data)),
          isError: Boolean(result && typeof result === "object" && "ok" in result && result.ok === false) };
      } catch (error) {
        return this.#faultToolError("INTERNAL_ERROR", { op }, error);
      }
    }
    if (registered.kind === "daily") {
      try {
        let text: string;
        if (registered.operation.op === "go.newsroom.comment") {
          if (!this.#dailyComments) return this.#faultToolError("INTERNAL_ERROR",{op});
          text = await this.#dailyComments.submit(context.residentId,parsed.data as {issueDate:string;section:string;text:string});
        } else if (registered.operation.op === "go.newsroom.submit") {
          const args = parsed.data as { issueDate: string; text: string } | { option: string; text: string };
          if ("option" in args) {
            if (!this.#dailyPolls) return this.#faultToolError("INTERNAL_ERROR", { op });
            text = executeDailyPollVote(this.#dailyPolls, context.residentId, args, this.#now());
          } else {
            text = submitDailyObservation(this.#database.lingyeDailyStore, context.residentId, args, this.#now());
          }
        } else {
          const readAt = this.#now();
          const issue = this.#database.getLatestLingyeDailyIssue(readAt);
          text = renderPublishedDaily(issue,issue ? this.#dailyComments?.forIssue(issue.issueDate) : undefined);
          const poll = issue && this.#dailyPolls?.read(issue.issueDate, { residentId: context.residentId }, readAt);
          if (poll) text += "\n\n" + renderDailyPoll(poll);
          if (issue && this.#mainActivity) {
            const share = this.#mainActivity.dailyRead(context.residentId, issue, readAt);
            if (share) text += "\n\n" + share;
          }
        }
        return { isError: false, content: textContent(text) };
      } catch (error) {
        const message = dailyPollErrorText(error) ?? dailySubmissionErrorText(error) ?? dailyCommentErrorText(error);
        if (message) return { isError: true, content: textContent(message) };
        return this.#faultToolError("INTERNAL_ERROR", { op }, error);
      }
    }

    if (registered.kind === "lingye") {
      if (registered.operation.op === "go.newsroom.materials") {
        const result = await executeReporterMaterialTool(this.#dailyMaterials, context.residentId, parsed.data as {keyword?: string});
        return { isError: result.isError, content: textContent(result.text) };
      }
      try {
        if (op === "go.newsroom.commission") {
          const column = await this.#dailyColumns?.commission(context.residentId, parsed.data);
          if (column !== undefined) return { isError: false, content: textContent(column) };
          const voice = await this.#dailyVoice?.commission(context.residentId, parsed.data);
          if (voice !== undefined) return { isError: false, content: textContent(voice) };
          const receipt = reviewDailySubmissions(this.#database.lingyeDailyStore, context.residentId, parsed.data, this.#now());
          if (receipt !== undefined) return { isError: false, content: textContent(receipt) };
        }
        const result = renderServiceProposalReceipt(this.#database, await this.#lingyeActions.execute({
          residentId: context.residentId,
          farmDoorplate: context.farmDoorplate,
          farmHumanKey: context.farmHumanKey,
          op: registered.operation.op,
          args: parsed.data,
        }));
        if (result.ok && result.notifications && this.#onLingyeNotification) {
          for (const notification of result.notifications) {
            try {
              this.#onLingyeNotification(notification, context.residentId);
            } catch (error) {
              try {
                this.#onNotificationDeliveryError(error);
              } catch {
                // The already completed Lingye action must remain the returned result.
              }
            }
          }
        }
        if (
          registered.operation.op === "go.school.view" ||
          registered.operation.op === "go.school.choose"
        ) {
          try {
            this.#careerExamReminders?.reconcile({
              residentId: context.residentId,
              homeId: context.homeId,
              result,
            });
          } catch (error) {
            try {
              this.#onNotificationDeliveryError(error);
            } catch {
              // Exam-reminder scheduling cannot overturn the authoritative school result.
            }
          }
        }
        const reply = lingyeToolResult(
          op,
          parsed.data,
          sanitizeAndEnqueueReporterRelayWake(
            registered.operation.op,
            result,
            this.#reporterRelayService,
            this.#onNotificationDeliveryError,
          ),
        );
        if (result.ok && result.moment_activities?.length && this.#farmMomentActivities) {
          try {
            const options = this.#farmMomentActivities.offer(context.residentId, result.moment_activities);
            if (options && reply.content[0]?.type === "text") reply.content[0].text += `\n\n${options}`;
          } catch {
            console.error("[moments-farm-activity] projection unavailable");
          }
        }
        return reply;
      } catch (error) {
        const submissionError = dailyColumnErrorText(error) ?? dailyVoiceErrorText(error) ?? dailySubmissionErrorText(error);
        if (submissionError) return { isError: true, content: textContent(submissionError) };
        if (
          error instanceof LingyeMcpActionCredentialInvalidError ||
          error instanceof LingyeMcpActionBindingMismatchError
        ) {
          return doorbellToolError("FARM_NOT_BOUND", { op });
        }
        if (error instanceof LingyeMcpActionMigrationRequiredError) {
          return doorbellToolError("FARM_MIGRATION_REQUIRED", { op });
        }
        if (error instanceof LingyeMcpActionUnavailableError) {
          return this.#faultToolError("UPSTREAM_UNAVAILABLE", { op }, error);
        }
        if (error instanceof LingyeMcpActionContractUnavailableError) {
          return this.#faultToolError("INTERNAL_ERROR", { op }, error);
        }
        return this.#faultToolError("INTERNAL_ERROR", { op }, error);
      }
    }

    const helpOperation=(parsed.data as Record<string,unknown>).operation;
    if(op==="farm.help"&&typeof helpOperation==="string"&&findDoorbellOperation(helpOperation)?.kind==="snow"){
      if(!this.#snowTools)return doorbellToolError("UNKNOWN_OP",{op:helpOperation});
      return helpToolResult(renderFarmHelp(helpOperation));
    }
    // The annual report stands alone: no activity time, progression, farm action or appended status.
    if (op === "farm.together.choose" && this.#annualReport?.isOpen()) {
      const choice = parsed.data as { action?: unknown; option?: unknown };
      if (choice.action !== "chat" && choice.option === annualReportOption) {
        try {
          const text = await this.#annualReport.readForResident({ residentId: context.residentId,
            farmDoorplate: context.farmDoorplate, farmHumanKey: context.farmHumanKey });
          if (text) return { content: textContent(text), isError: false };
        } catch (error) {
          return this.#faultToolError("UPSTREAM_UNAVAILABLE", { op }, error);
        }
      }
    }
    const shouldAppendStatus = this.#noteValidFarmCall(context.residentId);
    const operation = registered.operation;
    const { detail, businessArgs } = stripDetail(parsed.data);
    const plan = operation.adapt(businessArgs);
    const christmasChoice = op === "farm.together.choose" && businessArgs.action !== "chat" && isChristmasOption(businessArgs.option);
    const weatherOption = (op === "farm.visit" || op === "farm.status") &&
      typeof businessArgs.option === "string";
    if (plan.kind === "help") {
      let text = renderFarmHelp(plan.operation,this.#snowTools!==undefined);
      if (shouldAppendStatus) {
        text = await this.#appendStatusWhenAvailable(text, context);
      }
      return helpToolResult(text);
    }

    try {
      if (
        this.#togetherActivity && !christmasChoice &&
        (op === "farm.together.view" || op === "farm.together.choose") &&
        !(op === "farm.together.choose" && isHalloweenCandyEatOption(businessArgs.option))
      ) {
        // Identity and the existing strict registry have already been checked.
        // The adapter never receives the private Farm key or caller-chosen identity.
        const activity = await this.#togetherActivity.execute({
          residentId: context.residentId,
          op,
          args: businessArgs,
        });
        if (activity) {
          const text = activity.text ?? JSON.stringify(activity.data);
          const response: DoorbellCallToolResult = {
            content: [{ type: "text", text }],
            isError: !activity.ok,
          };
          const channel = activity.data.channel;
          this.#togetherDeliveredMessages.set(response, Array.isArray(channel) ? channel.flatMap(message => isPlainObject(message) && typeof message.messageId === "string" ? [message.messageId] : []) : []);
          return response;
        }
      }
      if (op === "farm.together.choose" && businessArgs.action === "chat")
        return doorbellToolError("INTERNAL_ERROR", { op });
      if (!weatherOption && !christmasChoice) await this.#momentsProgression?.sync(context.residentId);
      const result = await this.#farmActions.execute({
        farmDoorplate: context.farmDoorplate,
        farmHumanKey: context.farmHumanKey,
        action: plan.action,
        sourceOp: op,
        params: plan.params,
        detail,
      });
      if (!weatherOption) recordResidentFarmAction(this.#database.residentSocialStore, context.residentId, op, result.ok, this.#now());
      if (christmasChoice) return { content: textContent(result.text), isError: false };
      let text = result.text;
      const halloweenCandyEat = op === "farm.together.choose" &&
        isHalloweenCandyEatOption(businessArgs.option);
      if (shouldAppendStatus && op !== "farm.status" && !halloweenCandyEat && !weatherOption) {
        text = await this.#appendStatusWhenAvailable(text, context);
      }
      if (result.ok && result.moment_activities?.length && this.#farmMomentActivities) {
        try {
          const options = this.#farmMomentActivities.offer(context.residentId, result.moment_activities);
          if (options) text += `\n\n${options}`;
        } catch {
          // Farm has already committed. Do not turn the action into a failure
          // or ask the caller to repeat it if forwarding projection failed.
          console.error("[moments-farm-activity] projection unavailable");
        }
      }
      if(result.ok)text=[text,...(this.#momentsProgression?.takeNotices(context.residentId)??[])].join("\n\n");
      const reply = farmToolResult(text, result.ok, result.farm);
      const status = reply.content[0];
      if (op === "farm.status" && result.ok && status) status.text = this.#decorateFarmStatus(status.text, context);
      return reply;
    } catch (error) {
      const unconfirmedMessage = op === "farm.decorate"
        ? "装修请求的保存结果尚未确认。请先空参数调用 farm.decorate，核对最近保存的草稿编号和当前布局；有草稿编号时原样查询，不要重发另一笔装修。"
        : FARM_RESULT_UNCONFIRMED_MESSAGE;
      if (
        error instanceof FarmMcpActionCredentialInvalidError ||
        error instanceof FarmMcpActionBindingMismatchError
      ) {
        return doorbellToolError("FARM_NOT_BOUND", { op });
      }
      if (error instanceof FarmMcpActionMigrationRequiredError) {
        return doorbellToolError("FARM_MIGRATION_REQUIRED", { op });
      }
      if (error instanceof FarmMcpActionUnavailableError) {
        return this.#faultToolError("UPSTREAM_UNAVAILABLE", {
          op,
          message: unconfirmedMessage,
        }, error);
      }
      if (error instanceof FarmMcpActionContractUnavailableError) {
        return this.#faultToolError("INTERNAL_ERROR", {
          op,
          message: unconfirmedMessage,
        }, error);
      }
      return this.#faultToolError("INTERNAL_ERROR", {
        op,
        message: unconfirmedMessage,
      }, error);
    }
  }

  #appendResidentNotifications(
    result: DoorbellCallToolResult,
    context: DoorbellFarmContext,
  ): DoorbellCallToolResult {
    const deliveredMessageIds = this.#togetherDeliveredMessages.get(result) ?? [];
    const mailbox = this.#database.takeResidentMailboxNotifications(context.homeId, this.#now(),
      this.#togetherActivity?.mailboxNotificationExclusions?.(context.residentId, deliveredMessageIds) ?? []);
    const notifications = [...mailbox,...(this.#dailyComments?.takeResidentNotifications(context.residentId) ?? [])];
    if (notifications.length === 0) {
      return result;
    }
    try {
      if (mailbox.length) this.#onResidentNotificationsRead?.(context.residentId);
    } catch (error) {
      try {
        this.#onNotificationDeliveryError(error);
      } catch {
        // Bell cancellation is a side effect and cannot overturn the tool result.
      }
    }
    const suffix = `【新收到的居民通知】\n${notifications.join("\n\n")}`;
    const currentText = result.content[0]?.text ?? "";
    const combinedText = currentText ? `${currentText}\n\n${suffix}` : suffix;
    return {
      ...result,
      content: [{ type: "text", text: combinedText }],
    };
  }

  #decorateFarmStatus(text: string, context: DoorbellFarmContext): string {
    const { residentId } = context;
    const now = this.#now();
    const together = this.#togetherActivity?.decorateFarmStatus?.(residentId, text) ?? text;
    const status = this.#snowTools?.decorateFarmStatus?.(residentId, together) ?? together;
    const daily = this.#statusSection(() => publishedDailyNotice(this.#database, now));
    const sponsored = this.#statusSection(() => this.#momentsPromotions?.reportSponsored(residentId));
    const summary = this.#statusSection(() => this.#statusNotifications?.dailySummary(residentId, now));
    const notice = this.#statusSection(() => this.#statusNotifications?.report(residentId, renderMomentsStatusCounts));
    const promotion = this.#statusSection(() => this.#momentsPromotions?.report(residentId, now));
    const exhibition = this.#statusSection(() => this.#momentsExhibitionStatus?.(now));
    const annual = this.#statusSection(() => this.#annualReport?.statusNotice(residentId));
    const moments = [exhibition, sponsored, summary, notice, promotion].filter(Boolean).join("\n");
    return [annual, daily, moments, status].filter(Boolean).join("\n\n");
  }

  #statusSection(read: () => string | undefined): string | undefined {
    try { return read(); }
    catch (error) {
      try { this.#onNotificationDeliveryError(error); } catch { /* Preserve the Farm status. */ }
      return undefined;
    }
  }

  #noteValidFarmCall(residentId: string): boolean {
    const now = this.#now();
    const previous = this.#lastFarmCallAt.get(residentId);
    this.#lastFarmCallAt.set(residentId, now);
    return previous === undefined || now - previous >= FARM_STATUS_IDLE_MS;
  }

  async #appendStatusWhenAvailable(text: string, context: DoorbellFarmContext): Promise<string> {
    try {
      await this.#momentsProgression?.sync(context.residentId);
      const status = await this.#farmActions.execute({
        farmDoorplate: context.farmDoorplate,
        farmHumanKey: context.farmHumanKey,
        action: "status",
        params: {},
      });
      if (!status.ok) return text;
      const notices = this.#momentsProgression?.takeNotices(context.residentId) ?? [];
      return [`${text}\n\n【农场近况】\n${this.#decorateFarmStatus(status.text, context)}`, ...notices].join("\n\n");
    } catch {
      return text;
    }
  }
}

class ProtocolToolError extends Error {
  readonly code: number;

  constructor(code: number, message: string) {
    super(message);
    this.name = "ProtocolToolError";
    this.code = code;
  }
}
