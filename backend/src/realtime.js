import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { prisma } from './db.js';

const MAX_BUFFER_PER_MATCH = 250;
const clientsByMatch = new Map();
const clientsByUser = new Map();
const queues = new Map();

function send(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    try { ws.send(JSON.stringify(payload)); } catch { /* ignore broken socket */ }
  }
}

export function publishEvent(matchId, payload) {
  for (const ws of clientsByMatch.get(matchId) || []) {
    send(ws, payload);
  }
}

export function publishBall(matchId, ball) {
  const queue = queues.get(matchId) || [];
  queue.push(ball);
  if (queue.length > MAX_BUFFER_PER_MATCH) {
    queue.splice(0, queue.length - MAX_BUFFER_PER_MATCH);
  }
  queues.set(matchId, queue);

  for (const ws of clientsByMatch.get(matchId) || []) {
    if (ws._replayPending) ws._replayPending.push(ball);
    else send(ws, { type: 'ball', ...ball });
  }
}

export function publishBallUpdate(matchId, ball) {
  publishEvent(matchId, { type: 'ball_update', ...ball });
}

export function publishMatchStatus(matchId, statusPayload) {
  publishEvent(matchId, { type: 'match_status', matchId, ...statusPayload });
}

export function publishChat(matchId, message) {
  publishEvent(matchId, { type: 'chat', message });
}

export function publishChatReaction(matchId, messageId, reactions) {
  publishEvent(matchId, { type: 'chat_reaction', messageId, reactions });
}

export function publishNotification(userId, notification) {
  for (const ws of clientsByUser.get(userId) || []) {
    send(ws, { type: 'notification', notification });
  }
}

export function broadcastNotification(notification) {
  for (const set of clientsByUser.values()) {
    for (const ws of set) send(ws, { type: 'notification', notification });
  }
}

function registerUserSocket(ws, userId) {
  if (ws._userId && ws._userId !== userId) {
    const prev = clientsByUser.get(ws._userId);
    if (prev) {
      prev.delete(ws);
      if (prev.size === 0) clientsByUser.delete(ws._userId);
    }
  }
  ws._userId = userId;
  const set = clientsByUser.get(userId) || new Set();
  set.add(ws);
  clientsByUser.set(userId, set);
}

export function getActiveConnectionCount() {
  let count = 0;
  for (const set of clientsByMatch.values()) count += set.size;
  return count;
}

export function attachWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', async (request, socket, head) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname !== '/ws') return;
    const matchId = url.searchParams.get('matchId') || 'demo';
    const since = Math.max(0, Number.parseInt(url.searchParams.get('since') || '0', 10) || 0);
    wss.handleUpgrade(request, socket, head, async ws => {
      try {
        const pending = [];
        ws._replayPending = pending;
        ws._matchId = matchId;
        const set = clientsByMatch.get(matchId) || new Set();
        set.add(ws);
        clientsByMatch.set(matchId, set);

        const history = await prisma.ball.findMany({
          where: { matchId, seq: { gt: since } },
          orderBy: { seq: 'asc' },
          take: 500
        });
        for (const ball of history) send(ws, { type: 'ball', ...ball });

        pending.sort((a, b) => a.seq - b.seq);
        const seen = new Set(history.map(b => b.seq));
        for (const ball of pending) {
          if (!seen.has(ball.seq) && ball.seq > since) {
            seen.add(ball.seq);
            send(ws, { type: 'ball', ...ball });
          }
        }
        ws._replayPending = null;
        send(ws, { type: 'connected', matchId, replayed: history.length, latestSeq: history.at(-1)?.seq || since });
      } catch {
        send(ws, { type: 'error', message: 'Unable to replay match history' });
        ws.close();
      }
      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw));
          if (msg?.type === 'ping') send(ws, { type: 'pong', ts: Date.now() });
          if (msg?.type === 'auth' && typeof msg.token === 'string' && process.env.JWT_SECRET) {
            try {
              const payload = jwt.verify(msg.token, process.env.JWT_SECRET);
              if (payload?.sub) {
                registerUserSocket(ws, payload.sub);
                send(ws, { type: 'auth_ok', userId: payload.sub });
              }
            } catch {
              send(ws, { type: 'auth_error', message: 'Invalid token' });
            }
          }
        } catch { /* Read-only live stream; mutations use authenticated REST APIs. */ }
      });
      ws.on('close', () => {
        const set = clientsByMatch.get(matchId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) clientsByMatch.delete(matchId);
        }
        if (ws._userId) {
          const uSet = clientsByUser.get(ws._userId);
          if (uSet) {
            uSet.delete(ws);
            if (uSet.size === 0) clientsByUser.delete(ws._userId);
          }
        }
      });
    });
  });

  // Periodic keep-alive ping to drop dead sockets cleanly.
  const interval = setInterval(() => {
    for (const set of clientsByMatch.values()) {
      for (const ws of set) {
        if (ws.readyState === ws.OPEN) ws.ping();
      }
    }
  }, 30000);
  wss.on('close', () => clearInterval(interval));

  return wss;
}
