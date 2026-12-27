const API = import.meta.env.VITE_API_URL || 'https://krikbuzz-live-1-e49g.onrender.com';
const WS = import.meta.env.VITE_WS_URL || 'wss://krikbuzz-live-1-e49g.onrender.com';

export const API_BASE = API;
export const WS_BASE = WS;

export async function apiFetch(path, options = {}, token = '') {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// Offline-friendly cache for last-viewed scores/matches
const CACHE_PREFIX = 'krikbuzz-cache:';

export function saveOfflineSnapshot(key, payload) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ payload, savedAt: Date.now() }));
  } catch { /* ignore storage quota */ }
}

export function loadOfflineSnapshot(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function initials(name = 'Team') {
  return String(name).trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase() || 'KB';
}

export function formatDateTime(iso) {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatRelativeTime(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}
