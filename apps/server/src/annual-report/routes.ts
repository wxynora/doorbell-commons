import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { readHumanSessionToken, serializeClearedHumanSessionCookie } from "../session-cookie.js";
import type { AnnualReportFarmInput } from "./client.js";
import type { AnnualReportService } from "./service.js";
import { composeAnnualReport } from "./text.js";

interface AnnualReportAuth {
  getCurrentSession(token: string): Promise<{ resident: { residentId: string }; farmBinding: { farmDoorplate: string; farmHumanKey: string | null } }>;
}

/** Whose report it is comes only from the browser session. */
export function registerAnnualReportRoutes(app: FastifyInstance, options: {
  service: AnnualReportService; registrationAuth: AnnualReportAuth; secureCookies: boolean;
}): void {
  const { service } = options;
  const fail = (reply: FastifyReply, status: number, code: string) => reply.code(status).send({ error: { code } });
  const handle = (action: (resident: AnnualReportFarmInput, reply: FastifyReply) => unknown) => async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header("cache-control", "no-store");
    if (request.method !== "GET" && request.headers.origin !== undefined) {
      let host: string | undefined;
      try { host = new URL(request.headers.origin).host; } catch { /* Not a usable origin. */ }
      if (host !== request.headers.host) return fail(reply, 403, "origin_not_allowed");
    }
    const token = readHumanSessionToken(request.headers.cookie);
    if (!token) return fail(reply, 401, "authentication_required");
    try {
      const { resident, farmBinding } = await options.registrationAuth.getCurrentSession(token);
      if (farmBinding.farmHumanKey === null) return fail(reply, 409, "registration_profile_required");
      return await action({ residentId: resident.residentId, farmDoorplate: farmBinding.farmDoorplate, farmHumanKey: farmBinding.farmHumanKey }, reply);
    } catch (cause) {
      const name = cause instanceof Error ? cause.name : "UnknownError";
      if (name === "AuthenticationRequiredError") return fail(reply, 401, "authentication_required");
      if (name === "RegistrationProfileRequiredError") return fail(reply, 409, "registration_profile_required");
      if (name === "QqNotGroupMemberError") {
        reply.header("set-cookie", serializeClearedHumanSessionCookie(options.secureCookies));
        return fail(reply, 403, "qq_not_group_member");
      }
      request.log.error({ err: cause }, "Annual report request failed");
      return fail(reply, 503, "service_unavailable");
    }
  };
  app.get("/api/annual-report", handle(async (resident, reply) => {
    const row = await service.read(resident);
    if (!row) return fail(reply, 404, "annual_report_not_available");
    const { keyword, stamps } = composeAnnualReport(row.report.data);
    return { data: { ...row.report, keyword, stamps, popupSeen: row.popupSeenAt !== null, titleClaimed: row.titleClaimedAt !== null } };
  }));
  app.post("/api/annual-report/seen", handle((resident, reply) => {
    service.markPopupSeen(resident.residentId);
    return reply.code(204).send();
  }));
  app.post("/api/annual-report/title", handle(async (resident, reply) =>
    await service.claimTitle(resident) ? { data: { claimed: true } } : fail(reply, 404, "annual_report_not_available")));
}
