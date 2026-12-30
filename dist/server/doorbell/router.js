import {handleFarmNeighborhood} from "./farm-neighborhood.js";
import { createMomentsPromotionService } from "../../domain/moments/promotion.js";
import { handleMomentsPromotion } from "../moments-promotion.js";
import { createMomentsProgressionService } from "../../domain/moments/progression.js";
import { handleMomentsProgression } from "../moments-progression.js";
import { createLedgerExhibitionGrants } from "../../domain/moments/ledger-exhibition.js";
import { handleLedgerExhibitionGrant } from "../moments-ledger-exhibition.js";
import { handleMomentsRaffle } from "../moments-raffle.js";
import { handleMomentsGifts } from "../moments-gifts.js";
import { handleMomentsActivities } from "../moments-activities.js";
import { handleDoorbellSecurityPatrol } from "./security-patrol.js";
import { handleGlimmerEditor } from "./glimmer-editor.js";
import { handleDoorbellMidAutumn } from "./mid-autumn.js";
import { handleDoorbellGameEconomyBalances, handleDoorbellGameEconomySettle } from "./game-economy.js";
import { handleDoorbellLoungePet } from "./lounge-pet.js";
import { handleDoorbellAnnualReport } from "./annual-report.js";
import { handleDailyReporterTransfer } from "./daily-transfer.js";
import { handleDoorbellGameReaction } from "./game-reaction.js";
import { handleDoorbellHumanFarmDecorations } from "./farm-decoration.js";
import {
    handleDoorbellHumanBulletinAck,
    handleDoorbellHumanBulletinRead,
    handleDoorbellHumanActionListAuthorityRead,
    handleDoorbellHumanCatalogRead,
    handleDoorbellHumanCropCodexAction,
    handleDoorbellHumanFarmSettingsAction,
    handleDoorbellHumanFarmShopOpen,
    handleDoorbellHumanFieldRead,
    handleDoorbellHumanHarvestAssist,
    handleDoorbellHumanLandUpgrade,
    handleDoorbellHumanOriginalPlantAction,
    handleDoorbellHumanQixiMemorialRead,
    handleDoorbellHumanSmeltingAction,
} from "./human-farm.js";
import {
    handleDoorbellHumanKitchenCook,
    handleDoorbellHumanKitchenInventoryAction,
    handleDoorbellHumanKitchenPurchase,
    handleDoorbellHumanKitchenRead,
    handleDoorbellHumanKitchenShopOpen,
    handleDoorbellHumanKitchenShopRefresh,
} from "./kitchen.js";
import {
    handleDoorbellHumanRanchCollection,
    handleDoorbellHumanRanchDecorationAction,
    handleDoorbellHumanRanchInteractionAction,
    handleDoorbellHumanRanchRead,
    handleDoorbellHumanRanchResidentAction,
} from "./ranch.js";
import {
    handleDoorbellHumanExpeditionAction,
    handleDoorbellHumanGlimmerRead,
    handleDoorbellHumanMarketAction,
    handleDoorbellHumanNeighborhoodMessageAction,
    handleDoorbellHumanTogetherRead,
} from "./world-social.js";
import {
    handleDoorbellFarmCreation,
    handleDoorbellFarmExecution,
    handleDoorbellMcpMigration,
    handleDoorbellWelcomeReward,
} from "./lifecycle.js";
import { createDoorbellHalloweenHumanHandler } from "./halloween.js";
import { handleDoorbellLingyeAction, handleDoorbellLingyeReadiness } from "./lingye.js";
import {
    handleDoorbellConstablePublicNoticeOpen,
    handleDoorbellHumanConstableInterviewAction,
    handleDoorbellHumanConstableInterviewRead,
} from "./constable-interview.js";
import {
    handleDoorbellHumanReporterLike,
    handleDoorbellHumanReporterRead,
} from "./reporter.js";
import {
    handleDoorbellLingyeDailyMaterial,
    handleDoorbellReporterRelayHandoff,
    handleDoorbellReporterRelayPending,
    handleDoorbellReporterRelayPublication,
    handleDoorbellReporterRelayPublished,
    handleDoorbellReporterRelayReviewer,
    handleDoorbellReporterRelayStart,
    handleDoorbellSubmissionReviewCompleted,
} from "./daily-material.js";
import { humanFieldError, internalServiceError } from "./contract.js";
import { handleDoorbellDailyEditorReward, handleDoorbellDailySubmissionReward } from "./daily-submission.js";
import { handleDoorbellDailyWeather } from "./daily-weather.js";
import { handleDoorbellDailyVoice } from "./daily-voice.js";
import { handleDoorbellDailyCommentAuthor } from "./daily-comment-author.js";
import { handleDoorbellHumanNpcRead, handleDoorbellHumanNpcInteract } from "./npc.js";
import {
    handleDoorbellHumanGachaAction,
    handleDoorbellHumanGachaRead,
    handleDoorbellHumanGachaReceiptRead,
    handleDoorbellHumanGachaTenAction,
} from "./gacha.js";
import { createDoorbellScratchcardRuntime, handleDoorbellScratchcard } from "./scratchcard.js";

import { handleTogetherReward, handleTogetherRegistration } from "./together-reward.js";
import { handleTournamentFurniture } from "./tournament-furniture.js";
import { handleTournamentFinaleCompensation } from "./tournament-finale-compensation.js";
import { handleTournamentHarvest } from "./tournament-harvest.js";
import { handleTournamentRegistration } from "./tournament-registration.js";
import { readBody as readTogetherBody, jsonOut as togetherJsonOut } from "../http.js";
import { requireDoorbellService as authorizeTogetherReward } from "./contract.js";

export function createDoorbellInternalHandler(executeFarmAction, lingyeActionExecutor, careerBenefitsForFarm, constableInterviewRuntime, gachaRuntime, halloweenRuntime, momentsDatabase) {
    const halloweenHumanHandler = createDoorbellHalloweenHumanHandler(halloweenRuntime);
    const momentsPromotion = createMomentsPromotionService(constableInterviewRuntime);
    const momentsProgression=createMomentsProgressionService({database:momentsDatabase,economyRules:constableInterviewRuntime.economyRules});
    const ledgerExhibition = createLedgerExhibitionGrants({
        database: momentsDatabase, economyRules: constableInterviewRuntime.economyRules,
    });
    const scratchcards = constableInterviewRuntime.database
        ? createDoorbellScratchcardRuntime(constableInterviewRuntime.database, constableInterviewRuntime.economyRules)
        : undefined;
    return async function handleDoorbellInternal(req, res, parts, method) {
        if (parts.length === 5 && parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "human" && parts[3] === "scratchcard" && (parts[4] === "read" || parts[4] === "buy")) {
            await handleDoorbellScratchcard(req, res, method, scratchcards, parts[4]);
            return true;
        }
        if (parts.join("/") === "internal/doorbell/moments/promotion") {
            await handleMomentsPromotion(req, res, method, momentsPromotion);
            return true;
        }
        if (parts.join("/") === "internal/doorbell/moments/ledger-exhibition") {
            await handleLedgerExhibitionGrant(req, res, method, ledgerExhibition);
            return true;
        }
        if(parts.join("/") === "internal/doorbell/moments/progression") {
            await handleMomentsProgression(req,res,method,momentsProgression);
            return true;
        }
        if (parts.length === 5 && parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "moments"
            && parts[3] === "raffle" && ["lock","settle"].includes(parts[4])) {
            await handleMomentsRaffle(req,res,method,parts[4]);
            return true;
        }
        if (parts.length === 5 && parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "moments"
            && parts[3] === "gifts" && ["inventory","transfer"].includes(parts[4])) {
            await handleMomentsGifts(req,res,method,parts[4]);
            return true;
        }
        if (parts.join("/") === "internal/doorbell/moments/activities") {
            await handleMomentsActivities(req, res, method, momentsDatabase);
            return true;
        }
        if (parts.join("/") === "internal/doorbell/halloween/human") {
            await halloweenHumanHandler(req, res, method);
            return true;
        }
        if (["internal/doorbell/together/registration/read", "internal/doorbell/together/registration/refund"].includes(parts.join("/"))) {
            await handleTournamentRegistration(req, res, method, constableInterviewRuntime, {
                authorize: authorizeTogetherReward, readBody: readTogetherBody, jsonOut: togetherJsonOut, error: internalServiceError,
            }, parts[4]);
            return true;
        }
        if (parts.join("/") === "internal/doorbell/together/finale-compensation") {
            await handleTournamentFinaleCompensation(req,res,method,{
                authorize:authorizeTogetherReward,readBody:readTogetherBody,jsonOut:togetherJsonOut,error:internalServiceError,
            });
            return true;
        }
        if (parts.join("/") === "internal/doorbell/together/furniture") {
            await handleTournamentFurniture(req,res,method,constableInterviewRuntime,{
                authorize: authorizeTogetherReward, readBody: readTogetherBody, jsonOut: togetherJsonOut, error: internalServiceError,
            });
            return true;
        }
        if (parts.join("/") === "internal/doorbell/together/harvest") {
            await handleTournamentHarvest(req, res, method, {
                authorize: authorizeTogetherReward, readBody: readTogetherBody, jsonOut: togetherJsonOut, error: internalServiceError,
            });
            return true;
        }
        if (["internal/doorbell/together/reward", "internal/doorbell/together/registration"].includes(parts.join("/"))) {
            const handler = parts[3] === "registration" ? handleTogetherRegistration : handleTogetherReward;
            await handler(req, res, method, constableInterviewRuntime, {
                authorize: authorizeTogetherReward, readBody: readTogetherBody, jsonOut: togetherJsonOut, error: internalServiceError,
            });
            return true;
        }
        if(parts.length===5 && parts[0]==="internal" && parts[1]==="doorbell" && parts[2]==="security" && parts[3]==="patrol" && ["pending","ack"].includes(parts[4])) {
            await handleDoorbellSecurityPatrol(req,res,method,constableInterviewRuntime,parts[4]);
            return true;
        }
        if (parts.length === 4 && parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "farm-neighborhood") {
            await handleFarmNeighborhood(req, res, method);
            return true;
        }
        if (parts.length === 4 && parts[0] === 'internal' && parts[1] === 'doorbell' && parts[2] === 'mid-autumn' && ['ai', 'human'].includes(parts[3])) {
            await handleDoorbellMidAutumn(req, res, method, {
                database: constableInterviewRuntime?.database,
                backend: constableInterviewRuntime?.backend,
            }, parts[3]);
            return true;
        }
        if (parts.join("/") === "internal/doorbell/glimmer-editor") { await handleGlimmerEditor(req,res,method); return true; }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "annual-report" &&
            parts.length === 4 && ["read", "title"].includes(parts[3])) {
            await handleDoorbellAnnualReport(req, res, method, constableInterviewRuntime, parts[3]);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "lounge-pet" && parts.length === 3) {
            await handleDoorbellLoungePet(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "lingye-daily" &&
            parts[3] === "comment-author" && parts.length === 4) {
            await handleDoorbellDailyCommentAuthor(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "lingye-daily" &&
            parts[3] === "reporter-relay" && parts.length === 5 &&
            ["voice-author", "voice-submitted", "voice-published"].includes(parts[4])) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The reporter relay service is unavailable");
                return true;
            }
            await handleDoorbellDailyVoice(req, res, method, constableInterviewRuntime, parts[4].slice("voice-".length));
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" &&
            parts[3] === "npcs" && parts.length === 5 && ["read", "interact"].includes(parts[4])) {
            const handler = parts[4] === "read" ? handleDoorbellHumanNpcRead : handleDoorbellHumanNpcInteract;
            await handler(req, res, method, lingyeActionExecutor?.npc);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "submission-review-completed" && parts.length === 4) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The submission review work service is unavailable");
                return true;
            }
            await handleDoorbellSubmissionReviewCompleted(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "weather" && parts.length === 4) {
            await handleDoorbellDailyWeather(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "reporter-relay" &&
            parts[4] === "reviewer" && parts.length === 5) {
            if (!constableInterviewRuntime?.database) {
                internalServiceError(res, 503, "service_unavailable", "The reporter reviewer service is unavailable");
                return true;
            }
            await handleDoorbellReporterRelayReviewer(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "submission-reward" && parts.length === 4) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The submission reward service is unavailable");
                return true;
            }
            await handleDoorbellDailySubmissionReward(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "editor-publication-reward" && parts.length === 4) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The editor reward service is unavailable");
                return true;
            }
            await handleDoorbellDailyEditorReward(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "reporter-relay" &&
            parts[4] === "start" && parts.length === 5) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The reporter relay service is unavailable");
                return true;
            }
            await handleDoorbellReporterRelayStart(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "reporter-relay" &&
            ["manual-transfer","transfer-candidates","handoff"].includes(parts[4]) && parts.length === 5) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The reporter relay service is unavailable");
                return true;
            }
            if (parts[4] === "handoff") await handleDoorbellReporterRelayHandoff(req, res, method, constableInterviewRuntime);
            else await handleDailyReporterTransfer(req,res,method,constableInterviewRuntime,parts[4]);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "reporter-relay" &&
            parts[4] === "pending" && parts.length === 5) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The reporter relay service is unavailable");
                return true;
            }
            await handleDoorbellReporterRelayPending(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "reporter-relay" &&
            parts[4] === "publication" && parts.length === 5) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The reporter relay service is unavailable");
                return true;
            }
            await handleDoorbellReporterRelayPublication(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "reporter-relay" &&
            parts[4] === "published" && parts.length === 5) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The reporter relay service is unavailable");
                return true;
            }
            await handleDoorbellReporterRelayPublished(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" &&
            parts[2] === "lingye-daily" && parts[3] === "material" && parts.length === 4) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The Lingye Daily material service is unavailable");
                return true;
            }
            await handleDoorbellLingyeDailyMaterial(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "reporter" && parts[4] === "read" && parts.length === 5) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                humanFieldError(res, 503, "farm_unavailable", "The reporter service is unavailable");
                return true;
            }
            await handleDoorbellHumanReporterRead(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "reporter" && parts[4] === "like" && parts.length === 5) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                humanFieldError(res, 503, "farm_unavailable", "The reporter service is unavailable");
                return true;
            }
            await handleDoorbellHumanReporterLike(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "constable" && parts[4] === "interview" && parts[5] === "read" && parts.length === 6) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                humanFieldError(res, 503, "farm_unavailable", "The constable interview service is unavailable");
                return true;
            }
            await handleDoorbellHumanConstableInterviewRead(req, res, method, constableInterviewRuntime.database, constableInterviewRuntime.backend, constableInterviewRuntime.now?.() ?? Date.now());
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "constable" && parts[4] === "interview" && parts[5] === "action" && parts.length === 6) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                humanFieldError(res, 503, "farm_unavailable", "The constable interview service is unavailable");
                return true;
            }
            await handleDoorbellHumanConstableInterviewAction(req, res, method, constableInterviewRuntime.database, constableInterviewRuntime.backend, constableInterviewRuntime.now?.() ?? Date.now());
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "constable" && parts[3] === "interview" && parts[4] === "public-notice" && parts[5] === "open" && parts.length === 6) {
            if (!constableInterviewRuntime?.database || !constableInterviewRuntime?.backend) {
                internalServiceError(res, 503, "service_unavailable", "The constable interview service is unavailable");
                return true;
            }
            await handleDoorbellConstablePublicNoticeOpen(req, res, method, constableInterviewRuntime.database, constableInterviewRuntime.backend, constableInterviewRuntime.now?.() ?? Date.now());
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "memorial" && parts[4] === "qixi-2026" && parts[5] === "read" && parts.length === 6) {
            await handleDoorbellHumanQixiMemorialRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "action-list" && parts[4] === "authority" && parts[5] === "read" && parts.length === 6) {
            await handleDoorbellHumanActionListAuthorityRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "farm-decorations" && ["read", "scene", "save"].includes(parts[4]) && parts.length === 5) {
            await handleDoorbellHumanFarmDecorations(req, res, method, parts[4]);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "catalog" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanCatalogRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "gacha" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanGachaRead(req, res, method, gachaRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "gacha" && parts[4] === "receipt" && parts[5] === "read" && parts.length === 6) {
            await handleDoorbellHumanGachaReceiptRead(req, res, method, gachaRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "gacha" && parts[4] === "action" && parts.length === 5) {
            await handleDoorbellHumanGachaAction(req, res, method, gachaRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "gacha" && parts[4] === "ten" && parts[5] === "action" && parts.length === 6) {
            await handleDoorbellHumanGachaTenAction(req, res, method, gachaRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "catalog" && parts[4] === "shop" && parts[5] === "open" && parts.length === 6) {
            await handleDoorbellHumanFarmShopOpen(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "bulletin" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanBulletinRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "bulletin" && parts[4] === "ack" && parts.length === 5) {
            await handleDoorbellHumanBulletinAck(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "kitchen" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanKitchenRead(req, res, method, careerBenefitsForFarm);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "kitchen" && parts[4] === "shop" && parts[5] === "open" && parts.length === 6) {
            await handleDoorbellHumanKitchenShopOpen(req, res, method, careerBenefitsForFarm);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "kitchen" && parts[4] === "purchase" && parts.length === 5) {
            await handleDoorbellHumanKitchenPurchase(req, res, method, careerBenefitsForFarm);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "kitchen" && parts[4] === "cook" && parts.length === 5) {
            await handleDoorbellHumanKitchenCook(req, res, method, careerBenefitsForFarm, halloweenRuntime?.service);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "kitchen" && parts[4] === "shop" && parts[5] === "refresh" && parts.length === 6) {
            await handleDoorbellHumanKitchenShopRefresh(req, res, method, careerBenefitsForFarm);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "kitchen" && parts[4] === "inventory" && parts[5] === "action" && parts.length === 6) {
            await handleDoorbellHumanKitchenInventoryAction(req, res, method, careerBenefitsForFarm);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "glimmer" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanGlimmerRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "together" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanTogetherRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "field" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanFieldRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "ranch" && parts[4] === "read" && parts.length === 5) {
            await handleDoorbellHumanRanchRead(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "ranch" && parts[4] === "resident-action" && parts.length === 5) {
            await handleDoorbellHumanRanchResidentAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "ranch" && parts[4] === "decoration-action" && parts.length === 5) {
            await handleDoorbellHumanRanchDecorationAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "ranch" && parts[4] === "collect" && parts.length === 5) {
            await handleDoorbellHumanRanchCollection(req, res, method, halloweenRuntime?.service);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "settings" && parts[4] === "action" && parts.length === 5) {
            await handleDoorbellHumanFarmSettingsAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "original-plant" && parts[4] === "action" && parts.length === 5) {
            await handleDoorbellHumanOriginalPlantAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "codex" && parts[4] === "action" && parts.length === 5) {
            await handleDoorbellHumanCropCodexAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "smelting" && parts[4] === "action" && parts.length === 5) {
            await handleDoorbellHumanSmeltingAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "expedition" && parts[4] === "action" && parts.length === 5) {
            await handleDoorbellHumanExpeditionAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "ranch" && parts[4] === "interaction" && parts[5] === "action" && parts.length === 6) {
            await handleDoorbellHumanRanchInteractionAction(req, res, method, halloweenRuntime?.service);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "market" && parts[4] === "action" && parts.length === 5) {
            await handleDoorbellHumanMarketAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "neighborhood" && parts[4] === "message" && parts[5] === "action" && parts.length === 6) {
            await handleDoorbellHumanNeighborhoodMessageAction(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "field" && parts[4] === "harvest-assist" && parts.length === 5) { await handleDoorbellHumanHarvestAssist(req, res, method, careerBenefitsForFarm, halloweenRuntime?.service); return true; }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "human" && parts[3] === "field" && parts[4] === "upgrade" && parts.length === 5) { await handleDoorbellHumanLandUpgrade(req, res, method); return true; }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "welcome-reward" && parts.length === 3) {
            await handleDoorbellWelcomeReward(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "game-economy" && parts.length === 4 && ["balances", "settle"].includes(parts[3])) {
            const handler = parts[3] === "balances" ? handleDoorbellGameEconomyBalances : handleDoorbellGameEconomySettle;
            await handler(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "game-reaction" && parts.length === 3) {
            await handleDoorbellGameReaction(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "farm-creation" && parts.length === 3) {
            await handleDoorbellFarmCreation(req, res, method);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "mcp-migrations" && parts[3] === "revoke-farm-access" && parts.length === 4) {
            await handleDoorbellMcpMigration(req, res, method, constableInterviewRuntime);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "farm-actions" && parts[3] === "execute" && parts.length === 4) {
            await handleDoorbellFarmExecution(req, res, method, executeFarmAction, constableInterviewRuntime.beforeFarmAction);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "lingye-actions" && parts[3] === "execute" && parts.length === 4) {
            await handleDoorbellLingyeAction(req, res, method, lingyeActionExecutor);
            return true;
        }
        if (parts[0] === "internal" && parts[1] === "doorbell" && parts[2] === "lingye-actions" && parts[3] === "readiness" && parts.length === 4) {
            handleDoorbellLingyeReadiness(req, res, method, constableInterviewRuntime);
            return true;
        }
        return false;
    };
}
