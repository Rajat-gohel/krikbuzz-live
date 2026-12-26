import "dotenv/config";
import http from "http";
import express from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import Redis from "ioredis";
import { pool, initDb } from "./db/pool";
import { signToken, requireAuth, requireAdmin } from "./middleware/auth";
import { MatchWsHub } from "./ws/hub";
import { ingestDelivery, startDemoSimulator } from "./simulator";
import { computeScorecard } from "./services/scorecard";
import { answerMatchQuestion, moderateChatMessage } from "./services/ai";

const app = express();
app.use(cors());
app.use(express.json());

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
redis.on("error", () => {});
redis.connect().catch(() => {});

const localRateMap = new Map<string, number[]>();
async function checkChatRateLimit(userId: number): Promise<boolean> {
  const key = `ratelimit:chat:${userId}`;
  try {
    if (redis.status === "ready") {
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, 10);
      return count <= 5;
    }
  } catch {}
  const now = Date.now();
  const list = (localRateMap.get(key) || []).filter((t) => now - t < 10000);
  if (list.length >= 5) return false;
  list.push(now);
  localRateMap.set(key, list);
  return true;
}

const server = http.createServer(app);
const hub = new MatchWsHub(server, redisUrl);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", instance: process.env.INSTANCE_ID || "local" });
});

app.post("/api/auth/signup", async (req, res) => {
  const { email, password, name } = req.body || {};
  if (!email || !password || !name) {
    return res.status(400).json({ error: "email, password, and name are required" });
  }
  const normEmail = String(email).toLowerCase().trim();
  const hash = await bcrypt.hash(String(password), 10);
  try {
    const ins = await pool.query(
      "INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'fan') RETURNING id, email, name, role",
      [normEmail, hash, String(name).trim()]
    );
    const user = ins.rows[0];
    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err: any) {
    if (err?.code === "23505") return res.status(409).json({ error: "Email already registered" });
    return res.status(500).json({ error: "Signup failed" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "email and password are required" });
  const q = await pool.query("SELECT * FROM users WHERE email = $1", [String(email).toLowerCase().trim()]);
  if (q.rowCount === 0) return res.status(401).json({ error: "Invalid credentials" });
  const row = q.rows[0];
  const ok = await bcrypt.compare(String(password), row.password_hash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });
  const user = { id: row.id, email: row.email, name: row.name, role: row.role };
  const token = signToken(user);
  return res.json({ token, user });
});

app.get("/api/matches", async (_req, res) => {
  const mRes = await pool.query("SELECT * FROM matches ORDER BY id ASC");
  const matches = [];
  for (const m of mRes.rows) {
    const bRes = await pool.query("SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC", [m.id]);
    matches.push({ ...m, scorecard: computeScorecard(bRes.rows, m.current_innings) });
  }
  res.json({ matches });
});

app.get("/api/matches/:id/balls", async (req, res) => {
  const since = Number(req.query.since || "0");
  const bRes = await pool.query(
    "SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC",
    [req.params.id, since]
  );
  res.json({ balls: bRes.rows });
});

app.post("/api/matches/:id/predictions", requireAuth, async (req, res) => {
  const { innings, over, bucket } = req.body || {};
  if (!["0-5", "6-10", "11+"].includes(bucket)) {
    return res.status(400).json({ error: "bucket must be 0-5, 6-10, or 11+" });
  }
  const inn = Number(innings ?? 1);
  const ov = Number(over ?? 0);

  const started = await pool.query(
    "SELECT 1 FROM balls WHERE match_id = $1 AND innings = $2 AND over_num = $3 LIMIT 1",
    [req.params.id, inn, ov]
  );
  if ((started.rowCount ?? 0) > 0) {
    return res.status(409).json({ error: "Over already started; predictions are locked" });
  }

  try {
    const ins = await pool.query(
      `INSERT INTO predictions (user_id, match_id, innings, over_num, bucket)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user!.id, req.params.id, inn, ov, bucket]
    );
    return res.status(201).json({ prediction: ins.rows[0] });
  } catch (err: any) {
    if (err?.code === "23505") {
      return res.status(409).json({ error: "Prediction already submitted for this over" });
    }
    return res.status(500).json({ error: "Failed to save prediction" });
  }
});

app.get("/api/matches/:id/leaderboard", async (req, res) => {
  const q = await pool.query(
    `SELECT u.id as user_id, u.name, COALESCE(SUM(p.points_awarded), 0)::int as points
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1
     GROUP BY u.id, u.name
     ORDER BY points DESC, u.name ASC
     LIMIT 50`,
    [req.params.id]
  );
  res.json({ leaderboard: q.rows });
});

app.get("/api/matches/:id/chat", async (req, res) => {
  const q = await pool.query(
    "SELECT id, match_id, user_id, user_name, text, created_at FROM chat_messages WHERE match_id = $1 ORDER BY id DESC LIMIT 50",
    [req.params.id]
  );
  res.json({ messages: q.rows.reverse() });
});

app.post("/api/matches/:id/chat", requireAuth, async (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "text is required" });

  const allowed = await checkChatRateLimit(req.user!.id);
  if (!allowed) {
    return res.status(429).json({ error: "Rate limit exceeded (max 5 messages per 10s)" });
  }

  const mod = await moderateChatMessage(text);
  if (mod.flagged) {
    return res.status(422).json({ error: "Message blocked by AI moderation", reason: mod.reason });
  }

  const ins = await pool.query(
    "INSERT INTO chat_messages (match_id, user_id, user_name, text) VALUES ($1, $2, $3, $4) RETURNING *",
    [req.params.id, req.user!.id, req.user!.name, text]
  );
  const message = ins.rows[0];
  await hub.broadcast(req.params.id, { type: "chat", message });
  return res.status(201).json({ message });
});

app.post("/api/matches/:id/ask", async (req, res) => {
  const question = String(req.body?.question || "").trim();
  if (!question) return res.status(400).json({ error: "question is required" });

  const mRes = await pool.query("SELECT * FROM matches WHERE id = $1", [req.params.id]);
  if (mRes.rowCount === 0) return res.status(404).json({ error: "Match not found" });
  const match = mRes.rows[0];

  const bRes = await pool.query("SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC", [req.params.id]);
  const balls = bRes.rows;
  const scorecard = computeScorecard(balls, match.current_innings);

  const batterMap = new Map<string, number>();
  const bowlerMap = new Map<string, number>();
  for (const b of balls) {
    batterMap.set(b.batter, (batterMap.get(b.batter) || 0) + Number(b.runs || 0));
    if (b.is_wicket) bowlerMap.set(b.bowler, (bowlerMap.get(b.bowler) || 0) + 1);
  }

  const facts = {
    matchTitle: match.title,
    scorecard,
    batters: [...batterMap.entries()]
      .map(([batter, runs]) => ({ batter, runs }))
      .sort((a, b) => b.runs - a.runs),
    bowlers: [...bowlerMap.entries()]
      .map(([bowler, wickets]) => ({ bowler, wickets }))
      .sort((a, b) => b.wickets - a.wickets),
  };

  const answer = await answerMatchQuestion(question, facts);
  return res.json({ answer });
});

app.post("/api/matches/:id/simulate", requireAuth, requireAdmin, async (req, res) => {
  const ball = await ingestDelivery(hub, req.params.id, req.body || {});
  if (!ball) return res.status(404).json({ error: "Match not found" });
  return res.status(201).json({ ball });
});

async function main() {
  await initDb();
  const port = Number(process.env.PORT || 4000);
  server.listen(port, () => {
    console.log(`Krikbuzz API [${process.env.INSTANCE_ID || "local"}] listening on http://localhost:${port}`);
  });
  startDemoSimulator(hub);
}

main().catch((err) => {
  console.error("Startup failed:", err);
  process.exit(1);
});
