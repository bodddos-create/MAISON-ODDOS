import test from "node:test";
import assert from "node:assert/strict";
import {describeBrowser,localSignals,isBrowserId,registryKey} from "../lib/security-device.mjs";
test("recognizes desktop Safari and iPad desktop mode",()=>{assert.equal(describeBrowser("Mozilla Macintosh Safari/605",0).os,"macOS");assert.equal(describeBrowser("Mozilla Macintosh Safari/605",5).os,"iPadOS");});
test("distinguishes Android phone and tablet, identifies Edge",()=>{assert.equal(describeBrowser("Android Mobile Chrome/123").type,"Téléphone");assert.equal(describeBrowser("Android Chrome/123").type,"Tablette");assert.equal(describeBrowser("Windows Chrome/123 Edg/123").browser,"Edge");});
test("recognizes iPhone and unknown agents",()=>{assert.equal(describeBrowser("iPhone Mobile Safari/605").os,"iOS");assert.equal(describeBrowser("").os,"Inconnu");});
test("signals fail closed and HTTPS is required",()=>{assert.equal(localSignals({navigator:{},isSecureContext:true,location:{protocol:"http:"}}).secure,false);assert.equal(localSignals({}).crypto,false);assert.equal(localSignals({isSecureContext:true,location:{protocol:"https:"}}).secure,true);});
test("browser IDs are UUIDv4 and registry is account scoped",()=>{assert.equal(isBrowserId("550e8400-e29b-41d4-a716-446655440000"),true);assert.equal(isBrowserId("not-a-uuid"),false);assert.notEqual(registryKey("a"),registryKey("b"));});
