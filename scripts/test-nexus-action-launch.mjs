import assert from 'node:assert/strict';
import {safeLaunchUrl,uniqueTargets,launchTargets} from '../apps/action-hub/action-launch.mjs';
assert.equal(safeLaunchUrl('javascript:alert(1)'),null);
assert.equal(safeLaunchUrl('https://user:pass@example.com/'),null);
assert.equal(safeLaunchUrl('https://example.com/?%74oken=secret'),null);
assert.equal(safeLaunchUrl('https://example.com/?token=secret'),null);
assert.equal(safeLaunchUrl('https://example.com'), 'https://example.com/');
const a={id:'a',url:'https://example.com'},b={id:'b',url:'https://example.com/'},c={id:'c',url:'https://example.net/'};
assert.deepEqual(uniqueTargets([a,b,c]),[a,c]);let calls=0,openedTo=null,tab={opener:{},location:{replace(v){openedTo=v;}}};
const result=launchTargets([a,b,c],()=>++calls===1?tab:null);assert.equal(tab.opener,null);assert.equal(openedTo,'https://example.com/');assert.deepEqual(result,{total:2,opened:[a],blocked:[c]});
console.log('NEXUS action URL safety, dedupe and partial popup handling PASS');

assert.equal(safeLaunchUrl('https://example.com/#access_token=secret'),null);
assert.equal(safeLaunchUrl('https://example.com/?%61=1'),null);
assert.equal(safeLaunchUrl('https://www.youtube.com/@example/videos'),'https://www.youtube.com/@example/videos');
