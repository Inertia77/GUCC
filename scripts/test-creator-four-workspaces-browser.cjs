"use strict";
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs/promises");
const {chromium}=require("playwright-core");
const {fixture}=require("./gucc-unified-fixture.cjs");
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.GUCC_TEST_EXECUTABLE,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const f=fixture(),context=await b.newContext({serviceWorkers:"block"});await f.install(context);
  for(const [p,v,k] of [["A","FIONI","script"],["B","MAIN","visual"]])f.deliverables.set(f.key(p,v,k),{project_id:p,video_id:v,deliverable_key:k,status:"confirmed",revision:1});
  // More than a REST page, including rows outside registered videos, must not inflate totals.
  for(let i=0;i<201;i++)f.deliverables.set(f.key("A","ZZ-UNREGISTERED-"+i,"script"),{project_id:"A",video_id:"ZZ-UNREGISTERED-"+i,deliverable_key:"script",status:"confirmed"});
  const page=await context.newPage(),errors=[];
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  page.on("pageerror",e=>errors.push(e.message));
  const out=path.resolve("tmp/creator-four-workspaces");
  await fs.mkdir(out,{recursive:true});
  const navigate=async(view,index)=>{
   if((await page.viewportSize()).width<=700){
    await page.getByRole("button",{name:"选择工作区",exact:true}).click();
    await page.getByRole("dialog",{name:"选择工作区"}).locator("nav button").nth(index).click();
   }else await page.locator('.os-nav [data-view="'+view+'"]').click();
  };
  for(const width of [1440,390,360,430]){
   await page.setViewportSize({width,height:width===390?844:900});
   await page.goto(f.origin+"/apps/video-workspace/production-system/?project=A&video=FIONI");
   await page.waitForFunction(()=>window.GuccCreatorOS?.current()?.projectId==="A");
   await page.waitForSelector("#projectPortfolio .portfolio-card",{state:"attached"});
   assert.equal(await page.locator(".os-nav button[data-view]").count(),4);
   const current=page.locator('.gucc-shell-dock [data-shell-destination="create"]');
   await current.waitFor({state:"visible"});
   assert.equal(await page.locator('.gucc-shell-dock [data-shell-menu="create"]').count(),0);
   const destination=new URL(await current.getAttribute("href"));
   assert(destination.pathname.endsWith('/studio.html'));
   assert.equal(destination.searchParams.get('project'),'A');assert.equal(destination.searchParams.get('video'),'FIONI');
   await current.click();await page.waitForURL('**/studio.html?*');
   await page.waitForFunction(()=>window.GuccCreatorWorkspace?.context()?.videoId==='FIONI');
   assert.equal(await page.locator('.aura-studio-tools a').count(),4);
   await page.locator('.aura-studio-tools a').filter({hasText:'项目中枢'}).click();
   await page.waitForFunction(()=>window.GuccCreatorOS?.current()?.projectId==='A'&&window.GuccCreatorWorkspace?.context()?.videoId==='FIONI');
   assert(await page.locator("#guccShellMenu").isHidden());
   assert.equal(await page.locator(".gucc-shell-dock > a").count(),5);
   assert(await page.locator("#view-outcomes").isVisible());
   assert.equal(await page.locator("#outcomeProjectSelect").count(),0,"Do not duplicate project switching in the hub");
   assert(await page.locator("#outcomeProjectName").isVisible());
   await page.locator(".gcc-context-trigger").click();
   const jumpLinks=page.locator("#guccProjectSwitcher .gcc-links a");
   assert.equal(await jumpLinks.count(),3,"Only canonical workspaces in the switcher");
   for(const link of await jumpLinks.all()){const url=new URL(await link.getAttribute("href"));assert(url.pathname.endsWith("/production-system/"));assert.equal(url.searchParams.get("project"),"A");assert.equal(url.searchParams.get("video"),"FIONI");}
   await page.keyboard.press("Escape");
   await page.waitForFunction(()=>document.querySelector("#portfolioStatus")?.textContent==="正式成果已核对");
   assert.equal(await page.locator('[data-portfolio-project="A"]').count(),0,"Current project should not repeat in Other Projects");
   assert((await page.locator("#outcomeProgressText").innerText()).includes("1 / 6"));
   assert((await page.locator('[data-portfolio-project="B"]').innerText()).includes("1 / 6"),await page.locator('[data-portfolio-project="B"]').innerText());
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Portfolio must not overflow");
   const priority=await page.evaluate(()=>{
     const bounds=selector=>document.querySelector(selector)?.getBoundingClientRect();
     const project=bounds('#view-outcomes .outcomes-toolbar');
     const videos=bounds('#view-outcomes .outcomes-video-line');
     const results=bounds('#view-outcomes .outcomes-progress');
     const portfolio=bounds('#view-outcomes .portfolio-section');
     return {project:project?.top,videos:videos?.top,results:results?.top,portfolio:portfolio?.top};
   });
   assert(priority.project<priority.videos && priority.videos<priority.results
      && priority.results<priority.portfolio,
      "Creator must show current project, video and verified outcomes before cross-project portfolio");
   if(width<=430){
     assert(priority.videos<780,
       "Phone Creator: video selector starts below fixed navigation, not first fold");
     const toolbar=await page.locator('#view-outcomes .outcomes-toolbar').evaluate(el=>{
       const create=el.querySelector('#outcomeNewProject')?.getBoundingClientRect();
       const more=el.querySelector('.outcomes-more > summary')?.getBoundingClientRect();
       const selector=el.querySelector('#outcomeProjectName')?.getBoundingClientRect();
       return {create:create?.height,more:more?.height,selector:selector?.height,parallel:Math.abs((create?.top??0)-(more?.top??0))<=2};
     });
     assert(toolbar.create>=44&&toolbar.more>=44,"Creator actions need >=44px touch targets");
     assert(toolbar.selector>=43,"Current project identity remains legible");
     assert(toolbar.parallel,"Primary and secondary actions align on mobile");
   }


   assert(await page.locator("#outcomeNextAction").isVisible(),"Verified next action remains visible");
   if(width===1440)await page.evaluate(()=>{for(let i=0;i<7;i++)window.GuccCreatorOS.navigate("outcomes");});
   await page.locator("#outcomePendingToggle").click();
   assert.equal(await page.locator("#outcomePendingToggle").getAttribute("aria-pressed"),"true","One click toggles ON after repeated renders");
   assert.equal(await page.locator("#outcomeCards .outcome-card").count(),5,"Only five pending outcomes when one confirmed");
   await page.locator("#outcomePendingToggle").click();
   assert.equal(await page.locator("#outcomePendingToggle").getAttribute("aria-pressed"),"false","Second click toggles OFF");
   assert.equal(await page.locator("#outcomeCards .outcome-card").count(),6,"All six restored without editing state");
   await page.screenshot({path:path.join(out,"dashboard-"+width+".png"),fullPage:true,animations:"disabled"});
   await navigate("creation",1);
   assert(await page.locator('#view-creation').isVisible());
   assert(await page.locator('[data-creation-pane="fixed"]').isVisible());
   const modeBar=await page.locator('.studio-mode-header .creation-switch').boundingBox();
   assert(modeBar.height<=62,"Creation mode switch must be a compact single row");
   const controls=await page.locator('.studio-mode-header .creation-switch > button').evaluateAll(nodes=>nodes.map(n=>({height:n.getBoundingClientRect().height,top:n.getBoundingClientRect().top})));
   assert(controls.every(x=>x.height>=44),"Mode buttons keep touch targets");
   assert(Math.abs(controls[0].top-controls[1].top)<2,"Mode controls align on the same row");
   assert(await page.locator('.gcc-context-trigger').isVisible(),"Shared project switching is still available");
   assert(await page.locator('.gcc-outcome-trigger').isVisible(),"Canonical outcome editor remains accessible");
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Compact workbench cannot overflow");
   await page.screenshot({path:path.join(out,"compact-creation-"+width+".png"),animations:"disabled"});
   const studio=page.frameLocator("#fixedStudioFrame");
   await studio.locator("#sixNavList .six-step").first().waitFor({state:"attached"});
   if(width>700)await studio.locator("#sixNavList .six-step").first().click();
   else{
    await studio.getByRole("button",{name:"选择成果",exact:true}).click();
    await studio.getByRole("dialog",{name:"选择成果"}).locator("nav button").first().click();
   }
   assert(await studio.locator("#coverAssistant").isHidden());
   if(width<=700){
    await studio.getByRole("button",{name:"选择成果",exact:true}).click();
    const dialog=studio.getByRole("dialog",{name:"选择成果"});
    await page.screenshot({path:path.join(out,"outcome-picker-"+width+".png"),animations:"disabled"});
    await dialog.locator("nav button").nth(4).click();
    for(const index of [0,1,2,3,5,4]){
      await studio.getByRole("button",{name:"选择成果",exact:true}).click();
      await dialog.locator("nav button").nth(index).click();
      assert.equal(await studio.locator("#coverAssistant").isVisible(),index===4);
    }
   }else{
    await studio.locator("#sixNavList .six-step").nth(4).click();
   }
   assert(await studio.locator("#coverAssistant").isVisible(),"Advanced cover helper only alongside the cover Prompt");
   assert(await studio.locator("body").evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Embedded Studio fits viewport");
   await page.screenshot({path:path.join(out,"creation-fixed-"+width+".png"),fullPage:true,animations:"disabled"});
   await page.locator('[data-creation-mode="dynamic"]').click();
   assert(await page.locator('[data-creation-pane="dynamic"]').isVisible());
   assert(await page.locator('#currentTaskName').isVisible());
   await page.screenshot({path:path.join(out,"creation-flexible-"+width+".png"),fullPage:true,animations:"disabled"});
   await navigate("release",2);
   const publish=page.frameLocator("#publishConsoleFrame");
   if(width<=700){
    await publish.getByRole("button",{name:"选择流程",exact:true}).click();
    await publish.getByRole("dialog",{name:"选择流程"}).locator("nav button").nth(3).click();
   }else await publish.locator('.flow-nav [data-view="review"]').click();
   assert(await publish.locator("#view-review").isVisible());
   assert.equal(await publish.locator('.flow-nav [aria-current="step"]').count(),1,"Shared picker preserves exactly one release step at each viewport");
   assert.equal(await publish.locator('.flow-nav [aria-current="step"]').getAttribute("data-view"),"review");
   if(width<=700)assert(await publish.locator(".hero-status strong").evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height<36&&el.scrollWidth<=el.clientWidth+1)),"Mobile publishing status values stay on a readable line");
   const layout=await publish.locator("body").evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll("#view-review *")].filter(el=>el.getBoundingClientRect().right>innerWidth+1 && !el.closest(".table-wrap")).slice(0,12).map(el=>({tag:el.tagName,id:el.id,cls:el.className,right:el.getBoundingClientRect().right}))}));
   assert(layout.scroll<=layout.width+1,"Embedded publishing form fits viewport: "+JSON.stringify(layout));
   await page.screenshot({path:path.join(out,"release-"+width+".png"),fullPage:true,animations:"disabled"});
   await navigate("knowledge",3);
   assert(await page.locator('#view-core').isVisible());
   await page.locator('[data-reference="capabilities"]').click();
   assert(await page.locator("#view-capabilities").isVisible());
   await page.locator('[data-reference="libraries"]').click();
   assert(await page.locator("#view-libraries").isVisible());
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"All four workspaces fit viewport");
   await page.screenshot({path:path.join(out,"knowledge-"+width+".png"),fullPage:true,animations:"disabled"});
   console.log("Four workspaces verified at "+width+"px");
  }
  await page.setViewportSize({width:1440,height:900});
  await navigate("outcomes",0);
  await page.locator('[data-outcome-video="FIONI"]').click();
  await page.locator('#outcomeCards [data-produce-outcome="cover"]').click();
  await page.locator('#view-creation').waitFor();
  await page.waitForFunction(()=>{const w=document.querySelector('#fixedStudioFrame').contentWindow;const s=w.CreatorStudio?.getState();return s?.videoId==="FIONI"&&s?.simpleTask==="cover"&&s?.viewMode==="simple";});
  await navigate("creation",1);
  await page.locator('[data-creation-mode="fixed"]').click();
  const studio=page.frameLocator("#fixedStudioFrame"),publish=page.frameLocator("#publishConsoleFrame");
  await page.waitForFunction(()=>document.querySelector('#fixedStudioFrame').contentWindow.GuccCreatorWorkspace?.context().videoId==="FIONI");
  await studio.locator("#titleInput").fill("第一条视频的独立草稿");
  const changeVideo=async id=>{
   await navigate("outcomes",0);await page.locator('[data-outcome-video="'+id+'"]').click();
   await page.waitForFunction(id=>document.querySelector('#fixedStudioFrame').contentWindow.GuccCreatorWorkspace?.context().videoId===id,id);
   await page.waitForFunction(id=>document.querySelector('#publishConsoleFrame').contentWindow.GuccCreatorWorkspace?.context().videoId===id,id);
  };
  await changeVideo("SEVERIAN");await navigate("creation",1);
  assert.notEqual(await studio.locator("#titleInput").inputValue(),"第一条视频的独立草稿");
  await studio.locator("#titleInput").fill("第二条视频的独立草稿");
  await changeVideo("FIONI");await navigate("creation",1);
  assert.equal(await studio.locator("#titleInput").inputValue(),"第一条视频的独立草稿");
  await navigate("release",2);await publish.locator('.flow-nav [data-view="prepare"]').click();
  await publish.locator("#projectTitle").fill("第一条视频的发布标题");
  await changeVideo("SEVERIAN");await navigate("release",2);
  assert.notEqual(await publish.locator("#projectTitle").inputValue(),"第一条视频的发布标题");
  await publish.locator("#projectTitle").fill("第二条视频的发布标题");
  await changeVideo("FIONI");await navigate("release",2);
  assert.equal(await publish.locator("#projectTitle").inputValue(),"第一条视频的发布标题");
  await publish.locator('.flow-nav [data-view="review"]').click();
  assert.equal(await publish.locator('.flow-nav [aria-current="step"]').count(),1,"Exactly one active release step");
  assert.equal(await publish.locator('.flow-nav [aria-current="step"]').getAttribute("data-view"),"review");
  assert(await publish.locator('#publicationReviewPanel .publication-review-stats').isVisible(),"Formal release/cloud record summary is visible");
  assert(await publish.locator('#clearSnapshotsButton').isHidden(),"Destructive local-history action starts collapsed");
  assert(await publish.locator('.snapshot-history-actions summary').isVisible(),"History management remains available");
  await publish.locator("#snapshotPlatform").selectOption("bilibili");
  await publish.locator('#snapshotPublication option[value="fixture-publication"]').waitFor({state:"attached"});
  await publish.locator("#snapshotPublication").selectOption("fixture-publication");
  await publish.locator("#metricViews").fill("1200");await publish.locator("#metricLikes").fill("48");
  await publish.getByRole("button",{name:"保存快照",exact:true}).click();
  assert.equal(await publish.locator("#snapshotCount").innerText(),"1 条快照");
  assert((await publish.locator("#snapshotRows").innerText()).includes("—"),"Missing interaction fields must not be treated as known zero");
  // Simulate a delayed readback and a concurrent autosave-triggered refresh.
  f.reviewReadDelay.ms=650;
  await publish.getByRole("button",{name:"同步已关联的复盘快照",exact:true}).click();
  await publish.locator("body").evaluate(()=>{window.dispatchEvent(new CustomEvent("gucc-publish-draft-saved"));});
  await publish.locator("#publicationReviewPanel").getByText("云端回读确认 1 条复盘快照",{exact:true}).waitFor();
  f.reviewReadDelay.ms=0;
  const reviewHistory=publish.locator("#publicationReviewPanel details");
  await reviewHistory.locator("summary").click();
  await reviewHistory.locator(".publication-review-history").filter({hasText:"播放 1200"}).waitFor({state:"visible"});
  await publish.getByRole("button",{name:"重新核验云端",exact:true}).click();
  await reviewHistory.locator(".publication-review-history").filter({hasText:"播放 1200"}).waitFor({state:"visible"});
  assert.equal(await reviewHistory.getAttribute("open"),"","Refreshing the same video must preserve expanded cloud review history");
  await changeVideo("SEVERIAN");await navigate("release",2);
  assert.equal(await publish.locator("#snapshotCount").innerText(),"0 条快照");
  await changeVideo("FIONI");await navigate("release",2);
  assert.equal(await publish.locator("#snapshotCount").innerText(),"1 条快照");
  await navigate("outcomes",0);
  const studioReturn=new URL(await page.locator(".aura-studio-back").getAttribute("href"),page.url());
  assert.equal(studioReturn.pathname,"/studio.html");
  assert.equal(studioReturn.searchParams.get("project"),"A");
  assert.equal(studioReturn.searchParams.get("video"),"FIONI");
  assert(await page.locator("#boardFixedPrompt").isHidden(),"Optional alternate route starts collapsed");
  assert(await page.locator("#outcomeNextAction").isVisible(),"Canonical next action is not hidden");
  await page.locator("#view-outcomes .outcomes-more > summary").click();
  await page.locator("#boardDynamicPrompt").click();
  await page.locator('[data-creation-pane="dynamic"].active').waitFor();
  await navigate("outcomes",0);
  await page.locator("#view-outcomes .outcomes-more > summary").click();
  await page.locator("#boardFixedPrompt").click();
  await page.locator('[data-creation-pane="fixed"].active').waitFor();
  await navigate("outcomes",0);
  assert(await page.locator("#outcomeFoldersBtn").isEnabled(),"Existing project folder action is enabled");
  await page.locator("#view-outcomes .outcomes-more > summary").click();
  await page.locator("#outcomeFoldersBtn").click();
  const foldersDialog=page.getByRole("dialog",{name:"本地项目目录"});
  assert(await foldersDialog.isVisible(),"Existing project folder dialog opens");
  const existingCommand=await foldersDialog.locator(".creator-folder-command textarea").inputValue();
  assert.equal((existingCommand.match(/^  '/gm)||[]).length,8);
  await foldersDialog.getByRole("button",{name:"复制目录命令"}).click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),existingCommand);
  await foldersDialog.getByRole("button",{name:"关闭",exact:true}).click();
  await page.locator("#outcomeNewProject").click();
  const create=page.getByRole("dialog",{name:"创建项目或视频"});
  await create.locator(".creator-folder-command summary").click();
  const command=await create.locator(".creator-folder-command textarea").inputValue();
  assert.equal((command.match(/^  '/gm)||[]).length,8);
  assert(command.includes("04_BGM 与音效包")&&command.includes("-Path . -Name $_ -Force"));
  await create.getByRole("button",{name:"复制目录命令"}).click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),command);
  await page.screenshot({path:path.join(out,"new-project-folders-1440.png"),animations:"disabled"});
  await page.keyboard.press("Escape");
  await page.locator("#projectRegistryDetails > summary").click();
  await page.locator("#outcomeRenameProject").click();
  await page.locator("#editProjectName").fill("双视频项目 · 编辑验收");
  await page.locator('#editProjectForm button[type="submit"]').click();
  assert.equal(await page.evaluate(()=>GuccCreatorOS.current().projectId),"A");
  assert.equal(await page.evaluate(()=>GuccCreatorOS.current().videos.length),2);
  const chosenVideo=await page.locator("#outcomeVideoTabs button.active").getAttribute("data-outcome-video");
  await page.locator("#outcomeRenameVideo").click();await page.locator("#renameVideoName").fill("视频标题 · 独立改名");await page.locator("#renameVideoForm button[type=submit]").click();
  assert.equal(await page.evaluate(id=>GuccCreatorOS.current().videos.find(v=>v.videoId===id).name,chosenVideo),"视频标题 · 独立改名");
  assert.equal(await page.locator("#outcomeVideoTabs button.active").getAttribute("data-outcome-video"),chosenVideo);
  await page.locator('[data-active-project="B"]').click();await page.waitForFunction(()=>GuccCreatorOS.current()?.projectId==="B"&&GuccCreatorWorkspace.context().projectId==="B");
  await page.locator('[data-active-project="A"]').click();await page.waitForFunction(()=>GuccCreatorOS.current()?.projectId==="A"&&GuccCreatorWorkspace.context().projectId==="A");
  assert.equal(await page.locator("#outcomeVideoTabs button.active").getAttribute("data-outcome-video"),chosenVideo,"Each project remembers its selected video");
  page.on("dialog",dialog=>dialog.accept());
  await page.locator("#archiveCurrentProject").click();
  assert.equal(await page.locator('[data-portfolio-project="A"]').count(),0,"Archived projects leave the active portfolio");
  await page.locator("#projectArchiveFilter").selectOption("archived");
  await page.locator('#projectCards [data-project="A"]').click();
  await page.waitForFunction(()=>GuccCreatorWorkspace.context().projectId==="A");
  assert(await page.locator("#archiveProjectFoldersBtn").isEnabled(),"Archived project retains local-folder command");
  await page.locator("#archiveProjectFoldersBtn").click();
  assert.equal(await foldersDialog.locator(".creator-folder-command textarea").inputValue(),existingCommand);
  await foldersDialog.getByRole("button",{name:"关闭",exact:true}).click();
  await page.locator("#archiveCurrentProject").click();
  assert.equal(await page.evaluate(()=>GuccCreatorOS.current().archivedAt),null);
  assert.equal(await page.evaluate(()=>GuccCreatorOS.current().videos.length),2);
  assert.equal(await page.evaluate(()=>GuccCreatorContext.read().projectId),"A");
  assert.equal(await page.locator('[data-portfolio-project="A"]').count(),0,"Restored current project stays in primary work area");
  await page.locator("#completeCurrentProject").click();
  assert.equal(await page.locator('[data-portfolio-project="A"]').count(),0,"Completed projects leave the active portfolio");
  await page.locator("#projectArchiveFilter").selectOption("completed");
  await page.locator('#projectCards [data-project="A"]').click();
  await page.locator("#completeCurrentProject").click();
  assert.equal(await page.locator('[data-portfolio-project="A"]').count(),0,"Reopened current project stays in primary work area");
  assert.equal(f.writes.filter(w=>w.kind==="deliverable").length,0,"Navigation and Prompt edits never mark formal outcomes complete");
  assert.deepEqual(errors,[],"No uncaught errors in embedded tools");
  await context.close();
  // A fresh isolated owner can confirm all six deliverables without files on desktop and phone.
  for(const width of [1440,390]){
   const manual=fixture(),ctx=await b.newContext({serviceWorkers:"block",viewport:{width,height:900}});
   await manual.install(ctx);const p=await ctx.newPage();
   await p.goto(manual.origin+"/apps/video-workspace/production-system/?project=B&video=MAIN");
   await p.waitForFunction(()=>window.GuccCreatorOS?.current()?.projectId==="B");
   await p.locator('.gcc-outcome-trigger').click();
   for(const key of ["script","subtitle","visual","sound","cover","publish"]){
    await p.locator('.gcc-outcome-chips [data-gcc-outcome="'+key+'"]').click();
    await p.getByLabel("成果状态",{exact:true}).selectOption("confirmed");
    await p.getByRole("button",{name:"保存成果状态",exact:true}).click();
    await p.waitForFunction(key=>{const chip=document.querySelector('.gcc-outcome-chips [aria-pressed="true"]');return chip?.dataset.gccOutcome===key&&chip.dataset.status==="confirmed"&&document.querySelector('.gcc-outcome-editor > small')?.textContent.includes("已同步");},key);
    const row=manual.deliverables.get(manual.key("B","MAIN",key));
    assert(row,`Missing persisted confirmation for B/MAIN/${key}`);
    assert.equal(row.status,"confirmed");assert.equal(row.revision,1);
    assert.equal(row.evidence.humanConfirmed,true);assert.equal(row.evidence.locked,true);
    assert.equal(row.evidence.confirmationMethod,"manual");assert.equal(row.evidence.confirmationSource,"human_ui");
    assert.deepEqual(row.evidence.artifacts,[]);assert.equal(row.evidence.recording,null);
    assert.equal(row.evidence.fileName,"");assert.equal(row.evidence.sizeBytes,0);
   }
   await p.screenshot({path:path.join(out,"manual-confirmation-"+width+".png"),animations:"disabled"});
   await p.keyboard.press("Escape");await p.reload();
   await p.waitForFunction(()=>document.querySelector("#outcomeProgressText")?.textContent.includes("6 / 6"));
   assert.equal(await p.locator('[data-portfolio-project="B"]').count(),0,"Selected project is not duplicated in Other Projects");
   assert.equal(manual.writes.filter(w=>w.kind==="deliverable").length,6,"Only explicit saves confirm outcomes");
   assert.equal([...manual.deliverables.values()].filter(r=>r.project_id==="A").length,0,"No cross-project status changes");
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await ctx.close();
  }
  // Learning loop: isolated evidence, explicit human review, accepted-only reuse.
  {
   const F=fixture(),ctx=await b.newContext({serviceWorkers:"block",viewport:{width:1440,height:900}});await F.install(ctx);await ctx.grantPermissions(["clipboard-read","clipboard-write"]);
   const rows=[{learning_id:"accepted-1",project_id:"B",performance_report_id:"report-other",status:"ACCEPTED",learning_key:"fixture-accepted",category:"开头",proposal:{recommendation:"先讲结论"}},{learning_id:"rejected-1",project_id:"B",performance_report_id:"report-other",status:"REJECTED",learning_key:"fixture-rejected",category:"开头",proposal:{recommendation:"不可复用"}}];
   const calls=[];
   await ctx.route("**/functions/v1/creator-project-api",async route=>{
    const req=route.request().postDataJSON();calls.push(req);
    if(req.action==="acceptedLearnings")return route.fulfill({json:{learnings:rows}});
    if(req.action==="getProject")return route.fulfill({json:{project:{project_id:req.projectId},publications:[{publication_id:"pub1",video_id:"FIONI",status:"PUBLISHED"},{publication_id:"pub2",video_id:"SEVERIAN",status:"PUBLISHED"}],performanceReports:[{project_id:"A",publication_id:"pub1",performance_report_id:"report1",report_key:"本视频报告"},{project_id:"A",publication_id:"pub2",performance_report_id:"report2",report_key:"其他视频报告"}],learnings:rows}});
    if(req.action==="saveLearningProposal"){rows.push({learning_id:"proposal1",project_id:req.projectId,performance_report_id:req.performanceReportId,status:"PROPOSED",learning_key:req.learningKey,category:req.category,proposal:req.proposal});return route.fulfill({json:{humanReviewRequired:true}});}
    if(req.action==="reviewLearning"){assert.equal(req.humanConfirmed,true);assert.equal(req.source,"human_ui");rows.find(x=>x.learning_id===req.learningId).status=req.decision;return route.fulfill({json:{ok:true}});}
    return route.fulfill({status:404,json:{error:"unmocked action"}});
   });
   const p=await ctx.newPage();const failures=[];p.on("pageerror",e=>failures.push(e.message));p.on("dialog",d=>d.accept());
   await p.goto(F.origin+"/apps/video-workspace/production-system/?project=A&video=FIONI&view=release");
   await p.waitForFunction(()=>window.GuccCreatorContext?.read().videoId==="FIONI");
   const review=p.locator("#creatorLearningReview");await review.locator("summary").click();
   await review.getByLabel("关联正式复盘报告").waitFor();assert.equal(await review.getByLabel("关联正式复盘报告").locator("option").count(),1);
   await review.getByLabel("观察证据").fill("真实报告的指标与限制");await review.getByLabel("经验提案").fill("开头先给结论");
   await review.getByRole("button",{name:"保存待审核经验"}).click();await review.getByRole("button",{name:"接受经验",exact:true}).click();
   await review.getByText("选题 · ACCEPTED",{exact:true}).waitFor();
   assert.equal(calls.find(x=>x.action==="saveLearningProposal").performanceReportId,"report1");
   await p.locator('.os-nav [data-view="creation"]').click();const reuse=p.locator("#creatorLearningReuse");await reuse.locator("summary").click();
   await reuse.getByText("先讲结论",{exact:false}).waitFor();assert.equal(await reuse.getByText("fixture-rejected",{exact:false}).count(),0);
   await reuse.locator('input[type="checkbox"]').first().check();await reuse.getByRole("button",{name:"复制所选经验至创作 Prompt"}).click();await reuse.getByText("已复制 1 条经验",{exact:false}).waitFor();
   const copied=await p.evaluate(()=>navigator.clipboard.readText());assert(copied.includes("先讲结论")&&!copied.includes("不可复用"));
   assert.deepEqual(failures,[]);await ctx.close();
  }
  console.log("Four-workspace browser acceptance passed: desktop/mobile, fixed cover assistant, flexible flow, release review, reference tabs.");
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
