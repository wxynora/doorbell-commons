import { RequestBodyError, jsonOut, readBody } from "../http.js";
import { internalServiceError, isPlainObject, requireDoorbellService, validateFarmBinding } from "./contract.js";
import { readAnnualReport } from "../../annual-statistics/report.js";
import { ANNUAL_TITLE_ID, claimAnnualTitle } from "../../annual-statistics/title.js";
import { titleById } from "../../titles.js";

const YEAR = 2026;
export const ANNUAL_REPORT_OPENS_AT = Date.parse("2026-12-31T20:00:00+08:00");

export async function handleDoorbellAnnualReport(req, res, method, runtime, action) {
  if (!requireDoorbellService(req, res, method)) return;
  try {
    const body = await readBody(req);
    if (!isPlainObject(body) || Object.keys(body).length !== 3 || typeof body.resident_id !== "string")
      return internalServiceError(res, 400, "invalid_request", "Invalid annual report request");
    const binding = validateFarmBinding(body);
    if (binding.error) return internalServiceError(res, binding.error.status, binding.error.code, binding.error.message);
    const { farm } = binding, now = runtime.now?.() ?? Date.now();
    if (farm.doorbellMcpMigration?.residentId !== body.resident_id)
      return internalServiceError(res, 409, "resident_binding_mismatch", "Resident does not own this farm");
    if (now < ANNUAL_REPORT_OPENS_AT)
      return internalServiceError(res, 409, "annual_report_not_open", "The annual report is not open yet");
    const identity = { ok: true, year: YEAR, resident_id: body.resident_id, farm_doorplate: farm.id };
    if (action === "title") return jsonOut(res, 200, { ...identity, ...claimAnnualTitle(farm.id) });
    return jsonOut(res, 200, { ...identity, title: titleById(ANNUAL_TITLE_ID).name,
      report: readAnnualReport(runtime.database, farm, body.resident_id, YEAR, now) });
  } catch (error) {
    if (error instanceof RequestBodyError) return internalServiceError(res, error.status, error.code, error.message);
    console.error("[annual-report]", error);
    return internalServiceError(res, 503, "annual_report_unavailable", "The annual report is unavailable");
  }
}
