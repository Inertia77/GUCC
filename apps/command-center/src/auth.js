import { CONFIG } from './config.js';
import { assertConfigured } from './config-state.js';

const STORAGE_KEY = 'gameup_session_v5';
const REFRESH_MARGIN_SECONDS = 60;
const BLOCKED_PUBLIC_AUTH_PATHS = new Set(['signup']);
let refreshPromise = null;

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setSession(session) {
  const normalized = {
    ...session,
    expires_at: session?.expires_at
      ?? (session?.expires_in ? Math.floor(Date.now() / 1000) + Number(session.expires_in) : null)
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function clearSession() {
  localStorage.removeItem(STORAGE_KEY);
}

export function isLoggedIn() {
  const session = getSession();
  return Boolean(session?.access_token || session?.refresh_token);
}

async function authFetch(path, body) {
  const authPath = String(path || '').split('?')[0].replace(/^\/+/, '');
  if (BLOCKED_PUBLIC_AUTH_PATHS.has(authPath)) {
    throw new Error('GUCC 是个人系统，生产环境禁止创建新的 Auth 用户。');
  }

  assertConfigured();
  const baseUrl = CONFIG.SUPABASE_URL.replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/auth/v1/${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'apikey': CONFIG.SUPABASE_ANON_KEY
    },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(json.error_description || json.msg || json.message || `Auth failed: ${res.status}`);
    error.status = res.status;
    error.code = json.error_code || json.code;
    throw error;
  }
  return json;
}

export async function signIn(email, password) {
  if (!email || !password) throw new Error('请输入邮箱和密码。');
  const json = await authFetch('token?grant_type=password', { email, password });
  setSession({...json, loginId: crypto.randomUUID()});
  return json;
}

export async function getAccessToken() {
  const session = getSession();
  if (!session) throw new Error('请先登录。');

  const now = Math.floor(Date.now() / 1000);
  const expiresAt = Number(session.expires_at || 0);
  if (session.access_token && (!expiresAt || expiresAt > now + REFRESH_MARGIN_SECONDS)) {
    return session.access_token;
  }
  if (!session.refresh_token) {
    clearSession();
    throw new Error('登录已过期，请重新登录。');
  }

  if (!refreshPromise) {
    const refresh = async () => {
      const current = getSession();
      if (!current || current.user?.id !== session.user?.id) throw new Error('账号发生变化，请重试。');
      if (current.access_token && Number(current.expires_at) > Math.floor(Date.now()/1000) + REFRESH_MARGIN_SECONDS) return current;
      try {
        const updated = await authFetch('token?grant_type=refresh_token', { refresh_token: current.refresh_token });
        if (!updated?.access_token || (updated.user && updated.user.id !== current.user?.id) ||
            !(Number(updated.expires_at) > Date.now()/1000 || (updated.expires_at == null && Number(updated.expires_in)>0))) {
          throw new Error('会话响应无效，请重试。');
        }
        if (getSession()?.refresh_token !== current.refresh_token) throw new Error('会话发生变化，请重试。');
        return setSession({...current, ...updated, expires_at: updated.expires_at ?? (Math.floor(Date.now()/1000)+Number(updated.expires_in)), refresh_token: updated.refresh_token || current.refresh_token});
      } catch (error) {
        if (getSession()?.refresh_token === current.refresh_token && ['session_expired','user_banned','refresh_token_not_found','session_not_found','refresh_token_already_used'].includes(error.code)) clearSession();
        throw error;
      }
    };
    refreshPromise = (navigator.locks?.request ? navigator.locks.request(STORAGE_KEY, refresh) : refresh()).finally(() => { refreshPromise = null; });
  }

  const refreshed = await refreshPromise;
  return refreshed.access_token;
}

export async function signOut() {
  const original = getSession();
  if (!original) return;
  const logout = async () => {
    const current = getSession();
    const sameLogin = current && current.loginId === original.loginId &&
      current.user?.id === original.user?.id;
    const session = sameLogin ? current : original;
    if (sameLogin) clearSession();
    if (session?.access_token) {
      const baseUrl = CONFIG.SUPABASE_URL.replace(/\/+$/, '');
      await fetch(`${baseUrl}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: {
          'apikey': CONFIG.SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${session.access_token}`
        }
      }).catch(() => null);
    }
  };
  return navigator.locks?.request ? navigator.locks.request(STORAGE_KEY, logout) : logout();
}
