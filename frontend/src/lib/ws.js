import { WS_BASE } from './api.js';

// Auto-reconnecting WebSocket client with exponential backoff, seq tracking & JWT user channel auth.
export function createMatchSocket({ matchId, getSinceSeq, getToken, onMessage, onStatus }) {
  let ws = null;
  let closedByUser = false;
  let attempt = 0;
  let reconnectTimer = null;
  let pingTimer = null;

  const connect = () => {
    if (closedByUser || !matchId) return;
    const since = Math.max(0, getSinceSeq?.() || 0);
    onStatus?.(attempt > 0 ? 'reconnecting' : 'connecting');

    try {
      ws = new WebSocket(`${WS_BASE}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      attempt = 0;
      onStatus?.('online');
      const token = getToken?.();
      if (token) {
        ws.send(JSON.stringify({ type: 'auth', token }));
      }
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        onMessage?.(data);
      } catch { /* ignore malformed frame */ }
    };

    ws.onerror = () => {
      onStatus?.('reconnecting');
    };

    ws.onclose = () => {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      if (!closedByUser) {
        onStatus?.('reconnecting');
        scheduleReconnect();
      } else {
        onStatus?.('offline');
      }
    };
  };

  const scheduleReconnect = () => {
    if (closedByUser) return;
    attempt += 1;
    const delay = Math.min(15000, 1000 * Math.pow(1.6, attempt));
    reconnectTimer = setTimeout(connect, delay);
  };

  connect();

  return {
    authenticate(token) {
      if (ws && ws.readyState === WebSocket.OPEN && token) {
        ws.send(JSON.stringify({ type: 'auth', token }));
      }
    },
    close() {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (ws) ws.close();
    }
  };
}
