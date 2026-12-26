import assert from "node:assert/strict";
import { computeScorecard, bucketForRuns, scoreBucketPrediction } from "../services/scorecard";

const sampleBalls: any[] = [
  { match_id: "demo", seq: 1, innings: 1, over_num: 0, ball_in_over: 1, batter: "A", bowler: "B", runs: 4, extras: 0, is_legal: true, is_wicket: false },
  { match_id: "demo", seq: 2, innings: 1, over_num: 0, ball_in_over: 2, batter: "A", bowler: "B", runs: 0, extras: 1, is_legal: false, is_wicket: false },
  { match_id: "demo", seq: 3, innings: 1, over_num: 0, ball_in_over: 2, batter: "A", bowler: "B", runs: 0, extras: 0, is_legal: true, is_wicket: true },
];

const sc = computeScorecard(sampleBalls, 1);
assert.equal(sc.runs, 5);
assert.equal(sc.wickets, 1);
assert.equal(sc.overs, "0.2");
assert.equal(bucketForRuns(5), "0-5");
assert.equal(bucketForRuns(8), "6-10");
assert.equal(bucketForRuns(12), "11+");
assert.equal(scoreBucketPrediction("6-10", "6-10"), 10);
assert.equal(scoreBucketPrediction("0-5", "6-10"), 3);
assert.equal(scoreBucketPrediction("0-5", "11+"), 0);
console.log("Contract unit tests passed.");
