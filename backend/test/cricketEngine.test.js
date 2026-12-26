import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBallTotals,
  isLegalBall,
  formatOvers,
  computeRunRate,
  computeRequiredRunRate,
  shouldRotateStrike,
  computeInningsData,
  computeMatchSummary,
  computeFantasyPlayerPoints
} from '../src/cricketEngine.js';

test('wide adds 1 extra run and is NOT a legal ball', () => {
  const b = computeBallTotals({ extraType: 'wide', extras: 1, batRuns: 0 });
  assert.equal(b.runs, 1);
  assert.equal(b.batRuns, 0);
  assert.equal(b.extras, 1);
  assert.equal(isLegalBall(b), false);
});

test('no-ball adds 1 extra plus batRuns and is NOT a legal ball', () => {
  const b = computeBallTotals({ extraType: 'no-ball', batRuns: 4, extras: 1 });
  assert.equal(b.runs, 5);
  assert.equal(b.batRuns, 4);
  assert.equal(b.extras, 1);
  assert.equal(isLegalBall(b), false);
});

test('bye and leg-bye are legal balls with 0 batter runs', () => {
  const bye = computeBallTotals({ extraType: 'bye', extras: 2 });
  const lb = computeBallTotals({ extraType: 'leg-bye', extras: 1 });
  assert.equal(bye.runs, 2);
  assert.equal(bye.batRuns, 0);
  assert.equal(isLegalBall(bye), true);
  assert.equal(lb.runs, 1);
  assert.equal(lb.batRuns, 0);
  assert.equal(isLegalBall(lb), true);
});

test('overs formatting and run rate calculations', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(119), '19.5');
  assert.equal(computeRunRate(48, 24), 12);
  assert.equal(computeRequiredRunRate(185, 125, 36), 10);
});

test('strike rotation rules (odd, even, end-of-over)', () => {
  assert.equal(shouldRotateStrike({ batRuns: 1 }, 2), true);
  assert.equal(shouldRotateStrike({ batRuns: 2 }, 2), false);
  // Odd run on 6th legal ball keeps same striker for next over
  assert.equal(shouldRotateStrike({ batRuns: 1 }, 6), false);
  // Dot ball on 6th legal ball swaps strike for next over
  assert.equal(shouldRotateStrike({ batRuns: 0 }, 6), true);
  // Wide with 1 extra does NOT rotate strike mid-over
  assert.equal(shouldRotateStrike({ extraType: 'wide', extras: 1 }, 3), false);
});

test('complete innings scorecard: batting, bowling, extras, maiden, FOW, partnership', () => {
  const balls = [
    // Over 1 (maiden with wicket)
    { seq: 1, innings: 1, over: 0, ball: 1, runs: 0, batRuns: 0, extras: 0, strikerName: 'A', nonStrikerName: 'B', bowlerName: 'Z' },
    { seq: 2, innings: 1, over: 0, ball: 2, runs: 0, batRuns: 0, extras: 0, strikerName: 'A', nonStrikerName: 'B', bowlerName: 'Z' },
    { seq: 3, innings: 1, over: 0, ball: 3, runs: 0, batRuns: 0, extras: 0, strikerName: 'A', nonStrikerName: 'B', bowlerName: 'Z' },
    { seq: 4, innings: 1, over: 0, ball: 4, runs: 0, batRuns: 0, extras: 0, isWicket: true, wicketType: 'bowled', dismissedName: 'A', strikerName: 'A', nonStrikerName: 'B', bowlerName: 'Z' },
    { seq: 5, innings: 1, over: 0, ball: 5, runs: 0, batRuns: 0, extras: 0, strikerName: 'C', nonStrikerName: 'B', bowlerName: 'Z' },
    { seq: 6, innings: 1, over: 0, ball: 6, runs: 0, batRuns: 0, extras: 0, strikerName: 'C', nonStrikerName: 'B', bowlerName: 'Z' },
    // Over 2 (boundary, wide, leg-bye, six)
    { seq: 7, innings: 1, over: 1, ball: 1, runs: 4, batRuns: 4, extras: 0, strikerName: 'B', nonStrikerName: 'C', bowlerName: 'Y' },
    { seq: 8, innings: 1, over: 1, ball: 2, runs: 1, batRuns: 0, extras: 1, extraType: 'wide', strikerName: 'B', nonStrikerName: 'C', bowlerName: 'Y' },
    { seq: 9, innings: 1, over: 1, ball: 2, runs: 1, batRuns: 0, extras: 1, extraType: 'leg-bye', strikerName: 'B', nonStrikerName: 'C', bowlerName: 'Y' },
    { seq: 10, innings: 1, over: 1, ball: 3, runs: 6, batRuns: 6, extras: 0, strikerName: 'C', nonStrikerName: 'B', bowlerName: 'Y' }
  ];

  const inn = computeInningsData(balls, { format: 'T20', maxOvers: 20 });
  assert.equal(inn.runs, 12);
  assert.equal(inn.wickets, 1);
  assert.equal(inn.legalBalls, 9);
  assert.equal(inn.overs, '1.3');
  assert.equal(inn.extras.total, 2);
  assert.equal(inn.extras.wides, 1);
  assert.equal(inn.extras.legByes, 1);

  const bowlerZ = inn.bowling.find(b => b.name === 'Z');
  assert.equal(bowlerZ.maidens, 1);
  assert.equal(bowlerZ.wickets, 1);
  assert.equal(bowlerZ.overs, '1.0');

  const bowlerY = inn.bowling.find(b => b.name === 'Y');
  // Leg-bye is NOT charged to bowler Y (4 + 1 wide + 6 = 11)
  assert.equal(bowlerY.runs, 11);
  assert.equal(bowlerY.wides, 1);

  assert.equal(inn.fallOfWickets.length, 1);
  assert.equal(inn.fallOfWickets[0].batter, 'A');
  assert.equal(inn.partnerships.length, 2);
});

test('match summary computes target, remaining runs, RRR, and estimated win prob', () => {
  const match = { id: 't1', teamA: 'India', teamB: 'Australia', format: 'T20', maxOvers: 20, status: 'live' };
  const balls = [
    { seq: 1, innings: 1, over: 0, ball: 1, runs: 6, batRuns: 6, extras: 0, strikerName: 'Rohit', bowlerName: 'Starc' },
    { seq: 2, innings: 2, over: 0, ball: 1, runs: 2, batRuns: 2, extras: 0, strikerName: 'Head', bowlerName: 'Bumrah' }
  ];
  const s = computeMatchSummary(match, balls);
  assert.equal(s.target, 7);
  assert.equal(s.remainingRuns, 5);
  assert.equal(s.currentInnings, 2);
  assert.equal(s.winProbability.estimated, true);
});

test('fantasy scoring applies captain 2x and vice-captain 1.5x accurately', () => {
  const batting = [{ name: 'Virat', runs: 50, balls: 30, fours: 5, sixes: 2, strikeRate: 166.7, isOut: false }];
  const bowling = [{ name: 'Virat', wickets: 0, maidens: 0, legalBalls: 0, economy: 0 }];
  // Base: 50 + 5*1 + 2*2 + 8 (fifty) + 4 (SR>=150) = 71
  assert.equal(computeFantasyPlayerPoints({ batting, bowling, playerName: 'Virat' }), 71);
  assert.equal(computeFantasyPlayerPoints({ batting, bowling, playerName: 'Virat', isCaptain: true }), 142);
  assert.equal(computeFantasyPlayerPoints({ batting, bowling, playerName: 'Virat', isViceCaptain: true }), 106.5);
});
