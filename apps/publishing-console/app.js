(function () {
  "use strict";

  const Rules = window.GuccPublishingRules;
  const PublishMd = window.GuccPublishMarkdown;
  const STORAGE_KEY = "gucc_publish_console_v1";
  const SCHEMA_VERSION = "gucc-publish-console-1";
  const ASSISTANT_URL = "http://127.0.0.1:17877";
  const EXECUTION_STATUSES = ["未开始", "准备中", "等待最终检查", "已上传草稿", "审核中", "已发布", "失败 / 待处理"];
  const runtimeAssets = { video: null, cover: null };
  let toastTimer = 0;
  let saveTimer = 0;
  let assistantOnline = false;
  let jobPollTimer = 0;
  let editingPlatform = window.matchMedia("(max-width: 700px)").matches ? "bilibili" : "all";

  function defaultState() {
    const enabled = {};
    const platforms = {};
    const execution = {};
    Object.keys(Rules.PLATFORMS).forEach((key) => {
      enabled[key] = true;
      platforms[key] = {};
      execution[key] = { status: "未开始", postUrl: "", postId: "", note: "" };
    });
    platforms.bilibili.copyright = "原创";
    platforms.douyin.disclosure = "无特殊披露";
    platforms.youtube.visibility = "私享";
    platforms.youtube.madeForKids = "否，不是面向儿童的内容";
    platforms.youtube.language = "繁體中文";
    platforms.tiktok.visibility = "Only you / 仅自己";
    platforms.tiktok.interaction = "允许评论、Duet、Stitch";
    platforms.tiktok.disclosure = "无特殊披露";
    return {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      project: { title: "", shortName: "", game: "", note: "", creatorProjectId: "", videoId: "" },
      common: { publishAt: "", timezone: "Asia/Tokyo", video: null, cover: null, videoPath: "", coverPath: "" },
      enabled,
      platforms,
      execution,
      snapshots: [],
      source: { workspaceVersion: "", publishPackage: "" },
      preflight: { checkedAt: "", errors: 0, warnings: 0 }
    };
  }

  function mergeState(saved) {
    const base = defaultState();
    if (!saved || typeof saved !== "object") return base;
    return {
      ...base,
      ...saved,
      project: { ...base.project, ...(saved.project || {}) },
      common: { ...base.common, ...(saved.common || {}) },
      enabled: { ...base.enabled, ...(saved.enabled || {}) },
      platforms: Object.fromEntries(Object.keys(Rules.PLATFORMS).map((key) => [key, { ...base.platforms[key], ...(saved.platforms?.[key] || {}) }])),
      execution: Object.fromEntries(Object.keys(Rules.PLATFORMS).map((key) => [key, { ...base.execution[key], ...(saved.execution?.[key] || {}) }])),
      snapshots: Array.isArray(saved.snapshots) ? saved.snapshots : [],
      source: { ...base.source, ...(saved.source || {}) },
      preflight: { ...base.preflight, ...(saved.preflight || {}) }
    };
  }

  function loadState() {
    try { return mergeState(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); }
    catch { return defaultState(); }
  }

  let state = loadState();

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = (value) => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  function getPath(object, path) {
    return path.split(".").reduce((value, key) => value?.[key], object);
  }

  function setPath(object, path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    const target = keys.reduce((value, key) => (value[key] ||= {}), object);
    target[last] = value;
  }

  function saveState(message = "草稿已保存") {
    clearTimeout(saveTimer);
    const indicator = $("#saveState");
    if (indicator) indicator.textContent = "正在保存…";
    saveTimer = window.setTimeout(() => {
      state.updatedAt = new Date().toISOString();
      try {
        persistDraft();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        if (indicator) { indicator.textContent = "本浏览器 · " + message; indicator.removeAttribute("role"); }
        window.dispatchEvent(new CustomEvent("gucc-publish-draft-saved"));
      } catch {
        if (indicator) { indicator.textContent = "未保存：本浏览器空间不足，请立即导出 JSON 备份"; indicator.setAttribute("role", "alert"); }
        toast("保存失败；当前内容仍在页面中，请导出备份后再关闭");
      }
    }, 180);
  }

  const DRAFTS_KEY="gucc_publish_video_drafts_v1";
  const draftKey=project=>project.creatorProjectId&&project.videoId?JSON.stringify([project.creatorProjectId,project.videoId]):"legacy";
  function drafts(){return JSON.parse(localStorage.getItem(DRAFTS_KEY)||"{}");}
  function persistDraft(){const all=drafts();all[draftKey(state.project)]=state;localStorage.setItem(DRAFTS_KEY,JSON.stringify(all));}
  function archiveBeforeImport(targetKey){
    const all=drafts();all[draftKey(state.project)]=state;
    if(state.project.title||state.project.videoId)all["backup:"+Date.now()+":"+draftKey(state.project)]=JSON.parse(JSON.stringify(state));
    if(targetKey&&targetKey!==draftKey(state.project)&&all[targetKey])all["backup:"+Date.now()+":"+targetKey]=JSON.parse(JSON.stringify(all[targetKey]));
    localStorage.setItem(DRAFTS_KEY,JSON.stringify(all));
  }
  function renderDrafts(){
    const select=$("#publishDraftSelect");if(!select)return;
    let all;try{all=drafts();}catch{return;}all[draftKey(state.project)]=state;
    select.innerHTML=Object.entries(all).map(([key,value])=>`<option value="${escapeHtml(key)}">${key.startsWith('backup:')?'备份 · ':''}${escapeHtml(value.project.title||"未命名发布单")}</option>`).join("");select.value=draftKey(state.project);
    const identity=$("#creatorIdentity");identity.hidden=!state.project.videoId;
    identity.textContent=state.project.videoId?`来源：${state.project.creatorProjectId} · 视频：${state.project.videoId} · 文件尚需在本机核验`:"";
  }
  // Cloud metadata has its own project + video identity and revision. It must
  // never call the compatibility release API or transfer browser File handles.
  window.GuccPublishDrafts = {
    current:()=>JSON.parse(JSON.stringify(state)),
    read:key=>draftKey(state.project)===key?JSON.parse(JSON.stringify(state)):drafts()[key]||null,
    receive(key,next,expected){
      if(draftKey(next.project)!==key)throw Error("发布单身份不匹配");
      const isActive=draftKey(state.project)===key;
      const current=isActive?state:drafts()[key]||null;
      if(JSON.stringify(current)!==JSON.stringify(expected))throw Error("本机内容已变化，请重新检查云端版本");
      const all=drafts();
      if(current)all["backup:"+Date.now()+":"+key]=JSON.parse(JSON.stringify(current));
      // Paths belong to this device, not to the cloud draft. All actual file and
      // quality checks must run again after restoring cloud metadata.
      const restored=mergeState(next);
      restored.common.videoPath=current?.common?.videoPath||"";
      restored.common.coverPath=current?.common?.coverPath||"";
      restored.assistantJobId=current?.assistantJobId||"";
      restored.preflight={checkedAt:"",errors:0,warnings:0};
      all[key]=restored;localStorage.setItem(DRAFTS_KEY,JSON.stringify(all));
      if(isActive){state=restored;runtimeAssets.video=null;runtimeAssets.cover=null;localStorage.setItem(STORAGE_KEY,JSON.stringify(state));hydrateAll();}
      else renderDrafts();
    },
    backup(key,value){const all=drafts();all["backup:"+Date.now()+":"+key]=value;localStorage.setItem(DRAFTS_KEY,JSON.stringify(all));}
  };
  window.GuccPublishDrafts.registerAsset=(kind,result,identity)=>{
    if(!["video","cover"].includes(kind)||JSON.stringify(identity)!==JSON.stringify({projectId:state.project.creatorProjectId||state.source.creatorProjectId||"",videoId:state.project.videoId||""}))return false;
    if(result){state.common[kind]={name:result.name,size:result.sizeBytes,type:result.type||"",registration:"assistant-path"};runtimeAssets[kind]=null;}
    else if(state.common[kind]?.registration==="assistant-path"&&!runtimeAssets[kind])state.common[kind]=null;
    state.preflight.checkedAt="";renderAssetMeta();saveState("本机素材登记已更新");return true;
  };
  $("#publishDraftSelect")?.addEventListener("change",event=>{
    try{clearTimeout(saveTimer);persistDraft();const next=drafts()[event.target.value];if(!next)return;const restoring=event.target.value.startsWith('backup:');if(restoring)archiveBeforeImport(draftKey(next.project));state=mergeState(next);runtimeAssets.video=null;runtimeAssets.cover=null;hydrateAll();saveState(restoring?"备份已恢复，原草稿另存备份":"发布单已切换");}catch{toast("切换失败，请先导出当前草稿备份");}
  });

  function toast(message) {
    const box = $("#toast");
    box.textContent = message;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => box.classList.remove("show"), 2400);
  }

  async function assistantRequest(path, options = {}) {
    const response = await fetch(`${ASSISTANT_URL}${path}`, {
      method: options.method || "GET",
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.error || `本机助手返回 ${response.status}`);
    return data;
  }

  function renderAssistantState(online, detail = "") {
    assistantOnline = online;
    const indicator = $("#assistantState");
    indicator.classList.toggle("online", online);
    indicator.classList.toggle("offline", !online);
    indicator.innerHTML = `<i></i>${online ? "本机助手已连接" : "本机助手未连接"}`;
    indicator.title = detail;
    $("#oneClickPrepareButton").disabled = !online;
    if(online&&state.assistantJobId)pollAutomationJob(state.assistantJobId);
  }

  async function checkAssistant(silent = false) {
    try {
      const health = await assistantRequest("/api/health");
      renderAssistantState(true, health.profileDir || "");
      if (!silent) toast("本机发布助手连接正常");
      return true;
    } catch (error) {
      renderAssistantState(false, error.message);
      if (!silent) toast("本机助手未启动；请运行 scripts/start-publishing-console.bat");
      return false;
    }
  }

  async function pickAssistantFile(kind) {
    const expectedDraft=draftKey(state.project);
    if (!assistantOnline && !await checkAssistant()) return;
    if(draftKey(state.project)!==expectedDraft)return;
    try {
      const result = await assistantRequest("/api/select-file", { method: "POST", body: { kind } });
      if (!result.path) return;
      if(draftKey(state.project)!==expectedDraft){toast("发布单已切换，上一条视频的文件选择未应用");return;}
      const assetKind=kind==="video"?"video":"cover";
      runtimeAssets[assetKind]=null;$(assetKind==="video"?"#videoFile":"#coverFile").value="";
      if (kind === "video") {
        state.common.videoPath = result.path;
        state.common.video = { name: result.name, size: null, type: "video/local" };
        $("#localVideoPath").value = result.path;
      } else {
        state.common.coverPath = result.path;
        state.common.cover = { name: result.name, size: null, type: "image/local" };
        $("#localCoverPath").value = result.path;
      }
      state.preflight.checkedAt = "";
      renderAssetMeta();
      updateHero();
      saveState("本机素材路径已保存");
      toast(`${kind === "video" ? "成片" : "封面"}已选择`);
    } catch (error) { toast(`选择失败：${error.message}`); }
  }

  async function openLoginSetup() {
    if (!assistantOnline && !await checkAssistant()) return;
    const button = $("#openLoginButton");
    button.disabled = true;
    button.textContent = "正在打开…";
    try {
      await assistantRequest("/api/open-login", { method: "POST", body: { platforms: enabledKeys() } });
      toast("专用浏览器已打开；请确认各平台都已登录");
    } catch (error) { toast(`打开失败：${error.message}`); }
    finally { button.disabled = false; button.textContent = "首次登录 / 检查账号"; }
  }

  const JOB_STATUS_LABELS = {
    queued: "等待执行", running: "正在准备", ready_for_review: "等待最终检查",
    needs_login: "需要登录", needs_attention: "需要处理", failed: "执行失败",
    completed: "全部准备完成"
  };

  function renderAutomationJob(job) {
    const box = $("#automationJob");
    if (!job) {
      box.className = "automation-job empty-state";
      box.textContent = "尚未启动自动准备任务。";
      return;
    }
    box.className = "automation-job active";
    const platforms = Object.entries(job.platforms || {}).map(([key, item]) => {
      const platform = Rules.PLATFORMS[key];
      const filled = item.filled?.length ? `已尝试处理：${item.filled.join("、")}` : "尚未填写字段";
      const warnings = item.warnings?.length ? `<span class="job-warning">${escapeHtml(item.warnings.join("；"))}</span>` : "";
      return `<div class="job-platform" style="--platform-accent:${platform?.accent || "var(--cyan)"}">
        <strong>${escapeHtml(platform?.label || key)} · ${escapeHtml(JOB_STATUS_LABELS[item.status] || item.status)}</strong>
        <span>${escapeHtml(filled)}</span>${warnings}
      </div>`;
    }).join("");
    box.innerHTML = `<div class="job-head"><strong>${escapeHtml(JOB_STATUS_LABELS[job.status] || job.status)}</strong><span>${job.current ? `当前：${escapeHtml(Rules.PLATFORMS[job.current]?.label || job.current)}` : "浏览器标签页会保持打开"}</span></div><div class="job-platforms">${platforms}</div>${job.error ? `<div class="check-item error"><i>×</i><span>${escapeHtml(job.error)}</span></div>` : ""}`;
  }

  function finishAutomationJob(job) {
    state.assistantJobStatus=job.status;
    Object.entries(job.platforms || {}).forEach(([key, item]) => {
      if (!state.execution[key]) return;
      if (item.status === "ready_for_review") state.execution[key].status = "等待最终检查";
      else if (["failed", "needs_login", "needs_attention"].includes(item.status)) state.execution[key].status = "失败 / 待处理";
      if (item.warnings?.length) state.execution[key].note = item.warnings.join("；");
    });
    renderExecution();
    updateHero();
    saveState("自动准备结果已保存");
    $("#oneClickPrepareButton").disabled = !assistantOnline;
    $("#oneClickPrepareButton").textContent = "重新准备全部平台";
    toast(job.status === "completed" ? "全部平台已准备好，请在浏览器中最终检查" : "自动准备已结束，部分平台需要登录或人工处理");
  }

  async function pollAutomationJob(jobId,expectedDraft=draftKey(state.project)) {
    clearTimeout(jobPollTimer);
    try {
      const result = await assistantRequest(`/api/jobs/${jobId}`);
      if(draftKey(state.project)!==expectedDraft)return;
      if(state.assistantJobId&&state.assistantJobId!==jobId)return;
      if(result.job?.id!==jobId)throw Error("自动任务身份不匹配，未应用结果");
      state.assistantJobStatus=result.job.status;
      renderAutomationJob(result.job);
      if (["completed", "needs_attention", "failed"].includes(result.job.status)) {
        finishAutomationJob(result.job);
        return;
      }
      jobPollTimer = window.setTimeout(() => pollAutomationJob(jobId,expectedDraft), 1400);
    } catch (error) {
      $("#oneClickPrepareButton").disabled = false;
      toast(`读取自动任务失败：${error.message}`);
    }
  }

  async function startOneClickPrepare() {
    const expectedDraft=draftKey(state.project);
    if (!assistantOnline && !await checkAssistant()) return;
    if(draftKey(state.project)!==expectedDraft)return;
    if(state.assistantJobId&&!['completed','needs_attention','failed'].includes(state.assistantJobStatus)){pollAutomationJob(state.assistantJobId,expectedDraft);toast("这条视频已有自动任务，正在读取其结果");return;}
    const checks = runPreflight();
    if (checks.errors) { showView("preflight"); toast(`还有 ${checks.errors} 个硬错误，请先修复`); return; }
    if (!Rules.normalizeText(state.common.videoPath)) { showView("prepare"); toast("请先通过本机助手选择成片"); return; }
    const publishFields = JSON.parse(JSON.stringify(state.platforms));
    if (enabledKeys().includes("youtube")) {
      const merged = PublishMd.buildYouTubeReleaseDescription(publishFields.youtube.description, publishFields.youtube.chapters, publishFields.youtube.hashtags);
      publishFields.youtube.description = merged.description;
    }
    const button = $("#oneClickPrepareButton");
    button.disabled = true;
    button.textContent = "正在启动…";
    let startedJobId="";
    try {
      enabledKeys().forEach((key) => { state.execution[key].status = "准备中"; });
      renderExecution();
      const result = await assistantRequest("/api/prepare", {
        method: "POST",
        body: {
          videoPath: state.common.videoPath,
          coverPath: state.common.coverPath || "",
          enabled: enabledKeys(),
          platforms: publishFields
        }
      });
      if(!result.job?.id)throw Error("自动准备没有返回可追溯任务编号");
      startedJobId=result.job.id;
      const all=drafts(),original=draftKey(state.project)===expectedDraft?state:all[expectedDraft];
      if(original){original.assistantJobId=result.job.id;all[expectedDraft]=original;localStorage.setItem(DRAFTS_KEY,JSON.stringify(all));}
      if(draftKey(state.project)!==expectedDraft){toast("发布单已切换，请返回上一条视频检查其自动准备任务");return;}
      state.assistantJobStatus=result.job.status;saveState("自动任务已登记");
      renderAutomationJob(result.job);
      button.textContent = "正在自动上传和填表…";
      pollAutomationJob(result.job.id,expectedDraft);
    } catch (error) {
      if(startedJobId){
        if(draftKey(state.project)===expectedDraft){state.assistantJobId=startedJobId;button.disabled=true;button.textContent="自动任务已启动，正在检查结果";pollAutomationJob(startedJobId,expectedDraft);}
        toast(`自动任务已启动，但本机记录保存失败：${error.message}；请保留此页面检查结果`);return;
      }
      button.disabled = false;
      button.textContent = "一键准备全部平台";
      toast(`启动失败：${error.message}`);
    }
  }

  function enabledKeys() {
    return Object.keys(Rules.PLATFORMS).filter((key) => state.enabled[key]);
  }

  function updateHero() {
    renderDrafts();
    const enabled = enabledKeys();
    const published = enabled.filter((key) => state.execution[key]?.status === "已发布").length;
    $("#heroPlatformCount").textContent = String(enabled.length);
    $("#heroPublishedCount").textContent = `${published} / ${enabled.length}`;
    $("#platformSelectionHint").textContent = `已启用 ${enabled.length} 个平台`;
    $("#heroCheckStatus").textContent = !state.preflight.checkedAt
      ? "待检查"
      : state.preflight.errors
        ? `${state.preflight.errors} 个错误`
        : state.preflight.warnings
          ? `通过 · ${state.preflight.warnings} 提醒`
          : "全部通过";
  }

  function bindStaticFields() {
    $$('[data-state]').forEach((element) => {
      const value = getPath(state, element.dataset.state);
      if (value != null) element.value = value;
      element.addEventListener("input", () => {
        setPath(state, element.dataset.state, element.value);
        state.preflight.checkedAt = "";
        saveState();
        updateHero();
      });
    });
  }

  function renderPlatformToggles() {
    $("#platformToggles").innerHTML = Object.entries(Rules.PLATFORMS).map(([key, platform]) => `
      <label class="platform-toggle" style="--platform-accent:${platform.accent}">
        <input type="checkbox" data-platform-toggle="${key}" ${state.enabled[key] ? "checked" : ""} />
        <span>${escapeHtml(platform.label)}</span>
      </label>`).join("");
    $$('[data-platform-toggle]').forEach((input) => input.addEventListener("change", () => {
      state.enabled[input.dataset.platformToggle] = input.checked;
      state.preflight.checkedAt = "";
      renderPlatformForms();
      renderPreviews();
      renderExecution();
      populateSnapshotPlatforms();
      updateHero();
      saveState();
    }));
  }

  function fieldControl(platformKey, rule) {
    const value = state.platforms[platformKey]?.[rule.key] || "";
    const attrs = `data-platform-field="${platformKey}" data-field-key="${rule.key}"`;
    if (rule.type === "textarea") {
      return `<textarea ${attrs} placeholder="${escapeHtml(rule.placeholder || "")}">${escapeHtml(value)}</textarea>`;
    }
    if (rule.type === "select") {
      return `<select ${attrs}>${rule.options.map((option) => `<option ${value === option ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`;
    }
    return `<input ${attrs} value="${escapeHtml(value)}" placeholder="${escapeHtml(rule.placeholder || (rule.type === "tags" ? "逗号或换行分隔" : ""))}" />`;
  }

  function fieldMeta(value, rule) {
    const text = Rules.normalizeText(value);
    if (rule.type === "tags") {
      const count = Rules.tagItems(text).length;
      const limit = rule.hardItems || rule.safeItems;
      return `<span>${count} 项</span><span>${limit ? `${rule.hardItems ? "上限" : "建议"} ${limit} 项` : "逗号或换行分隔"}</span>`;
    }
    const count = [...text].length;
    const limit = rule.hardMax || rule.safeMax;
    const over = limit && count > limit;
    return `<span class="${over ? "over" : ""}">${count} 字符</span><span>${limit ? `${rule.hardMax ? "硬上限" : "本地保守线"} ${limit}` : ""}</span>`;
  }

  function renderPlatformForms() {
    const container = $("#platformForms");
    const keys=enabledKeys();
    if(editingPlatform!=="all"&&!keys.includes(editingPlatform))editingPlatform=keys[0]||"all";
    const tabs=$("#platformEditorNav");
    tabs.innerHTML=keys.map(key=>`<button type="button" data-edit-platform="${key}" aria-pressed="${editingPlatform===key}">${escapeHtml(Rules.PLATFORMS[key].label)}</button>`).join("")+`<button type="button" data-edit-platform="all" aria-pressed="${editingPlatform==='all'}">展开全部</button>`;
    container.innerHTML = enabledKeys().map((key) => {
      const platform = Rules.PLATFORMS[key];
      const fields = platform.fields.map((rule) => `
        <label class="field ${rule.type === "textarea" ? "span-2" : ""}">
          <span>${escapeHtml(rule.label)}${rule.required ? " <b>*</b>" : ""}</span>
          ${fieldControl(key, rule)}
          <small class="field-meta" data-field-meta="${key}.${rule.key}">${fieldMeta(state.platforms[key]?.[rule.key], rule)}</small>
        </label>`).join("");
      return `<section class="panel platform-form" data-platform-form="${key}" ${editingPlatform!=="all"&&editingPlatform!==key?"hidden":""} style="--platform-accent:${platform.accent}">
        <div class="panel-title">
          <div class="platform-heading"><span class="platform-code">${platform.code}</span><h3>${escapeHtml(platform.label)}</h3></div>
          <button class="text-button" type="button" data-copy-platform="${key}">复制整包</button>
        </div>
        <div class="form-grid columns-2">${fields}</div>
      </section>`;
    }).join("");

    tabs.querySelectorAll("button").forEach(button=>button.addEventListener("click",()=>{
      editingPlatform=button.dataset.editPlatform;
      tabs.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
      container.querySelectorAll("[data-platform-form]").forEach(form=>form.hidden=editingPlatform!=="all"&&form.dataset.platformForm!==editingPlatform);
    }));

    $$('[data-platform-field]', container).forEach((element) => {
      const handler = () => {
        const key = element.dataset.platformField;
        const fieldKey = element.dataset.fieldKey;
        state.platforms[key][fieldKey] = element.value;
        const rule = Rules.PLATFORMS[key].fields.find((item) => item.key === fieldKey);
        const meta = $(`[data-field-meta="${key}.${fieldKey}"]`, container);
        if (meta) meta.innerHTML = fieldMeta(element.value, rule);
        state.preflight.checkedAt = "";
        updateHero();
        saveState();
      };
      element.addEventListener("input", handler);
      element.addEventListener("change", handler);
    });
    $$('[data-copy-platform]', container).forEach((button) => button.addEventListener("click", () => copyText(platformPackageMarkdown(button.dataset.copyPlatform), `${Rules.PLATFORMS[button.dataset.copyPlatform].label}发布包已复制`)));
  }

  function formatBytes(size) {
    if (!Number.isFinite(size)) return "";
    const units = ["B", "KB", "MB", "GB"];
    let value = size;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1; }
    return `${value.toFixed(index > 1 ? 2 : 0)} ${units[index]}`;
  }

  function setAsset(kind, file) {
    if (!file) return;
    const expectedVideo = kind === "video";
    if (expectedVideo && file.type && !file.type.startsWith("video/") && !/\.(mkv|mp4|mov|webm)$/i.test(file.name)) {
      toast("这不像视频文件，请重新选择");
      return;
    }
    if (!expectedVideo && file.type && !file.type.startsWith("image/")) {
      toast("这不像图片文件，请重新选择");
      return;
    }
    runtimeAssets[kind] = file;
    state.common[kind+"Path"]="";
    $(kind==="video"?"#localVideoPath":"#localCoverPath").value="";
    state.common[kind] = { name: file.name, size: file.size, type: file.type || "unknown", lastModified: file.lastModified };
    state.preflight.checkedAt = "";
    renderAssetMeta();
    updateHero();
    saveState();
  }

  function renderAssetMeta() {
    const video = state.common.video;
    const cover = state.common.cover;
    $("#videoMeta").textContent = video
      ? `${video.name}${video.size ? ` · ${formatBytes(video.size)}` : ""}${state.common.videoPath ? " · 路径已登记，执行前需核验" : runtimeAssets.video ? " · 本次会话已选中" : " · 刷新后需重新选择"}`
      : "支持拖放；文件只在本机检查，不会上传到 GUCC";
    $("#coverMeta").textContent = cover
      ? `${cover.name}${cover.size ? ` · ${formatBytes(cover.size)}` : ""}${state.common.coverPath ? " · 路径已登记，执行前需核验" : runtimeAssets.cover ? " · 本次会话已选中" : " · 刷新后需重新选择"}`
      : "可选；各平台封面仍在发布页确认裁切";
  }

  function bindAssetInputs() {
    $("#videoFile").addEventListener("change", (event) => setAsset("video", event.target.files[0]));
    $("#coverFile").addEventListener("change", (event) => setAsset("cover", event.target.files[0]));
    const drop = $("#videoDrop");
    ["dragenter", "dragover"].forEach((name) => drop.addEventListener(name, (event) => { event.preventDefault(); drop.classList.add("dragging"); }));
    ["dragleave", "drop"].forEach((name) => drop.addEventListener(name, (event) => { event.preventDefault(); drop.classList.remove("dragging"); }));
    drop.addEventListener("drop", (event) => setAsset("video", event.dataTransfer.files[0]));
  }

  function importProjectData(data) {
    if(data?.schemaVersion==="gucc-creator-handoff-1"){
      if(!data.projectId||!data.videoId)throw Error("交接包缺少项目或视频身份");
      clearTimeout(saveTimer);persistDraft();
      const key=draftKey({creatorProjectId:data.projectId,videoId:data.videoId});
      state=mergeState(drafts()[key]||defaultState());
      state.project={...state.project,title:data.projectTitle||data.projectName,shortName:data.videoId,game:data.game||"",creatorProjectId:data.projectId,videoId:data.videoId};
      state.source={...state.source,workspaceVersion:"creator-os-v3",handoff:data};
      runtimeAssets.video=null;runtimeAssets.cover=null;state.preflight.checkedAt="";
      hydrateAll();saveState("资料交接包已导入");toast("已打开该视频的独立发布单；请选择真实成片与封面");return;
    }
    if (data?.schemaVersion === SCHEMA_VERSION) {
      clearTimeout(saveTimer);archiveBeforeImport(draftKey(data.project||{}));
      state = mergeState(data);
      runtimeAssets.video = null;
      runtimeAssets.cover = null;
      hydrateAll();
      saveState("控制台项目已导入");
      toast("已导入控制台项目");
      return;
    }
    if (!data || typeof data !== "object" || (!data.__workspaceName && !Object.prototype.hasOwnProperty.call(data, "publishCN"))) {
      throw new Error("不是可识别的 GUCC WorkSpace 或发布控制台 JSON");
    }
    clearTimeout(saveTimer);archiveBeforeImport("legacy");
    state=defaultState();runtimeAssets.video=null;runtimeAssets.cover=null;
    state.project.title = data.projectTitle || state.project.title;
    state.project.shortName = data.projectShortName || state.project.shortName;
    state.project.game = data.game || state.project.game;
    state.project.note = data.projectMemo || state.project.note;
    state.source.workspaceVersion = data.__workspaceVersion || data.__templateVersion || "unknown";
    state.source.publishPackage = data.publishCN || "";
    const parsed = Rules.parseWorkspacePackage(data.publishCN || "");
    let importedFields = 0;
    Object.entries(parsed).forEach(([platformKey, values]) => {
      Object.entries(values).forEach(([fieldKey, value]) => {
        if (value) { state.platforms[platformKey][fieldKey] = value; importedFields += 1; }
      });
    });
    state.preflight.checkedAt = "";
    hydrateAll();
    saveState("WorkSpace 发布包已导入");
    toast(`已导入 WorkSpace：识别 ${importedFields} 个平台字段`);
  }

  function bindImportExport() {
    $("#importWorkspaceButton").addEventListener("click", () => $("#workspaceFile").click());
    $("#workspaceFile").addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      try { importProjectData(JSON.parse(await file.text())); }
      catch (error) { toast(`导入失败：${error.message}`); }
      event.target.value = "";
    });
    $("#exportProjectButton").addEventListener("click", () => {
      download(`${safeName(state.project.shortName || state.project.title || "publish-console")}.publish.json`, JSON.stringify(state, null, 2), "application/json;charset=utf-8");
      toast("控制台项目 JSON 已导出");
    });
  }

  function importPublishMarkdown(markdown) {
    const result = PublishMd.parse(markdown);
    if (result.identity?.projectId && state.project.creatorProjectId && result.identity.projectId !== state.project.creatorProjectId) {
      throw Error("MD 所属项目与当前发布单不符；请切换到正确项目");
    }
    if (result.identity?.videoId && state.project.videoId && result.identity.videoId !== state.project.videoId) {
      throw Error("MD 所属视频与当前发布单不符；请切换到正确视频");
    }
    const changes = [];
    const warnings = [...result.warnings];
    for (const [key, fields] of Object.entries(result.platforms)) {
      for (const [field, value] of Object.entries(fields)) {
        const rule = Rules.PLATFORMS[key]?.fields.find((r) => r.key === field);
        if (!rule) { warnings.push(key + " 未支持字段：" + field); continue; }
        if (rule.type === "select" && !rule.options?.includes(value)) {
          warnings.push(Rules.PLATFORMS[key].label + " · " + rule.label + " 选项未精确匹配，未替换");
          continue;
        }
        if (state.platforms[key][field] !== value) changes.push({ key, field, value });
      }
    }
    if (!changes.length) {
      $("#publishMdImportState").textContent = "MD 已解析，但没有需要更新的字段。" + (warnings.length ? " 提醒：" + warnings.slice(0, 3).join("；") : "");
      toast("发布 MD 没有更改现有内容");
      return;
    }
    const published = [...new Set(changes.filter((x) => state.execution[x.key]?.status === "已发布").map((x) => Rules.PLATFORMS[x.key].label))];
    if (published.length && !window.confirm("以下平台已登记为已发布：" + published.join("、") + "。仅修改 GUCC 草稿，不会修改已发布作品。仍导入吗？")) return;
    for (const x of changes) state.platforms[x.key][x.field] = x.value;
    state.source = { ...state.source, publishMarkdownImportedAt: new Date().toISOString() };
    state.preflight = { checkedAt: "", errors: 0, warnings: 0 };
    renderPlatformForms(); renderPreviews(); renderExecution(); updateHero();
    saveState("人工审核 Markdown 字段已导入");
    const message = "已导入 " + changes.length + " 项字段（" + result.sections.map((k) => Rules.PLATFORMS[k].label).join("、") + "），其他内容保留。";
    $("#publishMdImportState").textContent = message + (warnings.length ? " 注意：" + warnings.slice(0, 4).join("；") : "");
    toast(message);
  }

  function bindPublishMarkdown() {
    $("#copyPublishAiPromptButton").addEventListener("click", () => {
      const urls = Object.fromEntries(Object.entries(Rules.PLATFORMS).map(([key, platform]) => [key, platform.uploadUrl]));
      copyText(PublishMd.makeAiPrompt(state, urls), "已复制 AI 发布 MD 生成指令");
    });
    $("#downloadEditablePublishMdButton").addEventListener("click", () =>
      download(safeName(state.project.shortName || state.project.title || "video") + ".publish.editable.md", PublishMd.makeTemplate(state), "text/markdown;charset=utf-8"));
    $("#importPublishMdButton").addEventListener("click", () => $("#publishMdFile").click());
    $("#publishMdFile").addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        if (!/\.(md|markdown)$/i.test(file.name)) throw Error("请选择 .md 或 .markdown 文件");
        if (file.size > 350000) throw Error("发布 MD 超过 350KB");
        importPublishMarkdown(await file.text());
      } catch (error) { $("#publishMdImportState").textContent = "导入失败：" + error.message; toast("MD 导入失败：" + error.message); }
      finally { event.target.value = ""; }
    });
  }

  async function openAllPlatformPages() {
    if (!assistantOnline && !await checkAssistant()) { toast("请先启动本机发布助手，再批量打开专用登录浏览器"); return; }
    const platforms = enabledKeys();
    if (!platforms.length) { toast("请先启用至少一个平台"); return; }
    try {
      await assistantRequest("/api/open-login", { method: "POST", body: { platforms } });
      toast("已在专用浏览器打开 " + platforms.length + " 个官方投稿页面；这一步不会上传或发布");
    } catch (error) { toast("批量打开失败：" + error.message); }
  }

  function runPreflight() {
    const groups = [];
    const commonErrors = [];
    const commonWarnings = [];
    if (!Rules.normalizeText(state.project.title)) commonErrors.push("项目标题未填写");
    if (!state.common.video && !Rules.normalizeText(state.common.videoPath)) commonWarnings.push("尚未登记完整成片；可以继续准备文案，但执行投稿前需要选择视频文件");
    else if (!/\.(mp4|mov|webm|mkv)$/i.test(state.common.video?.name || state.common.videoPath || "")) commonWarnings.push("视频扩展名不是常见的 mp4 / mov / webm / mkv，请在各发布页确认兼容性");
    if(state.common.video||state.common.videoPath){
      if(!runtimeAssets.video)commonWarnings.push("成片只登记了资料或本机路径，执行投稿前仍需核验实际文件");
      else if(!runtimeAssets.video.size)commonErrors.push("选择的视频文件为空，请重新选择真实成片");
    }
    if (!state.common.cover) commonWarnings.push("尚未登记母版封面；请确认每个平台是否需要单独封面和裁切");
    if (!state.common.publishAt) commonWarnings.push("尚未填写计划发布时间");
    if (!enabledKeys().length) commonErrors.push("至少启用一个平台");
    groups.push({ key: "common", label: "公共项目与素材", errors: commonErrors, warnings: commonWarnings });

    enabledKeys().forEach((key) => {
      const platform = Rules.PLATFORMS[key];
      const errors = [];
      const warnings = [];
      platform.fields.forEach((rule) => {
        const value = state.platforms[key]?.[rule.key] || "";
        const result = Rules.validateField(value, rule);
        errors.push(...result.errors);
        warnings.push(...result.warnings);
      });
      const copyTextValue = platform.fields.map((rule) => state.platforms[key]?.[rule.key] || "").join("\n");
      warnings.push(...Rules.scanCopyRisk(copyTextValue));
      if (key === "youtube" && (state.platforms.youtube.chapters || state.platforms.youtube.hashtags)) {
        const assembled = PublishMd.buildYouTubeReleaseDescription(state.platforms.youtube.description, state.platforms.youtube.chapters, state.platforms.youtube.hashtags);
        warnings.push(...assembled.warnings);
        if ([...assembled.description].length > 5000) errors.push("视频章节合并后简介超过 YouTube 5000 字符限制");
      }
      if (key === "bilibili" && (state.platforms.bilibili.chapters || state.platforms.bilibili.danmakuPolls)) {
        warnings.push("B站原生分段章节及弹幕投票须在实际可用的发布后配置入口人工检查；当前本机助手不会填写");
      }
      if (state.platforms[key]?.pinnedComment) warnings.push("置顶评论通常须发布后配置；本机助手不会自动提交");
      groups.push({ key, label: platform.label, errors, warnings });
    });

    const errors = groups.reduce((sum, group) => sum + group.errors.length, 0);
    const warnings = groups.reduce((sum, group) => sum + group.warnings.length, 0);
    state.preflight = { checkedAt: new Date().toISOString(), errors, warnings };
    saveState("预检结果已保存");
    renderChecks(groups);
    renderPreviews();
    updateHero();
    return { groups, errors, warnings };
  }

  function renderChecks(groups) {
    const result = groups || runPreflight().groups;
    const errors = result.reduce((sum, group) => sum + group.errors.length, 0);
    const warnings = result.reduce((sum, group) => sum + group.warnings.length, 0);
    $("#checkScore").textContent = errors ? `${errors} 个错误` : "可以执行";
    $("#checkScore").style.color = errors ? "var(--danger)" : "var(--mint)";
    $("#checkScoreNote").textContent = warnings ? `另有 ${warnings} 个提醒需要人工确认` : "没有发现本地规则问题";
    $("#checkResults").classList.remove("empty-state");
    $("#checkResults").innerHTML = result.map((group) => {
      const items = [
        ...group.errors.map((text) => `<div class="check-item error"><i>×</i><span>${escapeHtml(text)}</span></div>`),
        ...group.warnings.map((text) => `<div class="check-item warning"><i>!</i><span>${escapeHtml(text)}</span></div>`)
      ];
      if (!items.length) items.push('<div class="check-item ok"><i>✓</i><span>本地规则检查通过</span></div>');
      return `<section class="check-group"><h4>${escapeHtml(group.label)}</h4>${items.join("")}</section>`;
    }).join("");
  }

  function renderPreviews() {
    $("#platformPreviews").innerHTML = enabledKeys().map((key) => {
      const platform = Rules.PLATFORMS[key];
      const fields = platform.fields.filter((rule) => Rules.normalizeText(state.platforms[key]?.[rule.key])).map((rule) => `
        <div class="preview-field"><span>${escapeHtml(rule.label)}</span><pre>${escapeHtml(state.platforms[key][rule.key])}</pre></div>`).join("");
      return `<article class="preview-card" style="--platform-accent:${platform.accent}"><h4>${escapeHtml(platform.label)}</h4>${fields || '<div class="empty-state">尚未填写</div>'}</article>`;
    }).join("");
  }

  function platformPackageMarkdown(key) {
    const platform = Rules.PLATFORMS[key];
    const lines = [`# ${platform.label}`, ""];
    platform.fields.forEach((rule) => {
      const value = Rules.normalizeText(state.platforms[key]?.[rule.key]);
      if (value) lines.push(`## ${rule.label}`, value, "");
    });
    if (state.common.publishAt) lines.push("## 计划发布时间", `${state.common.publishAt} (${state.common.timezone || "local"})`, "");
    return lines.join("\n").trim();
  }

  function fullPackageMarkdown() {
    const lines = [
      `# ${state.project.title || "未命名视频"}｜发布执行包`, "",
      `- 项目简称：${state.project.shortName || ""}`,
      `- 游戏 / 主题：${state.project.game || ""}`,
      `- 完整成片：${state.common.video?.name || "未登记"}`,
      `- 母版封面：${state.common.cover?.name || "未登记"}`,
      `- 计划发布：${state.common.publishAt || "未填写"} ${state.common.timezone || ""}`,
      "",
      ...enabledKeys().flatMap((key) => [platformPackageMarkdown(key), "", "---", ""]),
      "# 执行记录", ""
    ];
    enabledKeys().forEach((key) => {
      const execution = state.execution[key];
      lines.push(`- ${Rules.PLATFORMS[key].label}：${execution.status}｜${execution.postUrl || "未登记链接"}｜${execution.postId || "未登记 ID"}`);
    });
    return lines.join("\n").trim() + "\n";
  }

  async function copyText(text, successMessage = "已复制") {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMessage);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      toast(successMessage);
    }
  }

  function openUrl(url) {
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) toast("浏览器拦截了新标签页，请允许此站点打开弹窗");
  }

  function renderExecution() {
    $("#executionList").innerHTML = enabledKeys().map((key) => {
      const platform = Rules.PLATFORMS[key];
      const execution = state.execution[key] || {};
      const fieldButtons = platform.fields
        .filter((rule) => Rules.normalizeText(state.platforms[key]?.[rule.key]))
        .map((rule) => `<button class="button subtle" type="button" data-copy-field-platform="${key}" data-copy-field-key="${rule.key}">复制${escapeHtml(rule.label)}</button>`)
        .join("");
      return `<article class="execution-card" style="--platform-accent:${platform.accent}">
        <div class="execution-main">
          <h3>${platform.label}</h3>
          <p>可用本机助手一键打开/预填，也可复制字段手动处理。核对视频处理、章节、标签和封面后再由你发布。</p>
          <div class="execution-buttons">
            <button class="button primary" type="button" data-exec-copy="${key}">复制整包</button>
            <button class="button subtle" type="button" data-exec-open="${key}">打开发布页 ↗</button>
            <button class="button subtle" type="button" data-exec-analytics="${key}">数据页 ↗</button>
          </div>
          <div class="execution-buttons field-copy-buttons">${fieldButtons}</div>
        </div>
        <div class="execution-meta">
          <label>状态<select data-exec-field="status" data-exec-platform="${key}">${EXECUTION_STATUSES.map((status) => `<option ${execution.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></label>
          <label>作品链接<input data-exec-field="postUrl" data-exec-platform="${key}" value="${escapeHtml(execution.postUrl || "")}" placeholder="https://..." /></label>
          <label>平台作品 ID<input data-exec-field="postId" data-exec-platform="${key}" value="${escapeHtml(execution.postId || "")}" placeholder="可选，用于未来 API 取数" /></label>
          <label>执行备注<input data-exec-field="note" data-exec-platform="${key}" value="${escapeHtml(execution.note || "")}" placeholder="审核、封面版本、失败原因等" /></label>
        </div>
      </article>`;
    }).join("");
    $$('[data-exec-copy]').forEach((button) => button.addEventListener("click", () => copyText(platformPackageMarkdown(button.dataset.execCopy), `${Rules.PLATFORMS[button.dataset.execCopy].label}发布包已复制`)));
    $$('[data-copy-field-platform]').forEach((button) => button.addEventListener("click", () => {
      const platformKey = button.dataset.copyFieldPlatform;
      const fieldKey = button.dataset.copyFieldKey;
      const rule = Rules.PLATFORMS[platformKey].fields.find((item) => item.key === fieldKey);
      copyText(state.platforms[platformKey][fieldKey], `${Rules.PLATFORMS[platformKey].label} · ${rule.label}已复制`);
    }));
    $$('[data-exec-open]').forEach((button) => button.addEventListener("click", () => openUrl(Rules.PLATFORMS[button.dataset.execOpen].uploadUrl)));
    $$('[data-exec-analytics]').forEach((button) => button.addEventListener("click", () => openUrl(Rules.PLATFORMS[button.dataset.execAnalytics].analyticsUrl)));
    $$('[data-exec-field]').forEach((element) => {
      const handler = () => {
        state.execution[element.dataset.execPlatform][element.dataset.execField] = element.value;
        updateHero();
        saveState();
      };
      element.addEventListener("input", handler);
      element.addEventListener("change", handler);
    });
  }

  function localDateTimeValue(date = new Date()) {
    return new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).format(date).replace(" ","T");
  }

  function populateSnapshotPlatforms() {
    const select = $("#snapshotPlatform");
    const previous = select.value;
    select.innerHTML = enabledKeys().map((key) => `<option value="${key}">${Rules.PLATFORMS[key].label}</option>`).join("");
    if (enabledKeys().includes(previous)) select.value = previous;
  }

  function numberOrNull(id) {
    const value = $(id).value;
    return value === "" ? null : Number(value);
  }

  function interactionRate(snapshot) {
    if (!snapshot.views) return null;
    const values=[snapshot.likes,snapshot.comments,snapshot.shares,snapshot.saves];
    if(values.some(value=>value==null||value===""||!Number.isFinite(Number(value))))return null;
    const interactions=values.reduce((sum,value)=>sum+Number(value),0);
    return interactions / snapshot.views * 100;
  }

  function formatMetric(value, suffix = "") {
    return value == null || value === "" || Number.isNaN(Number(value)) ? "—" : `${Number(value).toLocaleString("zh-CN", { maximumFractionDigits: 2 })}${suffix}`;
  }

  function renderReview() {
    $("#snapshotCount").textContent = `${state.snapshots.length} 条快照`;
    $("#snapshotRows").innerHTML = [...state.snapshots].sort((a, b) => String(b.at).localeCompare(String(a.at))).map((snapshot) => {
      const platform = Rules.PLATFORMS[snapshot.platform];
      const rate = interactionRate(snapshot);
      return `<tr>
        <td><strong>${escapeHtml(platform?.label || snapshot.platform)}</strong><br>${escapeHtml(snapshot.window || "")}</td>
        <td>${escapeHtml(String(snapshot.at || "").replace("T", " "))}</td>
        <td>${formatMetric(snapshot.impressions)}</td><td>${formatMetric(snapshot.views)}</td>
        <td>${formatMetric(rate, "%")}</td><td>${formatMetric(snapshot.completion, "%")}</td><td>${formatMetric(snapshot.followers)}</td>
        <td><button class="text-button danger" type="button" data-remove-snapshot="${snapshot.id}">删除</button></td>
      </tr>`;
    }).join("") || '<tr><td colspan="8">暂无快照</td></tr>';
    $$('[data-remove-snapshot]').forEach((button) => button.addEventListener("click", () => {
      state.snapshots = state.snapshots.filter((item) => item.id !== button.dataset.removeSnapshot);
      renderReview();
      saveState();
    }));

    const latest = {};
    [...state.snapshots].sort((a, b) => String(a.at).localeCompare(String(b.at))).forEach((snapshot) => { latest[snapshot.platform] = snapshot; });
    const summaries = Object.values(latest).map((snapshot) => {
      const platform = Rules.PLATFORMS[snapshot.platform];
      return `<div class="summary-platform" style="--platform-accent:${platform?.accent || "var(--cyan)"}">
        <strong>${escapeHtml(platform?.label || snapshot.platform)} · ${escapeHtml(snapshot.window || "")}</strong>
        <span>播放 ${formatMetric(snapshot.views)} · 互动率 ${formatMetric(interactionRate(snapshot), "%")}</span>
        <span>完播 ${formatMetric(snapshot.completion, "%")} · 新增关注 ${formatMetric(snapshot.followers)}</span>
      </div>`;
    }).join("");
    const summary = $("#reviewSummary");
    if (summaries) {
      summary.classList.remove("empty-state");
      summary.innerHTML = `<div class="summary-grid">${summaries}</div>`;
    } else {
      summary.classList.add("empty-state");
      summary.textContent = "保存第一条快照后，这里会出现汇总。";
    }
  }

  function snapshotMarkdown(snapshot) {
    return [
      `### ${Rules.PLATFORMS[snapshot.platform]?.label || snapshot.platform}｜${snapshot.window}｜${String(snapshot.at || "").replace("T", " ")}`,
      `- 曝光量：${formatMetric(snapshot.impressions)}`,
      `- 播放量：${formatMetric(snapshot.views)}`,
      `- 平均观看时长：${formatMetric(snapshot.avgWatch, " 秒")}`,
      `- 完播率：${formatMetric(snapshot.completion, "%")}`,
      `- 点赞 / 评论 / 分享 / 收藏：${formatMetric(snapshot.likes)} / ${formatMetric(snapshot.comments)} / ${formatMetric(snapshot.shares)} / ${formatMetric(snapshot.saves)}`,
      `- 互动率（本地计算）：${formatMetric(interactionRate(snapshot), "%")}`,
      `- 新增关注：${formatMetric(snapshot.followers)}`,
      `- 正式发布关联：${snapshot.publicationId || "未关联"}`,
      `- 观察备注：${snapshot.note || "无"}`,
      ""
    ].join("\n");
  }

  function reviewMarkdown(includePrompt = false) {
    const lines = [
      `# ${state.project.title || "未命名视频"}｜发布复盘`, "",
      `- 项目简称：${state.project.shortName || ""}`,
      `- 游戏 / 主题：${state.project.game || ""}`,
      `- 计划发布时间：${state.common.publishAt || "未填写"} ${state.common.timezone || ""}`,
      "", "## 本地发布单登记（尚未代表云端正式发布）", ""
    ];
    enabledKeys().forEach((key) => {
      const execution = state.execution[key];
      lines.push(`- ${Rules.PLATFORMS[key].label}：${execution.status}｜${execution.postUrl || "未登记链接"}｜ID ${execution.postId || "未登记"}`);
    });
    lines.push("", "## 本地数据快照（保留发布关联；需核验云端同步）", "");
    if (state.snapshots.length) state.snapshots.forEach((snapshot) => lines.push(snapshotMarkdown(snapshot)));
    else lines.push("尚未录入数据。", "");
    if (includePrompt) {
      lines.push(
        "## 给 AI 的任务", "",
        "请基于以上真实数据做视频复盘。先列数据缺口，不得补造平台数据或平台口径。按 ACQUISITION 获客、CONVERSION 转粉或 GOLDEN 高作者价值三种内容定位分析（未知则给条件性判断，不擅自猜模式）：曝光/CTR、前30秒与中段留存、互动、每千播放涨粉/关注转化、制作工时和可复用研究资产。若缺真实涨粉、工时或作者反馈，列 MISSING，不能填0或捏造。跨平台指标不得假定口径相同；评论是否记得本期独特结论是判断作者性的补充线索，不凭单条评论下定论。给最多3个下一期可验证的具体实验，每项标明改动、预期信号和验证门槛。避免只写‘优化标题、提高质量、加强互动’。", ""
      );
    }
    return lines.join("\n").trim() + "\n";
  }

  function bindReview() {
    populateSnapshotPlatforms();
    $("#snapshotAt").value = localDateTimeValue();
    $("#snapshotForm").addEventListener("submit", (event) => {
      event.preventDefault();
      const snapshot = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        platform: $("#snapshotPlatform").value,
        at: $("#snapshotAt").value,
        capturedAt: new Date($("#snapshotAt").value+":00+09:00").toISOString(),
        publicationId: $("#snapshotPublication")?.value || "",
        window: $("#snapshotWindow").value,
        impressions: numberOrNull("#metricImpressions"), views: numberOrNull("#metricViews"),
        avgWatch: numberOrNull("#metricAvgWatch"), completion: numberOrNull("#metricCompletion"),
        likes: numberOrNull("#metricLikes"), comments: numberOrNull("#metricComments"),
        shares: numberOrNull("#metricShares"), saves: numberOrNull("#metricSaves"),
        followers: numberOrNull("#metricFollowers"), note: $("#snapshotNote").value.trim()
      };
      state.snapshots.push(snapshot);
      ["#metricImpressions", "#metricViews", "#metricAvgWatch", "#metricCompletion", "#metricLikes", "#metricComments", "#metricShares", "#metricSaves", "#metricFollowers", "#snapshotNote"].forEach((id) => { $(id).value = ""; });
      $("#snapshotAt").value = localDateTimeValue();
      renderReview();
      saveState("数据快照已保存");
      toast("数据快照已保存");
    });
    $("#openAnalyticsButton").addEventListener("click", () => {
      const key = $("#snapshotPlatform").value;
      if (key) openUrl(Rules.PLATFORMS[key].analyticsUrl);
    });
    $("#copyReviewPromptButton").addEventListener("click", () => copyText(reviewMarkdown(true), "AI 复盘 Prompt 已复制"));
    $("#downloadReviewButton").addEventListener("click", () => download(`${safeName(state.project.shortName || state.project.title || "video")}.review.md`, reviewMarkdown(false), "text/markdown;charset=utf-8"));
    $("#clearSnapshotsButton").addEventListener("click", () => {
      if (!state.snapshots.length) return;
      if (!window.confirm(`确定删除全部 ${state.snapshots.length} 条数据快照吗？此操作只影响当前浏览器草稿。`)) return;
      state.snapshots = [];
      renderReview();
      saveState();
      toast("数据快照已清空");
    });
  }

  function safeName(name) {
    return String(name || "file").replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, "_").slice(0, 80);
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    if(filename.endsWith('.publish.md')&&state.project.creatorProjectId&&state.project.videoId&&window.GuccCreatorWorkspace){
      const identity={projectId:state.project.creatorProjectId,videoId:state.project.videoId};
      void window.GuccCreatorWorkspace.registerGenerated(identity,'publish',[{file:new File([text],filename,{type})}],{content:text}).catch(e=>toast('发布包已导出，关联待处理：'+e.message));
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showView(name) {
    $$(".view").forEach((view) => view.classList.toggle("active", view.id === `view-${name}`));
    $$(".flow-step").forEach((button) => {
      const active=button.dataset.view===name;
      button.classList.toggle("active",active);
      if(active)button.setAttribute("aria-current","step");
      else button.removeAttribute("aria-current");
    });
    if (name === "preflight") renderPreviews();
    if (name === "execute") renderExecution();
    if (name === "review") renderReview();
    window.scrollTo({ top: 180, behavior: "smooth" });
  }

  function bindNavigation() {
    $$(".flow-step").forEach((button) => button.addEventListener("click", () => showView(button.dataset.view)));
    $$('[data-go]').forEach((button) => button.addEventListener("click", () => showView(button.dataset.go)));
    $("#goPreflightButton").addEventListener("click", () => { showView("preflight"); runPreflight(); });
    $("#runChecksButton").addEventListener("click", () => { const result = runPreflight(); toast(result.errors ? `发现 ${result.errors} 个硬错误` : "预检完成，可以生成执行队列"); });
    $("#goExecuteButton").addEventListener("click", () => {
      const result = runPreflight();
      if (result.errors) { toast(`还有 ${result.errors} 个硬错误，请先修复`); return; }
      showView("execute");
    });
    $("#downloadPackageButton").addEventListener("click", () => download(`${safeName(state.project.shortName || state.project.title || "video")}.publish.editable.md`, PublishMd.makeTemplate(state), "text/markdown;charset=utf-8"));
    $("#openPublishingBatchHelp").addEventListener("click", () => {
      window.alert("Windows 下可在仓库中运行 automation\\创作中心\\01-publishing.bat，一次打开六个平台发布页。\n\n控制台也提供每个平台的独立打开按钮；浏览器可能拦截一次打开多个标签页，因此没有在网页里强行批量弹窗。");
    });
  }

  function bindAssistant() {
    $("#checkAssistantButton").addEventListener("click", () => checkAssistant(false));
    $("#pickVideoPathButton").addEventListener("click", () => pickAssistantFile("video"));
    $("#pickCoverPathButton").addEventListener("click", () => pickAssistantFile("image"));
    $("#openLoginButton").addEventListener("click", openLoginSetup);
    $("#openAllPlatformsButton").addEventListener("click", openAllPlatformPages);
    $("#oneClickPrepareButton").addEventListener("click", startOneClickPrepare);
    renderAssistantState(false);
    checkAssistant(true);
  }

  function hydrateAll() {
    clearTimeout(jobPollTimer);renderAutomationJob(null);
    runtimeAssets.video=null;runtimeAssets.cover=null;$("#videoFile").value="";$("#coverFile").value="";
    $$('[data-state]').forEach((element) => { element.value = getPath(state, element.dataset.state) || ""; });
    renderAssetMeta();
    renderPlatformToggles();
    renderPlatformForms();
    renderPreviews();
    renderExecution();
    populateSnapshotPlatforms();
    renderReview();
    updateHero();
    if(state.assistantJobId&&assistantOnline)pollAutomationJob(state.assistantJobId);
  }

  const utilitiesMenu=document.querySelector('.publish-utilities');
  document.addEventListener('pointerdown',event=>{if(utilitiesMenu?.open&&!utilitiesMenu.contains(event.target))utilitiesMenu.open=false;});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&utilitiesMenu?.open){utilitiesMenu.open=false;utilitiesMenu.querySelector('summary')?.focus();}});

  function applyCreatorContext({ctx,project,video,automatic=false}){
    const targetKey=draftKey({creatorProjectId:ctx.projectId,videoId:ctx.videoId});
    if(ctx.projectId&&!ctx.videoId)throw Error("请选择当前项目下的具体视频，发布单按视频独立管理");
    if(targetKey===draftKey(state.project))return true;
    clearTimeout(saveTimer);
    // Preserve the current draft and its file metadata before selecting another video.
    persistDraft();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
    const existing=drafts()[targetKey];
    const next=existing?mergeState(existing):defaultState();
    if(ctx.projectId){
      next.project={...next.project,creatorProjectId:ctx.projectId,videoId:ctx.videoId,
        // Reusing a draft must never revert a creator-edited publishing title.
        title:next.project.title||video?.name||project?.name||"",
        game:next.project.game||project?.game||"",
        shortName:next.project.shortName||ctx.videoId};
      next.source={...next.source,workspaceVersion:"creator-os-v3"};
    }
    next.preflight={checkedAt:"",errors:0,warnings:0};
    state=next;runtimeAssets.video=null;runtimeAssets.cover=null;
    hydrateAll();
    saveState("已切换当前视频的独立发布单 · 文件需重新核验");
    if(!automatic)toast(ctx.projectId?"已关联当前视频；未实际选择的素材仍是待核验状态":"已切换至本浏览器独立发布单");
    return true;
  }
  window.GuccCreatorWorkspaceAdapter={applyContext:applyCreatorContext,currentPrompt:()=>fullPackageMarkdown()};
  window.addEventListener('gucc:workspace-ready',event=>{
    if(draftKey(state.project)!==draftKey({creatorProjectId:event.detail.projectId,videoId:event.detail.videoId}))return;
    const row=event.detail.rows?.find(r=>r.deliverable_key==='publish'&&r.status==='confirmed');
    // Preserve independently authored platform fields. Confirmed package text is reusable source material.
    if(row?.evidence?.content&&!state.source.publishPackage){state.source.publishPackage=row.evidence.content;const parsed=Rules.parseWorkspacePackage(row.evidence.content);for(const [platform,values] of Object.entries(parsed))for(const [field,value] of Object.entries(values))if(value&&!state.platforms[platform]?.[field])state.platforms[platform][field]=value;hydrateAll();saveState('已继承确认的六平台发布包');}
  });

  bindStaticFields();
  bindAssetInputs();
  bindImportExport();
  bindPublishMarkdown();
  bindReview();
  bindNavigation();
  bindAssistant();
  hydrateAll();
  document.body.dataset.publishReady = 'true';
})();
