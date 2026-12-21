import type { FastifyInstance } from "fastify";
import { humanCommand, type ChristmasClient } from "./client.js";
import { AuthenticationRequiredError, QqNotGroupMemberError, RegistrationProfileRequiredError } from "../registration-auth.js";
import { OneBotUnavailableError } from "../qq-group-membership.js";
import { readHumanSessionToken, serializeClearedHumanSessionCookie } from "../session-cookie.js";

export function registerChristmasRoutes(app: FastifyInstance, options: {
  registrationAuth: {
    getCurrentSession(token: string): Promise<{farmBinding:{farmDoorplate:string;farmHumanKey:string|null}}>;
  };
  client: ChristmasClient;
  secureCookies: boolean;
}) {
  app.post("/api/lingye/christmas", async (request, reply) => {
    reply.header("cache-control","no-store");
    const fail = (status: number, code: string) => reply.code(status).send({ok:false,error:{code}});
    const command = humanCommand.safeParse(request.body);
    if (!command.success || Object.keys(request.query as object).length) return fail(400,"invalid_request");
    const token = readHumanSessionToken(request.headers.cookie);
    if (!token) return fail(401,"authentication_required");
    try {
      const {farmBinding} = await options.registrationAuth.getCurrentSession(token);
      if (!farmBinding.farmHumanKey) return fail(409,"registration_profile_required");
      const result = await options.client(command.data, farmBinding.farmDoorplate, farmBinding.farmHumanKey);
      return reply.code(result.status).send(result.body);
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) return fail(401,"authentication_required");
      if (error instanceof QqNotGroupMemberError) {
        reply.header("set-cookie",serializeClearedHumanSessionCookie(options.secureCookies));
        return fail(403,"qq_not_group_member");
      }
      if (error instanceof RegistrationProfileRequiredError) return fail(409,"registration_profile_required");
      if (error instanceof OneBotUnavailableError) return fail(503,"onebot_unavailable");
      return fail(503,"service_unavailable");
    }
  });
}
