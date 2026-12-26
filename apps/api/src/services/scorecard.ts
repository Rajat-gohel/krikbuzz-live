export interface BallRow {
  id?: number;
  match_id: string;
  seq: number;
  innings: number;
  over_num: number;
  ball_in_over: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type?: string | null;
  commentary?: string | null;
  created_at?: string;
}

export function computeScorecard(balls: BallRow[], innings = 1) {
  const innBalls = balls.filter((b) => b.innings === innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const b of innBalls) {
    runs += Number(b.runs || 0) + Number(b.extras || 0);
    if (b.is_wicket) wickets += 1;
    if (b.is_legal) legalBalls += 1;
  }

  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  const oversStr = `${completedOvers}.${ballsInCurrentOver}`;
  const runRate = legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0;

  return {
    innings,
    runs,
    wickets,
    legalBalls,
    overs: oversStr,
    runRate,
    lastSeq: balls.length ? balls[balls.length - 1].seq : 0,
  };
}

export function bucketForRuns(totalRuns: number): "0-5" | "6-10" | "11+" {
  if (totalRuns <= 5) return "0-5";
  if (totalRuns <= 10) return "6-10";
  return "11+";
}

export function scoreBucketPrediction(predicted: string, actual: string): number {
  if (predicted === actual) return 10;
  const order = ["0-5", "6-10", "11+"];
  const i = order.indexOf(predicted);
  const j = order.indexOf(actual);
  if (i !== -1 && j !== -1 && Math.abs(i - j) === 1) return 3;
  return 0;
}
