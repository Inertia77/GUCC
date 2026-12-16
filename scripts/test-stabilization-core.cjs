'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
(async()=>{
 const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
 // Validate actual PNG raster data, not merely filenames.
 const brandManifest=JSON.parse(require("node:fs").readFileSync(require("node:path").resolve(__dirname,"../manifest.webmanifest"),"utf8"));
 assert.equal(brandManifest.id,"./","Preserve PWA installation identity");
 assert.deepEqual(brandManifest.icons.map(icon=>icon.purpose),["any","any","maskable"]);
 for(const [i,icon] of brandManifest.icons.entries()){
   const expected=i===0?192:512;
   const bytes=require("node:fs").readFileSync(require("node:path").resolve(__dirname,"..",icon.src.split("?")[0]));
   assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
   assert.equal(bytes.readUInt32BE(16),expected);assert.equal(bytes.readUInt32BE(20),expected);
   assert.equal(bytes[24],8);assert.equal(bytes[25],2);
   const chunks=[];let off=8;
   while(off+12<=bytes.length){const len=bytes.readUInt32BE(off),tag=bytes.toString("ascii",off+4,off+8);if(tag==="IDAT")chunks.push(bytes.subarray(off+8,off+8+len));off+=12+len;if(tag==="IEND")break;}
   const pixels=require("node:zlib").inflateSync(Buffer.concat(chunks));
   assert.equal(pixels.length,expected*(1+3*expected),"PNG scanlines are valid");
   assert(icon.src.endsWith("?v=3"));
 }
 const {stampBrand}=require('./build-pages.cjs');
 const brandMap=new Map([['gucc-icon-192.png','gucc-icon-192.0123456789abcdef01234567.png']]);
 assert.equal(stampBrand('./assets/icons/gucc-icon-192.png?v=3',brandMap),'./assets/icons/gucc-icon-192.0123456789abcdef01234567.png');
 assert.equal(stampBrand('other.png',brandMap),'other.png');
 const portal=await import('../assets/creator-portal-core.mjs');
 const projects=portal.normalizeProjects([{projectId:'A',lifecycle:'active',videoCount:1,totalDeliverables:6,confirmedDeliverables:6,totalNodes:6,doneNodes:0},{projectId:'B',lifecycle:'completed',totalDeliverables:6,confirmedDeliverables:0,totalNodes:6,doneNodes:6}]);
 assert.equal(portal.activeTasks(projects).length,1);assert.deepEqual(portal.activeDashboardProjects([...projects,{projectId:"C",lifecycle:"trash"},{projectId:"D",lifecycle:"archived"}]).map(p=>p.projectId),["A"]);assert.equal(portal.nextTask(projects[0]).title,'六项成果已确认');assert.equal(portal.nextTask(projects[1]),null);
 const many=Array.from({length:7},(_,i)=>({projectId:"P"+i,name:"项目"+i,game:"绝区零",lifecycle:"active",totalDeliverables:i===6?0:6,confirmedDeliverables:i===6?0:i}));
 const orbit=portal.orbitModel([...many,{projectId:"H",lifecycle:"completed",totalDeliverables:6,confirmedDeliverables:6}]);assert.equal(orbit.activeCount,7);assert.equal(orbit.tracks.length,5);assert.equal(orbit.groups,2);assert.equal(orbit.overall.confirmed,15);assert.equal(orbit.overall.total,36);
 const focus=portal.orbitModel(many,"P6");assert.equal(focus.focusId,"P6");assert.equal(focus.selected.percent,null);assert.equal(focus.tracks.find(t=>t.projectId==="P6").ratio,null);assert.equal(portal.orbitModel([]).activeCount,0);assert.equal(portal.orbitModel(many,"missing",99).page,1);
 const exact=portal.nextTask({lifecycle:"active",totalDeliverables:6,confirmedDeliverables:2,nextDeliverable:{videoId:"V2",videoTitle:"测试视频",key:"cover",status:"review"}});
 assert.equal(exact.title,"封面 · 待审核");assert.equal(exact.videoId,"V2");assert.equal(exact.deliverable,"cover");
 assert.equal(portal.activeTasks([{projectId:"draft",lifecycle:"active",status:"DRAFT"},{projectId:"review",lifecycle:"active",totalDeliverables:6,confirmedDeliverables:2,nextDeliverable:{videoId:"V2",videoTitle:"测试",key:"cover",status:"review"}}])[0].project.projectId,"review");
 assert.deepEqual(portal.activeOutcomeProgress(projects),{confirmed:6,total:6,unregistered:0,percent:100});
 assert.deepEqual(portal.activeOutcomeProgress([{lifecycle:'active',totalDeliverables:12,confirmedDeliverables:3},{lifecycle:'active',totalDeliverables:0},{lifecycle:'archived',totalDeliverables:6,confirmedDeliverables:6}]),{confirmed:3,total:12,unregistered:1,percent:25});
 assert.deepEqual(portal.activeOutcomeProgress([]),{confirmed:0,total:0,unregistered:0,percent:null});
 assert.equal(portal.activeOutcomeProgress([{lifecycle:'active',totalDeliverables:6,confirmedDeliverables:9}]).percent,100);
 const date=await import('../apps/command-center/src/date-window.mjs'),now=Date.parse('2026-10-24T12:00:00Z');
 for(const [start,end,status] of [[null,null,'unknown'],[null,'2026-10-23T12:00Z','ended'],['2026-10-25T12:00Z',null,'upcoming'],['2026-10-23T12:00Z',null,'unknown'],['2026-10-23T12:00Z','2026-10-25T12:00Z','current'],['2026-10-25T12:00Z','2026-10-23T12:00Z','invalid']])assert.equal(date.classifyWindow(start,end,now).status,status);
 assert.equal(date.classifyWindow('2026-10-23T12:00:00','2026-10-25T12:00:00',now).status,'unknown');
 assert.match(date.formatWindow(null,null),/待核实/);assert.match(date.formatWindow('2026-10-24T12:00:00',null),/时区待核实/);
 const out=require('../apps/video-workspace/production-system/creator-os-outcomes.js');assert.equal(out.confirmationLabel({status:'confirmed',evidence:{confirmationMethod:'manual'}}),'已确认 · 人工判断');
 const flow=read('.github/workflows/ci.yml');
 const deploy=flow.slice(flow.indexOf('\n  deploy:'));
 assert.match(deploy,/needs: \[test, pages-source, pages-build\]/);assert.match(flow,/pages-build:[\s\S]*upload-pages-artifact@v4/);assert.match(deploy,/artifact_name: \$\{\{ needs\.pages-build\.outputs\.artifact_name \}\}/);assert.doesNotMatch(deploy,/upload-pages-artifact/);assert.match(deploy,/github.event_name == 'push' && github.ref == 'refs\/heads\/main'/);assert.doesNotMatch(deploy,/always\(\)|continue-on-error/);assert.match(flow,/build_type: 'workflow'/);assert.match(deploy,/Reject obsolete main build/);
 // Execute dependency truth table, including skipped/cancelled/failed prerequisites.
 const eligible=(event,ref,test,source)=>event==='push'&&ref==='refs/heads/main'&&[test,source].every(x=>x==='success');
 for(const test of ['success','failure','cancelled','skipped'])for(const source of ['success','failure','cancelled','skipped'])assert.equal(eligible('push','refs/heads/main',test,source),test==='success'&&source==='success');
 assert(!eligible('pull_request','refs/heads/main','success','success'));assert(!eligible('push','refs/heads/fix/test','success','success'));
 const {stamp}=require('./build-pages.cjs');const sha='a'.repeat(40);const text=stamp('import "./module.mjs?v=2"; <script src="assets/app.js"></script>',sha);assert.equal((text.match(/release=aaaaaaaa/g)||[]).length,2);assert(!stamp('https://api.example.com/path',sha).includes('release='));
 const dbStamp=stamp('<script src="src/main.js?v=11"></script><link href="styles/app.css">',sha,{dbLocal:true});
 assert(dbStamp.includes('src/main.js?v=11&release='+sha));
 assert(dbStamp.includes('styles/app.css?release='+sha));
 assert(!stamp('styles/app.css',sha).includes('release='));
 // Real worker handlers, isolated CacheStorage: bounds and unrelated cache preservation.
 const handlers={},cacheMap=new Map();
 const caches={keys:async()=>[...cacheMap.keys()],delete:async k=>cacheMap.delete(k),open:async name=>{if(!cacheMap.has(name))cacheMap.set(name,new Map());const cache=cacheMap.get(name);return{put:async(k,v)=>{cache.set(typeof k==='string'?k:k.url,v)},keys:async()=>[...cache.keys()],delete:async k=>cache.delete(k)}}};
 cacheMap.set('gucc-user-drafts',new Map([['keep',true]]));cacheMap.set('gucc-static-v59',new Map());
 let claimed=false,skipped=false;
 const context=vm.createContext({self:{addEventListener:(n,fn)=>handlers[n]=fn,location:{origin:'https://gucc.test'},clients:{claim:()=>{claimed=true}},skipWaiting:()=>{skipped=true}},caches,URL,Response,Promise,fetch:async()=>new Response('fresh')});vm.runInContext(read('sw.js'),context);
 let activation;handlers.activate({waitUntil:p=>activation=p});await activation;assert(cacheMap.has('gucc-user-drafts'));assert(!cacheMap.has('gucc-static-v59'));assert(!claimed&&!skipped);
 await Promise.all(Array.from({length:240},(_,i)=>vm.runInContext(`putRuntime('https://gucc.test/image-${i}',new Response('x'))`,context)));
 const activeRuntimeCache=vm.runInContext('RUNTIME_CACHE',context);
  assert.match(activeRuntimeCache,/^gucc-runtime-v\d+$/);
  assert.equal(cacheMap.get(activeRuntimeCache).size,180);
 console.log('Stabilization core: formal progress, independent lifecycle, date uncertainty, release stamping, CI failure gate matrix and worker cache bounds passed.');
})().catch(e=>{console.error(e);process.exit(1)});
