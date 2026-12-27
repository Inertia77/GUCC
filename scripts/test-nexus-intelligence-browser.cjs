"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs/promises");
const {chromium}=require("playwright-core"),{fixture}=require("./gucc-unified-fixture.cjs");
const id="fd90d524-2a3d-41bc-b5bc-01b2b8df5dd1";
const d=(key,kind="rule",domain="global")=>({key,title:key,kind,domain,state:"active",version:1,body:"fixture "+key});
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.GUCC_TEST_EXECUTABLE,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{const c=await b.newContext({serviceWorkers:"block"}),f=fixture();await f.install(c);
await c.addInitScript(()=>{window.__copied='';window.__opened='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text;}}});window.open=()=>({opener:window,location:{replace(url){window.__opened=url;}},close(){window.__opened='closed';}});});
await c.route("**/apps/command-center/src/config.js",route=>route.fulfill({contentType:"text/javascript",body:'export const CONFIG={SUPABASE_URL:"https://api.gucc.test",SUPABASE_ANON_KEY:"fixture",EDGE_FUNCTION_NAME:"gameup-api"};'}));
await c.route("**/apps/command-center/src/auth.js",route=>route.fulfill({contentType:"text/javascript",body:'export const isLoggedIn=()=>true;export const getAccessToken=async()=>"fixture";export const clearSession=()=>{};export const getSession=()=>({access_token:"fixture",user:{id:"owner"}});'}));
let fail=false;const requests=[],chatLinks=[];const game={code:"绝",title:"绝区零",tier:1,kind:"live_service"};const types={character:"隔离测试角色",party:"隔离测试阵容",mechanism:"隔离测试机制",version:"隔离测试版本"};
await c.route("**/functions/v1/gameup-api",async route=>{const req=route.request();if(req.method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,OPTIONS"}});const {action,payload}=req.postDataJSON();requests.push(action);const headers={"access-control-allow-origin":"*"},response=data=>route.fulfill({headers,json:{ok:true,data}});
if(action==="getCharacterDetail")return response({id,links:[{title:"隔离正式档案",relation_type:"notion_analysis",url:"https://app.notion.com/p/"+id.replaceAll("-","")+"?pvs=204"}]});
if(action==="nexusAiCatalog"){if(fail)return route.fulfill({headers,status:503,json:{ok:false,error:"fixture unavailable"}});return response({mode:"active_research",archive_count:16,documents:[d("global.evidence"),d("integration.taskring"),d("game.scope"),d("game.research_quality"),d("game.archive"),...["character","persona","build","personal_build","party","mechanism","version","lore"].map(k=>d("game."+k,"capability","game")),d("system.sql","capability","system")]});}
if(action==="searchVersions"&&payload.db_catalog)return response([{game_code:"绝",game_code_full:"ZZZ",game_title:"绝区零",play_tier:1,game_kind:"live_service"},{game_code:"鸣",game_code_full:"WW",game_title:"鸣潮",play_tier:1,game_kind:"live_service"}]);
if(action==="nexusResearchChats"){const {entity_type,entity_id,operation}=payload;if(operation==="add"&&!chatLinks.length)chatLinks.push({id:"22222222-2222-2222-2222-222222222222",title:payload.title,url:payload.chat_url});return response({entity_type,entity_id,id:operation==="add"?chatLinks[0].id:null,links:chatLinks});}
if(action==="nexusResearchContext"&&payload.entity_id===id&&types[payload.entity_type])return response({mode:"research_context",game,entity:{id,type:payload.entity_type,name:types[payload.entity_type],...(payload.entity_type==="character"?{build_guides:[]}:payload.entity_type==="party"?{members:[{name:"隔离成员"}]}:{})},resources:fail?[]:[{title:"隔离正式档案",relation_type:"notion_analysis",url:"https://www.notion.so/"+id.replaceAll("-","")}]});
return route.fulfill({headers,status:400,json:{ok:false,error:"unexpected fixture request"}});});
const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await fs.mkdir("tmp/nexus-browser",{recursive:true});

for(const width of [390,1440]){
 fail=width===390;
 await p.setViewportSize({width,height:900});
 await p.goto(f.origin+"/apps/intelligence/?cap=game.build&character="+id);
 await p.locator('[data-pages] a').waitFor();
 assert.equal(await p.locator('[data-pages] a').count(),1);
 assert.equal(await p.locator('#aiOutput').count(),0);
 await p.locator('[data-pages] button').click();
 assert((await p.evaluate(()=>window.__copied)).includes(id.replaceAll('-','')));
 if(width===390){
  await p.locator('#study summary').click();
  await p.fill('[data-title]','隔离旧会话');
  await p.fill('[data-url]','https://chatgpt.com/c/00000000-0000-0000-0000-000000000001');
  await p.click('[data-add]');
  await p.getByText('已关联并回读确认。').waitFor();
 }
 await p.locator('[data-chats] a').waitFor();
 await p.screenshot({path:"tmp/nexus-browser/intelligence-"+width+".png",fullPage:true});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
}
for(const type of ["party","mechanism","version"]){
 await p.goto(f.origin+"/apps/intelligence/?type="+type+"&entity="+id);
 await p.getByText(types[type],{exact:false}).waitFor();
 await p.locator('[data-pages] a').waitFor();
}
assert(requests.every(x=>["getCharacterDetail","nexusResearchContext","nexusResearchChats"].includes(x)));
assert.deepEqual(errors,[]);console.log("Desktop/mobile, Notion fallback, deduplication, chat persistence and four research routes PASS");
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
