// Indicative browser signals only; never use as authentication or malware attestation.
export function describeBrowser(ua = "", touchPoints = 0) {
  const agent = String(ua).slice(0, 2048);
  const appleTablet = /iPad/i.test(agent) || (/Macintosh/i.test(agent) && touchPoints > 1);
  const android = /Android/i.test(agent);
  const os = appleTablet ? "iPadOS" : /iPhone|iPod/i.test(agent) ? "iOS" : android ? "Android" : /Windows/i.test(agent) ? "Windows" : /Macintosh|Mac OS X/i.test(agent) ? "macOS" : /CrOS/i.test(agent) ? "ChromeOS" : /Linux/i.test(agent) ? "Linux" : "Inconnu";
  const type = appleTablet || (android && !/Mobile/i.test(agent)) ? "Tablette" : /iPhone|iPod|Mobile/i.test(agent) ? "Téléphone" : os === "Inconnu" ? "Inconnu" : "Ordinateur";
  const browser = /Edg(?:e|A|iOS)?\//i.test(agent) ? "Edge" : /OPR\/|Opera/i.test(agent) ? "Opera" : /Firefox\/|FxiOS\//i.test(agent) ? "Firefox" : /Chrome\/|CriOS\//i.test(agent) ? "Chrome" : /Safari\//i.test(agent) ? "Safari" : "Inconnu";
  return {os,type,browser};
}
export function localSignals(context) {
  const n = context.navigator || {};
  return { ...describeBrowser(n.userAgent,n.maxTouchPoints),
    secure: context.isSecureContext === true && context.location?.protocol === "https:",
    crypto: typeof context.crypto?.randomUUID === "function" && !!context.crypto?.subtle };
}
export function registryKey(userId) { return "oddos.device.observation.v1." + userId; }
export function isBrowserId(value) { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
