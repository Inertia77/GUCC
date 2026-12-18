import assert from 'node:assert/strict';
import {composePrompt,validateContext,entityCapabilities} from '../apps/intelligence/compose.mjs';
const doc=(key,kind='rule',domain='global')=>({key,kind,domain,title:key,body:'body '+key,version:1,state:'active'});
const docs=[doc('global.evidence'),doc('integration.taskring'),doc('game.scope'),doc('game.research_quality'),doc('game.archive'),...Object.values(entityCapabilities).flat().map(k=>doc(k,'capability','game')),doc('system.sql','capability','system')];
const game={code:'绝',title:'绝区零',tier:1,kind:'live_service'},id='11111111-1111-1111-1111-111111111111',entity={id,type:'character',name:'测试角色'},ctx={game,entity,resources:[{title:'旧资料'}],extra:'专项要求'};
const s=composePrompt(docs,'game.character',{...ctx,archiveMode:'formal'});assert.match(s,/普通 ChatGPT/);assert.match(s,/game.archive/);assert.match(s,/game.build/);assert.match(s,/game.party/);assert.match(s,/测试角色/);assert.match(s,/旧资料/);assert.match(s,/专项要求/);
assert(!composePrompt(docs,'game.build',ctx).includes('body game.archive'));assert.match(composePrompt(docs,'game.build',ctx),/不创建或修改/);
assert.throws(()=>composePrompt(docs,'game.party',ctx),/不匹配/);assert.throws(()=>composePrompt(docs,'game.build'),/请选择/);assert.throws(()=>composePrompt(docs,'game.build',{game}),/请输入/);assert.throws(()=>composePrompt(docs.filter(d=>d.key!=='game.archive'),'game.build',{...ctx,archiveMode:'formal'}),/必要规范/);assert.throws(()=>composePrompt([...docs,docs[0]],'system.sql'),/目录无效/);assert(!composePrompt(docs,'system.sql').includes('body game.scope'));assert.throws(()=>composePrompt(docs,'game.version',{game,subject:'版本',archiveMode:'formal'}),/没有正式归档契约/);
const draft=docs.map(d=>({...d,state:'draft'}));assert.match(composePrompt(draft,'game.build',ctx,'draft_preview'),/草案预览/);assert.throws(()=>composePrompt(draft,'game.build',ctx),/目录无效/);
assert.equal(validateContext({mode:'research_context',entity,game,resources:[]},'character',id).entity.name,'测试角色');assert.throws(()=>validateContext({mode:'research_context',entity,game:{...game,tier:5},resources:[]},'character',id));
console.log('NEXUS II standalone prompt completeness, context, authorization and draft isolation PASS');

const archiveBody='common contract\n角色：character RPC\n阵容：party RPC\n机制：mechanism RPC\n三类先查重 common protection';
const rf=docs.map(d=>d.key==='game.research_quality'?{...d,version:2,body:'CORE VIS'}:d.key==='game.archive'?{...d,version:2,body:archiveBody}:d);
for(const [type,keys] of Object.entries(entityCapabilities))for(const key of keys){
 const c={game,entity:{id,type,name:'test'},resources:[]};
 const answer=composePrompt(rf,key,c);
 assert.match(answer,/NEXUS · Research First/);
 assert.match(answer,/CORE VIS/);
 assert(!answer.includes('common contract'));
 assert(!answer.includes('body game.archive'));
 for(const other of Object.values(entityCapabilities).flat())if(other!==key)assert(!answer.includes('body '+other+'\n'));
 if(type==='version'){assert.throws(()=>composePrompt(rf,key,{...c,archiveMode:'formal'}));continue;}
 const formal=composePrompt(rf,key,{...c,archiveMode:'formal'});
 assert.match(formal,/common contract/);assert.match(formal,/common protection/);
 for(const other of ['character','party','mechanism'])assert.equal(formal.includes(other+' RPC'),other===type);
 assert.match(formal,/角色不得新增/);
}
assert.match(composePrompt(rf.map(d=>d.key==='game.archive'?{...d,body:'unknown archive layout'}:d),'game.character',{...ctx,archiveMode:'formal'}),/unknown archive layout/);
assert.match(composePrompt(rf.map(d=>({...d,state:'draft'})),'game.character',ctx,'draft_preview'),/NEXUS.*草案预览/);
assert.match(composePrompt(rf,'system.sql'),/GUCC NEXUS/);
console.log('NEXUS III all eight game capabilities, scoped SYNC, legacy fallback and read-only isolation PASS');

const cf=rf.map(d=>d.key==='game.research_quality'?{...d,version:3,body:'CORE VIS EXEC PRECHECK RESEARCH ARCHIVE LINK VERIFY REPORT'}:d.key==='game.archive'?{...d,version:3,body:archiveBody+'\n独立关联回读：SELECT resource_id;'}:d);
for(const [type,keys] of Object.entries(entityCapabilities))for(const key of keys){
 const c={game,entity:{id,type,name:'test'},resources:[]};
 const read=composePrompt(cf,key,c);
 assert.match(read,/NEXUS · Research First \/ Completion First/);assert.match(read,/PRECHECK RESEARCH ARCHIVE LINK VERIFY REPORT/);assert(!read.includes('独立关联回读'));
 if(type==='version')continue;
 const formal=composePrompt(cf,key,{...c,archiveMode:'formal'});assert.match(formal,/NEXUS · Research First \/ Completion First/);assert.match(formal,/独立关联回读/);
 for(const other of ['character','party','mechanism'])assert.equal(formal.includes(other+' RPC'),other===type);
}
assert.match(composePrompt(cf.map(d=>d.key==='game.archive'?{...d,version:2}:d),'game.character',{...ctx,archiveMode:'formal'}),/NEXUS · Research First/);
console.log('NEXUS III.1 completion edition, legacy compatibility, eight scopes and write-mode separation PASS');

for(const catalog of [docs,rf,cf])for(const [type,keys] of Object.entries(entityCapabilities))for(const key of keys){
 const context={game,entity:{id,type,name:'test'},resources:[],archiveMode:type==='version'?'answer_only':'formal'};
 const prompt=composePrompt(catalog,key,context);assert(!/^## .* · v\d+$/m.test(prompt));assert(!/^【GUCC NEXUS (?:II|III)(?:\.\d+)?\b/m.test(prompt));
}
assert.throws(()=>composePrompt(docs.map(d=>d.key==='game.character'?{...d,version:0}:d),'game.character',ctx),/目录无效/);
console.log('Generated prompt headings hide internal versions; catalog revision validation remains PASS');

assert(!composePrompt(cf.map(d=>d.key==='game.archive'?{...d,version:2}:d),'game.character',{...ctx,archiveMode:'formal'}).split('\n')[0].includes('Completion First'));
