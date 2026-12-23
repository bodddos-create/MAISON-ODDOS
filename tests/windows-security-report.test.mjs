import test from "node:test";import assert from "node:assert/strict";
import {parseWindowsReport,flagStatus,reportAge} from "../lib/windows-security-report.mjs";
const now=Date.parse("2026-12-23T12:00:00Z");
const base={schema:"oddos.windows.report.v1",generatedAt:"2026-12-23T11:00:00.1234567Z",defenderEnabled:true,realTimeEnabled:null,signaturesAt:null,lastQuickScanAt:null,activeThreats:0,firewallProfiles:{domain:true,private:false,public:null},lastHotfixAt:null,systemDiskProtected:false};
const parse=v=>parseWindowsReport(JSON.stringify(v),now);
test("Windows UTF8 BOM and seven decimal timestamp work",()=>{const r=parseWindowsReport("\uFEFF"+JSON.stringify(base),now);assert.equal(r.activeThreats,0);assert.equal(r.firewallProfiles.private,false);});
test("unknown is not a successful check",()=>assert.equal(flagStatus(null),"unknown"));
test("reject malformed and negative or implausible reports",()=>{assert.throws(()=>parse({...base,activeThreats:-1}));assert.throws(()=>parse({...base,defenderEnabled:"true"}));assert.throws(()=>parse({...base,generatedAt:"2030-01-01T00:00:00Z"}));assert.throws(()=>parse({...base,firewallProfiles:{domain:true}}));});
test("does not keep extra data",()=>assert.equal(parse({...base,hostname:"private",filePaths:["x"]}).hostname,undefined));
test("missing status is not interpreted as clean",()=>{const {defenderEnabled,...rest}=base;assert.throws(()=>parse(rest));});
test("age and file limit",()=>{assert.ok(reportAge(parse(base),now)>3500000);assert.throws(()=>parseWindowsReport("x".repeat(20000),now));});

const v2={...base,schema:"oddos.windows.report.v2",antivirusProviders:["AnyTech365 Security"],antivirusHealth:"good",defenderEnabled:false,realTimeEnabled:false};
test("third-party antivirus and aggregate health remain separate from Defender",()=>{const r=parse(v2);assert.deepEqual(r.antivirusProviders,["AnyTech365 Security"]);assert.equal(r.antivirusHealth,"good");assert.equal(r.defenderEnabled,false);});
test("v1 compatibility and unavailable v2 checks",()=>{assert.equal(parse(base).antivirusHealth,null);assert.equal(parse(base).antivirusProviders,null);assert.equal(parse({...v2,antivirusProviders:null,antivirusHealth:null}).antivirusHealth,null);assert.deepEqual(parse({...v2,antivirusProviders:[]}).antivirusProviders,[]);});
test("v2 rejects malformed antivirus fields",()=>{for(const patch of [{antivirusProviders:"AV"},{antivirusProviders:[""]},{antivirusProviders:["x".repeat(81)]},{antivirusProviders:["a\nb"]},{antivirusProviders:Array(13).fill("AV")},{antivirusHealth:"active"},{antivirusHealth:undefined},{antivirusProviders:undefined}])assert.throws(()=>parse({...v2,...patch}));});
