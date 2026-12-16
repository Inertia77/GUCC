'use strict';
// Browser-level regression for sticky Save in actual GUCC DB character editor.
// Everything runs against the isolated gucc.test fixture; no production writes.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright-core'),F=require('./gucc-browser-fixture.cjs');
const out=path.resolve('tmp/db-editor-save-feedback');
const character={
  id:'isolated-character-01',
  name:'莉莉',
  character_name:'莉莉',
  full_name:'莉莉',
  game_code:'鸣',
  rarity:'5星',
  release_date:'2026-11-12',
  element:'衍射',
  profession:'佩枪',
  research_status:'✕',
  build_status:'✕',
  note:'隔离测试记录：本地长备注，不是真实生产数据。'.repeat(24),
  names:{en:'Lily',jp:'リリー',kr:'릴리'},
  links:[]
};
let browser;
(async()=>{
 await fs.mkdir(out,{recursive:true});
 browser=await chromium.launch({headless:true,executablePath:process.env.GUCC_TEST_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,1440]){
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:900},hasTouch:width===390,isMobile:width===390});
  const calls=[],errors=[];let failNextSave=true;
  await F.routes(context,{auth:true,cloud:{route:async route=>{
   const req=route.request().postDataJSON();calls.push(req);
   if(req.action==='searchCharacters')return route.fulfill({json:{ok:true,data:[character]}});
   if(req.action==='getCharacterDetail')return route.fulfill({json:{ok:true,data:character}});
   if(req.action==='saveCharacter'){
    if(failNextSave){failNextSave=false;return route.fulfill({status:400,json:{ok:false,error:'隔离测试：后端保存失败，请检查权限或连接'}})}
    return route.fulfill({json:{ok:true,data:{id:character.id}}});
   }
   return route.fulfill({json:{ok:true,data:[]}});
  }}});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('https://gucc.test/apps/command-center/',{waitUntil:'domcontentloaded'});
  await page.locator('[data-tab="characters"]').click();
  await page.locator('#characterResults [data-detail-char]').first().click();
  const form=page.locator('#charForm');
  const save=form.getByRole('button',{name:'保存角色'});
  await save.waitFor({state:'visible'});
  const hit=await save.evaluate(button=>{
   const r=button.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return {button:button.outerHTML,target:hit?.outerHTML.slice(0,250),valid:button.closest('form')?.checkValidity(),inside:button===hit||button.contains(hit)};
  });
  assert(hit.inside,'Save action covered by another element: '+JSON.stringify(hit));
  assert(hit.valid,'Loaded existing character form should be valid before edits');
  // Native required-field validation *prevents* submit events. This must
  // still give visible feedback right next to Save, not down in SaveLog.
  await form.locator('[name="name"]').fill('');
  const oldSaves=calls.filter(x=>x.action==='saveCharacter').length;
  await save.click();
  await page.locator('#charForm .editor-save-feedback[data-kind="error"]').waitFor({state:'visible'});
  assert.match(await page.locator('.editor-save-feedback').innerText(),/中文主名|必填|请检查/);
  assert.equal(calls.filter(x=>x.action==='saveCharacter').length,oldSaves,'Invalid form must not send backend mutations');
  assert(await save.isEnabled(),'Required field validation must leave Save usable');
  // Error feedback should remain visible above the footer, not scroll
  // out with the body.
  await page.screenshot({path:path.join(out,'invalid-'+width+'.png'),animations:'disabled'});
  await form.locator('[name="name"]').fill('莉莉');
  await save.click();
  await page.locator('.editor-save-feedback[data-kind="error"]').waitFor({state:'visible'});
  assert.match(await page.locator('.editor-save-feedback').innerText(),/隔离测试：后端保存失败/);
  assert(await save.isEnabled(),'Save failure should re-enable the action');
  assert(!(await form.locator('[name="note"]').inputValue()).includes('误写数据库'));
  await page.screenshot({path:path.join(out,'backend-error-'+width+'.png'),animations:'disabled'});
  await save.click();
  await page.locator('#characterEditor.hidden').waitFor({state:'attached'});
  assert.equal(calls.filter(x=>x.action==='saveCharacter').length,2,'Retry must actually send saveCharacter');
  assert.equal(calls.filter(x=>x.action==='saveCharacter')[1].payload.id,character.id,'Editing may not create a new character');
  assert(errors.length===0,'Runtime exceptions: '+errors.join(' | '));
  await page.screenshot({path:path.join(out,'saved-'+width+'.png'),animations:'disabled'});
  await context.close();
 }
 // Real browser pagination: first request must fetch only 24, then the
 // next request is made on demand. Keep the existing full-list edit test above.
 const pagingContext=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:900},hasTouch:true,isMobile:true});
 const pageCalls=[];
 const mechanismCalls=[];
 const records=Array.from({length:55},(_,i)=>({...character,id:'paged-'+i,character_name:'测试角色 '+i,name:'测试角色 '+i,research_status:i%2?'◯':'✕',build_status:'✕'}));
 await F.routes(pagingContext,{auth:true,cloud:{catalog:[
   {game_code:'绝',game_code_full:'ZZZ',game_title:'绝区零',play_tier:1,game_kind:'live_service'},
   {game_code:'鸣',game_code_full:'WW',game_title:'鸣潮',play_tier:1,game_kind:'live_service'},
   {game_code:'蓝',game_code_full:'AZUR_PROMILIA',game_title:'蓝色星原：旅谣',play_tier:3,game_kind:'live_service'}
 ],route:async route=>{
   const req=route.request().postDataJSON();
   if(req.action==='searchMechanisms')mechanismCalls.push(req.payload);
   if(req.action==='searchCharacters'){
     const p=req.payload;pageCalls.push(p);
     const rows=records.filter(row=>(!p.research_status||row.research_status===p.research_status)&&(!p.build_status||row.build_status===p.build_status)&&(!p.keyword||row.name.includes(p.keyword)));
     if(p.page_mode)return route.fulfill({json:{ok:true,data:{rows:rows.slice(p.offset,p.offset+p.limit),total:rows.length,offset:p.offset}}});
     return route.fulfill({json:{ok:true,data:rows}});
   }
   return route.fulfill({json:{ok:true,data:[]}});
 }}});
 const paged=await pagingContext.newPage();
 await paged.goto('https://gucc.test/apps/command-center/',{waitUntil:'domcontentloaded'});
 await paged.locator('#characterResults .item').first().waitFor();
 assert.equal(await paged.locator('#characterResults .item').count(),24);
 assert.equal(pageCalls.length,1,'No eager full-catalog download');
 assert.equal(pageCalls[0].limit,24);
 assert.equal(pageCalls[0].offset,0);
 assert.match(await paged.locator('#characterResults [data-list-progress]').innerText(),/24 \/ 55/);
 await paged.locator('#characterResults [data-load-more]').click();
 await paged.waitForFunction(()=>document.querySelectorAll('#characterResults .item').length===48);
 assert.equal(pageCalls[1].offset,24);
 await paged.locator('#characterResults [data-load-more]').click();
 await paged.waitForFunction(()=>document.querySelectorAll('#characterResults .item').length===55);
 assert.equal(pageCalls[2].offset,48);
 assert.equal(await paged.locator('#characterResults [data-load-more]').count(),0);
 assert.equal(new Set(await paged.locator('#characterResults .item').evaluateAll(els=>els.map(e=>e.dataset.itemId))).size,55);
 await paged.locator('#charKeyword').fill('测试角色 54');
 await paged.locator('#searchCharBtn').click();
 await paged.waitForFunction(()=>document.querySelectorAll('#characterResults .item').length===1);
 assert.equal(pageCalls.at(-1).offset,0);
 assert.equal(pageCalls.at(-1).keyword,'测试角色 54');
 assert.equal(await paged.locator('#characterResults .item').first().getAttribute('data-item-id'),'paged-54');
 // Every DB game selector must show a localized prefix while preserving its
 // canonical value for the API, theme matching, and saved filters.
 const selectors=await paged.locator('[data-game-filter] select, #mechanismGame').evaluateAll(els=>els.map(el=>({
   id:el.id,azur:[...el.options].find(o=>o.value==='蓝')?.textContent,
   zzz:[...el.options].find(o=>o.value==='绝')?.textContent,
   azurGroup:[...el.options].find(o=>o.value==='蓝')?.parentElement?.label,
   zzzGroup:[...el.options].find(o=>o.value==='绝')?.parentElement?.label
 })));
 assert.deepEqual(selectors.map(s=>s.id).sort(),['charGame','mechanismGame','partyGame','versionGame']);
 for(const selector of selectors){
   assert.equal(selector.azur,'蓝 · 蓝色星原：旅谣',selector.id);
   assert.equal(selector.zzz,'绝 · 绝区零',selector.id);
   assert.equal(selector.azurGroup,'γ 自由',selector.id);
   assert.equal(selector.zzzGroup,'α 核心',selector.id);
 }
 // Mobile search intentionally collapses advanced filters. Reopen them as a user would.
 await paged.locator('#characters .filter-mobile-toggle').click();
 assert(await paged.locator('#charGame').isVisible(),'Game filter must be visible after expanding');
 await paged.locator('#charGame').click();
 const picker=paged.locator('#dbGamePicker');
 await picker.waitFor({state:'visible'});
 assert.equal(await picker.locator('[data-tier="3"] [data-game-value="蓝"] strong').innerText(),'蓝色星原：旅谣');
 assert.equal(await picker.locator('[data-game-value=""][aria-pressed="true"]').count(),1);
 assert(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Picker must not overflow mobile viewport');
 await picker.locator('[data-game-value="蓝"]').click();
 await picker.waitFor({state:'hidden'});
 await paged.waitForFunction(()=>document.querySelector('#charGame').value==='蓝'&&!document.querySelector('#characterResults').hasAttribute('aria-busy'));
 assert.equal(pageCalls.at(-1).game_code,'蓝');
 console.log('DB game selector: localized Azur prefix in all filters, canonical short-code API value verified.');
 await paged.locator('[data-tab="mechanisms"]').click();
 await paged.waitForFunction(()=>document.querySelector('#mechanismGame option[value="蓝"]')?.textContent==='蓝 · 蓝色星原：旅谣' && document.querySelector('#mechanismResults').textContent.includes('没有'));
 assert.equal(mechanismCalls.length,1,'First unfiltered mechanism view must reuse its fresh catalog');
 await paged.locator('#mechanisms .filter-mobile-toggle').click();
 await paged.locator('#mechanismGame').focus();
 await paged.keyboard.press('Enter');
 await picker.waitFor({state:'visible'});
 await paged.keyboard.press('Escape');
 await picker.waitFor({state:'hidden'});
 assert.equal(await paged.locator('#mechanismGame').inputValue(),'');
 await paged.locator('[data-tab="more"]').click();
 await paged.getByText('加载性能诊断',{exact:true}).click();
 assert.match(await paged.locator('#dbTimingResult').innerText(),/API · searchCharacters · \d+ ms/);
 await paged.locator('#clearDbTimingBtn').click();
 assert.match(await paged.locator('#dbTimingResult').innerText(),/暂无测量记录/);
 await pagingContext.close();
 console.log('DB pagination: verified 24/48/55 rows, on-demand network offsets, unique IDs, and global keyword search.');
 await browser.close();
 console.log('DB editor Save: verified actual click, native invalid feedback, API rejection visibility, retriable successful save at 390/1440.');
})().catch(async error=>{console.error(error);await browser?.close();process.exitCode=1});
