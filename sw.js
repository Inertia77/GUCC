const STATIC_CACHE = "gucc-static-v113";
const RUNTIME_CACHE = "gucc-runtime-v102";
const RUNTIME_LIMIT = 180;
let runtimeWrite = Promise.resolve();

const APP_SHELL = [
  "./apps/intelligence/panel.mjs",
  "./apps/intelligence/intelligence.mjs?v=4",
  "./apps/intelligence/intelligence.mjs?v=2",
  "./apps/intelligence/intelligence.mjs?v=3",
  "./apps/intelligence/intelligence.css?v=3",
  "./apps/intelligence/intelligence.css?v=2",
  "./reference/resource-library.js?v=4",
  "./reference/resource-library.js?v=3",
  "./assets/aura-discoveries.mjs?v=3",
  "./apps/video-workspace/production-system/creator-os-app.js?v=4.0.8",
  "./apps/video-workspace/production-system/creator-governance-cloud.mjs",
  "./apps/video-workspace/production-system/creator-os-app.js?v=4.0.7",
  "./reference/story-cloud-model.mjs",
  "./apps/action-hub/action-launch.mjs",
  "./apps/intelligence/compose.mjs",
  "./apps/content-control/control-model.mjs",
  "./apps/content-control/actions-model.mjs",
  "./apps/research-reference/model.mjs",
  "./apps/play-studio/",
  "./apps/play-studio/index.html",
  "./apps/play-studio/play.css",
  "./apps/play-studio/play.mjs",
  "./apps/play-studio/model.mjs",
  "./apps/play-studio/sync.mjs",
  "./apps/action-hub/index.html",
  "./apps/action-hub/",
  "./apps/action-hub/action-hub.css?v=1",
  "./assets/gucc-shell.js?v=20261214.1",
  "./apps/action-hub/action-hub.mjs?v=1",
  "./apps/intelligence/index.html",
  "./apps/intelligence/",
  "./apps/intelligence/intelligence.css?v=1",
  "./apps/intelligence/intelligence.mjs?v=1",
  "./apps/content-control/index.html",
  "./apps/content-control/",
  "./assets/gucc-shell.js?v=20261214.2",
  "./apps/content-control/control.mjs?v=1",
  "./apps/content-control/actions.html",
  "./apps/content-control/actions.css",
  "./apps/content-control/actions.mjs",
  "./apps/knowledge-archive/index.html",
  "./apps/knowledge-archive/",
  "./apps/knowledge-archive/archive.mjs",
  "./apps/research-reference/index.html",
  "./apps/research-reference/",
  "./apps/research-reference/reference.mjs",
  "./assets/aura-discoveries.css?v=2",
  "./assets/aura-discoveries.mjs?v=2",
  "./studio.html",
  "./assets/gucc-aura.css?v=5",
  "./assets/aura-prism.svg",
  "./assets/aura-prism-compact.svg",
  "./reference/aura-archive.html",
  "./assets/access-guard.js?v=16",
  "./assets/gucc-premium.css?v=4",
  "./assets/gucc-chroma-v1.css?v=1",
  "./assets/gucc-game-entry-v1.css?v=1",
  "./assets/gucc-system-docs-v1.css?v=1",
  "./docs/maintenance/query-manual.html",
  "./docs/maintenance/db-structure.html",
  "./docs/supabase-setup.html",
  "./assets/gucc-game-chrome-v1.css?v=1",
  "./assets/gucc-shell-nav-v2.css?v=6",
  "./assets/gucc-shell.js?v=19",
  "./assets/fonts/noto-sc/noto-sans-sc-chinese-simplified-400-normal.woff2",
  "./apps/video-workspace/ai-prompts.js?v=6.2.0",
  "./apps/video-workspace/creator-six-deliverables.js?v=1.0.2",
  "./apps/video-workspace/production-system/creator-os-storage.js?v=1",
  "./apps/video-workspace/production-system/creator-os-validation.js?v=1",
  "./apps/video-workspace/production-system/creator-os-handoff.js?v=1",
  "./apps/video-workspace/production-system/creator-os-step-history.js?v=2",
  "./apps/video-workspace/production-system/creator-os-app.js?v=4.0.6",
  "./apps/video-workspace/production-system/creator-four-workspaces.css?v=4",
  "./apps/video-workspace/production-system/creator-game-hud-v1.css?v=1",
  "./assets/creator-embed-shell.css?v=3",
  "./assets/creator-embed-shell.js?v=2",
  "./assets/creator-project-folders.js?v=1",
  "./apps/video-workspace/production-system/creator-os-outcomes.js?v=3",
  "./apps/video-workspace/production-system/creator-os-outcomes.css?v=1",
  "./apps/video-workspace/production-system/creator-os.css?v=2.1.1",
  "./apps/video-workspace/production-system/orchestrator.js?v=2.3.0",
  "./apps/video-workspace/production-system/creator-os-cloud.mjs?v=4",
  "./index.html",
  "./offline.html",
  "./manifest.webmanifest",
  "./assets/access-guard.js",
  "./assets/access-guard.js?v=8",
  "./assets/access-guard.js?v=9",
  "./assets/creator-pipeline-core.mjs",
  "./assets/creator-pipeline-core.mjs?v=2",
  "./assets/creator-pipeline-bridge.mjs?v=7",
  "./assets/creator-pipeline-bridge.mjs?v=8",
  "./assets/creator-pipeline-bridge.mjs?v=9",
  "./assets/creator-pipeline-ux.mjs?v=2",
  "./assets/creator-dashboard-core.mjs",
  "./assets/creator-dashboard.mjs?v=4",
  "./assets/creator-dashboard.css?v=1",
  "./assets/creator-portal-core.mjs?v=1",
  "./assets/creator-portal-dashboard.mjs?v=1",
  "./assets/creator-portal-dashboard.mjs?v=2",
  "./assets/creator-portal-dashboard.mjs?v=3",
  "./assets/creator-portal-dashboard.mjs?v=4",
  "./assets/creator-portal-core.mjs?v=2",
  "./assets/creator-portal-orbit.css?v=1",
  "./assets/creator-portal-orbit.css?v=2",
  "./assets/creator-portal-orbit.css?v=3",
  "./assets/creator-portal-dashboard.css?v=3",
  "./assets/creator-ux-simplification-v1.mjs?v=1",
  "./assets/creator-ux-simplification-v1-closeout.mjs?v=1",
  "./assets/creator-local-project-contract.js?v=1",
  "./assets/creator-timeline-contract.js?v=1",
  "./assets/creator-global-production-core.js?v=1",
  "./assets/creator-ai-task-core.js?v=1",
  "./assets/creator-ai-task-ui.mjs?v=1",
  "./assets/creator-project-bootstrap-browser.js?v=1",
  "./assets/creator-timeline-browser.js?v=1",
  "./assets/creator-workspace-root.mjs?v=1",
  "./assets/creator-file-observations.mjs?v=2",
  "./assets/creator-global-production-ui.mjs?v=7",
  "./assets/gucc-theme.css",
  "./assets/gucc-zzz.css",
  "./assets/gucc-shell-nav-v2.css",
  "./assets/gucc-uiux-v1.css",
  "./assets/gucc-workspace-fixes-v1.css",
  "./assets/gucc-cover-workspace-fixes-v1.css",
  "./assets/gucc-floating-docks-v1.css",
  "./assets/gucc-workspace-right-dock-v6.css",
  "./assets/gucc-workspace-field-heights-v1.css",
  "./assets/gucc-reference-v4.css?v=3",
  "./assets/resource-library-v5.css?v=3",
  "./assets/resource-library-compact-v1.css?v=5",
  "./assets/gucc-shell.js",
  "./assets/gucc-shell.js?v=11",
  "./assets/access-guard.js?v=11",
  "./assets/access-guard.js?v=14",
  "./assets/gucc-shell.js?v=13",
  "./assets/pwa-install.css",
  "./assets/pwa-install.js",
  "./assets/icons/gucc-icon.svg",
  "./assets/icons/gucc-icon.svg?v=6",
  "./assets/icons/gucc-icon-192.png?v=3",
  "./assets/icons/gucc-icon-512.png?v=3",
  "./assets/icons/gucc-icon-maskable-512.png?v=3",
  "./apps/command-center/",
  "./apps/command-center/index.html",
  "./apps/command-center/styles/app.css",
  "./apps/command-center/styles/game-regions.css?v=1",
  "./apps/command-center/styles/interactions.css",
  "./apps/command-center/styles/navigation.css",
  "./apps/command-center/styles/content.css?v=2",
  "./apps/command-center/styles/search-filters.css",
  "./apps/command-center/styles/editor-drawer.css",
  "./apps/command-center/styles/mobile-layout.css",
  "./apps/command-center/styles/mobile-layout.css?v=4",
  "./apps/command-center/styles/expanded-details.css?v=2",
  "./apps/command-center/styles/interaction-contrast.css",
  "./apps/command-center/styles/mechanisms.css",
  "./apps/command-center/styles/game-os.css",
  "./apps/command-center/styles/game-themes.css",
  "./apps/command-center/styles/game-premium.css",
  "./apps/command-center/styles/game-themes.css?v=10",
  "./apps/command-center/styles/game-premium.css?v=2",
  "./apps/command-center/styles/game-card-atelier.css?v=11",
  "./apps/command-center/src/game-card-plate.js",
  "./apps/command-center/styles/interface-chrome.css",
  "./apps/command-center/styles/responsive-layout.css",
  "./apps/command-center/styles/responsive-layout.css?v=6",
  "./apps/command-center/src/main.js",
  "./apps/command-center/src/main.js?v=6",
  "./apps/command-center/src/main.js?v=10",
  "./apps/command-center/src/main.js?v=11",
  "./apps/command-center/src/main.js?v=12",
  "./apps/command-center/src/main.js?v=13",
  "./apps/command-center/src/main.js?v=14",
  "./apps/command-center/src/main.js?v=16",
  "./apps/command-center/src/game-picker.js",
  "./apps/command-center/src/features/game-regions.js?v=1",
  "./apps/command-center/src/game-filter-label.js",
  "./apps/command-center/src/db-timing.mjs",
  "./apps/command-center/src/character-snapshot.mjs",
  "./apps/command-center/src/features/characters.js?v=3",
  "./apps/command-center/src/features/characters.js?v=4",
  "./apps/command-center/src/features/character-status-wizard.js?v=2",
  "./apps/command-center/src/fixed-field-options.js?v=2",
  "./apps/command-center/styles/character-status-wizard.css?v=2",
  "./apps/command-center/styles/search-filters.css?v=2",
  "./apps/command-center/styles/search-filters.css?v=3",
  "./apps/command-center/styles/game-os.css?v=4",
  "./apps/command-center/styles/interface-chrome.css?v=2",
  "./assets/gucc-shell.js?v=20261211.1",
  "./assets/notion-app-links.js?v=20261109.1",
  "./assets/gucc-uiux-v1.css?v=2",
  "./assets/pwa-install.js?v=2",
  "./apps/command-center/src/api.js?v=sa1",
  "./apps/command-center/src/api.js",
  "./apps/command-center/src/auth.js",
  "./apps/command-center/src/config-state.js",
  "./apps/command-center/src/config.js",
  "./apps/command-center/src/ui.js",
  "./apps/command-center/src/ux-state.js",
  "./apps/command-center/src/search-filters.js",
  "./apps/command-center/src/fixed-field-options.js",
  "./apps/command-center/src/record-guards.mjs",
  "./apps/command-center/src/structured-links.js",
  "./apps/command-center/src/features/characters.js",
  "./apps/command-center/src/features/parties.js",
  "./apps/command-center/src/features/mechanisms.js",
  "./apps/command-center/src/features/resources.js",
  "./apps/command-center/src/features/versions.js",
  "./apps/video-workspace/",
  "./apps/video-workspace/index.html",
  "./apps/video-workspace/legacy-prompt-studio-v6.html",
  "./apps/video-workspace/studio.js?v=6.4.0",
  "./assets/creator-shared-context.js?v=2",
  "./assets/creator-shared-context-ui.mjs?v=7",
  "./assets/creator-shared-context.css?v=4",
  "./apps/cover-generator/cover-studio.css?v=2",
  "./assets/creator-artifact-observation.mjs",
  "./apps/video-workspace/studio.css?v=6.3.0",
  "./apps/video-workspace/production-system/",
  "./apps/video-workspace/creator-governance/CREATOR_RULEBOOK.md",
  "./apps/video-workspace/creator-governance/CAPABILITY_RULES.md",
  "./apps/video-workspace/creator-governance/TASK_RULES.md",
  "./apps/video-workspace/creator-governance/creator-governance-runtime.js?v=20261110",
  "./apps/video-workspace/production-system/index.html",
  "./apps/video-workspace/production-system/creator-os.css?v=2.1.0",
  "./apps/video-workspace/production-system/creator-product-surface-v2.css?v=4",
  "./apps/video-workspace/production-system/core-rules.js?v=2.2.1",
  "./apps/video-workspace/production-system/failure-prevention.js?v=2.0.1",
  "./apps/video-workspace/production-system/capability-library.js?v=2.2.1",
  "./apps/video-workspace/production-system/creator-os-app.js?v=2.1.0",
  "./apps/video-workspace/production-system/creator-os-app.js?v=3.1.0",
  "./apps/video-workspace/production-system/creator-os-app.js?v=3.1.2",
  "./apps/video-workspace/production-system/creator-os-app.js?v=3.2.0",
  "./apps/video-workspace/production-system/creator-os-step-history.js?v=1",
  "./apps/video-workspace/production-system/creator-os-app.js?v=3.3.0",
  "./apps/video-workspace/production-system/creator-os-cloud.mjs?v=3",
  "./apps/video-workspace/production-system/creator-os-local-folder.mjs?v=1",
  "./apps/video-workspace/production-system/nte-urban-theme.css?v=4",
  "./apps/video-workspace/production-system/nte-urban-theme.css?v=5",
  "./apps/video-workspace/production-system/nte-urban-theme.css?v=6",
  "./apps/video-workspace/production-system/legacy-prompt-migration.json?v=2.0.0",
  "./apps/video-workspace/production-system/legacy-v1.html",
  "./apps/video-workspace/production-system/styles.css?v=5",
  "./apps/video-workspace/production-system/engine.js",
  "./apps/video-workspace/production-system/app.js?v=5",
  "./apps/cover-generator/",
  "./apps/cover-generator/index.html",
  "./apps/publishing-console/",
  "./apps/publishing-console/index.html",
  "./apps/publishing-console/styles.css",
  "./apps/publishing-console/platform-rules.js",
  "./apps/publishing-console/app.js",
  "./apps/publishing-console/app.js?v=2",
  "./apps/publishing-console/publish-cloud.mjs?v=1",
  "./apps/publishing-console/app.js?v=4",
  "./apps/publishing-console/app.js?v=6",
  "./apps/publishing-console/publish-md.js?v=1",
  "./apps/publishing-console/publish-cloud.mjs?v=2",
  "./apps/publishing-console/publication-records.mjs?v=2",
  "./apps/command-center/src/date-window.mjs",
  "./assets/creator-publish-asset-discovery.js?v=2",
  "./reference/resource-library.html",
  "./reference/resource-library.js",
  "./assets/creator-project-folders.js?v=2",
  "./apps/video-workspace/production-system/capability-library.js?v=2.2.2",
  "./apps/video-workspace/creator-six-deliverables.js?v=1.0.3",
  "./apps/video-workspace/production-system/orchestrator.js?v=2.3.1",
  "./apps/video-workspace/production-system/creator-learning-loop.mjs?v=1",
  "./apps/publishing-console/styles.css?v=3",
  "./assets/creator-publish-cloud-safety.js?v=1",
  "./apps/publishing-console/platform-rules.js?v=1",
  "./assets/gucc-shell.js?v=16",
  "./assets/pwa-install.css?v=1",
  "./reference/story-library.html",
  "./reference/story-library/story-library/CURRENT_STATUS.json",
  "./reference/story-library/story-library/FILE_MANIFEST.md",
  "./reference/story-library/story-library/91-coverage-audit-20261207.md"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => cache.addAll([...new Set(APP_SHELL)]))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => (
            (key.startsWith("gucc-pwa-") || key.startsWith("gucc-static-") || key.startsWith("gucc-runtime-"))
            && ![STATIC_CACHE, RUNTIME_CACHE].includes(key)
          ))
          .map((key) => caches.delete(key))
      ))

  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }

  // Installation metadata must never be trapped in an old cache. The
  // canonical manifest URL and old icon URLs remain network-first; only
  // content-addressed icon files may use cache-first safely.
  const brandPath = /\/assets\/icons\/gucc-icon(?:-[a-z0-9-]+)?\.(?:svg|png)$/.test(url.pathname);
  const immutableBrand = /\/assets\/icons\/gucc-icon(?:-[a-z0-9-]+)?\.[a-f0-9]{24}\.(?:svg|png)$/.test(url.pathname);
  if (url.pathname.endsWith("/manifest.webmanifest") || request.destination === "manifest" || brandPath) {
    event.respondWith(networkFirst(request));
    return;
  }
  if (immutableBrand) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // A deployed worker can reuse only an exact, preinstalled code asset from
  // its own build SHA. Unknown/unstamped/newer release assets still go to
  // the network, so a waiting or older worker cannot serve a stale bundle.
  if (["script", "style"].includes(request.destination) && matchesInstalledRelease(url)) {
    event.respondWith(installedCodeFirst(request));
    return;
  }

  // Story Library Markdown is living source data. Never let an old runtime
  // cache permanently win over a freshly merged document or FILE_MANIFEST.
  if (
    ["script", "style"].includes(request.destination)
    || url.pathname.endsWith(".json")
    || url.pathname.endsWith(".md")
  ) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});

function matchesInstalledRelease(url) {
  const release = STATIC_CACHE.match(/^gucc-static-([a-f0-9]{40})$/)?.[1];
  return Boolean(release && url.searchParams.getAll("release").length === 1
    && url.searchParams.get("release") === release);
}

async function installedCodeFirst(request) {
  // Deliberately check only this worker's precache, not the runtime cache
  // or any earlier worker cache. The full URL, including query, must match.
  try {
    const installed = await caches.open(STATIC_CACHE);
    const cached = await installed.match(request);
    if (cached) return cached;
  } catch { /* CacheStorage unavailable: keep the network path. */ }
  return networkFirst(request);
}

function runtimeCacheKey(request) {
  const url = new URL(request.url);
  if (!url.pathname.endsWith(".md")) return request;

  // The Story Library adds cache-busting query parameters so clients still
  // controlled by an older worker cannot reuse a stale Markdown response.
  // Store the fresh response under the canonical URL to avoid unbounded keys.
  url.searchParams.delete("_storyv");
  url.searchParams.delete("catalog");
  return url.toString();
}

async function networkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cacheKey = runtimeCacheKey(request);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok) await putRuntime(cacheKey, response.clone()).catch(()=>{});
    return response;
  } catch {
    return (
      await cache.match(cacheKey)
      || await caches.match(cacheKey)
      || (request.mode === "navigate" ? await caches.match("./offline.html") : null)
      || new Response("", { status: 503, statusText: "Offline" })
    );
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      await putRuntime(request, response.clone()).catch(()=>{});
    }
    return response;
  } catch {
    return new Response("", {
      status: 503,
      statusText: "Offline"
    });
  }
}

// Serialize eviction with writes so parallel image loads cannot exceed the cap.
function putRuntime(key,response){
  const operation=runtimeWrite.then(async()=>{
    const cache=await caches.open(RUNTIME_CACHE);
    await cache.put(key,response);
    const keys=await cache.keys();
    await Promise.all(keys.slice(0,Math.max(0,keys.length-RUNTIME_LIMIT)).map(k=>cache.delete(k)));
  });
  runtimeWrite=operation.catch(()=>{});
  return runtimeWrite;
}
