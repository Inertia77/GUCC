"use strict";
/* Source contract: eight physical skins × four real result templates.
   No fictitious status data or DB/API mutations are added. */
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const root=path.resolve(__dirname,"..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const css=read("apps/command-center/styles/game-card-atelier.css");
const helper=read("apps/command-center/src/game-card-plate.js");
const main=read("apps/command-center/src/main.js");
const html=read("apps/command-center/index.html");
const worker=read("sw.js");
const types={
  "characters":"character",
  "parties":"party",
  "mechanisms":"mechanism",
  "versions":"version"
};
assert.match(css,/GUCC DB \/ Atelier Cards v2/);
for(const [plural,kind]of Object.entries(types)){
  const script=read("apps/command-center/src/features/"+plural+".js");
  assert(script.includes("renderGameCardPlate"),"Missing plate import/render "+plural);
  assert(script.includes('data-card-kind="'+kind+'"'),"Missing render kind "+kind);
  assert(script.includes("renderGameCardPlate(row.game_code"),"Identity must use actual game code");
}
for(const [name,codes]of Object.entries({
  HSR:["崩","HSR"],ZZZ:["绝","ZZZ"],WW:["鸣","WW"],
  ENF:["终","末","ENF"],NTE:["异","NTE"],YYS:["阴","YYS"],AZUR_PROMILIA:["AZUR_PROMILIA","蓝色星原","蓝色星原：旅谣","蓝色星原:旅谣"],SILVER_PALACE:["白","SILVER_PALACE","白银之城"]
})){
  for(const code of codes)assert(css.includes('data-game-code="'+code+'"'),name+" missing "+code);
  assert(helper.includes(name),name+" missing from identity plate mapping");
}
assert(css.includes("prefers-reduced-motion"),"Required reduced motion safeguard");
assert(css.includes(":focus-visible"),"Keyboard focus state required");
assert(css.includes(".is-collapsed"),"Collapse interaction must be represented");
assert(css.includes(".is-recently-updated"),"Save feedback must be represented");
assert(css.includes(".actions .danger"),"Danger action must retain semantic warning");
assert(!css.includes("position:fixed"),"No overlays/viewport decorations on result cards");
assert(html.includes('id="gucc-game-card-atelier-final"'));
assert(main.includes("['gucc-game-card-atelier-final', '../styles/game-card-atelier.css?v=11']"));
assert(main.indexOf("gucc-game-chrome-final")<main.indexOf("gucc-game-card-atelier-final"),
  "Atelier layer must follow the shared chrome");
assert(worker.includes("game-card-atelier.css?v=11")&&worker.includes("src/game-card-plate.js"));
assert(css.includes("Atelier Cards v3") && css.includes("--folio-art"), "V3 art direction required");
assert(css.includes(".meta .badge.status-highlight::before{display:none"),"Duplicate status glyphs must not render");
assert(css.includes("flex-direction:column!important"),"Mobile title and statuses need separate rows");
assert(helper.includes('data-game-skin="${skin[0]}"'),"Plate must expose resolved skin identity");
assert(css.includes(':has(> [data-game-skin="AZUR_PROMILIA"])'),"Null game code must resolve to the same Azur visual skin");
assert(css.includes("Atelier Typography 5.0"));
const fontManifest=JSON.parse(read("scripts/game-title-fonts.json"));
assert.equal((css.match(/@font-face\{/g)||[]).length,2,"Exactly one CJK/Latin title family");
assert(css.includes('font-family:"GUCC Card Title"'));
assert(css.includes('--title-face:"GUCC Card Title","GUCC Sans",sans-serif;--title-weight:400;--title-track:.015em;--title-style:oblique 7deg;'));
assert.deepEqual(fontManifest.files.filter(f=>f.name.endsWith(".woff2")).map(f=>f.name).sort(),["b-cjk.woff2","b-latin.woff2"]);
assert(fontManifest.files.some(f=>f.name==="zcool-kuaile-LICENSE.txt"));
for(const f of fontManifest.files)assert(/^[a-f0-9]{40}$/.test(f.sha),"Unpinned resource");
assert(!css.includes('local("ZhenyanGB-Regular")'));
assert(helper.includes("3:['γ 自由'"),"Tier 3 must be visible");
assert(read("apps/command-center/src/api.js").includes("db_scope:'SAG'"));
console.log("GUCC shared typography: 8 skins × 4 types; 1 shared family; SAG scope PASS.");

assert(html.includes('id="dbResearchOverview"'));
assert(main.includes("db_overview:true"),"Overview must use server aggregate");

/* Exercise runtime identity rendering, including short code, full code, name,
 * an entirely new catalog entry, null/empty input and untrusted display text. */
(async()=>{
 const {renderGameCardPlate}=await import("data:text/javascript;base64,"+Buffer.from(helper).toString("base64"));
 const catalog=[{game_code:"白",game_code_full:"SILVER_PALACE",game_title:"白银之城",play_tier:3},{game_code:"NEW_GAME",game_title:"<new & game>",play_tier:3}];
 for(const kind of Object.values(types)){
  for(const code of ["白","SILVER_PALACE","白银之城"]){
   const html=renderGameCardPlate(code,kind,catalog);
   assert(html.includes('data-game-skin="SILVER_PALACE"'));
   assert(html.includes("白银卷宗")&&html.includes("γ 自由"));
  }
  const fallback=renderGameCardPlate("NEW_GAME",kind,catalog);
  assert(fallback.includes('data-game-skin="NEUTRAL"')&&fallback.includes("&lt;new &amp; game&gt;")&&fallback.includes("γ 自由"));
  assert(renderGameCardPlate("",kind,[]).includes('data-game-skin="NEUTRAL"'));
  assert(!renderGameCardPlate("unknown",kind,[]).includes("γ 自由"),"Do not infer policy tier");
 }
 assert.equal(renderGameCardPlate("白","unknown",catalog),"");
 console.log("Silver Palace aliases and new-game fallback PASS");
})().catch(e=>{console.error(e);process.exitCode=1;});
