
import { prisma } from './db.js';
import { commentaryFor } from './ai.js';
import {
  publishBall,
  publishBallUpdate,
  publishMatchStatus
} from './realtime.js';
import { notifyMatchSubscribers } from './notifications.js';
import {
  computeBallTotals,
  eventTagFor,
  getPhaseBounds,
  isLegalBall
} from './cricketEngine.js';
import {
  scoreCompletedOvers,
  scoreMatchPredictions,
  getSquadNames,
  deriveCreaseState
} from './match.js';

let timer = null;
let chain = Promise.resolve();

// Realistic T20 delivery patterns.
const patterns = [
  { batRuns: 0, extras: 0 },
  { batRuns: 1, extras: 0 },
  { batRuns: 4, extras: 0 },
  { batRuns: 2, extras: 0 },
  { batRuns: 0, extras: 0 },
  { batRuns: 1, extras: 0 },
  { batRuns: 6, extras: 0 },
  { batRuns: 0, extras: 0, isWicket: true, wicketType: 'caught' },
  { batRuns: 1, extras: 0 },
  { batRuns: 0, extras: 1, extraType: 'wide' },
  { batRuns: 2, extras: 0 },
  { batRuns: 4, extras: 0 },
  { batRuns: 0, extras: 1, extraType: 'leg-bye' },
  { batRuns: 1, extras: 0 },
  { batRuns: 0, extras: 0 },
  { batRuns: 1, extras: 1, extraType: 'no-ball' },
  { batRuns: 1, extras: 0 },
  { batRuns: 0, extras: 0, isWicket: true, wicketType: 'bowled' },
  { batRuns: 0, extras: 1, extraType: 'bye' }
];

// Create the demo match if it does not exist.
export async function ensureDemoMatch() {
  return prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      teamA: 'India',
      teamB: 'Australia',
      status: 'live',
      format: 'T20',
      category: 'international',
      seriesName: 'Live Simulator Demo',
      venue: 'Krikbuzz Arena',
      maxOvers: 20,
      source: 'local'
    }
  });
}

// Reset match data.
export async function resetMatchData(matchId) {
  const match = await prisma.match.findUnique({
    where: { id: matchId }
  });

  if (!match) return null;

  await prisma.ball.deleteMany({
    where: { matchId }
  });

  await prisma.prediction.deleteMany({
    where: { matchId }
  });

  const updated = await prisma.match.update({
    where: { id: matchId },
    data: {
      status: 'live',
      currentInnings: 1,
      target: null,
      winner: null,
      resultText: null,
      completedAt: null
    }
  });

  publishMatchStatus(matchId, {
    status: 'live',
    currentInnings: 1,
    target: null,
    reset: true
  });

  return updated;
}

// Create one delivery.
export async function createDelivery(matchId = 'demo', override = {}) {
  const task = chain.then(async () => {
    const match = await prisma.match.findUnique({
      where: { id: matchId }
    });

    if (!match) {
      throw new Error(`Match ${matchId} not found`);
    }

    if (match.status === 'completed' && !override.force) {
      return null;
    }

    const maxOvers =
      match.maxOvers ||
      getPhaseBounds(match.format || 'T20').maxOvers;

    const maxBalls = maxOvers * 6;

    const last = await prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' }
    });

    const seq = (last?.seq || 0) + 1;

    const allPrior = await prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'asc' }
    });

    const inn1Balls = allPrior.filter(
      ball => ball.innings === 1
    );

    const inn2Balls = allPrior.filter(
      ball => ball.innings === 2
    );

    let innings =
      match.currentInnings === 2 || inn2Balls.length > 0
        ? 2
        : 1;

    let activeBalls =
      innings === 1 ? inn1Balls : inn2Balls;

    let activeLegal = activeBalls.filter(isLegalBall).length;

    let activeWickets = activeBalls.filter(
      ball => ball.isWicket
    ).length;

    // Automatically move from first innings to second innings.
    if (
      !override.innings &&
      innings === 1 &&
      (activeLegal >= maxBalls || activeWickets >= 10) &&
      !override.force
    ) {
      innings = 2;
      activeBalls = inn2Balls;
      activeLegal = 0;
      activeWickets = 0;

      const inn1Runs = inn1Balls.reduce(
        (sum, ball) => sum + ball.runs,
        0
      );

      await prisma.match.update({
        where: { id: matchId },
        data: {
          currentInnings: 2,
          target: inn1Runs + 1,
          status: 'live'
        }
      });

      publishMatchStatus(matchId, {
        status: 'live',
        currentInnings: 2,
        target: inn1Runs + 1
      });
    } else if (override.innings) {
      innings = override.innings;

      activeBalls =
        innings === 1 ? inn1Balls : inn2Balls;

      activeLegal = activeBalls.filter(isLegalBall).length;

      activeWickets = activeBalls.filter(
        ball => ball.isWicket
      ).length;
    }

    const battingTeamName =
      innings === 1 ? match.teamA : match.teamB;

    const bowlingTeamName =
      innings === 1 ? match.teamB : match.teamA;

    const [battingSquad, bowlingSquad] = await Promise.all([
      getSquadNames(battingTeamName),
      getSquadNames(bowlingTeamName)
    ]);

    const crease = deriveCreaseState(
      activeBalls,
      battingSquad,
      bowlingSquad
    );

    const pattern = patterns[(seq - 1) % patterns.length];

    const hasManualOverride = Object.keys(override).some(
      key => !['force', 'innings'].includes(key)
    );

    const merged = hasManualOverride ? override : pattern;

    const totals = computeBallTotals({
      runs: merged.runs,
      batRuns: merged.batRuns,
      extras: merged.extras,
      extraType: merged.extraType
    });

    const isWicket =
      Boolean(merged.isWicket) &&
      totals.extraType !== 'wide' &&
      totals.extraType !== 'no-ball';

    const wicketType = isWicket
      ? merged.wicketType || 'caught'
      : null;

    const over = Math.floor(activeLegal / 6);
    const ballNo = (activeLegal % 6) + 1;

    const tag = eventTagFor({
      ...totals,
      isWicket
    });

    // Save delivery in PostgreSQL.
    const ball = await prisma.ball.create({
      data: {
        matchId,
        seq,
        innings,
        over,
        ball: ballNo,
        runs: totals.runs,
        batRuns: totals.batRuns,
        extras: totals.extras,
        extraType: totals.extraType,
        isWicket,
        wicketType,
        strikerName:
          merged.strikerName || crease.striker,
        nonStrikerName:
          merged.nonStrikerName || crease.nonStriker,
        bowlerName:
          merged.bowlerName || crease.bowler,
        dismissedName: isWicket
          ? merged.dismissedName || crease.striker
          : null,
        eventTag: tag
      }
    });

    // Send delivery to connected WebSocket clients.
    publishBall(matchId, ball);

    const updatedLegal =
      activeLegal + (isLegalBall(totals) ? 1 : 0);

    const updatedWickets =
      activeWickets + (isWicket ? 1 : 0);

    const updatedRuns = crease.runs + totals.runs;

    // First innings completion.
    if (
      innings === 1 &&
      (updatedLegal >= maxBalls || updatedWickets >= 10) &&
      !override.force
    ) {
      const target = updatedRuns + 1;

      await prisma.match.update({
        where: { id: matchId },
        data: {
          currentInnings: 2,
          target,
          status: 'live'
        }
      });

      publishMatchStatus(matchId, {
        status: 'live',
        currentInnings: 2,
        target,
        inningsBreak: true
      });

      notifyMatchSubscribers(matchId, {
        title: `Innings Break: ${match.teamA} vs ${match.teamB}`,
        body: `${match.teamA} finished on ${updatedRuns}/${updatedWickets}. Target set at ${target}.`,
        type: 'match',
        prefKey: 'wickets'
      }).catch(() => {});
    }

    // Second innings completion.
    else if (innings === 2) {
      const inn1Runs = inn1Balls.reduce(
        (sum, ball) => sum + ball.runs,
        0
      );

      const target = match.target || inn1Runs + 1;

      if (
        updatedRuns >= target ||
        updatedLegal >= maxBalls ||
        updatedWickets >= 10
      ) {
        let winner = 'Tie';
        let resultText = 'Match Tied';

        if (updatedRuns >= target) {
          winner = match.teamB;

          resultText =
            `${match.teamB} won by ${Math.max(
              1,
              10 - updatedWickets
            )} wickets`;
        } else if (updatedRuns < inn1Runs) {
          winner = match.teamA;

          resultText =
            `${match.teamA} won by ${inn1Runs - updatedRuns} runs`;
        }

        const completed = await prisma.match.update({
          where: { id: matchId },
          data: {
            status: 'completed',
            winner,
            resultText,
            completedAt: new Date(),
            target
          }
        });

        publishMatchStatus(matchId, {
          status: 'completed',
          winner,
          resultText,
          target
        });

        notifyMatchSubscribers(matchId, {
          title: `Match Result: ${match.teamA} vs ${match.teamB}`,
          body: resultText,
          type: 'result',
          prefKey: 'wickets'
        }).catch(() => {});

        await scoreMatchPredictions(matchId, completed);
      }
    }

    // Wicket notification.
    if (isWicket) {
      notifyMatchSubscribers(matchId, {
        title: `WICKET! ${match.teamA} vs ${match.teamB}`,
        body: `${
          ball.dismissedName ||
          ball.strikerName ||
          'Batter'
        } is out (${wicketType})${
          ball.bowlerName ? ` b ${ball.bowlerName}` : ''
        } — ${updatedRuns}/${updatedWickets}.`,
        type: 'wicket',
        prefKey: 'wickets'
      }).catch(() => {});
    }

    // Generate and publish AI commentary asynchronously.
    commentaryFor(ball)
      .then(async line => {
        const updated = await prisma.ball.update({
          where: { id: ball.id },
          data: { commentary: line }
        });

        publishBallUpdate(matchId, updated);
      })
      .catch(error => {
        console.error('Commentary error:', error.message);
      });

    await scoreCompletedOvers(matchId);

    return ball;
  });

  // Keep the queue usable even if one delivery fails.
  chain = task.catch(error => {
    console.error('Delivery creation error:', error.message);
  });

  return task;
}

// Start automatic match simulation.
export function startSimulator() {
  if (timer) return;

  const configuredInterval = Number(
    process.env.SIMULATOR_INTERVAL_MS || 3000
  );

  const interval = Math.max(
    1500,
    Number.isFinite(configuredInterval)
      ? configuredInterval
      : 3000
  );

  timer = setInterval(async () => {
    try {
      const [indAus, demo] = await Promise.all([
        prisma.match.findUnique({
          where: { id: 'ind-aus-t20' },
          select: { status: true }
        }),

        prisma.match.findUnique({
          where: { id: 'demo' },
          select: { status: true }
        })
      ]);

      const liveMatchIds = [];

      if (indAus?.status === 'live') {
        liveMatchIds.push('ind-aus-t20');
      }

      if (demo?.status === 'live') {
        liveMatchIds.push('demo');
      }

      await Promise.all(
        liveMatchIds.map(matchId =>
          createDelivery(matchId)
        )
      );
    } catch (error) {
      console.error('Simulator error:', error.message);
    }
  }, interval);

  console.log(
    `Live simulator started: one delivery every ${interval}ms`
  );
}

// Stop automatic simulation.
export function stopSimulator() {
  if (timer) {
    clearInterval(timer);
    timer = null;

    console.log('Live simulator stopped.');
  }
}
