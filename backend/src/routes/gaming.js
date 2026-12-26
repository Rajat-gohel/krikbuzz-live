import express from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { authRequired, optionalAuth, logActivity } from '../auth.js';
import { computeMatchSummary, computeFantasyPlayerPoints } from '../cricketEngine.js';

export const gamingRouter = express.Router();

// Get user's match predictions + open/closed status
gamingRouter.get('/matches/:id/match-predictions', optionalAuth, async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const ballCount = await prisma.ball.count({ where: { matchId: match.id } });
    const allPreds = await prisma.matchPrediction.findMany({ where: { matchId: match.id } });

    const tally = { winner: {}, toss: {}, player: {} };
    for (const p of allPreds) {
      if (!tally[p.type]) tally[p.type] = {};
      tally[p.type][p.selection] = (tally[p.type][p.selection] || 0) + 1;
    }

    const mine = req.user
      ? await prisma.matchPrediction.findMany({ where: { matchId: match.id, userId: req.user.id } })
      : [];

    const overPreds = req.user
      ? await prisma.prediction.findMany({ where: { matchId: match.id, userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 20 })
      : [];

    res.json({
      deadlines: {
        tossOpen: match.status !== 'completed' && !match.tossWinner && ballCount === 0,
        winnerOpen: match.status !== 'completed' && match.currentInnings === 1,
        playerOpen: match.status !== 'completed'
      },
      tally,
      totalVotes: allPreds.length,
      myPredictions: mine,
      myOverPredictions: overPreds
    });
  } catch (err) { next(err); }
});

// Submit winner, toss, or player performance prediction with server-side deadline & duplicate checks
gamingRouter.post('/matches/:id/match-predictions', authRequired, async (req, res, next) => {
  try {
    const parsed = z.object({
      type: z.enum(['winner', 'toss', 'player']),
      selection: z.string().trim().min(1).max(100)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid prediction payload' });

    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });
    if (match.status === 'completed') {
      return res.status(409).json({ error: 'Predictions are locked because this match has completed.' });
    }

    const ballCount = await prisma.ball.count({ where: { matchId: match.id } });
    const { type, selection } = parsed.data;

    if (type === 'toss' && (match.tossWinner || ballCount > 0)) {
      return res.status(409).json({ error: 'Toss prediction deadline has passed.' });
    }
    if (type === 'winner' && match.currentInnings === 2) {
      return res.status(409).json({ error: 'Match winner prediction is locked during the second innings.' });
    }
    if (['winner', 'toss'].includes(type)) {
      const valid = [match.teamA.toLowerCase(), match.teamB.toLowerCase()];
      if (!valid.includes(selection.toLowerCase())) {
        return res.status(400).json({ error: `Selection must be ${match.teamA} or ${match.teamB}` });
      }
    }

    try {
      const prediction = await prisma.matchPrediction.create({
        data: { userId: req.user.id, matchId: match.id, type, selection }
      });
      await logActivity(req.user.id, 'match_prediction', { matchId: match.id, type, selection });
      res.status(201).json({ prediction });
    } catch (err) {
      if (err.code === 'P2002') {
        return res.status(409).json({ error: `You already submitted a ${type} prediction for this match.` });
      }
      throw err;
    }
  } catch (err) { next(err); }
});

// Combined global prediction leaderboard (over predictions + match predictions + challenge completions)
gamingRouter.get('/predictions/leaderboard', async (_req, res, next) => {
  try {
    const [overRows, matchRows, challengeRows] = await Promise.all([
      prisma.prediction.groupBy({ by: ['userId'], _sum: { points: true }, _count: { id: true } }),
      prisma.matchPrediction.groupBy({ by: ['userId'], _sum: { points: true }, _count: { id: true } }),
      prisma.challengeCompletion.groupBy({ by: ['userId'], _sum: { points: true } })
    ]);

    const scoreMap = new Map();
    const ensure = (id) => {
      if (!scoreMap.has(id)) scoreMap.set(id, { userId: id, points: 0, overPoints: 0, matchPoints: 0, challengePoints: 0, predictions: 0 });
      return scoreMap.get(id);
    };

    for (const r of overRows) {
      const e = ensure(r.userId);
      e.overPoints += r._sum.points || 0;
      e.points += r._sum.points || 0;
      e.predictions += r._count.id || 0;
    }
    for (const r of matchRows) {
      const e = ensure(r.userId);
      e.matchPoints += r._sum.points || 0;
      e.points += r._sum.points || 0;
      e.predictions += r._count.id || 0;
    }
    for (const r of challengeRows) {
      const e = ensure(r.userId);
      e.challengePoints += r._sum.points || 0;
      e.points += r._sum.points || 0;
    }

    const sorted = [...scoreMap.values()].sort((a, b) => b.points - a.points || b.predictions - a.predictions).slice(0, 50);
    const users = await prisma.user.findMany({
      where: { id: { in: sorted.map(s => s.userId) } },
      select: { id: true, name: true, avatarUrl: true }
    });

    const leaderboard = sorted.map((row, idx) => ({
      rank: idx + 1,
      user: users.find(u => u.id === row.userId) || { id: row.userId, name: 'Fan' },
      ...row
    }));
    res.json({ leaderboard });
  } catch (err) { next(err); }
});

// Daily challenges
gamingRouter.get('/challenges', optionalAuth, async (req, res, next) => {
  try {
    const challenges = await prisma.dailyChallenge.findMany({ orderBy: { createdAt: 'asc' } });
    let completedIds = new Set();
    const progress = {};

    if (req.user) {
      const [comps, overCount, matchPredCount, quizCorrect, fantasyCount, chatCount] = await Promise.all([
        prisma.challengeCompletion.findMany({ where: { userId: req.user.id } }),
        prisma.prediction.count({ where: { userId: req.user.id } }),
        prisma.matchPrediction.count({ where: { userId: req.user.id } }),
        prisma.quizAttempt.count({ where: { userId: req.user.id, isCorrect: true } }),
        prisma.fantasyTeam.count({ where: { userId: req.user.id } }),
        prisma.chatMessage.count({ where: { userId: req.user.id } })
      ]);
      completedIds = new Set(comps.map(c => c.challengeId));
      progress.prediction = overCount + matchPredCount;
      progress.quiz = quizCorrect;
      progress.fantasy = fantasyCount;
      progress.chat = chatCount;
    }

    res.json({
      challenges: challenges.map(c => ({
        ...c,
        currentProgress: progress[c.challengeType] || 0,
        completed: completedIds.has(c.id),
        canClaim: req.user ? (!completedIds.has(c.id) && (progress[c.challengeType] || 0) >= c.targetCount) : false
      }))
    });
  } catch (err) { next(err); }
});

gamingRouter.post('/challenges/:id/claim', authRequired, async (req, res, next) => {
  try {
    const ch = await prisma.dailyChallenge.findUnique({ where: { id: req.params.id } });
    if (!ch) return res.status(404).json({ error: 'Challenge not found' });

    const existing = await prisma.challengeCompletion.findUnique({
      where: { userId_challengeId: { userId: req.user.id, challengeId: ch.id } }
    });
    if (existing) return res.status(409).json({ error: 'Challenge already claimed' });

    let count = 0;
    if (ch.challengeType === 'prediction') {
      const [a, b] = await Promise.all([
        prisma.prediction.count({ where: { userId: req.user.id } }),
        prisma.matchPrediction.count({ where: { userId: req.user.id } })
      ]);
      count = a + b;
    } else if (ch.challengeType === 'quiz') {
      count = await prisma.quizAttempt.count({ where: { userId: req.user.id, isCorrect: true } });
    } else if (ch.challengeType === 'fantasy') {
      count = await prisma.fantasyTeam.count({ where: { userId: req.user.id } });
    } else if (ch.challengeType === 'chat') {
      count = await prisma.chatMessage.count({ where: { userId: req.user.id } });
    }

    if (count < ch.targetCount) {
      return res.status(400).json({ error: `Complete the objective first (${count}/${ch.targetCount}).` });
    }

    const completion = await prisma.challengeCompletion.create({
      data: { userId: req.user.id, challengeId: ch.id, points: ch.points }
    });
    await prisma.notification.create({
      data: {
        userId: req.user.id,
        title: `Challenge Completed! +${ch.points} pts`,
        body: `You completed "${ch.title}".`,
        type: 'challenge'
      }
    }).catch(() => {});
    await logActivity(req.user.id, 'claim_challenge', { challenge: ch.title, points: ch.points });
    res.status(201).json({ completion });
  } catch (err) { next(err); }
});

// Cricket Quiz
gamingRouter.get('/quiz', optionalAuth, async (req, res, next) => {
  try {
    const questions = await prisma.quizQuestion.findMany({ orderBy: { createdAt: 'asc' } });
    const attempts = req.user
      ? await prisma.quizAttempt.findMany({ where: { userId: req.user.id } })
      : [];
    const attemptMap = new Map(attempts.map(a => [a.questionId, a]));

    res.json({
      questions: questions.map(q => {
        const att = attemptMap.get(q.id);
        return {
          id: q.id,
          question: q.question,
          options: q.options,
          category: q.category,
          difficulty: q.difficulty,
          points: q.points,
          attempted: Boolean(att),
          selectedOption: att?.selectedOption ?? null,
          isCorrect: att?.isCorrect ?? null,
          pointsEarned: att?.pointsEarned ?? 0,
          correctOption: att ? q.correctOption : undefined,
          explanation: att ? q.explanation : undefined
        };
      })
    });
  } catch (err) { next(err); }
});

gamingRouter.post('/quiz/answer', authRequired, async (req, res, next) => {
  try {
    const parsed = z.object({
      questionId: z.string().trim().min(1),
      selectedOption: z.number().int().min(0).max(3)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid quiz submission' });

    const q = await prisma.quizQuestion.findUnique({ where: { id: parsed.data.questionId } });
    if (!q) return res.status(404).json({ error: 'Quiz question not found' });

    const isCorrect = parsed.data.selectedOption === q.correctOption;
    const pointsEarned = isCorrect ? q.points : 0;

    try {
      const attempt = await prisma.quizAttempt.create({
        data: { userId: req.user.id, questionId: q.id, selectedOption: parsed.data.selectedOption, isCorrect, pointsEarned }
      });
      await logActivity(req.user.id, 'quiz_answer', { questionId: q.id, isCorrect, pointsEarned });
      res.status(201).json({ attempt, correctOption: q.correctOption, explanation: q.explanation });
    } catch (err) {
      if (err.code === 'P2002') return res.status(409).json({ error: 'You have already answered this question.' });
      throw err;
    }
  } catch (err) { next(err); }
});

gamingRouter.get('/quiz/leaderboard', async (_req, res, next) => {
  try {
    const rows = await prisma.quizAttempt.groupBy({
      by: ['userId'],
      _sum: { pointsEarned: true },
      _count: { id: true },
      orderBy: { _sum: { pointsEarned: 'desc' } },
      take: 50
    });
    const correctRows = await prisma.quizAttempt.groupBy({
      by: ['userId'],
      where: { isCorrect: true },
      _count: { id: true }
    });
    const correctMap = new Map(correctRows.map(r => [r.userId, r._count.id]));
    const users = await prisma.user.findMany({
      where: { id: { in: rows.map(r => r.userId) } },
      select: { id: true, name: true, avatarUrl: true }
    });
    res.json({
      leaderboard: rows.map((r, i) => ({
        rank: i + 1,
        user: users.find(u => u.id === r.userId) || { id: r.userId, name: 'Fan' },
        points: r._sum.pointsEarned || 0,
        attempted: r._count.id || 0,
        correct: correctMap.get(r.userId) || 0
      }))
    });
  } catch (err) { next(err); }
});

// Fantasy XI Builder
async function scoreFantasyTeam(match, balls, team) {
  const summary = computeMatchSummary(match, balls);
  const allBat = [...summary.innings1.batting, ...(summary.innings2?.batting || [])];
  const allBowl = [...summary.innings1.bowling, ...(summary.innings2?.bowling || [])];
  const playerIds = Array.isArray(team.playerIds) ? team.playerIds : [];
  const players = await prisma.player.findMany({ where: { id: { in: playerIds } } });

  let total = 0;
  const breakdown = players.map(p => {
    const isC = p.id === team.captainId;
    const isVC = p.id === team.viceCaptainId;
    const pts = computeFantasyPlayerPoints({ batting: allBat, bowling: allBowl, playerName: p.name, isCaptain: isC, isViceCaptain: isVC });
    total += pts;
    return { ...p, isCaptain: isC, isViceCaptain: isVC, points: pts };
  });
  return { totalPoints: Number(total.toFixed(1)), breakdown };
}

gamingRouter.get('/matches/:id/fantasy', optionalAuth, async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const [teamAPlayers, teamBPlayers] = await Promise.all([
      prisma.player.findMany({ where: { teamName: { equals: match.teamA, mode: 'insensitive' } }, orderBy: { role: 'asc' } }),
      prisma.player.findMany({ where: { teamName: { equals: match.teamB, mode: 'insensitive' } }, orderBy: { role: 'asc' } })
    ]);

    const pool = [...teamAPlayers, ...teamBPlayers];
    let myTeam = null;
    if (req.user) {
      const saved = await prisma.fantasyTeam.findUnique({
        where: { userId_matchId: { userId: req.user.id, matchId: match.id } }
      });
      if (saved) {
        const balls = await prisma.ball.findMany({ where: { matchId: match.id }, orderBy: { seq: 'asc' } });
        const scored = await scoreFantasyTeam(match, balls, saved);
        myTeam = { ...saved, ...scored };
      }
    }

    res.json({ match, pool, myTeam });
  } catch (err) { next(err); }
});

gamingRouter.post('/matches/:id/fantasy', authRequired, async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(50),
      playerIds: z.array(z.string()).length(11, 'Fantasy XI must contain exactly 11 players'),
      captainId: z.string().min(1),
      viceCaptainId: z.string().min(1)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Fantasy XI' });

    const { name, playerIds, captainId, viceCaptainId } = parsed.data;
    const unique = new Set(playerIds);
    if (unique.size !== 11) return res.status(400).json({ error: 'All 11 players must be unique.' });
    if (captainId === viceCaptainId) return res.status(400).json({ error: 'Captain and Vice-Captain must be different players.' });
    if (!unique.has(captainId) || !unique.has(viceCaptainId)) {
      return res.status(400).json({ error: 'Captain and Vice-Captain must be selected from your 11 players.' });
    }

    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const players = await prisma.player.findMany({ where: { id: { in: playerIds } } });
    if (players.length !== 11) return res.status(400).json({ error: 'One or more player IDs are invalid.' });

    const totalBudget = players.reduce((s, p) => s + (p.basePrice || 8.5), 0);
    if (totalBudget > 110) {
      return res.status(400).json({ error: `Team credits (${totalBudget.toFixed(1)}) exceed the 110.0 budget limit.` });
    }

    const balls = await prisma.ball.findMany({ where: { matchId: match.id }, orderBy: { seq: 'asc' } });
    const scored = await scoreFantasyTeam(match, balls, { playerIds, captainId, viceCaptainId });

    const team = await prisma.fantasyTeam.upsert({
      where: { userId_matchId: { userId: req.user.id, matchId: match.id } },
      update: { name, playerIds, captainId, viceCaptainId, totalPoints: scored.totalPoints },
      create: { userId: req.user.id, matchId: match.id, name, playerIds, captainId, viceCaptainId, totalPoints: scored.totalPoints }
    });
    await logActivity(req.user.id, 'save_fantasy_xi', { matchId: match.id, name });
    res.status(201).json({ team: { ...team, ...scored } });
  } catch (err) { next(err); }
});

gamingRouter.get('/matches/:id/fantasy/leaderboard', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const [teams, balls] = await Promise.all([
      prisma.fantasyTeam.findMany({ where: { matchId: match.id }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } }),
      prisma.ball.findMany({ where: { matchId: match.id }, orderBy: { seq: 'asc' } })
    ]);
    const scoredList = await Promise.all(teams.map(async t => {
      const s = await scoreFantasyTeam(match, balls, t);
      return { id: t.id, name: t.name, user: t.user, totalPoints: s.totalPoints, captainId: t.captainId, viceCaptainId: t.viceCaptainId };
    }));
    scoredList.sort((a, b) => b.totalPoints - a.totalPoints);
    res.json({ leaderboard: scoredList.map((row, idx) => ({ rank: idx + 1, ...row })) });
  } catch (err) { next(err); }
});
