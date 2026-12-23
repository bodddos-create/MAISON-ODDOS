import { Resolver } from "node:dns/promises";

export async function verifyDirection(token, config, request = fetch) {
  if (!token || !config.url || !config.key) return null;
  const headers = { apikey: config.key, Authorization: "Bearer " + token };
  const res = await request(config.url + "/auth/v1/user", { headers, cache:"no-store" });
  if (!res.ok) return null;
  const user = await res.json();
  if (!user?.id) return null;
  const roles = await request(config.url + "/rest/v1/profiles?select=role&user_id=eq." + encodeURIComponent(user.id), {headers, cache:"no-store"});
  if (!roles.ok) return null;
  const profile = await roles.json();
  if (!Array.isArray(profile) || profile.length !== 1 || profile[0].role !== "direction") return null;
  return { mfa: Array.isArray(user.factors) ? user.factors.some(f => f.status === "verified") : null };
}

export function configuredDomains(value = "oddos.eu,reception.oddos.eu,maisonoddos.fr,lamaisonduparc-salles.fr,villavalleyre.fr") {
  return [...new Set(value.split(",").map(x => x.trim().toLowerCase()).filter(x => x.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(x)))].slice(0, 12);
}

const resolver = new Resolver({timeout: 2000, tries: 2});
async function records(name, resolve) {
  try { return {state:"ok", values:(await resolve(name)).map(record => record.join(""))}; }
  catch(e) { return {state:["ENODATA","ENOTFOUND","NXDOMAIN"].includes(e?.code) ? "missing" : "unknown", values:[]}; }
}
function status(result, predicate) {
  if (result.state === "unknown") return "unknown";
  const found = result.values.filter(predicate);
  return found.length === 1 ? "present" : found.length > 1 ? "multiple" : "missing";
}
export async function auditDomain(domain, selectors = [], resolve = name => resolver.resolveTxt(name)) {
  const [spf,dmarc,...dkim] = await Promise.all([
    records(domain,resolve), records("_dmarc."+domain,resolve),
    ...selectors.map(s=>records(s+"._domainkey."+domain,resolve))
  ]);
  const dmarcStatus=status(dmarc, x=>/^v=DMARC1\s*;/i.test(x));
  const dmarcRecord=dmarc.values.find(x=>/^v=DMARC1\s*;/i.test(x));
  const policy=dmarcRecord?.match(/(?:^|;)\s*p\s*=\s*(none|quarantine|reject)\s*(?:;|$)/i)?.[1]?.toLowerCase() || null;
  return {domain, spf:status(spf,x=>/^v=spf1(?:\s|$)/i.test(x)), dmarc:dmarcStatus, policy:dmarcStatus==="present"?policy:null,
    dkim:selectors.length ? selectors.map((selector,i)=>({selector,status:status(dkim[i], x=>/(?:^|;)\s*p\s*=\s*[^;\s]+/i.test(x))})) : []};
}

export async function auditMx(domain, resolve = name => resolver.resolveMx(name)) {
  try {
    const rows = await resolve(domain);
    const exchanges = [...new Set(rows.map(r => String(r.exchange || "").trim().replace(/\.$/,"").toLowerCase()).filter(Boolean))].sort();
    return {state:exchanges.length?"present":rows.length?"null_mx":"missing",exchanges};
  } catch(e) {
    return {state:["ENODATA","ENOTFOUND","NXDOMAIN"].includes(e?.code)?"missing":"unknown",exchanges:[]};
  }
}
