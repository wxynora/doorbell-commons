export const materials = ["fir","ribbon","lights"];
export const projects = ["wreath","lane","post","tree","bridgebells","riverstars","lanterns","doorsteps","snowparty"];
export const empty = () => ({fir:0,ribbon:0,lights:0});
export const saleMaterial = {pinecone:"fir",bell:"lights",ribbon:"ribbon",star:"lights",gift:"ribbon"};
export class ChristmasError extends Error {
  constructor(code,status=400) { super(code); this.code=code; this.status=status; }
}
export function check(ok,code="invalid_request",status=400) {
  if (!ok) throw new ChristmasError(code,status);
}
export const text = v => typeof v==="string" && !!v.trim();
export const object = v => v !== null && typeof v==="object" && !Array.isArray(v);
export function fields(args,required=[],optional=[]) {
  check(object(args) && required.every(k=>Object.hasOwn(args,k)) &&
    Object.keys(args).every(k=>required.includes(k)||optional.includes(k)));
}
export function recipe({base,trim,wrap,l,r}) {
  return {base,trim,wrap,sides:[l,r]};
}
