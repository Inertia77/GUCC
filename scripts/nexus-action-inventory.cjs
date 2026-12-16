'use strict';
// NEXUS migration inventory only. Legacy files are not runtime authority.
// Never launch, mutate Supabase, or emit credential-bearing URL values.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=[
 ['creator.publish','创作中心/01-publishing.bat'],
 ['creator.diffuse','创作中心/02-post-diffusion.bat'],
 ['creator.analytics','创作中心/03-analytics.bat'],
 ['creator.interactions','创作中心/04-interactions.bat'],
 ['creator.homepages','创作中心/05-homepages.bat'],
 ['game.video','游戏信息中心/06-game-information-check.ps1'],
 ['game.wiki','游戏信息中心/07-game-character-pages.bat'],
 ['game.observation','游戏信息中心/08-game-leak-character-pages.bat'],
 ['game.community','游戏信息中心/09-key-games-official-community-pages.bat'],
 ['game.video','游戏信息中心/10-other-games-bilibili-videos.bat'],
 ['learn.basic','游戏攻略UP主/11-basic-understanding-creators-videos.bat'],
 ['learn.story','游戏攻略UP主/12-game-story-analysis-creators-videos.bat'],
 ['learn.creators','游戏攻略UP主/13-game-learning-creators-videos.bat'],
 ['learn.youtube','游戏攻略UP主/14-youtube-game-commentary-reference-videos.bat']
];
// One-time migration crosswalk: account identity, not play tier. Live policy
// resolution must use production game_play_policies, never this list as scope.
const accounts={
 '1340190821':['hsr','official_main'], '508103429':['hsr','official_secondary'],
 '3493120220071960':['hsr','official_secondary'], '3707025802398400':['hsr','merchandise'],
 '1955897084':['wuwa','official_main'], '3493090606188642':['wuwa','fan_content'],
 '1636034895':['zzz','official_main'], '3546687932991974':['zzz','official_secondary'],
 '1265652806':['endfield','official_main'], '3546983822264909':['endfield','official_secondary'],
 '3546978883472274':['endfield','merchandise'], '3546636978489848':['nte','official_main'],
 '3546735515274028':['nte','official_secondary'], '30973654':['onmyoji','official_main'],
 '3546569016085336':['azur_promilia','official_main'], '642389251':['black_myth_wukong','official_main'],
 '3546833404037705':['stellar_blade','official_main'], '3461576715667734':['infinity_nikki','official_main'],
 '401742377':['genshin','official_main'], '3494379073309365':['ananta','official_main'],
 '320070259':['xuhuan','official_main'], '3546757206116480':['huan','official_main'],
 '3546886017387331':['honkai_nexus_anima','official_main'], '3546879304403742':['silver_palace','official_main'],
 '3546390615559007':['wangyue','official_main'], '3546622923377024':['petit_planet','official_main'],
 '27534330':['honkai_impact_3','official_main'], '161775300':['arknights','official_main'],
 '1409863611':['snowbreak','official_main'], '1197454103':['reverse_1999','official_main'],
 '3461571554577304':['duet_night_abyss','official_main']
};
const sensitive=/^(?:token|access[_-]?token|refresh[_-]?token|session(?:id)?|auth|authorization|password|secret|api[_-]?key|signature|sign|ticket|code)$/i;
function classify(raw,action,label,source,line){
 const out={action,label,source,line,verification:'legacy_unverified',url:null,game_key:null,account_kind:null,default_candidate:false};
 if(/^%~dp0[^\\/]+\.html$/i.test(raw))return {...out,kind:'local_reminder',reminder:raw.slice(5),reason:'Requires explicit browser-safe reminder mapping'};
 let url;try{url=new URL(raw.replace(/%%/g,'%'));}catch{return {...out,kind:'blocked',reason:'Invalid or unsupported target'};}
 if(url.protocol!=='https:'||url.username||url.password)return {...out,kind:'blocked',reason:'Only credential-free HTTPS endpoints supported'};
 if([...url.searchParams.keys()].some(k=>sensitive.test(k)))return {...out,kind:'blocked',reason:'Session or credential-like query parameter; replace with independently verified stable entry'};
 out.url=url.href;
 if(action==='game.video'){
   const match=url.hostname==='space.bilibili.com'&&url.pathname.match(/^\/(\d+)\/upload\/video\/?$/);
   const entry=match&&accounts[match[1]];
   return {...out,kind:entry?'web':'unmapped_game',game_key:entry?.[0]||null,account_kind:entry?.[1]||null,default_candidate:!!entry&&['official_main','official_secondary'].includes(entry[1]),reason:entry?null:'No approved game_key crosswalk; preserve historical target without launching'};
 }
 return {...out,kind:'web',default_candidate:action!=='game.observation'};
}
function parse(text,action,source){
 const rows=[];
 for(const [i,line] of text.split(/\r?\n/).entries()){
   const m=source.endsWith('.ps1')?line.match(/^\s*\[pscustomobject\]@\{\s*Url\s*=\s*'([^']+)';\s*Label\s*=\s*'([^']+)'/i):line.match(/^\s*call\s+:open\s+"([^"]+)"\s+"([^"]+)"/i);
   if(m)rows.push(classify(m[1],action,m[2],source,i+1));
   else if(/^\s*(?:call\s+:open|\[pscustomobject\]@\{\s*Url\s*=)/i.test(line))throw Error('Unparsed launch target: '+source+':'+(i+1));
 }
 if(!rows.length)throw Error('No launch targets: '+source);
 return rows;
}
function collect(read=rel=>fs.readFileSync(path.join(root,rel),'utf8')){
 return files.flatMap(([action,file])=>parse(read('automation/'+file),action,'automation/'+file));
}
function resolveVideoCandidates(rows,policies){
 if(!Array.isArray(policies)||!policies.length)throw Error('Live policy rows required');
 const byKey=new Map();
 for(const p of policies){if(!p.game_key||byKey.has(p.game_key)||![1,2,3,4,5].includes(Number(p.play_tier))||!['live_service','single_player'].includes(p.game_kind)||!Number.isFinite(Number(p.sort_order)))throw Error('Invalid or duplicate live policy');byKey.set(p.game_key,p);}
 const groups={ab:[],gamma:[],delta:[]},seen=new Set();
 for(const row of rows.filter(r=>r.action==='game.video'&&r.kind==='web'&&r.default_candidate).sort((a,b)=>Number(byKey.get(a.game_key)?.play_tier??99)-Number(byKey.get(b.game_key)?.play_tier??99)||Number(byKey.get(a.game_key)?.sort_order??999)-Number(byKey.get(b.game_key)?.sort_order??999))){
  const p=byKey.get(row.game_key);if(!p||Number(p.play_tier)===5||seen.has(row.url))continue;
  const tier=Number(p.play_tier);const group=tier<=2?'ab':tier===3?'gamma':'delta';
  // Observation defaults to the main official account only.
  if(tier===4&&row.account_kind!=='official_main')continue;
  seen.add(row.url);groups[group].push({...row,play_tier:tier});
 }
 return groups;
}
if(require.main===module){
 const rows=collect();
 const summary={total:rows.length,by_kind:{},by_action:{}};
 for(const r of rows){summary.by_kind[r.kind]=(summary.by_kind[r.kind]||0)+1;summary.by_action[r.action]=(summary.by_action[r.action]||0)+1;}
 // Output only counts and safe location metadata unless expressly exporting a review artifact.
 if(process.argv.includes('--json'))process.stdout.write(JSON.stringify({summary,rows},null,2)+'\n');
 else process.stdout.write(JSON.stringify(summary,null,2)+'\n');
}
module.exports={files,parse,collect,resolveVideoCandidates};
