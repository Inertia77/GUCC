"use strict";
const fs = require("node:fs/promises"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { fixture } = require("./gucc-unified-fixture.cjs");
const pages = {
  portal: "/",
  auraStudio: "/studio.html",
  creator: "/apps/video-workspace/production-system/",
  studio: "/apps/video-workspace/legacy-prompt-studio-v6.html",
  cover: "/apps/cover-generator/",
  publish: "/apps/publishing-console/",
};
const sizes = [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1440, 900],
  [1920, 1080],
];
(async () => {
  const out = path.resolve(
    "tmp/atelier-" + (process.env.ATELIER_PHASE || "after"),
  );
  await fs.mkdir(out, { recursive: true });
  const b = await chromium.launch({
    headless: true,
    executablePath: process.env.GUCC_TEST_EXECUTABLE,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const f = fixture(),
    c = await b.newContext({ serviceWorkers: "block" });
  await f.install(c);
  const p = await c.newPage(),
    errors = [],
    metrics = [];
  c.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h });
    for (const [name, url] of Object.entries(pages)) {
      await p.goto(f.origin + url + "?project=A&video=FIONI");
      await p.waitForFunction(
        () => window.GuccCreatorWorkspace?.context()?.videoId === "FIONI",
      );
      await p.waitForFunction(
        () =>
          !document
            .querySelector(".gcc-outcome-trigger")
            .textContent.includes("读取中"),
      );
      await p.evaluate(() => document.fonts.ready);
      if (["studio","cover","publish"].includes(name)) {
        assert.equal(await p.locator('[data-gucc-game-chrome]').count(), 1,
          name + ": global game command chrome stylesheet must be present exactly once");
      }
      if (name === "portal") {
        await p.waitForSelector("#creatorDashboard .aura-resume");
        assert.equal(await p.locator(".cp-orbit,.cp-project,.cp-counters").count(),0,"Home has no full portfolio");
        assert.equal(await p.locator(".aura-studio").getAttribute("href"),"./studio.html");
        if(w===390){
          const input=p.locator("#auraDiscoveryText");
          await p.locator("#auraDiscoveryForm button").waitFor({state:"visible"});
          await p.waitForFunction(()=>!document.querySelector("#auraDiscoveryForm button").disabled);
          await input.fill("隔离测试：发现一个新机制");
          await p.locator("#auraDiscoveryForm button").click();
          await p.locator(".aura-discovery-card[data-discovery-storage=cloud]").filter({hasText:"隔离测试：发现一个新机制"}).waitFor();
          assert.equal(f.writes.length,0,"Discovery does not create a cloud project");
          await p.reload();
          await p.locator("#auraDiscoveryShelf summary").click();
          const card=p.locator(".aura-discovery-card[data-discovery-storage=cloud]").filter({hasText:"隔离测试：发现一个新机制"}).first();
          await card.waitFor();
          await p.waitForFunction(()=>!!window.GuccCreatorContextUI);
          await card.locator("[data-discovery-convert]").click();
          assert(await p.locator("dialog[open]").filter({hasText:"创建统一创作项目"}).isVisible());
          assert.equal(await p.locator("dialog[open] textarea[placeholder=\"选填：目标、切入点、限制\"]").inputValue(),"隔离测试：发现一个新机制");
          await p.keyboard.press("Escape");
          assert.equal(f.writes.length,0,"Prefill does not create a cloud project");
        }
        assert.equal(await p.locator(".aura-resume .cp-task").count(),1,"Home keeps one exact next-action link");
        const gameEntry = await p.evaluate(() => {
          const hero = document.querySelector(".intro");
          const scene = document.querySelector(".hero-scene");
          const enter = document.querySelector(".hero-enter");
          const cards = [...document.querySelectorAll(".launch-card")];
          const styles = getComputedStyle(hero);
          const heroRect = hero.getBoundingClientRect();
          const taskRect = document.querySelector(".cp-task")?.getBoundingClientRect();
          return {
            sceneHidden: scene?.getAttribute("aria-hidden"),
            background: styles.backgroundImage,
            heroTop: heroRect.top,
            heroBottom: heroRect.bottom,
            taskTop: taskRect?.top,
            enterHeight: enter?.getBoundingClientRect().height,
            command: enter?.hasAttribute("data-gucc-command"),
            numberOfCards: cards.length,
            slotCount: cards.filter((c) => c.hasAttribute("data-hud-slot")).length,
            columns: getComputedStyle(document.querySelector(".launch-grid")).gridTemplateColumns.split(" ").length,
          };
        });
        assert.equal(gameEntry.sceneHidden, "true", "Portal scene is decorative and inaccessible");
        assert.match(gameEntry.background, w<=700?/aura-prism-compact\.svg/:/aura-prism\.svg/, "AURA scene uses viewport-specific composition");
        const destinations = await p.locator(".aura-core-grid a").evaluateAll(cards => cards.map(card => {
          const {height, y} = card.getBoundingClientRect();
          const title = card.querySelector("strong");
          return {height, y, fits: card.scrollWidth <= card.clientWidth,
            clear: card.querySelector("svg").getBoundingClientRect().bottom <= title.getBoundingClientRect().top,
            text: title.textContent};
        }));
        assert.deepEqual(destinations.map(d=>d.text), ["游戏档案","创作工坊","知识与资料中心","游玩工坊"]);
        assert.equal(new Set(destinations.map(d=>d.y)).size, w>=900 ? 1 : 2);
        assert(destinations.every(d=>d.clear && d.fits && d.height===destinations[0].height));
        assert(await p.locator("#portalTitle").evaluate(el=>el.offsetHeight <= parseFloat(getComputedStyle(el).lineHeight)+1));
        assert.equal(await p.locator(".aura-quick-links").getAttribute("open"),null,"Secondary shortcuts start collapsed");
        const core=await p.locator(".aura-core-grid").boundingBox();
        const resume=await p.locator(".aura-resume").boundingBox();
        assert(core.y<resume.y,"Game research and creation precede resume");
        const activity=await p.locator(".aura-activity-grid").evaluate(el=>({columns:getComputedStyle(el).gridTemplateColumns.split(" ").length,width:el.getBoundingClientRect().width}));
        assert.equal(activity.columns,w>=900?2:1,"Activity grid adapts without duplicating modules");
        assert.equal(await p.locator("#auraDiscovery").count(),1);
        assert.equal(await p.locator("#creatorDashboard").count(),1);
        assert.match(gameEntry.background, /gradient/, "Portal has an authored game scene");
        assert(gameEntry.enterHeight >= 44, "Portal main action meets touch target");
        assert(gameEntry.command, "Portal CTA opens shared command palette");
        assert.equal(await p.locator(".hero-actions a[href='./apps/action-hub/']").count(),1,"Action Hub has its own compact entry");
        await p.locator("button.hero-enter[data-gucc-command]").click();
        await p.locator("#guccCommandPalette[open]").waitFor();
        assert(await p.locator("#guccCommandResults a").filter({hasText:"继续上次创作"}).isVisible());
        await p.keyboard.press("Escape");
        await p.locator("#guccCommandPalette").waitFor({state:"hidden"});
        if(w===390){
          const icons=await p.evaluate(async()=>{
            const manifest=await (await fetch("./manifest.webmanifest")).json();
            return Promise.all(manifest.icons.map(async icon=>{const img=new Image();img.src=icon.src;await img.decode();return [img.naturalWidth,img.naturalHeight,icon.purpose];}));
          });
          assert.deepEqual(icons,[[192,192,"any"],[512,512,"any"],[512,512,"maskable"]]);
        }
        assert.equal(await p.locator(".launch-code svg").count(),8,"Eight purpose-specific vector icons");
        assert.equal(gameEntry.numberOfCards, 8, "All eight existing navigation destinations remain");
        assert.equal(gameEntry.slotCount, 8, "Game menu visual slots are present");

        if (w <= 430) {
          await p.locator(".aura-quick-links > summary").click();
          const columns=await p.locator(".launch-grid").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
          assert.equal(columns,2,"Small-screen secondary menu remains a scannable 2-column grid");
        }
        if (w <= 430) {
          const sizes=await p.locator(".launch-card").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().height));
          assert(sizes.every(h=>h>0&&h<=110),"Portal module entries must stay compact");
          await p.locator(".aura-quick-links > summary").click();
        }
        if (w === 390) {
          const archive=await p.locator(".aura-archive-entry").boundingBox();
          assert(archive.y+archive.height<h-45,"Primary research, studio and archive entries accessible on the first screen");
          await p.locator("button.hero-enter[data-gucc-command]").click();
          await p.locator("#guccCommandPalette[open]").waitFor();
          await p.locator("#guccCommandPalette input").fill("Photoshop");
          await p.locator("#guccCommandResults a").filter({hasText:"搜索资料目录：Photoshop"}).click();
          await p.locator("#auraArchiveSearch").waitFor();
          assert.equal(await p.locator("#auraArchiveSearch").inputValue(),"Photoshop","Global search carries its query to the archive");
          assert.equal(await p.locator(".aura-shelf a:visible").count(),1);
          assert.match(await p.locator(".aura-shelf a:visible").textContent(),/Photoshop/);
          await p.locator("#auraArchiveSearch").fill("不复制原文");
          assert.equal(await p.locator(".aura-shelf a:visible").count(),4,"Category description matches only when no exact entry matches");
          await p.locator("#auraArchiveSearch").fill("不存在的检索词-xyz");
          assert.equal(await p.locator(".aura-shelf a:visible").count(),0);
          assert(await p.locator("#auraArchiveEmpty").isVisible(),"No-match feedback visible");
          await p.locator("#auraArchiveSearch").fill("Photoshop");
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"AURA archive mobile fits");
          await p.goBack();
          await p.waitForSelector("#creatorDashboard .aura-resume");
        }
      }
      if (name === "auraStudio") {
        await p.waitForSelector("#creatorDashboard .cp-today");
        assert.equal(await p.locator(".cp-orbit").count(),1,"One data-driven creator orbit in Studio");
        assert(await p.evaluate(()=>document.querySelector("#creatorDashboard").compareDocumentPosition(document.querySelector("#auraDiscovery")) & Node.DOCUMENT_POSITION_FOLLOWING),"Studio places real project progress before the inspiration notebook");
        assert.equal(await p.locator("#auraDiscoveryShelf").getAttribute("open"),null,"Inspiration archive starts collapsed");
        assert.match(await p.locator(".aura-studio-hero").evaluate(e=>getComputedStyle(e).backgroundImage),w<=700?/aura-prism-compact\.svg/:/aura-prism\.svg/);
        assert.equal(await p.locator(".aura-studio-tools a").count(),4,"Production, release and knowledge remain accessible");
        assert.equal(await p.locator(".cp-counter").count(),4,"Active portfolio counts");
        assert.equal(await p.locator(".cp-counter[data-cp-filter]").count(),0,"History is not a dashboard filter");
        assert.equal(await p.locator(".cp-portfolio-actions a[href*=\"registry=1\"]").count(),1,"Separate archive entry");
        if(w<=430){
          const orbit=await p.locator(".cp-orbit").boundingBox();
          const mission=await p.locator(".cp-orbit-mission").boundingBox();
          const header=await p.locator(".cp-head").boundingBox();
          const refresh=await p.locator("#cpRefresh").boundingBox();
          const heading=await p.locator(".cp-heading").boundingBox();
          assert(orbit.width<=146&&orbit.width>=94,"Compact readable star dial");
          assert(mission.x>=orbit.x+orbit.width-1,"Mobile mission must sit beside the orbit, never below it");
          assert(refresh.x>=heading.x+heading.width-1&&Math.abs((refresh.y+refresh.height/2)-(heading.y+heading.height/2))<=8,"Heading and refresh share one row");
          assert(header.height<=64,"No empty heading area");
          const panel=await p.locator(".cp-today").boundingBox();
          assert(panel.height<=280,"Single-mission compact dashboard must fit 280 CSS px");
          const counts=await p.locator(".cp-counters").boundingBox();
          assert(counts.y>panel.y,"Portfolio counts follow current mission; core activities now take precedence on the first screen");
        }
      }

      if (name === "creator") {
        const hud = await p.evaluate(() => {
          const progress = document.querySelector("#view-outcomes .outcomes-progress");
          const tile = document.querySelector("#view-outcomes .outcome-card");
          const firstNav = document.querySelector('.os-nav button[data-view="outcomes"]');
          const css = document.querySelector('[data-gucc-creator-game-hud]');
          return {
            stylesheet: css?.getAttribute("href"),
            scene: progress ? getComputedStyle(progress).backgroundImage : "",
            tileRadius: tile ? getComputedStyle(tile).borderTopRightRadius : "",
            selectedNav: firstNav?.classList.contains("active"),
            buttonHeight: document.querySelector("#outcomeNewProject")?.getBoundingClientRect().height,
          };
        });
        assert(hud.stylesheet?.includes("creator-game-hud-v1.css"),
          "Creator command interface stylesheet is deployed");
        assert.match(hud.scene, /gradient/, "Creator progress has authored interface treatment");
        assert(hud.selectedNav, "Creator command navigation tracks the active workspace");
        if (w <= 430) assert(hud.buttonHeight >= 44,
          "Creator project actions retain touch targets on phones");
      }
      await p.screenshot({
        animations: "disabled",
        path: path.join(out, `${name}-${w}.png`),
      });
      const rect = await p.locator("#guccCreatorContextBar").boundingBox();
      assert(
        rect && rect.height <= 64,
        `${name} ${w}: context must remain compact`,
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `${name} ${w}: horizontal overflow`,
      );
      assert.deepEqual(
        await p.evaluate(() => window.GuccCreatorWorkspace.context()),
        { projectId: "A", videoId: "FIONI" },
      );
      metrics.push({ name, width: w, contextHeight: rect.height });
      if (w <= 430) {
        if (name === "studio")
          assert(
            (await p.locator(".prompt-panel").boundingBox()).y < 480,
            "Prompt must be present in the first screen",
          );
        if (name === "cover")
          assert(
            (await p.locator("#stageShell").boundingBox()).y < 400,
            "Canvas must be present in the first screen",
          );
        if (name === "publish")
          assert(
            (await p.locator("#projectTitle").boundingBox()).y < 680,
            "Publishing title must be reachable in the first screen",
          );
      }
      if (w === 390 || w === 1440) {
        const opener = p.locator(".gcc-context-trigger");
        if (await opener.count()) {
          await opener.click();
          await p.screenshot({
            animations: "disabled",
            path: path.join(out, `${name}-selector-${w}.png`),
          });
          const bounds = await p.locator("#guccProjectSwitcher").boundingBox();
          assert(
            bounds.x >= 0 && bounds.y >= 0 && bounds.y + bounds.height <= h + 1,
            "Switcher stays inside viewport",
          );
          assert(
            !(await p.locator(".gucc-shell-dock").isVisible()),
            "Global navigation yields to the modal",
          );
          for (let i = 0; i < 18; i++) await p.keyboard.press("Tab");
          assert(
            await p
              .locator("#guccProjectSwitcher")
              .evaluate((d) => d.contains(document.activeElement)),
            "Keyboard focus stays in selector",
          );
          await p.keyboard.press("Escape");
          assert(!(await p.locator("#guccProjectSwitcher").isVisible()));
        }
        if (name === "creator") {
          await p.locator('#outcomeCards [data-outcome-edit="script"]').click();
          await p.screenshot({
            animations: "disabled",
            path: path.join(out, `outcome-${w}.png`),
          });
          await p.keyboard.press("Escape");
        }
        if (name === "publish" && w === 390) {
          await p.locator(".publish-utilities > summary").click();
          await p.screenshot({
            animations: "disabled",
            path: path.join(out, "publish-utilities-390.png"),
          });
          const bridge = p.locator("#guccCreatorBridge");
          if (await bridge.count())
            assert(
              await bridge.evaluate(
                (e) => e.closest(".publish-utilities") !== null,
              ),
              "Compatibility controls stay inside utilities",
            );
          await p.keyboard.press("Escape");
          assert(
            !(await p.locator(".publish-utilities").evaluate((d) => d.open)),
          );
        }
        if (name === "cover" && w === 390) {
          await p.locator("[data-cover-view=materials]").click();
          assert(await p.locator(".materials-panel").isVisible());
          assert(!(await p.locator(".workspace").isVisible()));
          await p.screenshot({
            animations: "disabled",
            path: path.join(out, "cover-layers-390.png"),
          });
          await p.locator("#elementList .element-item").first().click();
          await p.locator("[data-cover-view=inspector]").click();
          assert(await p.locator("#propText").isVisible());
          await p.screenshot({
            animations: "disabled",
            path: path.join(out, "cover-properties-390.png"),
          });
          await p.locator("[data-cover-view=canvas]").click();
          assert(await p.locator("#stage").isVisible());
        }
      }
    }
  }
  // A completed project opens its real records without an empty mission taking over.
  f.snapshots.A.completedAt = "2026-10-14T10:00:00Z";
  const id = f.key("A", "FIONI", "script"),
    record = {
      project_id: "A",
      video_id: "FIONI",
      deliverable_key: "script",
      status: "confirmed",
      revision: 2,
      review_note: "已核对来源与口播节奏",
      evidence: {
        content: "隔离验收样稿：每条视频保留自己的正式文案。",
        locked: true,
        humanConfirmed: true,
        artifacts: [
          {
            fileName: "SCRIPT_FINAL.md",
            sizeBytes: 8240,
            sha256: "a".repeat(64),
            source: "browser_file",
          },
        ],
      },
    };
  f.deliverables.set(id, record);
  f.versions.set(id, [
    {
      revision: 2,
      record: structuredClone(record),
      created_at: "2026-10-14T10:00:00Z",
    },
    {
      revision: 1,
      record: {
        ...record,
        status: "review",
        review_note: "调整开场段落，等待审核",
        evidence: { ...record.evidence, locked: false, humanConfirmed: false },
      },
      created_at: "2026-10-13T12:00:00Z",
    },
  ]);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(f.origin + pages.creator + "?project=A&video=FIONI");
  await p.waitForFunction(() =>
    window.GuccCreatorWorkspace?.records().some(
      (r) => r.status === "confirmed",
    ),
  );
  assert(
    await p
      .locator(".current-task-panel")
      .evaluate((e) => e.getBoundingClientRect().height < 240),
  );
  assert(!(await p.locator("#copyCurrentPrompt").isVisible()));
  assert(await p.locator("#view-outcomes").isVisible());
  await p.waitForFunction(() => document.querySelector("#outcomeProgressText")?.textContent.includes("1 / 6"));
  await p.locator("#outcomeCards [data-outcome-edit=script]").click();
  assert(await p.getByLabel("成果内容", { exact: true }).isDisabled());
  await p.locator(".gcc-history>summary").click();
  await p.waitForFunction(
    () => document.querySelectorAll(".gcc-version").length === 2,
  );
  await p.locator(".gcc-history").scrollIntoViewIfNeeded();
  await p.screenshot({
    animations: "disabled",
    path: path.join(out, "history-locked-390.png"),
  });
  assert.match(
    await p.locator(".gcc-version").first().innerText(),
    /已核对来源与口播节奏/,
  );
  await p
    .getByRole("button", { name: "重新打开已锁定成果", exact: true })
    .click();
  await p.screenshot({
    animations: "disabled",
    path: path.join(out, "reopen-confirm-390.png"),
  });
  await p.getByRole("button", { name: "取消", exact: true }).click();
  assert.deepEqual(
    f.deliverables.get(id),
    record,
    "Inspecting and cancelling never changes a Lock",
  );
  await p.keyboard.press("Escape");
  await p.locator(".gcc-context-trigger").click();
  await p.getByRole("button", { name: "＋ 新项目", exact: true }).click();
  await p.screenshot({
    animations: "disabled",
    path: path.join(out, "create-project-390.png"),
  });
  await p.getByRole("button", { name: "取消", exact: true }).click();
  assert.deepEqual(errors, []);
  assert.equal(
    f.writes.length,
    0,
    "Visual review does not mutate formal outcomes",
  );
  // Explicitly reopening uses the locked formal revision even if an older local draft exists.
  await p.locator(".gcc-outcome-trigger").click();
  assert.equal(
    await p.getByLabel("成果内容", { exact: true }).inputValue(),
    record.evidence.content,
  );
  await p
    .getByRole("button", { name: "重新打开已锁定成果", exact: true })
    .click();
  await p.locator(".gcc-confirm input").fill("隔离测试：修订开场");
  await p.locator(".gcc-confirm button[type=submit]").click();
  await p.waitForFunction(() =>
    window.GuccCreatorWorkspace.records().some(
      (r) => r.deliverable_key === "script" && r.status === "review",
    ),
  );
  assert.equal(f.writes.length, 1);
  assert.equal(f.deliverables.get(id).evidence.locked, false);
  assert.equal(f.deliverables.get(id).revision, 3);
  assert.deepEqual(
    f.deliverables.get(id).evidence.artifacts,
    record.evidence.artifacts,
  );
  assert(
    f.versions
      .get(id)
      .some((v) => v.revision === 2 && v.record.evidence.locked),
  );
  // An outage must not be presented as six unstarted outcomes or permit writing.
  const outage = "**/rest/v1/creator_deliverable_records?**";
  await p.route(outage, (route) =>
    route.fulfill({
      status: 503,
      json: { message: "连接暂不可用，请稍后重试" },
    }),
  );
  await p
    .getByRole("button", { name: "读取云端最新版本", exact: true })
    .click();
  await p.waitForFunction(() =>
    document
      .querySelector(".gcc-outcome-trigger")
      .textContent.includes("连接异常"),
  );
  assert(
    await p
      .getByRole("button", { name: "保存成果状态", exact: true })
      .isDisabled(),
  );
  await p.locator(".gcc-feedback").scrollIntoViewIfNeeded();
  await p.screenshot({
    animations: "disabled",
    path: path.join(out, "outcome-offline-390.png"),
  });
  assert.equal(f.writes.length, 1);
  await p.unroute(outage);
  await p
    .getByRole("button", { name: "读取云端最新版本", exact: true })
    .click();
  await p.waitForFunction(() =>
    window.GuccCreatorWorkspace.records().some((r) => r.revision === 3),
  );
  await fs.writeFile(
    path.join(out, "result.json"),
    JSON.stringify(
      {
        source:
          "isolated browser / actual repo HTML, CSS and JavaScript; synthetic records",
        sizes,
        metrics,
        errors,
      },
      null,
      2,
    ),
  );
  await b.close();
  console.log(
    "Captured " + out + "; errors " + JSON.stringify([...new Set(errors)]),
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
