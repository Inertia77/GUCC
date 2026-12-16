import assert from 'node:assert/strict';
import {canEdit,draftPayload,filterDocuments,activationPayload} from '../apps/content-control/control-model.mjs';
const a={key:'game.build',state:'draft',kind:'capability',domain:'game',version:1},b={...a,state:'superseded'},c={...a,kind:'source',state:'archived',domain:'creator'};
assert(canEdit(a));assert(!canEdit(b));assert(!canEdit(c));assert.deepEqual(draftPayload(a,'新草案'),{key:'game.build',expected_version:1,body:'新草案'});
assert.throws(()=>draftPayload(b,'x'),/不可/);assert.throws(()=>draftPayload(a,'   '),/字符/);assert.deepEqual(filterDocuments([a,b,c],'creator'),[c]);assert.deepEqual(filterDocuments([a,b,c],'draft'),[a]);console.log('NEXUS draft version UI contract PASS');

const active={...a,state:'active',version:1},draft={...a,version:2};assert(canEdit(active));assert.deepEqual(activationPayload(draft,[active,draft]),{key:a.key,expected_version:2,expected_active_version:1});assert.throws(()=>activationPayload(active,[active]));
