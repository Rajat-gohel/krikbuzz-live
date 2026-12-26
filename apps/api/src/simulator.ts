import { pool } from "./db/pool";
import { MatchWsHub } from "./ws/hub";
import { generateBallCommentary, generateInningsSummary } from "./services/ai";
import { bucketForRuns, computeScorecard, scoreBucketPrediction } from "./services/scorecard";

const BATTERS = ["Virat Kohli", "Rohit Sharma", "Suryakumar Yadav", "Hardik Pandya"];
const BOWLERS = ["Pat Cummins", "Mitchell Starc", "Josh Hazlewood", "Adam Zampa"];

export async function ingestDelivery(
  hub: MatchWsHub,
  matchId: string,
  input?: Partial<{
    runs: number;
    extras: number;
    is_legal: boolean;
    is_wicket: boolean;
    wicket_type: string | null;
    batter: string;
    bowler: string;
  }>
) {
  const client = await pool.connect();
  let ballRow: any;
  let completedOver: { innings: number; overNum: number; totalRuns: number } | null = null;
  let inningsEnded = false;
  let endedBalls: any[] = [];

  try {
    await client.query("BEGIN");
    const mRes = await client.query("SELECT * FROM matches WHERE id = $1 FOR UPDATE", [matchId]);
    if (mRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    const match = mRes.rows[0];
    const nextSeq = Number(match.last_seq) + 1;

    const prevBallsRes = await client.query(
      "SELECT * FROM balls WHERE match_id = $1 AND innings = $2 ORDER BY seq ASC",
      [matchId, match.current_innings]
    );
    const legalSoFar = prevBallsRes.rows.filter((b) => b.is_legal).length;
    const wicketsSoFar = prevBallsRes.rows.filter((b) => b.is_wicket).length;
    const overNum = Math.floor(legalSoFar / 6);
    const ballInOver = (legalSoFar % 6) + 1;

    const roll = Math.random();
    const isWicket = input?.is_wicket ?? roll < 0.08;
    const isLegal = input?.is_legal ?? (!isWicket && roll > 0.92 ? false : true);
    const extras = input?.extras ?? (!isLegal ? 1 : 0);
    const runs =
      input?.runs ??
      (isWicket
        ? 0
        : !isLegal
        ? 0
        : [0, 1, 1, 2, 4, 6][Math.floor(Math.random() * 6)]);
    const batter = input?.batter ?? BATTERS[overNum % BATTERS.length];
    const bowler = input?.bowler ?? BOWLERS[overNum % BOWLERS.length];
    const wicketType = isWicket ? input?.wicket_type || "caught" : null;

    const ins = await client.query(
      `INSERT INTO balls
       (match_id, seq, innings, over_num, ball_in_over, batter, bowler, runs, extras, is_legal, is_wicket, wicket_type)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [matchId, nextSeq, match.current_innings, overNum, ballInOver, batter, bowler, runs, extras, isLegal, isWicket, wicketType]
    );
    ballRow = ins.rows[0];

    const newLegal = legalSoFar + (isLegal ? 1 : 0);
    const newWickets = wicketsSoFar + (isWicket ? 1 : 0);
    const nextOver = Math.floor(newLegal / 6);

    if (newLegal >= 120 || newWickets >= 10) {
      inningsEnded = true;
      endedBalls = [...prevBallsRes.rows, ballRow];
    }

    await client.query(
      "UPDATE matches SET last_seq = $1, current_over = $2, updated_at = NOW() WHERE id = $3",
      [nextSeq, nextOver, matchId]
    );

    if (isLegal && newLegal % 6 === 0) {
      const overBalls = [...prevBallsRes.rows, ballRow].filter((b) => b.over_num === overNum);
      const totalRuns = overBalls.reduce((s, b) => s + Number(b.runs) + Number(b.extras), 0);
      completedOver = { innings: match.current_innings, overNum, totalRuns };
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  // Fast path: broadcast ball immediately (<1s)
  await hub.broadcast(matchId, { type: "ball", ...ballRow });

  // Score predictions if over completed
  if (completedOver) {
    const actualBucket = bucketForRuns(completedOver.totalRuns);
    const preds = await pool.query(
      "SELECT id, bucket FROM predictions WHERE match_id = $1 AND innings = $2 AND over_num = $3",
      [matchId, completedOver.innings, completedOver.overNum]
    );
    for (const p of preds.rows) {
      const pts = scoreBucketPrediction(p.bucket, actualBucket);
      await pool.query("UPDATE predictions SET points_awarded = $1 WHERE id = $2", [pts, p.id]);
    }
    await hub.broadcast(matchId, {
      type: "leaderboard_update",
      over: completedOver.overNum + 1,
      actualBucket,
    });
  }

  // G2: AI Innings Summary (3 highlights) when innings ends
  if (inningsEnded) {
    const scorecard = computeScorecard(endedBalls, ballRow.innings);
    const batterMap = new Map<string, number>();
    const bowlerMap = new Map<string, number>();
    for (const b of endedBalls) {
      batterMap.set(b.batter, (batterMap.get(b.batter) || 0) + Number(b.runs || 0));
      if (b.is_wicket) bowlerMap.set(b.bowler, (bowlerMap.get(b.bowler) || 0) + 1);
    }
    const facts = {
      scorecard,
      batters: [...batterMap.entries()].map(([batter, runs]) => ({ batter, runs })).sort((a, b) => b.runs - a.runs),
      bowlers: [...bowlerMap.entries()].map(([bowler, wickets]) => ({ bowler, wickets })).sort((a, b) => b.wickets - a.wickets),
    };
    generateInningsSummary(facts)
      .then(async (highlights) => {
        await pool.query("UPDATE matches SET innings_summary = $1 WHERE id = $2", [
          JSON.stringify(highlights),
          matchId,
        ]);
        await hub.broadcast(matchId, { type: "innings_summary", highlights });
      })
      .catch(() => {});
  }

  // Async AI commentary (never blocks live feed)
  generateBallCommentary(ballRow)
    .then(async (commentary) => {
      await pool.query("UPDATE balls SET commentary = $1 WHERE id = $2", [commentary, ballRow.id]);
      await hub.broadcast(matchId, {
        type: "commentary",
        seq: ballRow.seq,
        commentary,
      });
    })
    .catch(() => {});

  return ballRow;
}

export function startDemoSimulator(hub: MatchWsHub) {
  if (process.env.ENABLE_SIMULATOR === "false") return;
  setInterval(async () => {
    try {
      const res = await pool.query("SELECT simulation_enabled FROM matches WHERE id = 'demo'");
      if (res.rowCount && res.rows[0].simulation_enabled) {
        await ingestDelivery(hub, "demo");
      }
    } catch {}
  }, 3000);
}
