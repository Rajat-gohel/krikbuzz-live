import { prisma } from './db.js';
import { createAndPushNotification } from './notifications.js';
import {
  computeBallTotals,
  isLegalBall,
  shouldRotateStrike,
  eventTagFor,
  getPhaseBounds
} from './cricketEngine.js';

export function legalBall(ball) {
  return isLegalBall(ball);
}

export function bucketFor(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export async function getScore(matchId) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' }
  });
  const inn1Balls = balls.filter(b => b.innings === 1);
  const inn2Balls = balls.filter(b => b.innings === 2);
  const active = inn2Balls.length > 0 ? inn2Balls : inn1Balls;

  const runs = active.reduce((s, b) => s + b.runs, 0);
  const wickets = active.filter(b => b.isWicket).length;
  const legal = active.filter(isLegalBall).length;
  const overs = `${Math.floor(legal / 6)}.${legal % 6}`;
  const runRate = legal ? Number((runs / (legal / 6)).toFixed(2)) : 0;

  const inn1Runs = inn1Balls.reduce((s, b) => s + b.runs, 0);
  const inn1Wickets = inn1Balls.filter(b => b.isWicket).length;
  const inn1Legal = inn1Balls.filter(isLegalBall).length;
  const maxOvers = match?.maxOvers || getPhaseBounds(match?.format || 'T20').maxOvers;
  const target = inn2Balls.length > 0 ? (match?.target || inn1Runs + 1) : (match?.target || null);
  const remainingRuns = target ? Math.max(0, target - runs) : null;
  const remainingBalls = Math.max(0, maxOvers * 6 - legal);
  const requiredRunRate = (target && remainingBalls > 0 && inn2Balls.length > 0)
    ? Number((remainingRuns / (remainingBalls / 6)).toFixed(2))
    : 0;

  const bestPerformer = (() => {
    if (!balls.length) return null;
    const batMap = new Map();
    const bowlMap = new Map();
    for (const b of balls) {
      const ext = String(b.extraType || '').toLowerCase();
      if (b.strikerName) {
        const cur = batMap.get(b.strikerName) || { name: b.strikerName, runs: 0, balls: 0, fours: 0, sixes: 0 };
        if (ext !== 'wide') cur.balls += 1;
        if (!['wide', 'bye', 'leg-bye'].includes(ext)) {
          cur.runs += Number(b.batRuns || 0);
          if (b.batRuns === 4) cur.fours += 1;
          if (b.batRuns === 6) cur.sixes += 1;
        }
        batMap.set(b.strikerName, cur);
      }
      if (b.bowlerName) {
        const cur = bowlMap.get(b.bowlerName) || { name: b.bowlerName, runs: 0, legal: 0, wickets: 0 };
        if (!['bye', 'leg-bye'].includes(ext)) cur.runs += Number(b.runs || 0);
        if (!['wide', 'no-ball'].includes(ext)) cur.legal += 1;
        if (b.isWicket && !String(b.wicketType || '').toLowerCase().includes('run out')) cur.wickets += 1;
        bowlMap.set(b.bowlerName, cur);
      }
    }
    const allNames = new Set([...batMap.keys(), ...bowlMap.keys()]);
    let best = null;
    for (const name of allNames) {
      const bat = batMap.get(name);
      const bowl = bowlMap.get(name);
      const score = (bat ? bat.runs + bat.fours + bat.sixes * 2 : 0) + (bowl ? bowl.wickets * 25 : 0);
      if (!best || score > best.impact) {
        const statText = bowl && bowl.wickets * 25 > (bat?.runs || 0)
          ? `${bowl.wickets}/${bowl.runs} (${Math.floor(bowl.legal / 6)}.${bowl.legal % 6} ov)`
          : bat
            ? `${bat.runs}* (${bat.balls}b)`
            : '';
        best = { name, statText, impact: score, runs: bat?.runs || 0, balls: bat?.balls || 0, wickets: bowl?.wickets || 0, bowlRuns: bowl?.runs || 0 };
      }
    }
    return best && best.impact > 0 ? best : null;
  })();

  return {
    runs,
    wickets,
    legalBalls: legal,
    overs,
    runRate,
    innings: inn2Balls.length > 0 ? 2 : 1,
    target,
    remainingRuns,
    remainingBalls,
    requiredRunRate,
    innings1Summary: { runs: inn1Runs, wickets: inn1Wickets, overs: `${Math.floor(inn1Legal / 6)}.${inn1Legal % 6}` },
    innings2Summary: inn2Balls.length > 0 ? { runs, wickets, overs } : null,
    bestPerformer
  };
}

export async function scoreCompletedOvers(matchId) {
  const grouped = await prisma.ball.groupBy({
    by: ['innings', 'over'],
    where: { matchId },
    _sum: { runs: true }
  });
  for (const item of grouped) {
    const all = await prisma.ball.findMany({
      where: { matchId, innings: item.innings, over: item.over }
    });
    if (all.filter(isLegalBall).length < 6) continue;
    const bucket = bucketFor(all.reduce((sum, b) => sum + b.runs, 0));
    const predictions = await prisma.prediction.findMany({
      where: { matchId, innings: item.innings, over: item.over, scored: false }
    });
    for (const p of predictions) {
      const order = ['0-5', '6-10', '11+'];
      const distance = Math.abs(order.indexOf(p.bucket) - order.indexOf(bucket));
      const pts = distance === 0 ? 10 : distance === 1 ? 3 : 0;
      await prisma.prediction.update({
        where: { id: p.id },
        data: { points: pts, scored: true }
      });
      if (pts > 0) {
        createAndPushNotification({
          userId: p.userId,
          title: `Over Prediction Scored! +${pts} pts`,
          body: `Your prediction "${p.bucket}" for over ${p.over + 1} (Inn ${p.innings}) earned ${pts} points (actual: ${bucket}).`,
          type: 'prediction',
          matchId,
          prefKey: 'predictions'
        }).catch(() => {});
      }
    }
  }
}

export async function scoreMatchPredictions(matchId, match) {
  if (!match) return;
  // Score toss predictions once tossWinner is known
  if (match.tossWinner) {
    const tossPreds = await prisma.matchPrediction.findMany({
      where: { matchId, type: 'toss', scored: false }
    });
    for (const p of tossPreds) {
      const correct = p.selection.toLowerCase() === match.tossWinner.toLowerCase();
      const pts = correct ? 15 : 0;
      await prisma.matchPrediction.update({
        where: { id: p.id },
        data: { points: pts, scored: true }
      });
      createAndPushNotification({
        userId: p.userId,
        title: correct ? 'Toss Prediction Won! +15 pts' : 'Toss Prediction Result',
        body: correct ? `Spot on! ${match.tossWinner} won the toss.` : `${match.tossWinner} won the toss (you picked ${p.selection}).`,
        type: 'prediction',
        matchId,
        prefKey: 'predictions'
      }).catch(() => {});
    }
  }
  // Score winner predictions once match completes
  if (match.status === 'completed' && match.winner) {
    const winnerPreds = await prisma.matchPrediction.findMany({
      where: { matchId, type: 'winner', scored: false }
    });
    for (const p of winnerPreds) {
      const correct = p.selection.toLowerCase() === match.winner.toLowerCase();
      const pts = correct ? 30 : 0;
      await prisma.matchPrediction.update({
        where: { id: p.id },
        data: { points: pts, scored: true }
      });
      createAndPushNotification({
        userId: p.userId,
        title: correct ? 'Winner Prediction Won! +30 pts' : 'Match Prediction Result',
        body: correct ? `Great call! ${match.winner} won the match.` : `${match.winner} won the match (you picked ${p.selection}).`,
        type: 'prediction',
        matchId,
        prefKey: 'predictions'
      }).catch(() => {});
    }
    // Score player performance predictions ("playerName:30+" or player name top scorer)
    const balls = await prisma.ball.findMany({ where: { matchId } });
    const runsByPlayer = new Map();
    const wktsByPlayer = new Map();
    for (const b of balls) {
      if (b.strikerName && !['wide', 'bye', 'leg-bye'].includes(String(b.extraType || '').toLowerCase())) {
        runsByPlayer.set(b.strikerName, (runsByPlayer.get(b.strikerName) || 0) + (b.batRuns || 0));
      }
      if (b.isWicket && b.bowlerName && !String(b.wicketType || '').toLowerCase().includes('run out')) {
        wktsByPlayer.set(b.bowlerName, (wktsByPlayer.get(b.bowlerName) || 0) + 1);
      }
    }
    const topBatter = [...runsByPlayer.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const topBowler = [...wktsByPlayer.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const playerPreds = await prisma.matchPrediction.findMany({
      where: { matchId, type: 'player', scored: false }
    });
    for (const p of playerPreds) {
      const sel = p.selection.toLowerCase();
      const hit = (topBatter && sel === topBatter.toLowerCase()) || (topBowler && sel === topBowler.toLowerCase());
      await prisma.matchPrediction.update({
        where: { id: p.id },
        data: { points: hit ? 25 : 0, scored: true }
      });
    }
  }
}

export async function getSquadNames(teamName) {
  const players = await prisma.player.findMany({
    where: { teamName: { equals: teamName, mode: 'insensitive' } },
    orderBy: { id: 'asc' }
  });
  if (players.length >= 2) return players.map(p => p.name);
  return Array.from({ length: 11 }, (_, i) => `${teamName} Player ${i + 1}`);
}

export function deriveCreaseState(inningsBalls, battingSquad, bowlingSquad) {
  if (!inningsBalls.length) {
    return {
      striker: battingSquad[0] || 'Batter 1',
      nonStriker: battingSquad[1] || 'Batter 2',
      bowler: bowlingSquad[bowlingSquad.length - 1] || 'Bowler 1',
      nextBatterIndex: 2,
      legalBalls: 0,
      wickets: 0,
      runs: 0
    };
  }
  const sorted = [...inningsBalls].sort((a, b) => a.seq - b.seq);
  let legalBalls = 0;
  let wickets = 0;
  let runs = 0;
  const usedBatters = new Set();

  let striker = sorted[0].strikerName || battingSquad[0] || 'Batter 1';
  let nonStriker = sorted[0].nonStrikerName || battingSquad[1] || 'Batter 2';

  for (const b of sorted) {
    runs += Number(b.runs || 0);
    if (b.strikerName) { striker = b.strikerName; usedBatters.add(b.strikerName); }
    if (b.nonStrikerName) { nonStriker = b.nonStrikerName; usedBatters.add(b.nonStrikerName); }
    if (isLegalBall(b)) legalBalls += 1;
    const ballInOver = b.ball || (((legalBalls - 1) % 6) + 1);
    if (b.isWicket) {
      wickets += 1;
      const outName = b.dismissedName || striker;
      const next = battingSquad.find(n => !usedBatters.has(n)) || `Batter ${usedBatters.size + 1}`;
      usedBatters.add(next);
      if (outName === nonStriker) nonStriker = next;
      else striker = next;
    }
    if (shouldRotateStrike(b, ballInOver)) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const nextOver = Math.floor(legalBalls / 6);
  const bowlersPool = bowlingSquad.slice(-4);
  const bowler = bowlersPool[nextOver % Math.max(1, bowlersPool.length)] || bowlingSquad[0] || 'Bowler 1';

  return { striker, nonStriker, bowler, legalBalls, wickets, runs };
}

export { computeBallTotals, eventTagFor };
