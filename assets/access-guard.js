(() => {
  const LOCAL_LOCK_KEY = 'gucc_local_lock_verifier_v1';
  const STORAGE_KEY = 'gucc_local_unlock_v1';
  const LEGACY_KEYS = ['gucc_portal_access_v1','gucc_access_hash_v2'];
  const script = document.currentScript;
  const rootHref = new URL(script?.dataset.root || './', window.location.href).href;

  function storageGet(storage, key) { try { return storage.getItem(key); } catch { return null; } }
  function storageSet(storage, key, value) { try { storage.setItem(key, value); return true; } catch { return false; } }
  function storageRemove(storage, key) { try { storage.removeItem(key); } catch {} }
  // Convenience lock for this browser only. Static content is public;
  // Supabase Auth and server-side authorization enforce access to private data.
  function verifier() {
    try {
      const record=JSON.parse(storageGet(localStorage,LOCAL_LOCK_KEY)||'null');
      if(record && /^[a-f0-9]{32}$/.test(record.salt) && /^[a-f0-9]{64}$/.test(record.digest))return record;
    } catch {}
    return null;
  }
  function hasLocalLock(){return Boolean(verifier());}
  function hasAccess(){
    const record=verifier();
    return Boolean(record && storageGet(sessionStorage,STORAGE_KEY)===record.salt);
  }
  function clearAccess(){
    for(const storage of [localStorage,sessionStorage]){
      storageRemove(storage,STORAGE_KEY);
      LEGACY_KEYS.forEach(key=>storageRemove(storage,key));
    }
  }
  async function digestPasscode(value,salt){
    const enc=new TextEncoder();
    const material=await crypto.subtle.importKey('raw',enc.encode(value),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:210000,salt:enc.encode(salt)},material,256);
    return [...new Uint8Array(bits)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  async function verifyAndStore(passcode){
    const value=String(passcode||'').trim();
    if(!value)return false;
    let record=verifier();
    if(!record){
      if(value.length<8||value.length>128)return false;
      const salt=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');
      record={salt,digest:await digestPasscode(value,salt)};
      if(!storageSet(localStorage,LOCAL_LOCK_KEY,JSON.stringify(record)))throw Error('Local lock storage unavailable');
    }else if(await digestPasscode(value,record.salt)!==record.digest)return false;
    clearAccess();
    if(!storageSet(sessionStorage,STORAGE_KEY,record.salt))throw Error('Session storage unavailable');
    return true;
  }
  function currentRedirectValue() {
    const root = new URL(rootHref); const current = new URL(window.location.href);
    if (current.origin === root.origin && current.pathname.startsWith(root.pathname)) return current.href.slice(root.href.length) || './';
    return `${current.pathname}${current.search}${current.hash}`;
  }
  function portalUrlWithRedirect() { const url = new URL(rootHref); const redirect = currentRedirectValue(); if (redirect && redirect !== './') url.searchParams.set('redirect', redirect); return url.href; }
  function redirectTarget() {
    const raw = new URLSearchParams(window.location.search).get('redirect'); if (!raw) return '';
    const root = new URL(rootHref); const target = new URL(raw, root);
    if (target.origin !== root.origin || !target.pathname.startsWith(root.pathname)) return '';
    return target.href;
  }
  function guardPage() { if (hasAccess()) return true; window.location.replace(portalUrlWithRedirect()); return false; }
  function bootstrapGlobalShell() {
    if (document.querySelector('script[data-gucc-shell-bootstrap]')) return;
    const shell = document.createElement('script'); shell.src = new URL('assets/gucc-shell.js?v=19', rootHref).href; shell.dataset.root = rootHref; shell.dataset.guccShellBootstrap = 'true'; document.head.appendChild(shell);
  }
  function bootstrapCreatorPipeline() {
    // The v6 prompt catalog has its own local draft model. Legacy Studio bridge
    // controls collect v5 fields and must not create phantom project handoffs here.
    if (script?.dataset.creatorPrompts === 'true') return;
    const pathname = window.location.pathname;
    const eligible = pathname.includes('/apps/video-workspace/') || pathname.includes('/apps/publishing-console/');
    if (!eligible) return;
    if (!document.querySelector('script[data-gucc-creator-pipeline]')) {
      const bridge = document.createElement('script'); bridge.type = 'module'; bridge.src = new URL('assets/creator-pipeline-bridge.mjs?v=9', rootHref).href; bridge.dataset.guccCreatorPipeline = 'true'; document.head.appendChild(bridge);
    }
    if (!document.querySelector('script[data-gucc-creator-pipeline-ux]')) {
      const ux = document.createElement('script'); ux.type = 'module'; ux.src = new URL('assets/creator-pipeline-ux.mjs?v=2', rootHref).href; ux.dataset.guccCreatorPipelineUx = 'true'; document.head.appendChild(ux);
    }
    if (pathname.includes('/apps/video-workspace/production-system/') && !document.querySelector('script[data-gucc-creator-archive-ui]')) {
      const archive = document.createElement('script'); archive.type = 'module'; archive.src = new URL('assets/creator-archive-ui.mjs?v=1', rootHref).href; archive.dataset.guccCreatorArchiveUi = 'true'; document.head.appendChild(archive);
    }
    const isStudio = pathname.includes('/apps/video-workspace/') && !pathname.includes('/production-system/');
    if (isStudio && !document.querySelector('script[data-gucc-studio-workspace-identity]')) {
      const identity = document.createElement('script'); identity.type = 'module'; identity.src = new URL('assets/studio-workspace-identity.mjs?v=1', rootHref).href; identity.dataset.guccStudioWorkspaceIdentity = 'true'; document.head.appendChild(identity);
    }
  }
  window.GuccAccess = { hasLocalLock, hasAccess, verifyAndStore, clearAccess, redirectTarget, guardPage };
  const guardEnabled = script?.dataset.guard === 'true';
  const mayRender = guardEnabled ? guardPage() : true;
  if (mayRender) { bootstrapGlobalShell(); bootstrapCreatorPipeline(); }
})();
