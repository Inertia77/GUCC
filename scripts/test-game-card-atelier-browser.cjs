"use strict";
/* Eight games × four real DB search modes, using isolated API fixtures.
 * Uses actual app DOM, styles, collapsible state and touch viewport geometry.
 * Never contacts production, never writes to Supabase.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright-core");
const { routes } = require("./gucc-browser-fixture.cjs");
const names = [
  ["崩","星轨档案","星穹列车档案"],
  ["绝","录像档案","新艾利都调查记录"],
  ["鸣","共鸣档案","共鸣频谱档案"],
  ["终","工程档案","塔卫工程日志"],
  ["异","异象档案","海特洛都市调查"],
  ["阴","平安卷宗","平安京式神卷宗"],
  [null,"星原旅记","蓝色星原：旅谣"], // Legacy null-code fallback remains supported.
  ["白","白银卷宗","白银之城"],
  ["FUTURE_GAME","未来游戏","未来游戏"] // Isolated fixture: neutral skin must not be a shorter blank card.
];
const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const rows = Object.fromEntries(["searchCharacters","searchParties","searchMechanisms","searchVersions"].map(
  (action,mode)=>[action,names.map(([code,,label],i)=>{
    const id=uuid(mode*10+i+1);
    const common={id,game_code:code,game_title:label};
    if(mode===0)return {...common,name:label,character_name:label,full_name:label+" 典藏档案",release_date:"2026-10-01",rarity:"S",element:"测试",research_status:"△",build_status:"✕",progress_note:"隔离浏览器视图检查。非生产数据。",build_guides:i===0?[{guide_key:"fixture",title:"隔离养成方案",server_scope:"国际服",conditions:"仅测试展示",review_status:"partial",equipment:[{label:"武器",recommended:"测试武器",alternative:"测试替代"}],main_stats:[{slot:"4号位",stat:"暴击率"}],stat_targets:[{stat:"暴击率",target:"80%",kind:"cap",basis:"测试局内条件",reason:"测试上限"}],substat_priority:"先暴击",after_targets:"再暴伤",sources:[{title:"隔离养成资料",url:"https://example.com/build"}]},{guide_key:"alt",title:"另一方案",conditions:"测试替代条件",review_status:"partial"}]:[],links:[{title:"隔离攻略",url:"https://example.com/guide",relation_type:"chatgpt_research"}]};
    if(mode===1)return {...common,summary:label+" · 研究阵容",party_type:"实战研究",status:"△",members:[{name:"档案成员一"},{name:"档案成员二"}],description:"隔离浏览器实测阵容说明。",links:[{title:"隔离阵容攻略",url:"https://example.com/party-guide",relation_type:"chatgpt_research"}]};
    if(mode===2)return {...common,title:label+" · 核心机制",mechanism_type:"switch",research_status:"△",verified_at:"2026-11-01",description:"隔离机制说明",links:[{title:"隔离机制资料",url:"https://example.com/mechanism-guide",relation_type:"chatgpt_research"}]};
    return {...common,version_no:"3."+String(i+1),version_name:label+" · 版本记录",start_date:"2026-10-01",end_date:null,
      banners:[{phase:code==="阴"?"other":"first_half",pool_type:"limited",entry_role:"featured_new",
        is_debut:true,character_name:"大天狗 · 高天铁羽",note:"官方版本消息与来源说明：长文本应该保持清晰可读。",
        start_at:"2026-10-10",end_at:"2026-11-09"},
        ...(code==="阴"?[{phase:"other",pool_type:"rerun",entry_role:"featured_rerun",
          is_debut:false,character_name:"咲耶",note:"待核实的角色卡池时间与来源，仍需明确标注。",
          start_at:"2026-10-10",end_at:null}]:[])],
      acquisitions:code==="阴"?[{character_name:"大天狗 · 高天铁羽",is_debut:true,acquisition_type:"event_reward",
        note:"非卡池获取：时间另计，应保持文字可读。",start_at:"2026-10-10",end_at:null}]:[],
      note:"仅供排版验证：长来源说明应在深色背景上保持清晰。"};
  })]
));
const modes=[
  ["characters","#tab-characters","#characterResults","角色记录"],
  ["parties","#tab-parties","#partyResults","阵容记录"],
  ["mechanisms","#tab-mechanisms","#mechanismResults","机制记录"],
  ["versions","#tab-versions","#versionResults","版本记录"]
];
(async()=>{
  const out=path.resolve("tmp/db-atelier-v4");
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({
    headless:true,
    executablePath:process.env.GUCC_TEST_EXECUTABLE,
    args:["--no-sandbox","--disable-dev-shm-usage"]
  });
  const errors=[],writes=[];
  try {
    for(const [width,height] of [[320,740],[390,844],[1440,900]]) {
      const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
      await routes(context,{auth:true,cloud:{catalog:[["绝","ZZZ","绝区零",1],["异","NTE","异环",1],["鸣","WW","鸣潮",1],["崩","HSR","崩坏：星穹铁道",1],["阴","YYS","阴阳师",3],["终","ENF","明日方舟：终末地",3],["蓝","AZUR_PROMILIA","蓝色星原：旅谣",3],["白","SILVER_PALACE","白银之城",3],["FUTURE_GAME","FUTURE_GAME","未来游戏",3]].map(([game_code,game_code_full,game_title,play_tier])=>({game_code,game_code_full,game_title,play_tier,game_kind:"live_service"})),route:async route=>{
        const request=route.request().postDataJSON();
        const action=String(request?.action||"");
        if(action==="searchVersions"&&request.payload?.db_overview===true)return route.fulfill({json:{ok:true,data:[{game_code:"终",game_title:"明日方舟：终末地",play_tier:3,characters:5,parties:2,mechanisms:3,versions:4,missing_release_date:1,missing_mechanism_verification:2,matrix:[{research:"◯",build:"△",count:5}]}]}});
        if(/^(save|create|update|delete)/i.test(action)) writes.push(action);
        return route.fulfill({json:{ok:true,data:rows[action]||[]}});
      }}});
      const page=await context.newPage();
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto("https://gucc.test/apps/command-center/");
      await page.waitForSelector("#mainView:not(.hidden)");
      await page.waitForFunction(()=>!!document.getElementById("gucc-game-card-atelier-final")?.sheet);
      if(width===390){
        await page.locator("#dbResearchOverview summary").click();
        await page.locator(".db-overview-matrix").waitFor();
        assert.equal(await page.locator(".db-overview-grid strong").first().innerText(),"5");
        assert((await page.locator(".db-overview-matrix a").allTextContents()).includes("5"),"Matrix must represent server totals");
        assert((await page.locator(".db-overview-matrix a").filter({hasText:/^5$/}).getAttribute("href")).includes("crs="));
        await page.locator("#dbResearchOverview summary").click();
      }
      for(const [mode,tab,result,kind]of modes){
        await page.locator(tab).click();
        await page.waitForFunction(({selector,count})=>document.querySelectorAll(selector+" > .item").length===count,{selector:result,count:names.length});
        const cards=page.locator(result+" > .item");
        if(mode==="versions"){
          const debutCard=cards.nth(names.findIndex(([code])=>code==="阴"));
          const summary=debutCard.locator(".version-debut-summary");
          assert.equal(await summary.locator("div > span").count(),1,"Debut summary must deduplicate banner and free acquisition");
          assert.equal(await summary.locator("div > span").innerText(),"大天狗 · 高天铁羽");
          assert.equal(await debutCard.locator(".banner-chip.is-debut").count(),2);
          assert.equal(await debutCard.locator(".banner-chip:not(.is-debut) .version-debut-tag").count(),0,"Reruns must not show debut tags");
        }
        await page.evaluate(async selector=>{
          const nodes=[...document.querySelectorAll(selector+" > .item")];
          await Promise.all(nodes.map(async n=>{
            const t=n.querySelector(".character-title-primary")||n.querySelector(".version-title > span:last-child:not(.version-no)")||n.querySelector(".item-title");
            const s=getComputedStyle(t);
            const family=s.fontFamily.split(",")[0];
            const loaded=await document.fonts.load(s.fontWeight+" 20px "+family,t.textContent);
            if(!loaded.length||loaded.some(f=>f.status!=="loaded"))throw Error("Display font failed to load: "+family);
          }));
          await document.fonts.ready;
        },result);
        const found=await cards.evaluateAll(nodes=>nodes.map(n=>({
          titleFont:getComputedStyle(n.querySelector(".character-title-primary")||n.querySelector(".version-title > span:last-child:not(.version-no)")||n.querySelector(".item-title")).fontFamily,
          titleWeight:getComputedStyle(n.querySelector(".character-title-primary")||n.querySelector(".version-title > span:last-child:not(.version-no)")||n.querySelector(".item-title")).fontWeight,
          titleStyle:getComputedStyle(n.querySelector(".character-title-primary")||n.querySelector(".version-title > span:last-child:not(.version-no)")||n.querySelector(".item-title")).fontStyle,
          titleDecoration:getComputedStyle(n.querySelector(".character-title-primary")||n.querySelector(".version-title > span:last-child:not(.version-no)")||n.querySelector(".item-title")).textDecorationStyle,
          code:n.dataset.gameCode,
          skin:n.querySelector(".game-card-plate")?.dataset.gameSkin,
          motif:getComputedStyle(n,"::before").backgroundImage,
          motifOpacity:Number(getComputedStyle(n,"::before").opacity),
          folioArt:getComputedStyle(n).getPropertyValue("--folio-art").trim(),
          glyph:getComputedStyle(n.querySelector(".game-card-plate__glyph")).clipPath,
          type:n.dataset.cardKind,
          plateName:n.querySelector(".game-card-plate__name")?.textContent,
          kind:n.querySelector(".game-card-plate__kind")?.textContent,
          plateCount:n.querySelectorAll(".game-card-plate").length,
          orbitTier:n.querySelector(".game-card-plate__orbit")?.dataset.orbitTier||null,
          orbitName:n.querySelector(".game-card-plate__orbit b")?.textContent||null,
          rendered:getComputedStyle(n).backgroundImage,
          radius:getComputedStyle(n).borderTopLeftRadius,
          border:getComputedStyle(n).borderTopColor,
          platePosition:getComputedStyle(n.querySelector(".game-card-plate")).position
        })));
        assert.equal(found.length,names.length,mode+"/"+width+": missing game cards");
        if(width===390){
          const toggle=page.locator("#"+mode+" .filter-mobile-toggle");
          if(await toggle.count()){
            if(await toggle.getAttribute("aria-expanded")!=="true")await toggle.click();
            assert.equal(await page.locator(".tabs").evaluate(el=>getComputedStyle(el).position),"relative","Expanded mobile filters must not sit behind sticky tabs");
            await toggle.click();
          }
        }
        for(let i=0;i<names.length;i++){
          assert.equal(found[i].code,names[i][0]||"",mode+"/"+width+": game code drift");
          assert.equal(found[i].plateName,names[i][1],mode+"/"+width+": missing title");
          assert.equal(found[i].kind,kind,mode+"/"+width+": incorrect kind");
          const expectedTier=names[i][0]===null?"3":["终","阴","白","FUTURE_GAME"].includes(names[i][0])?"3":"1";
          assert.equal(found[i].orbitTier,expectedTier,"ORBIT-5 must follow catalog, including legacy null-code records matched by exact game title");
          assert.equal(found[i].orbitName,expectedTier==="1"?"α 核心":expectedTier==="2"?"β 伴随":expectedTier==="3"?"γ 自由":null);
          assert(found[i].motif.includes("data:image/svg+xml") && found[i].folioArt.includes("data:image/svg+xml") && found[i].motifOpacity>0,mode+"/"+width+": missing visible motif "+names[i][1]);
          if(names[i][0]===null){assert.equal(found[i].skin,"AZUR_PROMILIA","null-code skin identity missing");assert(found[i].glyph.startsWith("polygon("),"Azur compass crest missing");assert(found[i].folioArt.includes("70b9b3"),"Azur meadow motif missing");}
          if(names[i][0]==="FUTURE_GAME"){assert.equal(found[i].skin,"NEUTRAL","Future game must retain a complete archive plate");}
          if(names[i][0]==="白"){assert.equal(found[i].skin,"SILVER_PALACE");assert(found[i].folioArt.includes("c9a97b"),"Silver Palace case-file motif missing");}
          assert(found[i].titleFont.includes("GUCC Card Title"),mode+"/"+width+": shared title font not applied");
          assert.equal(found[i].titleWeight,"400");
          assert.match(found[i].titleStyle,/oblique 7deg/);
          assert.equal(found[i].plateCount,1,mode+"/"+width+": duplicated visual band");
          assert.equal(found[i].platePosition,"absolute",mode+"/"+width+": band must not break card flow");
        }
        assert.equal(new Set(found.map(x=>x.titleFont)).size,1,"One shared display family required");
        assert.equal(new Set(found.map(x=>x.rendered)).size,names.length,mode+"/"+width+": skins must not be recolors of one background");
        if(mode==="versions"){
          const details=await cards.evaluateAll(nodes=>nodes.map(card=>{
            const chip=card.querySelector(".banner-chip");
            const ch=chip.querySelector(".banner-character");
            const type=chip.querySelector(".banner-type");
            const small=chip.querySelector("small");
            const cs=el=>getComputedStyle(el);
            return {
              code:card.dataset.gameCode,
              backgroundImage:cs(chip).backgroundImage,
              backgroundColor:cs(chip).backgroundColor,
              inset:cs(card).getPropertyValue("--game-inset").trim(),
              character:cs(ch).color,
              role:cs(type).color,
              note:cs(small).color,
              noteSize:Number.parseFloat(cs(small).fontSize),
              acquisitions:card.querySelectorAll(".version-acquisitions .banner-chip").length,
              acquisitionText:card.querySelector(".version-acquisitions .banner-chip small")?cs(card.querySelector(".version-acquisitions .banner-chip small")).color:null
            };
          }));
          const lum=hex=>{
            const rgb=hex.replace("#","").match(/.{2}/g).map(v=>parseInt(v,16)/255);
            return rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
              .reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
          };
          const ratio=(foreground,background)=>{
            const f=foreground.match(/\d+(?:\.\d+)?/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,"0")).join("");
            const a=lum("#"+f),b=lum(background);
            return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
          };
          for(const row of details){
            const bg=row.code==="阴"?"#1b171a":row.inset;
            for(const key of ["character","role","note"]){
              assert(ratio(row[key],bg)>=7,`version/${width}/${row.code}/${key}: text has insufficient contrast`);
            }
            if(row.code==="阴"){
              assert(!row.backgroundImage.includes("251, 244, 231"),"Onmyoji must not render legacy light parchment");
              assert(row.backgroundImage.includes("27, 23, 26")&&row.backgroundImage.includes("17, 18, 24"),
                "Onmyoji version entries need their explicit dark lacquer gradient");
              assert(row.noteSize>=12,"Onmyoji source and deadline text too small");
              assert.equal(row.acquisitions,1,"Onmyoji non-banner acquisition must render");
              assert(ratio(row.acquisitionText,bg)>=7,"Onmyoji acquisition note has insufficient contrast");
            }
          }
        }

        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
        assert(overflow<=2,mode+"/"+width+": horizontal overflow "+overflow);
        for (let index=0;index<names.length;index++) {
        const current=cards.nth(index);
        await current.locator("[data-card-toggle]").click();
        assert(await current.locator("[data-card-content]").evaluate(el=>el.hidden),mode+"/"+width+": collapse failed");
        const compact=await current.evaluate(card=>{
          const plate=card.querySelector(".game-card-plate");
          const title=card.querySelector(".item-title");
          const badge=card.querySelector(".meta .status-highlight");
          const button=card.querySelector("[data-card-toggle]");
          return { height:card.getBoundingClientRect().height, serial:getComputedStyle(plate.querySelector('.game-card-plate__serial')).display,kind:getComputedStyle(plate.querySelector('.game-card-plate__kind')).display,crest:getComputedStyle(plate.querySelector(".game-card-plate__crest")).display,
            plateBottom:plate.getBoundingClientRect().bottom,titleTop:title.getBoundingClientRect().top,
            badgeTop:badge?.getBoundingClientRect().top,badgeLeft:badge?.getBoundingClientRect().left,titleRight:title.getBoundingClientRect().right,titleBottom:title.getBoundingClientRect().bottom,
            glyph:badge?getComputedStyle(badge,"::before").display:null, buttonHeight:button.getBoundingClientRect().height };
        });
        assert.equal(compact.crest,"grid",mode+"/"+width+": compact emblem missing");
        assert.equal(compact.serial,"none",mode+"/"+width+": compact serial repeats visual noise");
        assert.equal(compact.kind,"none",mode+"/"+width+": compact kind repeats current tab");
        assert(compact.height>=(width>900?73:77),"All compact game cards must reserve identity-band geometry");
        assert(compact.height<=(width>900?90:132),mode+"/"+width+": compact actual game card too tall "+compact.height);
        if(width===390||width===1440) await current.screenshot({path:path.join(out,"compact-"+mode+"-"+index+"-"+width+".png"),animations:"disabled"});
        assert(compact.plateBottom<=compact.titleTop+1,mode+"/"+width+": plate overlaps title");
        if(width<=900){
          assert(compact.buttonHeight>=44,mode+"/"+width+": touch target too small");
          if(mode==="characters"){assert(compact.badgeLeft>=compact.titleRight-1,"mobile status glyphs must stay to the right of the title");assert.equal(compact.glyph,"none","duplicated status glyph");}
        }
        await current.locator("[data-card-toggle]").click();
        assert(!(await current.locator("[data-card-content]").evaluate(el=>el.hidden)),mode+"/"+width+": expand failed");
        }
        assert.equal(await cards.first().locator(".actions .danger").count(),1,mode+": missing delete action");
        if(mode==="characters"){
          const study=cards.first().locator("details[data-study]");
          await study.locator(':scope > summary').click();
          await study.locator('[data-add]').waitFor({state:'attached',timeout:8000});
          assert.equal(await study.locator('a[href="https://chatgpt.com/"]').count(),1);
          await study.locator(':scope > summary').click();
          const guide=cards.first().locator("details.character-build-guide");
          assert(await guide.evaluate(el=>el.open),"Build guide must be expanded by default");
          assert.equal(await guide.locator(".build-guide-plan").count(),2,"Independent build variants");
          assert.equal(await guide.locator(".build-guide-target>strong").innerText(),"80%");
          assert((await guide.innerText()).includes("达标后继续堆什么"));
          assert(await guide.locator("a").first().isVisible(),"Build source link visible");
          assert(await guide.locator(".build-guide-plan").first().evaluate(plan=>{const source=plan.querySelector(".build-guide-sources"),condition=plan.querySelector(".build-guide-text"),equip=plan.querySelector(".build-guide-equipment");return !!source&&!!condition&&!!equip&&source.getBoundingClientRect().bottom<=condition.getBoundingClientRect().top+1&&source.getBoundingClientRect().bottom<=equip.getBoundingClientRect().top+1;}),"Build sources must precede conditions and equipment");
          assert((await cards.nth(1).locator(".build-guide-empty").innerText()).includes("尚未补录"));
        }
        if(mode!=="versions"){
          const fold=cards.first().locator("details.db-reference-fold");
          assert(await fold.evaluate(el=>el.open),mode+": references must be open by default");
          assert(await fold.locator("a").first().isVisible(),mode+": reference link must be visible");
          assert(await fold.evaluate(el=>{const next=el.nextElementSibling;return el.classList.contains("db-reference-top")&&!!next&&el.getBoundingClientRect().bottom<=next.getBoundingClientRect().top+1;}),mode+": reference shelf must precede long detail content");
          if(mode==="characters")assert(await cards.first().evaluate(card=>{const ref=card.querySelector(".db-reference-top"),guide=card.querySelector(".character-build-guide");return !!ref&&!!guide&&ref.getBoundingClientRect().bottom<=guide.getBoundingClientRect().top+1;}),"Character references must be above build guide");
          await fold.locator("summary").click();
          assert(!(await fold.evaluate(el=>el.open)),"References must remain manually collapsible");
          await fold.locator("summary").click();
        }
        if(width===1440){
          const panel=page.locator("#"+mode);
          const toggle=panel.locator(".atlas-reader-mode");
          await page.setViewportSize({width,height:520});
          await toggle.click();
          const reader=panel.locator(".atlas-reader-active");
          await reader.waitFor();
          const nav=reader.locator(".atlas-reader-nav");
          const choices=nav.locator("[data-atlas-choice]");
          assert.equal(await choices.count(),names.length);
          await nav.evaluate(el=>el.scrollTop=el.scrollHeight);
          assert(await nav.evaluate(el=>el.scrollTop>0),"Reader index must be independently scrollable");
          await choices.last().click();
          await nav.evaluate(el=>el.scrollTop=0);
          const geometry=await reader.evaluate(el=>{
            const nav=el.querySelector(".atlas-reader-nav"), first=nav.querySelector("[data-atlas-choice]");
            const toolbar=el.closest(".tab-panel").querySelector(".toolbar");
            return {scroll:nav.scrollTop,firstTop:first.getBoundingClientRect().top,
              navTop:nav.getBoundingClientRect().top,toolbarBottom:toolbar.getBoundingClientRect().bottom,
              height:nav.clientHeight};
          });
          assert.equal(geometry.scroll,0,"Index must return to scroll origin");
          assert(geometry.firstTop>=geometry.navTop-1,"First choice clipped at origin");
          assert(geometry.toolbarBottom<=geometry.navTop+1,"Toolbar must never cover the reader");
          await choices.first().click();
          assert.equal(await cards.first().evaluate(el=>el.classList.contains("atlas-reader-selected")),true);
          if(mode!=="versions")assert(await cards.first().locator("details.db-reference-fold").evaluate(el=>el.open),mode+": references stay expanded in the reader");
          if(mode==="characters")assert(await cards.first().locator("details.character-build-guide").evaluate(el=>el.open),"Build guide visible in atlas reader");
          await toggle.click();
          await page.setViewportSize({width,height});
        }
        if(width===390||width===1440) {
          await page.evaluate(()=>document.fonts.ready);
          await page.screenshot({path:path.join(out,mode+"-"+width+".png"),fullPage:true,animations:"disabled"});
        }
        if(mode==="characters"&&(width===390||width===1440)){
          for(let i=0;i<names.length;i++) {
            await cards.nth(i).screenshot({path:path.join(out,"skin-"+(names[i][0]||"AZUR_PROMILIA")+"-"+width+".png"),animations:"disabled"});
          }
        }
      }
      await context.close();
    }
    assert.deepEqual(errors,[],"Browser runtime errors: "+errors.join("; "));
    assert.deepEqual(writes,[],"Visual acceptance must never modify data");
    console.log("GUCC Atelier v3.1: 8 skins + neutral fallback × 4 modes × 3 viewports, state toggles, real CSS differentiation, no data writes PASS.");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
