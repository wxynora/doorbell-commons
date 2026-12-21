import { eventEnd } from "../../christmas/calendar.js";
import {MAX_BODY_BYTES} from "../../config.js";
import {jsonOut,readJsonBody} from "../http.js";
import {requireDoorbellService,validateFarmBinding} from "./contract.js";
import {ChristmasError,fields,object,check} from "../../christmas/rules.js";
import {createChristmasService} from "../../christmas/service.js";

// Only the trusted service can select a side. No public farm or resident selector.
export function christmasHandler(database,settings,sync) {
  let service;
  return async function handle(req,res,method,side) {
    if(!requireDoorbellService(req,res,method))return;
    const fail=(status,code)=>jsonOut(res,status,{ok:false,error:{code}});
    if(!settings)return fail(503,"event_not_configured");
    let input;
    try {input=await readJsonBody(req,MAX_BODY_BYTES);}
    catch {return fail(400,"invalid_request");}
    try {
      fields(input,["farm_human_key","expected_farm_doorplate","op","args"],["request_id"]);
      check(object(input.args));
      const binding=validateFarmBinding(input);
      if(binding.error)return fail(binding.error.status,binding.error.code);
      const {id,doorbellMcpMigration:m}=binding.farm;
      if(!m?.residentId || !m.migrationId || database.prepare(
        "SELECT binding_reference FROM residents WHERE resident_id=?").get(m.residentId)?.binding_reference!==m.migrationId)
        return fail(401,"farm_binding_unavailable");
      service??=createChristmasService(database,settings);
      const data=service.execute({farmId:id,side,op:input.op,args:input.args,requestId:input.request_id});
      if(data.goldSpent || (input.op==="claim" && Date.now()>=eventEnd(settings.opensAt)))sync?.();
      return jsonOut(res,200,{ok:true,data});
    } catch(e) {
      return e instanceof ChristmasError?fail(e.status,e.code):fail(503,"service_unavailable");
    }
  };
}
