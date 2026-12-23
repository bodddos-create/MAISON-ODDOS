export const MAX_REPORT_BYTES=16384;
const flags=["defenderEnabled","realTimeEnabled","systemDiskProtected"];
const dates=["signaturesAt","lastQuickScanAt","lastHotfixAt"];
const okFlag=v=>v===null||typeof v==="boolean";
const isRecord=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const iso=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
export function parseWindowsReport(text,now=Date.now()){
  if(typeof text!=="string"||text.length>MAX_REPORT_BYTES)throw new Error("Rapport trop volumineux.");
  let v;try{v=JSON.parse(text.replace(/^\uFEFF/,""));}catch{throw new Error("Fichier JSON invalide.");}
  if(!isRecord(v)||!["oddos.windows.report.v1","oddos.windows.report.v2"].includes(v.schema)||!iso(v.generatedAt)||Date.parse(v.generatedAt)>now+600000)throw new Error("Format ou date du rapport invalide.");
  if(!flags.every(k=>Object.hasOwn(v,k)&&okFlag(v[k]))||!dates.every(k=>Object.hasOwn(v,k)&&(v[k]===null||iso(v[k]))))throw new Error("Contrôles du rapport incomplets ou invalides.");
  if(!Object.hasOwn(v,"activeThreats")||!(v.activeThreats===null||(Number.isSafeInteger(v.activeThreats)&&v.activeThreats>=0)))throw new Error("Nombre de menaces invalide.");
  if(!Object.hasOwn(v,"firewallProfiles")||!(v.firewallProfiles===null||(isRecord(v.firewallProfiles)&&["domain","private","public"].every(k=>Object.hasOwn(v.firewallProfiles,k)&&okFlag(v.firewallProfiles[k])))))throw new Error("État du pare-feu invalide.");
  const v2=v.schema==="oddos.windows.report.v2";
  if(v2&&(!Object.hasOwn(v,"antivirusProviders")||!(v.antivirusProviders===null||(Array.isArray(v.antivirusProviders)&&v.antivirusProviders.length<=12&&v.antivirusProviders.every(n=>typeof n==="string"&&n.length>0&&n.length<=80&&n.trim()===n&&!/[\x00-\x1f\x7f]/.test(n))))))throw new Error("Liste des antivirus invalide.");
  if(v2&&(!Object.hasOwn(v,"antivirusHealth")||![null,"good","not_monitored","poor","snoozed"].includes(v.antivirusHealth)))throw new Error("État antivirus invalide.");
  return {antivirusProviders:v2?v.antivirusProviders:null,antivirusHealth:v2?v.antivirusHealth:null,generatedAt:v.generatedAt,...Object.fromEntries([...flags,...dates].map(k=>[k,v[k]])),activeThreats:v.activeThreats,firewallProfiles:v.firewallProfiles===null?null:Object.fromEntries(["domain","private","public"].map(k=>[k,v.firewallProfiles[k]]))};
}
export function flagStatus(v){return v===true?"present":v===false?"missing":"unknown";}
export function reportAge(r,now=Date.now()){return Math.max(0,now-Date.parse(r.generatedAt));}
