import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const script=fs.readFileSync(new URL('../assets/access-guard.js',import.meta.url),'utf8');
const retired=['gucc_local_lock_verifier_v1','gucc_local_unlock_v1','gucc_portal_access_v1','gucc_access_hash_v2'];
for (const path of ['/', '/apps/video-workspace/production-system/', '/apps/command-center/']) {
  for (const legacy of [false,true]) {
    const storage=()=>new Map([['gameup_session_v5','synthetic-auth'],['draft','synthetic-draft'],...(legacy?retired.map(k=>[k,'obsolete']):[])]);
    const local=storage(), session=storage();
    const appended=[];
    const window={location:{href:'https://example.invalid'+path,pathname:path,replace(){throw Error('Unexpected redirect');}},localStorage:{removeItem:k=>local.delete(k)},sessionStorage:{removeItem:k=>session.delete(k)}};
    const document={currentScript:{dataset:{root:'/'}},querySelector:()=>null,createElement:()=>({dataset:{}}),head:{appendChild:s=>appended.push(s.src)}};
    vm.runInNewContext(script,{window,document,URL});
    for(const k of retired){assert.equal(local.has(k),false);assert.equal(session.has(k),false);}
    assert.equal(local.get('gameup_session_v5'),'synthetic-auth');assert.equal(local.get('draft'),'synthetic-draft');
    assert.equal(window.GuccAccess,undefined);
    assert.ok(appended.some(x=>x.includes('gucc-shell.js')));
    if(path.includes('video-workspace'))assert.ok(appended.some(x=>x.includes('creator-pipeline-bridge.mjs')));
  }
}
for (const file of ['index.html','studio.html']) {
const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
assert.doesNotMatch(html,/accessGate|gatePass|lockBtn|is-locked|aria-hidden="true"[^>]*id="portalContent"/);
assert.match(html,/<main class="portal" id="portalContent">/);
}
console.log('Direct interface entry: fresh and migrated storage, Auth/drafts preserved, shell and creator bootstrap OK');
