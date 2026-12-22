import assert from 'node:assert/strict';
import {start,change,advice,elapsed} from '../apps/play-studio/model.mjs';
const game={game_key:'demo',game_kind:'live_service',server_scope:null};
const plan={mode:'高难挑战',boss:'TEST',budget:'20'};
assert.throws(()=>start(game,plan,0,'1'));
game.server_scope='GLOBAL';
let s=start(game,plan,0,'1');
assert.match(advice(s,900000),/15/);
s=change(s,'pause',{},5000);
assert.equal(elapsed(s,50000),5000);
s=change(s,'resume',{},50000);
for(let i=1;i<=3;i++)s=change(s,'attempt',{score:'0',result:'未达标'},50000+i);
assert.match(advice(s,51000),/三次/);
assert.match(advice(s,1300000),/预算/);
s=change(s,'end',{outcome:'未达标',reward:'已领取'},60000);
assert.equal(s.ms,15000);
assert.equal(s.state,'ended');
assert.equal(s.outcome,'未达标');
assert.equal(s.reward,'已领取');
assert.equal(s.attempts.length,3);
assert.throws(()=>change(s,'resume',{},61000));

import {exchange,reconcile,snapshot} from '../apps/play-studio/sync.mjs';
const local={active:null,history:[s],policies:[{key:'demo',focus:'a'}]};
let stored, writes=0;
async function transport(method,filter,body){
  if(method==='GET')return stored?[stored]:[];
  if(stored&&filter!=='&version=eq.'+stored.version)return [];
  writes++;
  stored=structuredClone(body);
  return [stored];
}
const first=await exchange(local,transport);
assert.equal((await exchange(local,transport)).version,first.version);
assert.equal(writes,1);
assert.deepEqual(reconcile({...local,dirty:false,cloudVersion:'old'},first),snapshot(local));
const different={...local,dirty:true,cloudVersion:'old',policies:[{key:'demo',focus:'b'}]};
assert.equal((await exchange(different,transport)).conflict.version,first.version);
await assert.rejects(exchange(different,transport,'local','obsolete'));
await assert.rejects(exchange(different,async()=>{throw Error('offline')}));
const edited=await exchange(different,transport,'local',first.version);
assert.equal(edited.payload.policies[0].focus,'b');
assert.equal(edited.payload.history.length,1);
assert.equal(reconcile({...local,active:{id:s.id}},first).active,null);
await assert.rejects(exchange({...different,cloudVersion:edited.version,history:[]},
  async method=>method==='GET'?[edited]:[]));
