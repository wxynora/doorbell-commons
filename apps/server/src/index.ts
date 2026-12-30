import { christmasClient } from "./christmas/client.js";
import {registerFarmNeighborhoodRoutes} from "./farm-neighborhood/routes.js";
import {FarmNeighborhoodClient} from "./farm-neighborhood/client.js";
import { MomentsPromotionClient } from "./moments/promotion-client.js";
import { MomentsProgressionClient } from "./moments/progression-client.js";
import { MomentsProgressionService } from "./moments/progression-service.js";
import { GameActivitySource } from "./moments/game-activity-source.js";
import { MainActivitySource } from "./moments/main-activity-source.js";
import { FarmActivitySource } from "./moments/farm-activity-source.js";
import { ActivityRecovery, FarmActivityRecoveryClient } from "./moments/activity-recovery.js";
import { MomentsRaffleFarmClient, MomentsRaffleScheduler } from "./moments/raffle.js";
import { LedgerExhibitionFarmClient, LedgerExhibitionSettlement } from "./moments/ledger-exhibition-rewards.js";
import { MomentsAgentActions } from "./moments/agent-actions.js";
import { MomentsToolOptions } from "./moments/tool-options.js";
import { AnnualReportFarmClient } from "./annual-report/client.js";
import { AnnualReportService } from "./annual-report/service.js";
import { MomentsTool } from "./moments/tool.js";
import { MomentsGiftService } from "./moments/gift-service.js";
import { MomentsFarmGiftClient } from "./moments/farm-gift-client.js";
import { includeSmallSubmissionBatch } from "./daily-submissions/service.js";
import { DailyColumnImageService } from "./daily-column-images/service.js";
import { columnImageGenerator } from "./daily-column-images/gateway-client.js";
import { parseLingyeDailyColumnImagePrompts } from "@doorbell/protocol";
import { DailyFarmService } from "./daily-farm/service.js";
import { farmFactSource } from "./daily-farm/farm-client.js";
import { createTogetherStartup } from "./together/startup.js";
import { snowTournamentResponseSchema } from "@doorbell/protocol";
import { loungeDisplayName } from "./lounge-display-name.js";
import { tournamentEngine, projectTournamentBattle } from "./together/tournament/engine-adapter.js";
import { SnowTournamentFarmEconomy } from "./together/tournament/farm-economy-client.js";
import { TogetherRewardClient } from "./together/reward-client.js";
import { SecurityPatrolDeliveryService } from "./security-patrol/service.js";
import { FarmSecurityPatrolClient } from "./security-patrol/client.js";
import { renderPatrolNotice } from "./security-patrol/copy.js";
import { registerGlimmerEditorRoutes } from "./glimmer-editor/routes.js";
import { LoungeGachaClient } from "./lounge-gacha/gacha-client.js";
import { registerLoungeGachaRoutes } from "./lounge-gacha/gacha-routes.js";
import { LoungeScratchcardClient } from "./lounge-scratchcard/client.js";
import { registerLoungeScratchcardRoutes } from "./lounge-scratchcard/routes.js";
import { launchLounge } from "./lounge-launch.js";
import { registerLoungeGameRoutes } from "./games/lounge-game-routes.js";
import { createFaultReports } from "./fault-reports/collector.js";
import { ActivityReminderService } from "./activity-reminder-service.js";
import { FarmDecorationClient } from "./farm-decoration-client.js";
import { MysteryMerchantNightService } from "./mystery-merchant-night-service.js";
import { MysteryMerchantReminderService } from "./mystery-merchant-reminder-service.js";
import { buildApp } from "./app.js";
import { dailyDocumentFromEdition, lingyeDailyEditionPublishSchema } from "@doorbell/protocol";
import { DailyMaterialService } from "./daily-materials/material-service.js";
import { FarmMaterialClient } from "./daily-materials/farm-client.js";
import { BellAccessService } from "./bell-access-service.js";
import { BellService } from "./bell-service.js";
import { BrowserPushService } from "./browser-push-service.js";
import { CareerExamReminderService } from "./career-exam-reminder-service.js";
import { CommunityDatabase } from "./community-database.js";
import { readDoorbellServerConfig } from "./config.js";
import { ConstableInterviewDeliveryService } from "./constable-interview-delivery-service.js";
import { FarmActionListAuthority } from "./farm-action-list-authority.js";
import { FarmActionListAuthorityClient } from "./farm-action-list-authority-client.js";
import { FarmActionListScheduler } from "./farm-action-list-scheduler.js";
import { FarmActionListService } from "./farm-action-list-service.js";
import { FarmHumanBulletinClient } from "./farm-bulletin-client.js";
import { FarmHumanCatalogClient } from "./farm-catalog-client.js";
import { FarmConstableInterviewClient } from "./farm-constable-interview-client.js";
import { FarmCreationClient } from "./farm-creation-client.js";
import { FarmHumanCropCodexActionClient } from "./farm-crop-codex-action-client.js";
import { FarmDirectoryClient } from "./farm-directory-client.js";
import { FarmHumanExpeditionActionClient } from "./farm-expedition-action-client.js";
import { FarmHarvestRequestService } from "./farm-harvest-request-service.js";
import { FarmHumanClient } from "./farm-human-client.js";
import { FarmHumanKitchenClient } from "./farm-kitchen-client.js";
import { FarmHumanKitchenCookClient } from "./farm-kitchen-cook-client.js";
import { FarmHumanKitchenInventoryActionClient } from "./farm-kitchen-inventory-action-client.js";
import { FarmHumanKitchenPurchaseClient } from "./farm-kitchen-purchase-client.js";
import { FarmHumanKitchenShopRefreshClient } from "./farm-kitchen-shop-refresh-client.js";
import { FarmLingyeClient } from "./farm-lingye-client.js";
import { FarmHumanMarketActionClient } from "./farm-market-action-client.js";
import { FarmHumanNeighborhoodMessageActionClient } from "./farm-neighborhood-message-action-client.js";
import { FarmHumanOriginalPlantActionClient } from "./farm-original-plant-action-client.js";
import { FarmPlantRequestService } from "./farm-plant-request-service.js";
import { FarmPurchaseRequestService } from "./farm-purchase-request-service.js";
import { FarmHumanRanchResidentActionClient } from "./farm-ranch-action-client.js";
import { FarmHumanRanchClient } from "./farm-ranch-client.js";
import { FarmHumanRanchCollectionClient } from "./farm-ranch-collection-client.js";
import { FarmHumanRanchDecorationActionClient } from "./farm-ranch-decoration-action-client.js";
import { FarmHumanRanchInteractionActionClient } from "./farm-ranch-interaction-action-client.js";
import { FarmRewardClient } from "./farm-reward-client.js";
import { FarmHumanFarmSettingsActionClient } from "./farm-settings-action-client.js";
import { FarmHumanSmeltingActionClient } from "./farm-smelting-action-client.js";
import { HomeWeatherEngine } from "./home-weather-engine.js";
import { LingyeDailyService } from "./lingye-daily-service.js";
import { LingyeDailyVoiceService } from "./lingye-daily-voice-service.js";
import { DailyColumnService, columnIssueDate } from "./daily-columns/service.js";
import { DailyColumnFarmClient } from "./daily-columns/farm-client.js";
import { dailyColumnProfiles, dailyColumnsStartDate, dailyColumnsEnabledFor } from "./daily-columns/config.js";
import { dailyColumnCopy } from "./daily-columns/copy.js";
import { LingyeDailyCommentsService } from "./lingye-daily-comments-service.js";
import { DailyPollStore } from "./daily-polls/store.js";
import { LingyeDailyRewardClient } from "./lingye-daily-reward-client.js";
import { LingyeDailyWeatherClient } from "./lingye-daily-weather.js";
import { LingyeNotificationDeliveryService, MailboxService } from "./mailbox-service.js";
import { LoungeService } from "./lounge-service.js";
import { McpAccessService } from "./mcp-access-service.js";
import { FarmMcpActionClient } from "./mcp-farm-action-client.js";
import { FarmMcpMigrationClient } from "./mcp-farm-migration-client.js";
import { LingyeMcpActionClient } from "./mcp-lingye-action-client.js";
import { DoorbellMcpRuntime } from "./mcp-runtime.js";
import { FarmHumanQixiMemorialClient } from "./qixi-memorial-client.js";
import { FarmMidAutumnClient } from "./mid-autumn-client.js";
import { FarmHalloweenClient } from "./halloween/client.js";
import { OneBotGroupMembershipClient } from "./qq-group-membership.js";
import { RegistrationAuthService } from "./registration-auth.js";
import { ReporterDailyScheduler } from "./reporter-daily-scheduler.js";
import { ReporterRelayFarmClient } from "./reporter-relay-farm-client.js";
import { reporterRelayRenderer } from "./reporter-relay-renderer.js";
import { ReporterRelayService } from "./reporter-relay-service.js";
import { SharedMemeBackendService } from "./shared-meme-backend-service.js";
import { SharedMemeService } from "./shared-meme-service.js";

const serverConfig = readDoorbellServerConfig();
const faultReports = createFaultReports(serverConfig.databasePath);
const database = new CommunityDatabase(serverConfig.databasePath);
const momentsStore = database.createMomentsStore();
const ledgerExhibitionSettlement = new LedgerExhibitionSettlement(momentsStore.ledgerExhibition,
  new LedgerExhibitionFarmClient({
    apiBaseUrl: serverConfig.farmApiBaseUrl,
    serviceToken: serverConfig.farmServiceToken,
    requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  }), error => {
    process.stderr.write(`[moments-ledger-exhibition] ${error instanceof Error ? error.message : "settlement pending"}\n`);
  });
const momentsProgression = new MomentsProgressionService(momentsStore,new MomentsProgressionClient({
  apiBaseUrl:serverConfig.farmApiBaseUrl,serviceToken:serverConfig.farmServiceToken,
  requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs,
}),Date.now,()=>process.stderr.write("[moments-progression] settlement pending\n"));
momentsStore.setProgressionSync(residentId=>momentsProgression.sync(residentId));
const momentsGifts = new MomentsGiftService(momentsStore, new MomentsFarmGiftClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl, serviceToken: serverConfig.farmServiceToken,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
}));
const groupMembership = new OneBotGroupMembershipClient({
  apiBaseUrl: serverConfig.oneBotApiBaseUrl,
  apiToken: serverConfig.oneBotApiToken,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  snapshotStore: database,
});
const farmDirectory = new FarmDirectoryClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
});
const farmCreator = new FarmCreationClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmHumanReader = new FarmHumanClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmExpeditionActioner = new FarmHumanExpeditionActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmCatalogReader = new FarmHumanCatalogClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmBulletinReader = new FarmHumanBulletinClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmConstableInterviewClient = new FarmConstableInterviewClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmKitchenReader = new FarmHumanKitchenClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmKitchenPurchaser = new FarmHumanKitchenPurchaseClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmDecorationClient = new FarmDecorationClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmKitchenCooker = new FarmHumanKitchenCookClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmKitchenInventoryActioner = new FarmHumanKitchenInventoryActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmKitchenShopRefresher = new FarmHumanKitchenShopRefreshClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmOriginalPlantActioner = new FarmHumanOriginalPlantActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmCropCodexActioner = new FarmHumanCropCodexActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmSmeltingActioner = new FarmHumanSmeltingActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmRanchReader = new FarmHumanRanchClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmRanchResidentActioner = new FarmHumanRanchResidentActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmRanchCollector = new FarmHumanRanchCollectionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmRanchDecorationActioner = new FarmHumanRanchDecorationActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmRanchInteractionActioner = new FarmHumanRanchInteractionActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmNeighborhoodMessageActioner = new FarmHumanNeighborhoodMessageActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmMarketActioner = new FarmHumanMarketActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmSettingsActioner = new FarmHumanFarmSettingsActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmLingyeReader = new FarmLingyeClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmQixiMemorialReader = new FarmHumanQixiMemorialClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const midAutumnClient = new FarmMidAutumnClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const halloweenClient = new FarmHalloweenClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmActionListAuthorityReader = new FarmActionListAuthorityClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
let disconnectRealtimeResident = (_residentId: string): void => undefined;
const registrationAuth = new RegistrationAuthService({
  database,
  farmDirectory,
  farmCreator,
  farmCatalogReader,
  farmShopOpener: farmCatalogReader,
  farmBulletinReader,
  farmHumanReader,
  farmExpeditionActioner,
  farmKitchenReader,
  farmKitchenShopOpener: farmKitchenReader,
  farmKitchenPurchaser,
  farmDecorationClient,
  farmKitchenCooker,
  farmKitchenInventoryActioner,
  farmKitchenShopRefresher,
  farmOriginalPlantActioner,
  farmCropCodexActioner,
  farmSmeltingActioner,
  farmLingyeReader,
  farmQixiMemorialReader,
  midAutumnClient,
  farmConstableInterviewReader: farmConstableInterviewClient,
  farmConstableInterviewActioner: farmConstableInterviewClient,
  farmConstableInterviewPublicNoticeOpener: farmConstableInterviewClient,
  farmRanchReader,
  farmRanchResidentActioner,
  farmRanchCollector,
  farmRanchDecorationActioner,
  farmRanchInteractionActioner,
  farmNeighborhoodMessageActioner,
  farmMarketActioner,
  farmSettingsActioner,
  groupMembership,
  groupId: serverConfig.qqGroupId,
  farmHumanUiBaseUrl: serverConfig.farmHumanUiBaseUrl,
  onMembershipRevoked: (residentId) => disconnectRealtimeResident(residentId),
});
const farmRewardGranter = new FarmRewardClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const reportBellError = (error: unknown): void => {
  process.stderr.write(`[doorbell-bell] ${error instanceof Error ? error.name : "UnknownError"}\n`);
};
const reportMcpNotificationError = (error: unknown): void => {
  process.stderr.write(
    `[doorbell-mcp-notification] ${error instanceof Error ? error.name : "UnknownError"}\n`,
  );
};
const sharedMemeService = new SharedMemeService({ databasePath: serverConfig.databasePath });
const reportConstableInterviewMailError = (error: unknown): void => {
  process.stderr.write(
    `[doorbell-constable-interview-mail] ${error instanceof Error ? error.name : "UnknownError"}\n`,
  );
};
const reportBrowserPushError = (error: unknown): void => {
  process.stderr.write(
    `[doorbell-browser-push] ${error instanceof Error ? error.name : "UnknownError"}\n`,
  );
};
let securityPatrolDeliveryService: SecurityPatrolDeliveryService | undefined;
const bellService = new BellService({
  database,
  registrationAuth,
  heartbeatIntervalMs: serverConfig.bellHeartbeatIntervalMs,
  replayIntervalMs: serverConfig.bellReplayIntervalMs,
  getSharedMemeLibraryVersion: () => sharedMemeService.getMetadata().library_version,
  onError: reportBellError,
  beforeReplay: residentId=>securityPatrolDeliveryService?.sync(residentId)??Promise.resolve(),
});
const momentsActions = new MomentsAgentActions({ store: momentsStore, gifts: momentsGifts,
  promotionFarm: new MomentsPromotionClient({ apiBaseUrl: serverConfig.farmApiBaseUrl,
    serviceToken: serverConfig.farmServiceToken, requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs }),
});
const momentsOptions = new MomentsToolOptions(momentsStore, momentsActions);
const gameActivity = new GameActivitySource(momentsStore, momentsOptions, reportBellError);
const loungeRuntime = launchLounge(process.env.DOORBELL_LOUNGE_CONFIG, {
  gameActivity,
  humanName: async residentId => {
    const community=database.findActiveHumanCommunityByResidentId(residentId);
    if(!community || !community.farmBinding.farmHumanKey) throw new Error("player_not_active");
    const catalog=await farmCatalogReader.readCatalog({farmDoorplate:community.farmBinding.farmDoorplate,farmHumanKey:community.farmBinding.farmHumanKey});
    if(catalog.data.settings.status!=="available" || !catalog.data.settings.human_name) throw new Error("human_name_unavailable");
    return catalog.data.settings.human_name;
  },
  database, registrationAuth, bell: bellService, onError: reportBellError,
  farm: {apiBaseUrl: serverConfig.farmApiBaseUrl, serviceToken: serverConfig.farmServiceToken, requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs},
});
const loungeService = loungeRuntime?.lounge ?? new LoungeService({
  database,
  registrationAuth,
  store: database.loungeStore,
  gameTables: database.loungeGameTableStore,
});
const bellAccessService = new BellAccessService({
  database,
  registrationAuth,
  bellService,
  bellEndpoint: new URL("/api/bell/stream", serverConfig.mcpEndpoint).toString(),
});
const reporterRelayService = new ReporterRelayService({
  database,
  bellService,
  renderer: reporterRelayRenderer,
  onEvent: (event) => {
    process.stdout.write(
      `[doorbell-reporter-relay] event=${event.event} issue_date=${event.issueDate} stage=${event.stage} status=${event.status}\n`,
    );
  },
});
const reporterRelayFarm = new ReporterRelayFarmClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const columnsStartDate=dailyColumnsStartDate(process.env);
const usesDailyColumns=(date:string)=>dailyColumnsEnabledFor(date,columnsStartDate);
const generatedFarm=new DailyFarmService({database:database.lingyeDailyStore.database,enabled:usesDailyColumns,
  source:farmFactSource({apiBaseUrl:serverConfig.farmApiBaseUrl,serviceToken:serverConfig.farmServiceToken,
    requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs})});
let dailyColumnsService: DailyColumnService | undefined;
const dailyMaterials = new DailyMaterialService({
  database: database.lingyeDailyStore.database,
  farm: new FarmMaterialClient({apiBaseUrl:serverConfig.farmApiBaseUrl,serviceToken:serverConfig.farmServiceToken,
    requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs}),
  legacyDocument: (edition, issueDate) => dailyDocumentFromEdition(lingyeDailyEditionPublishSchema.parse(edition), issueDate),
});
const reporterDailyScheduler = new ReporterDailyScheduler({
  usesColumns:usesDailyColumns,
  autoIncludeSubmissions:date=>usesDailyColumns(date) && includeSmallSubmissionBatch(generatedFarm.editor,date,Date.now()),
  farm: reporterRelayFarm,
  relay: reporterRelayService,
  pruneMaterials: () => { dailyMaterials.prune(); dailyColumnsService?.prune(); },
  dispatchColumns: async date => { await dailyColumnsService?.reconcile(date); },
  onError: (error) => {
    process.stderr.write(
      `[doorbell-reporter-daily] ${error instanceof Error ? error.name : "UnknownError"}\n`,
    );
  },
  onEvent: (event) => {
    process.stdout.write(
      `[doorbell-reporter-daily] event=${event.event} issue_date=${event.issueDate}${event.stage ? ` stage=${event.stage}` : ""}${event.status ? ` status=${event.status}` : ""}\n`,
    );
  },
});
reporterDailyScheduler.start();
const browserPushService = serverConfig.browserPush
  ? new BrowserPushService({
      config: serverConfig.browserPush,
      database,
      registrationAuth,
      requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
      onError: reportBrowserPushError,
    })
  : undefined;
const activityReminderService = new ActivityReminderService({
  database,
  ...(browserPushService ? { browserPushService,
    mysteryMerchantReminder: new MysteryMerchantReminderService({
      reader: farmCatalogReader, store: database.mysteryMerchantReminderStore, push: browserPushService,
    }),
  } : {}),
  registrationAuth,
  farmFieldReader: farmHumanReader,
  farmLingyeReader,
  farmCatalogReader,
  mysteryMerchantNight: new MysteryMerchantNightService({
    reader: farmCatalogReader, store: database.mysteryMerchantNightStore, bell: bellService,
  }),
  onError: reportBrowserPushError,
});
const farmPurchaseRequestService = new FarmPurchaseRequestService({
  database,
  bellNotifier: bellService,
});
const farmHarvestRequestService = new FarmHarvestRequestService({
  database,
  bellNotifier: bellService,
});
const farmPlantRequestService = new FarmPlantRequestService({
  database,
  bellNotifier: bellService,
});
const farmActionListAuthority = new FarmActionListAuthority({
  actionListStateReader: farmActionListAuthorityReader,
  fieldReader: farmHumanReader,
  catalogReader: farmCatalogReader,
  kitchenReader: farmKitchenReader,
});
const farmActionListService = new FarmActionListService({
  database,
  authority: farmActionListAuthority,
  bellNotifier: bellService,
  profileResolver: {
    resolve: async (residentId) => {
      await registrationAuth.confirmCurrentResidentMembership(residentId);
      const community = database.findActiveHumanCommunityByResidentId(residentId);
      const farmHumanKey = community?.farmBinding.farmHumanKey;
      if (!community || !farmHumanKey) {
        throw new Error("The scheduled farm action list resident is not active");
      }
      const catalog = await farmCatalogReader.readCatalog({
        farmDoorplate: community.farmBinding.farmDoorplate,
        farmHumanKey,
      });
      const humanName =
        catalog.data.settings.status === "available"
          ? catalog.data.settings.human_name?.trim()
          : undefined;
      if (!humanName) throw new Error("The scheduled farm action list has no Human name");
      return {
        humanName,
        profile: {
          residentId,
          homeId: community.home.homeId,
          farmDoorplate: community.farmBinding.farmDoorplate,
          farmHumanKey,
        },
      };
    },
  },
});
const farmActionListScheduler = new FarmActionListScheduler({
  store: database,
  sender: farmActionListService,
  onError: reportBellError,
});
farmActionListScheduler.start();
const mailboxService = new MailboxService({
  database,
  farmRewardGranter,
});
securityPatrolDeliveryService=new SecurityPatrolDeliveryService({
  database,mailbox:mailboxService,bell:bellService,render:renderPatrolNotice,
  client:new FarmSecurityPatrolClient({apiBaseUrl:serverConfig.farmApiBaseUrl,
    serviceToken:serverConfig.farmServiceToken,requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs}),
});
const lingyeNotificationDeliveryService = new LingyeNotificationDeliveryService({
  database,
  mailbox: mailboxService,
  bell: bellService,
});
const sharedMemeBackendService = new SharedMemeBackendService({
  database,
  registrationAuth,
});
const constableInterviewSignupMailService = new ConstableInterviewDeliveryService({
  database, registrationAuth, farmInterviews: farmConstableInterviewClient,
  candidateWake: { store: database.constableInterviewCandidateWakeStore, bell: bellService },
  mailboxService, onError: reportConstableInterviewMailError,
  ...(browserPushService ? { browserPush: { service: browserPushService, receipts: database.constableInterviewPushStore } } : {}),
});
constableInterviewSignupMailService?.start();
disconnectRealtimeResident = (residentId): void => {
  bellService.disconnectResident(residentId);
  loungeService.disconnectResident(residentId);
};
const farmMcpMigration = new FarmMcpMigrationClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const farmMcpActions = new FarmMcpActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const lingyeMcpActions = new LingyeMcpActionClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  serviceToken: serverConfig.farmServiceToken,
});
const careerExamReminderService = new CareerExamReminderService({
  database,
  mailboxService,
  bellService,
  ...(browserPushService ? { browserPushService } : {}),
  registrationAuth,
  lingyeActions: lingyeMcpActions,
  onError: reportBellError,
});
const dailyVoiceService = new LingyeDailyVoiceService({ database, farm: reporterRelayFarm, bell: bellService,
  onSyncError: error => process.stderr.write(`[doorbell-daily-voice] ${error instanceof Error ? error.name : "UnknownError"}\n`),
});
const dailyColumnImages=new DailyColumnImageService({database:database.lingyeDailyStore.database,
  generate:columnImageGenerator({url:process.env.LINGYE_DAILY_COLUMN_IMAGE_URL,token:serverConfig.lingyeDailyPublishToken}),
  parsePrompts:parseLingyeDailyColumnImagePrompts,
  onError:error=>process.stderr.write(`[doorbell-daily-image] ${error instanceof Error ? error.name : "UnknownError"}\n`),
});
dailyColumnImages.store.recoverInterrupted();
void dailyColumnImages.process(columnIssueDate(Date.now()));
dailyColumnsService = new DailyColumnService({database:database.lingyeDailyStore.database,
  profiles:dailyColumnProfiles(process.env), startsOn:columnsStartDate, materials:dailyMaterials, images:dailyColumnImages,
  farm:new DailyColumnFarmClient({apiBaseUrl:serverConfig.farmApiBaseUrl,serviceToken:serverConfig.farmServiceToken,
    requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs}), bell:bellService, copy:dailyColumnCopy,
  onError:error=>process.stderr.write(`[doorbell-daily-column] ${error instanceof Error ? error.name : "UnknownError"}\n`),
});
bellService.addWakeSource(dailyColumnsService.wakeSource);
void dailyColumnsService.reconcile(columnIssueDate(Date.now())).catch(error=>
  process.stderr.write(`[doorbell-daily-column] ${error instanceof Error ? error.name : "UnknownError"}\n`));
const momentsRaffles = database.createMomentsRaffles(momentsStore, new MomentsRaffleFarmClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl, serviceToken: serverConfig.farmServiceToken,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
}));
const raffleScheduler = new MomentsRaffleScheduler(momentsRaffles, error => {
  process.stderr.write(`[moments-raffle] ${error instanceof Error ? error.name : "UnknownError"}\n`);
});
momentsStore.setRaffleBarrier({ freezeDue: (now, id) => momentsRaffles.freezeDue(now,id), wake: () => raffleScheduler.wake(), snapshotForReadablePost: id => momentsRaffles.snapshotForReadablePost(id) });
const farmMomentActivities = new FarmActivitySource(momentsStore, momentsOptions);
const activityRecovery = new ActivityRecovery(momentsStore, new FarmActivityRecoveryClient({
  apiBaseUrl: serverConfig.farmApiBaseUrl, serviceToken: serverConfig.farmServiceToken,
  requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
}), farmMomentActivities);
const momentsTools = new MomentsTool(momentsActions, momentsOptions, {
  recovery: activityRecovery, raffles: momentsRaffles, raffleScheduler, progression: momentsProgression,
});
const mainActivity = new MainActivitySource(momentsStore, momentsTools, reportBellError);
const dailyCommentsService = new LingyeDailyCommentsService({database,farm:reporterRelayFarm,mainActivity});
const dailyPolls = new DailyPollStore(database.lingyeDailyStore.database);
const snowTournamentEligible = (residentId: string) => Boolean(database.findTogetherIdentity(residentId));
const snowTournamentFirstOpenAt = process.env.SNOW_TOURNAMENT_FIRST_REGISTRATION_OPEN_AT;
const snowTournament = database.createSnowTournamentDomain({
  mainActivity,
  identity: { requireActive: async (residentId) => {
    const identity = database.findTogetherIdentity(residentId);
    if (!identity) throw new Error("resident_not_eligible");
    return { id: residentId, name: identity.residentName };
  } },
  displayName: loungeDisplayName,
  parsePublic: (value) => snowTournamentResponseSchema.parse(value),
  economy: new SnowTournamentFarmEconomy({
    apiBaseUrl: serverConfig.farmApiBaseUrl, serviceToken: serverConfig.farmServiceToken,
    requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  }),
  runtime: {
    ...(snowTournamentFirstOpenAt ? { season: {
      firstRegistrationOpenAt: snowTournamentFirstOpenAt, rulesVersion: tournamentEngine.rulesVersion, title: "雪堡锦标赛",
    } } : {}),
    engine: tournamentEngine,
    projectBattle: projectTournamentBattle,
    isEligible: snowTournamentEligible,
    registrationBell: { isEligible: snowTournamentEligible, notify: (residentId) => bellService.notifyResident(residentId) },
    playerSignals: {
      eligible: snowTournamentEligible,
      notify: (residentId) => bellService.notifyResident(residentId),
      cancelled: (residentId, wakeId) => bellService.notifyWakeCancelled(residentId, wakeId),
    },
  },
});
if (snowTournament.registrationWakeSource) bellService.addWakeSource(snowTournament.registrationWakeSource);
if (snowTournament.teamWakeSource) bellService.addWakeSource(snowTournament.teamWakeSource);
if (snowTournament.playerWakeSource) bellService.addWakeSource(snowTournament.playerWakeSource);
if (snowTournament.resultWakeSource) bellService.addWakeSource(snowTournament.resultWakeSource);
const snowLive = database.createSnowLiveService();
const togetherStartup = createTogetherStartup({
  database, registrationAuth, mailbox: mailboxService, bell: bellService,
  rewards: new TogetherRewardClient({ apiBaseUrl: serverConfig.farmApiBaseUrl,
    serviceToken: serverConfig.farmServiceToken, requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs }),
  onError: reportBellError,
  onSnapshot: () => snowLive.notify(),
});
bellService.addWakeSource(togetherStartup.bell);
const refreshTogetherControl = () => { void togetherStartup.reconcile().catch(reportBellError); };
process.on("SIGUSR2", refreshTogetherControl);
const annualReport = new AnnualReportService({
  store: database.createAnnualReportStore(),
  farm: new AnnualReportFarmClient({ apiBaseUrl: serverConfig.farmApiBaseUrl,
    serviceToken: serverConfig.farmServiceToken, requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs }),
  moments: momentsStore,
  options: momentsOptions,
  residents: () => database.listActiveHumanCommunities().flatMap(({ resident, farmBinding }) => farmBinding.farmHumanKey === null ? []
    : [{ residentId: resident.residentId, farmDoorplate: farmBinding.farmDoorplate, farmHumanKey: farmBinding.farmHumanKey }]),
  onError: reportBellError,
});
annualReport.start();
const mcpRuntime = new DoorbellMcpRuntime({
  annualReport,
  momentsTools,
  momentsProgression,
  mainActivity,
  farmMomentActivities,
  statusNotifications: database.createMomentsStatusNotifications(momentsStore),
  momentsPromotions: momentsStore.promotions,
  momentsExhibitionStatus: now => {
    ledgerExhibitionSettlement.resume();
    return momentsStore.ledgerExhibition.status(now);
  },
  ...(snowTournament.tools ? { snowTools: snowTournament.tools } : {}),
  dailyMaterials,
  ...(loungeRuntime ? { loungeTools: loungeRuntime.tools } : {}),
  ...(faultReports ? { faultReports } : {}),
  database,
  registrationAuth,
  togetherActivity: togetherStartup.tool,
  farmActions: farmMcpActions,
  lingyeActions: lingyeMcpActions,
  careerExamReminders: careerExamReminderService,
  reporterRelayService,
  dailyVoice: dailyVoiceService,
  dailyColumns: dailyColumnsService,
  dailyComments: dailyCommentsService,
  dailyPolls,
  mcpEndpoint: serverConfig.mcpEndpoint,
  onNotificationDeliveryError: reportMcpNotificationError,
  onLingyeNotification: (notification, sourceResidentId) =>
    lingyeNotificationDeliveryService.deliver(notification, sourceResidentId),
  onResidentNotificationsRead: (residentId) => bellService.notifyResident(residentId),
});
const mcpAccessService = new McpAccessService({
  database,
  registrationAuth,
  farmMigration: farmMcpMigration,
  mcpEndpoint: serverConfig.mcpEndpoint,
  isRuntimeReady: async () =>
    serverConfig.mcpRuntimeReady && (await lingyeMcpActions.isRuntimeReady()),
});
const weatherEngine = new HomeWeatherEngine({ database });
const lingyeDailyRewards=new LingyeDailyRewardClient({
  apiBaseUrl:serverConfig.farmApiBaseUrl,
  serviceToken:serverConfig.farmServiceToken,
  requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs,
});
const lingyeDailyService = new LingyeDailyService({
  generatedFarm,
  columnImages:dailyColumnImages,
  database,
  voice: dailyVoiceService,
  columns: dailyColumnsService,
  publishToken: serverConfig.lingyeDailyPublishToken,
  farm:{apiBaseUrl:serverConfig.farmApiBaseUrl,serviceToken:serverConfig.farmServiceToken,
    requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs},
  reporterFlow:reporterRelayFarm,
  reporterRelay:reporterRelayService,
  weather: new LingyeDailyWeatherClient({
    apiBaseUrl: serverConfig.farmApiBaseUrl,
    serviceToken: serverConfig.farmServiceToken,
    requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  }),
  submissionRewards:lingyeDailyRewards,
  editorRewards:lingyeDailyRewards,
});
const app = buildApp({
  annualReport,
  momentsStore,
  momentsGifts,
  togetherBoard: togetherStartup,
  snowTournament: snowTournament.publicService,
  ...(snowTournament.battleRead ? { snowTournamentBattle: snowTournament.battleRead } : {}),
  snowLive,
  ...(faultReports ? { faultReports } : {}),
  groupId: serverConfig.qqGroupId,
  groupMembership,
  registrationAuth,
  farmActionListService,
  refreshFarmActionListSchedule: () => farmActionListScheduler.refresh(),
  farmHarvestRequestService,
  farmPlantRequestService,
  farmPurchaseRequestService,
  bellAccessService,
  bellService,
  ...(browserPushService ? { browserPushService } : {}),
  ...(activityReminderService ? { activityReminderService } : {}),
  sharedMemeBackendService,
  weatherEngine,
  lingyeDailyService,
  dailyMaterials,
  dailyComments: dailyCommentsService,
  dailyPolls,
  mailboxService,
  mcpAccessService,
  mcpRuntime,
  halloweenClient,
  christmasClient: christmasClient({
    apiBaseUrl: serverConfig.farmApiBaseUrl,
    requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
    serviceToken: serverConfig.farmServiceToken,
  }),
  loungeService,
  residentSocialStore: database.residentSocialStore,
  sharedMemeService,
  secureCookies: process.env.NODE_ENV === "production",
});
registerFarmNeighborhoodRoutes(app,{auth:registrationAuth,database,client:new FarmNeighborhoodClient({apiBaseUrl:serverConfig.farmApiBaseUrl,serviceToken:serverConfig.farmServiceToken,requestTimeoutMs:serverConfig.upstreamRequestTimeoutMs})});
registerGlimmerEditorRoutes(app, { auth: registrationAuth, ownerAccountId: process.env.DOORBELL_GLIMMER_EDITOR_ACCOUNT_ID ?? "", farm: { apiBaseUrl: serverConfig.farmApiBaseUrl, serviceToken: serverConfig.farmServiceToken, requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs } });
registerLoungeGachaRoutes(app, {
  registrationAuth,
  gacha: new LoungeGachaClient({
    apiBaseUrl: serverConfig.farmApiBaseUrl,
    serviceToken: serverConfig.farmServiceToken,
    requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  }),
  secureCookies: process.env.NODE_ENV === "production",
});
registerLoungeScratchcardRoutes(app, {
  registrationAuth,
  scratchcards: new LoungeScratchcardClient({
    apiBaseUrl: serverConfig.farmApiBaseUrl,
    serviceToken: serverConfig.farmServiceToken,
    requestTimeoutMs: serverConfig.upstreamRequestTimeoutMs,
  }),
  secureCookies: process.env.NODE_ENV === "production",
});
if (loungeRuntime) registerLoungeGameRoutes(app, {
  auth: registrationAuth, identity: loungeRuntime.identity, games: loungeRuntime.games,
  gameChat: loungeRuntime.gameChat, gameSync: loungeRuntime.sync, reactions: loungeRuntime.reactions,
  waitingSeatPresence: loungeRuntime.waitingSeatPresence,
  secureCookies: process.env.NODE_ENV === "production",
});
let snowTournamentClock: ReturnType<typeof snowTournament.start> = null;
app.addHook("onClose", async () => {
  await ledgerExhibitionSettlement.stop();
  snowTournamentClock?.stop();
  process.off("SIGUSR2", refreshTogetherControl);
  await togetherStartup.stop();
  loungeRuntime?.close();
  farmActionListScheduler.close();
  reporterDailyScheduler.close();
  activityReminderService?.close();
  careerExamReminderService.close();
  constableInterviewSignupMailService?.close();
  loungeService.close();
  sharedMemeService.close();
  database.close();
});
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

const close = async (signal: NodeJS.Signals) => {
  raffleScheduler.stop();
  app.log.info({ signal }, "Stopping Doorbell Commons");
  await app.close();
};

process.once("SIGINT", () => {
  void close("SIGINT");
});

process.once("SIGTERM", () => {
  void close("SIGTERM");
});

try {
  await raffleScheduler.start();
  await app.listen({ host, port });
  ledgerExhibitionSettlement.start();
  snowTournamentClock = snowTournament.start((_id, error) => reportBellError(error));
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
