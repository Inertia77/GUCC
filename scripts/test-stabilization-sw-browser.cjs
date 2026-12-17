'use strict';
const fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process');
const {chromium}=require('playwright-core'),{build,stamp}=require('./build-pages.cjs');
(async()=>{
 const out=path.resolve('tmp/stabilization-sw'),shaA='a'.repeat(40),shaB='b'.repeat(40);await fsp.mkdir(out,{recursive:true});
 build(path.join(out,'old'),shaA);build(path.join(out,'new'),shaB);
 // Contract: every directly linked local code asset of the four primary entry pages
 // must match an exact installed release URL, not merely a path without its version.
 const builtWorker=fs.readFileSync(path.join(out,'new/sw.js'),'utf8');
 const shellSection=builtWorker.match(/const APP_SHELL = \[([\s\S]*?)\n\];/)[1];
 const installed=new Set([...shellSection.matchAll(/"([^"]+)"/g)].map(m=>new URL(m[1],'https://gucc.test/').href));
 for(const entry of ['index.html','studio.html','apps/video-workspace/production-system/index.html','apps/publishing-console/index.html','reference/story-library.html','apps/action-hub/index.html','apps/intelligence/index.html','apps/content-control/index.html','apps/content-control/actions.html','apps/knowledge-archive/index.html','apps/research-reference/index.html']){
  const html=fs.readFileSync(path.join(out,'new',entry),'utf8');
  for(const m of html.matchAll(/(?:src|href)="([^"]+\.(?:m?js|css)(?:\?[^"]*)?)"/g)){
   const url=new URL(m[1],'https://gucc.test/'+entry);
   if(url.origin==='https://gucc.test')assert(installed.has(url.href),'Missing exact current entry asset: '+entry+' → '+url.href);
  }
 }
 const oldManifest=JSON.parse(fs.readFileSync(path.join(out,'old/manifest.webmanifest'),'utf8'));
 const newManifest=JSON.parse(fs.readFileSync(path.join(out,'new/manifest.webmanifest'),'utf8'));
 assert.deepEqual(oldManifest.icons,newManifest.icons,'Unchanged artwork must not trigger identity updates across releases');
 assert.equal(newManifest.id,'./');
 for(const icon of newManifest.icons){
  assert.match(icon.src,/\.[a-f0-9]{24}\.png$/);
  const bytes=fs.readFileSync(path.join(out,'new',icon.src));
  const hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0,24);
  assert(icon.src.includes('.'+hash+'.png'),'Icon URL must be derived from its actual bytes');
 }
 // Simulate a later manifest response under the stable URL. A controlling
 // worker must not return the install-time copy while the network is online.
 newManifest.description+=' / manifest refresh regression';
 // Baseline contains duplicate shell entries; deduplicate only the old fixture so
 // its legacy caching/update strategy can be installed and exercised for upgrade.
 const oldSource=fs.readFileSync(path.join(__dirname,'fixtures/legacy-sw.js'),'utf8');
 fs.writeFileSync(path.join(out,'old/sw.js'),stamp(oldSource,shaA).replace('cache.addAll(APP_SHELL)','cache.addAll([...new Set(APP_SHELL)])').replace('gucc-static-v59','gucc-static-'+shaA).replace('gucc-runtime-v50','gucc-runtime-'+shaA));
 let stage='old';const requests=new Map();
 const count=url=>requests.get(url)||0;
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');requests.set(url.pathname+url.search,count(url.pathname+url.search)+1);const name=decodeURIComponent(url.pathname);const file=path.resolve(out,stage,'.'+name+(name.endsWith('/')?'index.html':''));
  if(!file.startsWith(path.resolve(out,stage)+path.sep)){res.writeHead(403).end();return;}
  try{const bytes=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);}catch{console.error('fixture missing',name);res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.GUCC_TEST_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const context=await browser.newContext({serviceWorkers:'allow'});await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  let page=await context.newPage();await page.goto(origin+'/offline.html');
  console.log('installing old worker');await page.evaluate(async()=>{localStorage.setItem('gucc_creator_os_v2','draft-preserve');await navigator.serviceWorker.register('/sw.js');await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('old worker failed to activate')),25000))]);});console.log('old active');
  await page.reload();await page.waitForFunction(()=>navigator.serviceWorker.controller);
  const oldCaches=await page.evaluate(()=>caches.keys());assert(oldCaches.some(k=>k.includes('a'.repeat(40))));
  console.log('upgrading');stage='new';await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});
  for(let i=0;i<120;i++){if(await page.evaluate(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.waiting)))break;await new Promise(resolve=>setTimeout(resolve,250));}
  // The existing document stays with its original worker until it closes.
  assert.equal(await page.evaluate(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting)),true);
  await page.reload();const release=await page.evaluate(async()=>await (await fetch('/release.json',{cache:'no-store'})).json());assert.equal(release.sha,shaB);assert.equal(await page.evaluate(()=>localStorage.getItem('gucc_creator_os_v2')),'draft-preserve');
  await page.close();page=await context.newPage();await page.goto(origin+'/offline.html');for(let i=0;i<120;i++){if(await page.evaluate(async()=>!(await navigator.serviceWorker.getRegistration())?.waiting))break;await new Promise(resolve=>setTimeout(resolve,250));}
  const activeCaches=await page.evaluate(()=>caches.keys());assert(activeCaches.includes('gucc-static-'+shaB));assert(!activeCaches.includes('gucc-static-'+shaA));
  // A warm DB stylesheet is already in the exact deployed SHA precache.
  // The browser must not contact the server for it, but an earlier SHA must
  // use the network even when the URL was cached in the previous generation.
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  fs.writeFileSync(path.join(out,'new/manifest.webmanifest'),JSON.stringify(newManifest));
  const manifestBefore=count('/manifest.webmanifest');
  const freshManifest=await page.evaluate(async()=>await (await fetch('/manifest.webmanifest')).json());
  assert.equal(freshManifest.description,newManifest.description,'Installed worker must fetch latest manifest');
  assert(count('/manifest.webmanifest')>manifestBefore);
  const iconPath=new URL(newManifest.icons[0].src,origin+'/').pathname;
  const iconBefore=count(iconPath);
  await page.evaluate(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Icon unavailable');},iconPath);
  assert.equal(count(iconPath),iconBefore,'Content-addressed icon must reuse its precache');
  const legacyIcon='/assets/icons/gucc-icon-192.png?v=3',legacyBefore=count(legacyIcon);
  await page.evaluate(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Legacy icon unavailable');},legacyIcon);
  assert(count(legacyIcon)>legacyBefore,'Legacy icon URLs must revalidate online');
  const dbHtml=fs.readFileSync(path.join(out,'new/apps/command-center/index.html'),'utf8');
  assert(dbHtml.includes('src/main.js?v=16&release='+shaB));
  assert(dbHtml.includes('styles/app.css?release='+shaB));
  const css='/apps/command-center/styles/app.css?release=';
  const warmBefore=count(css+shaB),oldBefore=count(css+shaA);
  async function loadStyle(url){
    await page.evaluate(url=>new Promise((resolve,reject)=>{
      const link=document.createElement('link');link.rel='stylesheet';link.href=url;
      link.onload=()=>{link.remove();resolve()};link.onerror=()=>reject(Error('Style failed: '+url));
      document.head.append(link);
    }),url);
  }
  await loadStyle(css+shaB);await loadStyle(css+shaB);
  assert.equal(count(css+shaB),warmBefore,'Exact deployed SHA stylesheet must be served locally');
  await loadStyle(css+shaA);
  assert(count(css+shaA)>oldBefore,'Mismatched SHA must go to network');
  await page.evaluate(async()=>{await fetch('/assets/creator-portal-core.mjs?release='+ 'b'.repeat(40));});
  // Existing browser with obsolete lock keys must enter both portals after worker activation.
  await page.evaluate(()=>{localStorage.setItem('gucc_local_lock_verifier_v1','obsolete');sessionStorage.setItem('gucc_local_unlock_v1','obsolete');});
  for(const entry of ['/','/studio.html']){
    await page.goto(origin+entry,{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#portalContent').isVisible(),true);
    assert.equal(await page.locator('#accessGate, #gatePass, #lockBtn').count(),0);
    assert.equal(await page.evaluate(()=>localStorage.getItem('gucc_local_lock_verifier_v1')),null);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('gucc_local_unlock_v1')),null);
  }
  await page.goto(origin+'/offline.html');
  await context.setOffline(true);await page.reload();assert(await page.title());assert.equal(await page.evaluate(()=>localStorage.getItem('gucc_creator_os_v2')),'draft-preserve');
  const offlineManifest=await page.evaluate(async()=>await (await fetch('/manifest.webmanifest')).json());
  assert.equal(offlineManifest.description,newManifest.description,'Manifest remains readable offline');
  assert(await page.evaluate(async url=>(await fetch(url)).ok,iconPath),'Brand icon remains available offline');
  const offlineCode=await page.evaluate(async()=>{const r=await fetch('/assets/creator-portal-core.mjs?release='+'b'.repeat(40));return {ok:r.ok,text:await r.text()}});assert(offlineCode.ok);assert(offlineCode.text.includes('confirmedDeliverables'));
  // Resolve the current version from the actual stamped entry, never from a retired hardcoded version.
 const exactEntryAsset=(entry,asset)=>{
  const html=fs.readFileSync(path.join(out,'new',entry),'utf8');
  const matches=[...html.matchAll(/(?:src|href)="([^"]+\.(?:m?js|css)(?:\?[^"]*)?)"/g)]
   .map(m=>new URL(m[1],'https://gucc.test/'+entry)).filter(u=>u.origin==='https://gucc.test'&&u.pathname==='/'+asset);
  assert.equal(matches.length,1,'Expected one current entry asset: '+asset);
  assert.equal(matches[0].searchParams.get('release'),shaB,'Exact release identity: '+asset);
  assert(installed.has(matches[0].href),'Current entry asset must be in the installed shell: '+asset);
  return matches[0].pathname.slice(1)+matches[0].search;
 };
 for(const asset of [
  exactEntryAsset('apps/publishing-console/index.html','apps/publishing-console/publication-records.mjs'),
  'apps/command-center/src/date-window.mjs?release='+shaB,
  exactEntryAsset('apps/video-workspace/production-system/index.html','apps/video-workspace/production-system/creator-learning-loop.mjs'),
  exactEntryAsset('apps/publishing-console/index.html','apps/publishing-console/styles.css'),
  exactEntryAsset('apps/intelligence/index.html','apps/intelligence/intelligence.mjs'),
  exactEntryAsset('apps/intelligence/index.html','apps/intelligence/intelligence.css'),
  'reference/story-library/story-library/91-coverage-audit-20261207.md'
 ]){
   const available=await page.evaluate(async asset=>(await fetch('/'+asset)).ok,asset);assert(available,'new module missing from offline shell: '+asset);
  }
  await fsp.writeFile(path.join(out,'results.json'),JSON.stringify({old:shaA,current:shaB,upgrade:'passed',offline:'passed',draftPreserved:true,exactReleaseStyleNetworkRequests:0,mismatchedReleaseUsesNetwork:true},null,2));
  console.log('Real Service Worker upgrade passed: previous worker → waiting → activation, SHA resource identity, offline code and user draft preservation.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exit(1)});
