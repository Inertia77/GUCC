"use strict";
/* Source contract: seven physical skins × four real result templates.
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
  ENF:["终","末","ENF"],NTE:["异","NTE"],YYS:["阴","YYS"],AZUR_PROMILIA:["AZUR_PROMILIA","蓝色星原","蓝色星原：旅谣","蓝色星原:旅谣"]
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
assert(main.includes("['gucc-game-card-atelier-final', '../styles/game-card-atelier.css?v=7']"));
assert(main.indexOf("gucc-game-chrome-final")<main.indexOf("gucc-game-card-atelier-final"),
  "Atelier layer must follow the shared chrome");
assert(worker.includes("game-card-atelier.css?v=7")&&worker.includes("src/game-card-plate.js"));
assert(css.includes("Atelier Cards v3") && css.includes("--folio-art"), "V3 art direction required");
assert(css.includes(".meta .badge.status-highlight::before{display:none"),"Duplicate status glyphs must not render");
assert(css.includes("flex-direction:column!important"),"Mobile title and statuses need separate rows");
assert(helper.includes('data-game-skin="${skin[0]}"'),"Plate must expose resolved skin identity");
assert(css.includes(':has(> [data-game-skin="AZUR_PROMILIA"])'),"Null game code must resolve to the same Azur visual skin");
assert(css.includes("Atelier Typography 4.0"),"Display typography missing");
assert(css.includes("Atelier Typography 4.3"),"Seven-skin real display font upgrade missing");
for(const name of ["b-cjk.woff2","b-latin.woff2","enf-tiejili-cjk.woff2","enf-barlow-latin.woff2","yys-longcang-cjk.woff2","yys-longcang-latin.woff2","g-cjk.woff2","g-latin.woff2"]){assert(css.includes("/"+name+"\""),"Missing actual font file "+name);}

const fontManifest=JSON.parse(read("scripts/game-title-fonts.json"));
for(const skin of ["HSR","ZZZ","WW","ENF","NTE","YYS","AZUR_PROMILIA"]){
 assert(css.includes('font-family:"GUCC Title '+skin+'"'),"Missing self-hosted font "+skin);
 assert(css.includes('[data-game-skin="'+skin+'"]'),"Missing resolved typography selector "+skin);
}
for(const name of ["hsr-engraved-cjk.woff2","hsr-engraved-latin.woff2","ww-zhimang-cjk.woff2","ww-zhimang-latin.woff2","nte-urban-cjk.woff2","nte-urban-latin.woff2"]){
 assert(fontManifest.files.some(f=>f.name===name),"Missing dedicated display resource "+name);
 assert(css.includes(name),"Dedicated display resource must be used "+name);
}
for(const f of fontManifest.files)assert(/^[a-f0-9]{40}$/.test(f.sha),"Unpinned font resource");
console.log("GUCC DB Atelier typography source contract: 7 themes × 4 record types, CSS precedence, semantic controls PASS.");

assert(css.includes('local("ZhenyanGB-Regular")'),"User-selected HSR local preference missing");
assert(!fontManifest.files.some(f=>/zhenyan|reeji/i.test(f.name+" "+f.path)),"Do not distribute restricted font without written permission");
