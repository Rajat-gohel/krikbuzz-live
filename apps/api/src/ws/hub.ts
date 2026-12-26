import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import Redis from "ioredis";
import { pool } from "../db/pool";

interface ClientMeta {
  ws: WebSocket;
  matchId: string;
  state: "replaying" | "live";
  buffer: any[];
  lastSentSeq: number;
}

export class MatchWsHub {
  private wss: WebSocketServer;
  private pub: Redis;
  private sub: Redis;
  private clientsByMatch = new Map<string, Set<ClientMeta>>();

  constructor(server: http.Server, redisUrl: string) {
    this.wss = new WebSocketServer({ server, path: "/ws" });
    this.pub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
    this.sub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });

    this.pub.on("error", () => {});
    this.sub.on("error", () => {});
    this.pub.connect().catch(() => {});
    this.sub.connect().catch(() => {});

    this.sub.on("message", (_channel, raw) => {
      try {
        const msg = JSON.parse(raw);
        this.deliverLocal(msg.matchId, msg.payload);
      } catch {}
    });

    this.wss.on("connection", (ws, req) => this.handleConnection(ws, req));
  }

  private async handleConnection(ws: WebSocket, req: http.IncomingMessage) {
    const url = new URL(req.url || "/ws", "http://localhost");
    const matchId = url.searchParams.get("matchId") || "demo";
    const since = Number(url.searchParams.get("since") || "0");

    const meta: ClientMeta = {
      ws,
      matchId,
      state: "replaying",
      buffer: [],
      lastSentSeq: since,
    };

    if (!this.clientsByMatch.has(matchId)) {
      this.clientsByMatch.set(matchId, new Set());
      this.sub.subscribe(`match:${matchId}`).catch(() => {});
    }
    this.clientsByMatch.get(matchId)!.add(meta);

    ws.on("close", () => {
      this.clientsByMatch.get(matchId)?.delete(meta);
    });

    try {
      const res = await pool.query(
        "SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC",
        [matchId, since]
      );
      for (const row of res.rows) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ball", ...row }));
          meta.lastSentSeq = Math.max(meta.lastSentSeq, Number(row.seq));
        }
      }
      for (const buffered of meta.buffer) {
        if (buffered.type === "ball") {
          if (Number(buffered.seq) > meta.lastSentSeq && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(buffered));
            meta.lastSentSeq = Math.max(meta.lastSentSeq, Number(buffered.seq));
          }
        } else if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(buffered));
        }
      }
      meta.buffer = [];
      meta.state = "live";
    } catch {
      meta.state = "live";
    }
  }

  private deliverLocal(matchId: string, payload: any) {
    const set = this.clientsByMatch.get(matchId);
    if (!set) return;
    const serialized = JSON.stringify(payload);
    for (const meta of set) {
      if (meta.ws.readyState !== WebSocket.OPEN) continue;
      if (meta.state === "replaying") {
        meta.buffer.push(payload);
      } else {
        meta.ws.send(serialized);
        if (payload.type === "ball" && typeof payload.seq === "number") {
          meta.lastSentSeq = Math.max(meta.lastSentSeq, payload.seq);
        }
      }
    }
  }

  public async broadcast(matchId: string, payload: any) {
    // Publish through Redis for multi-instance fan-out (G1).
    // If Redis is unavailable, fall back to local delivery.
    if (this.pub.status === "ready") {
      await this.pub.publish(`match:${matchId}`, JSON.stringify({ matchId, payload })).catch(() => {
        this.deliverLocal(matchId, payload);
      });
    } else {
      this.deliverLocal(matchId, payload);
    }
  }
}
