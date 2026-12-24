import { useAuthStore } from '../store/auth.js';
import { serverNow } from './clock.js';
import { relay, say } from './i18n.js';

const BASE = '/api/v1';
const TIMEOUT_MS = 15_000;
const RENEW_BEFORE_MS = 60_000;

class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.status = status; // 0: the request never got an answer
    this.data = data;
  }
}

async function send(method, url, body, token) {
  let res;
  try {
    res = await fetch(BASE + url, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout?.(TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(say('No connection to the server. Check your internet and try again'));
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(relay(data?.error || 'Something went wrong. Please try again'), res.status, data);
  return data;
}

/**
 * Trades the refresh token for new ones. Tabs share one login, and a refresh token works only
 * once, so they take turns and first check whether another tab has already done it.
 */
async function renewTokens() {
  const renew = async () => {
    const before = useAuthStore.getState().refreshToken;
    await useAuthStore.persist?.rehydrate(); // missing where the browser refuses storage
    const { refreshToken, accessToken } = useAuthStore.getState();
    if (!refreshToken) throw new ApiError(say('Please log in again'), 401);
    if (refreshToken !== before) return accessToken;
    try {
      const data = await send('POST', '/auth/refresh', { refreshToken });
      useAuthStore.getState().setTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch (err) {
      // Only a clear "no" ends the session. A dropped connection or a busy server does not.
      if (err.status === 401 || err.status === 400) useAuthStore.getState().clear();
      throw err;
    }
  };
  return navigator.locks ? navigator.locks.request('arena-renew-tokens', renew) : renew();
}

let renewing = null;
const renewOnce = () => {
  renewing ||= renewTokens().finally(() => { renewing = null; });
  return renewing;
};

function expiresAt(token) {
  try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; } catch { return 0; }
}

/** A token that is good for at least another minute, or null for a guest. `renew`: the server did not take the one we have. */
export async function freshAccessToken({ renew = false } = {}) {
  const { accessToken, refreshToken } = useAuthStore.getState();
  if (!accessToken || !refreshToken) return null;
  return !renew && expiresAt(accessToken) - serverNow() > RENEW_BEFORE_MS ? accessToken : renewOnce();
}

async function request(method, url, body) {
  const token = useAuthStore.getState().accessToken;
  try {
    return await send(method, url, body, token);
  } catch (err) {
    // The password form answers 401 as well, but nobody is signed in then.
    if (err.status !== 401 || !token) throw err;
    return send(method, url, body, await renewOnce());
  }
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body = {}) => request('POST', url, body),
  put: (url, body) => request('PUT', url, body),
  delete: (url) => request('DELETE', url),
};

/** Picks up the XP, the level and the numbers earned since. A failure changes nothing. */
export const refreshUser = () => api.get('/auth/me').then(({ user }) => {
  const now = useAuthStore.getState();
  if (now.accessToken && now.user?.id === user.id) now.setUser(user); // unless they have logged out meanwhile
}).catch(() => {});

/** The first field error of a rejected form, or the general message. */
export function errorText(err) {
  const details = err?.data?.details;
  const first = details && Object.values(details).flat()[0];
  return relay(first?.message || first) || err?.message || say('Something went wrong. Please try again');
}
