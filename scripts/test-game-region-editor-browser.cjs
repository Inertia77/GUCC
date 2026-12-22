'use strict';
// Isolated Chromium regression. No real tokens, production API reads, or writes.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');
const fixture=require('./gucc-browser-fixture.cjs');

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.GUCC_TEST_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [390,1440]){
   const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
   let remote=null;
   let rows=[
    {game_key:'zzz',game_name:'绝区零',play_tier:1,game_kind:'live_service',server_scope:'GLOBAL',updated_at:'2026-12-18T07:00:00+00:00'},
    {game_key:'single',game_name:'单机样例',play_tier:4,game_kind:'single_player',server_scope:null,updated_at:'2026-12-18T07:00:00+00:00'}
   ],reads=0,writes=0;
   await fixture.routes(context,{auth:true,cloud:{playSession:true,route:async(route,u)=>{
    if(u.pathname.endsWith('/rest/v1/play_studio_state')){
     const method=route.request().method();
     if(method==='GET')return route.fulfill({json:remote?[remote]:[]});
     if(method==='PATCH')assert.equal(u.searchParams.get('version'),'eq.'+remote.version);
     else assert.equal(method,'POST');
     remote=route.request().postDataJSON();
     return route.fulfill({json:[remote]});
    }
    if(u.pathname.endsWith('/rest/v1/rpc/app_list_game_server_scopes')){
     reads++;
     return route.fulfill({json:rows});
    }
    if(u.pathname.endsWith('/rest/v1/rpc/app_update_game_server_scope')){
     writes++;
     const p=route.request().postDataJSON();
     assert.equal(p.p_game_key,'zzz');
     assert.equal(p.p_server_scope,'CN');
     assert.equal(p.p_expected_updated_at,'2026-12-18T07:00:00+00:00');
     rows=rows.map(row=>row.game_key==='zzz'?{...row,server_scope:'CN',updated_at:'2026-12-18T07:01:00+00:00'}:row);
     return route.fulfill({json:rows[0]});
    }
    return route.fulfill({json:{ok:true,data:[]}});
   }}});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('https://gucc.test/apps/command-center/',{waitUntil:'domcontentloaded'});
   await page.locator('#tab-more').click();
   await page.locator('#gameRegionDetails summary').click();
   await page.locator('.gucc-region-row').first().waitFor();
   assert.equal(await page.locator('.gucc-region-row').count(),2);
   const first=page.locator('.gucc-region-row').first();
   assert.equal(await first.locator('select').inputValue(),'GLOBAL');
   assert(await page.locator('.gucc-region-row').last().locator('select').isDisabled());
   assert(await first.locator('button').isDisabled());
   await first.locator('select').selectOption('CN');
   assert(await first.locator('button').isEnabled());
   await first.locator('button').click();
   await first.locator('.gucc-region-status').getByText(/云端回读确认/).waitFor();
   assert.equal(writes,1);
   assert(reads>=2,'Independent readback is required after saving');
   assert.equal(await first.locator('select').inputValue(),'CN');
   assert(await first.locator('button').isDisabled());
   assert.deepEqual(errors,[]);
   if(width===390)assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Region editor must not overflow on phones');
   await page.goto('https://gucc.test/apps/play-studio/');
   await page.click('#setup summary');
   await page.fill('[name=focus]','体验');
   await page.click('#policy button');
   await page.locator('#status:has-text("已保存")').waitFor();
   assert.equal(remote,null);
   await page.click('#sync');
   await page.waitForSelector('#status:has-text("核对云端记录。")');
   assert.equal(remote.payload.policies[0].focus,'体验');
   await page.selectOption('#mode','高难挑战');
   await page.fill('[name=boss]','Fixture');
   await page.click('#plan button');
   await page.click('#toggle');
   await page.getByRole('button',{name:'继续',exact:true}).waitFor();
   await page.waitForSelector('#status:has-text("核对云端记录。")');
   assert.equal(remote.payload.active.state,'paused');
   await page.reload();
   await page.getByRole('button',{name:'继续',exact:true}).click();
   await page.fill('[name=score]','0');
   await page.click('#attempt button');
   await page.waitForSelector('#runs p');
   await page.selectOption('[name=outcome]','未达标');
   await page.click('#finish button');
   await page.waitForSelector('#history summary');
   await page.waitForSelector('#status:has-text("核对云端记录。")');
   assert.equal(remote.payload.history.length,1);
   await page.click('#history summary');
   assert.match(await page.innerText('#history'),/0 分/);
   assert.match(await page.innerText('#history'),/未达标/);
   assert.equal(await page.inputValue('[name=focus]'),'体验');
   assert.equal(writes,1);
   assert.deepEqual(errors,[]);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   await context.close();
  }
  console.log('GUCC canonical region browser PASS: authenticated read, event-safe CAS update, cloud readback, mobile layout');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
