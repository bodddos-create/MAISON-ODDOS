import { NextResponse } from "next/server";
import { auditDomain, auditMx, configuredDomains, verifyDirection } from "../../../lib/security-server.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cache = new Map();
const key = "sb_publishable_heJuVcHJZcNkQm2w5Q2dIA_bUTPZTOE";
const respond = (body,status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request) {
  try {
    const token = request.headers.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if (!token) return respond({error:"Connexion requise."},401);
    const auth = await verifyDirection(token,{url:String(process.env.SUPABASE_URL||"https://ldwgsogeqreywbqulqyj.supabase.co").replace(/\/$/,""),key});
    if (!auth) return respond({error:"Accès réservé à la direction."},403);
    const domains = configuredDomains(process.env.SECURITY_MAIL_DOMAINS);
    const selectors = (process.env.SECURITY_DKIM_SELECTORS || "").split(",").map(x=>x.trim()).filter(x=>/^[a-zA-Z0-9_-]{1,63}$/.test(x)).slice(0,6);
    const results = await Promise.all(domains.map(async domain=>{
      const id=domain+":"+selectors.join(",");
      const prior=cache.get(id);
      if (prior && Date.now()-prior.time<300000) return prior.result;
      const [result,mx]=await Promise.all([auditDomain(domain,selectors),auditMx(domain)]);
      const entry={...result,mx, checkedAt:new Date().toISOString()};
      cache.set(id,{time:Date.now(),result:entry});
      return entry;
    }));
    return respond({mfa:auth.mfa,domains:results,mailboxes:"not_connected"});
  } catch {
    return respond({error:"Contrôle indisponible. Réessayez plus tard."},503);
  }
}
