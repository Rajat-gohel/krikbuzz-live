import express from 'express';
import { prisma } from '../db.js';
import { computeMatchSummary } from '../cricketEngine.js';

export const analyticsRouter = express.Router();

// Full live match detail: match metadata, squads, scorecard, partnerships, FOW, timeline, analytics, win prob
analyticsRouter.get('/matches/:id/full', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const [balls, teamAData, teamBData] = await Promise.all([
      prisma.ball.findMany({ where: { matchId: match.id }, orderBy: { seq: 'asc' } }),
      prisma.team.findFirst({ where: { name: { equals: match.teamA, mode: 'insensitive' } }, include: { players: true } }),
      prisma.team.findFirst({ where: { name: { equals: match.teamB, mode: 'insensitive' } }, include: { players: true } })
    ]);

    const summary = computeMatchSummary(match, balls);
    res.json({
      match,
      ...summary,
      squads: {
        teamA: teamAData || { name: match.teamA, players: [] },
        teamB: teamBData || { name: match.teamB, players: [] }
      }
    });
  } catch (err) { next(err); }
});

analyticsRouter.get('/matches/:id/scorecard', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const balls = await prisma.ball.findMany({ where: { matchId: match.id }, orderBy: { seq: 'asc' } });
    const summary = computeMatchSummary(match, balls);
    res.json({
      matchId: match.id,
      score: summary.score,
      innings1: summary.innings1,
      innings2: summary.innings2,
      winProbability: summary.winProbability
    });
  } catch (err) { next(err); }
});

analyticsRouter.get('/matches/:id/analytics', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const balls = await prisma.ball.findMany({ where: { matchId: match.id }, orderBy: { seq: 'asc' } });
    const summary = computeMatchSummary(match, balls);

    const battingAnalysis = [
      ...summary.innings1.batting.map(b => ({ ...b, team: match.teamA, innings: 1 })),
      ...(summary.innings2?.batting || []).map(b => ({ ...b, team: match.teamB, innings: 2 }))
    ].sort((a, b) => b.runs - a.runs);

    const bowlingAnalysis = [
      ...summary.innings1.bowling.map(b => ({ ...b, team: match.teamB, innings: 1 })),
      ...(summary.innings2?.bowling || []).map(b => ({ ...b, team: match.teamA, innings: 2 }))
    ].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);

    // Over-by-over comparison (Manhattan & Worm)
    const maxOv = Math.max(
      summary.innings1.overSummaries.length,
      summary.innings2?.overSummaries.length || 0
    );
    const overComparison = Array.from({ length: maxOv }, (_, idx) => {
      const o1 = summary.innings1.overSummaries.find(o => o.over === idx);
      const o2 = summary.innings2?.overSummaries.find(o => o.over === idx);
      return {
        over: idx + 1,
        teamARuns: o1?.runs ?? null,
        teamACum: o1?.cumulativeRuns ?? null,
        teamAWickets: o1?.wickets ?? 0,
        teamBRuns: o2?.runs ?? null,
        teamBCum: o2?.cumulativeRuns ?? null,
        teamBWickets: o2?.wickets ?? 0
      };
    });

    res.json({
      match,
      overComparison,
      runProgression1: summary.innings1.runProgression,
      runProgression2: summary.innings2?.runProgression || [],
      wicketProgression1: summary.innings1.wicketProgression,
      wicketProgression2: summary.innings2?.wicketProgression || [],
      battingAnalysis,
      bowlingAnalysis,
      phases: {
        teamA: summary.innings1.phases,
        teamB: summary.innings2?.phases || null
      },
      teamComparison: {
        teamA: {
          name: match.teamA,
          runs: summary.innings1.runs,
          wickets: summary.innings1.wickets,
          overs: summary.innings1.overs,
          runRate: summary.innings1.runRate,
          extras: summary.innings1.extras.total,
          fours: summary.innings1.batting.reduce((s, b) => s + b.fours, 0),
          sixes: summary.innings1.batting.reduce((s, b) => s + b.sixes, 0),
          powerplayRuns: summary.innings1.phases.powerplay.runs,
          deathRuns: summary.innings1.phases.death.runs
        },
        teamB: summary.innings2 ? {
          name: match.teamB,
          runs: summary.innings2.runs,
          wickets: summary.innings2.wickets,
          overs: summary.innings2.overs,
          runRate: summary.innings2.runRate,
          extras: summary.innings2.extras.total,
          fours: summary.innings2.batting.reduce((s, b) => s + b.fours, 0),
          sixes: summary.innings2.batting.reduce((s, b) => s + b.sixes, 0),
          powerplayRuns: summary.innings2.phases.powerplay.runs,
          deathRuns: summary.innings2.phases.death.runs
        } : null
      },
      winProbability: summary.winProbability
    });
  } catch (err) { next(err); }
});

// Teams & Squads
analyticsRouter.get('/teams', async (req, res, next) => {
  try {
    const category = req.query.category ? String(req.query.category).toLowerCase() : null;
    const where = category && ['international', 'domestic'].includes(category) ? { category } : {};
    const teams = await prisma.team.findMany({
      where,
      include: { _count: { select: { players: true } } },
      orderBy: [{ category: 'asc' }, { ranking: 'asc' }]
    });
    res.json({ teams });
  } catch (err) { next(err); }
});

analyticsRouter.get('/teams/:id', async (req, res, next) => {
  try {
    const team = await prisma.team.findUnique({
      where: { id: req.params.id },
      include: { players: { orderBy: { role: 'asc' } } }
    });
    if (!team) return res.status(404).json({ error: 'Team not found' });
    const matches = await prisma.match.findMany({
      where: { OR: [{ teamA: { equals: team.name, mode: 'insensitive' } }, { teamB: { equals: team.name, mode: 'insensitive' } }] },
      orderBy: { createdAt: 'desc' },
      take: 10
    });
    res.json({ team, matches });
  } catch (err) { next(err); }
});

// Helper to compute real aggregated stats from stored Ball rows
async function aggregatePlayerStats(playerName) {
  const [batBalls, bowlBalls, wickets] = await Promise.all([
    prisma.ball.findMany({ where: { strikerName: playerName } }),
    prisma.ball.findMany({ where: { bowlerName: playerName } }),
    prisma.ball.count({ where: { dismissedName: playerName, isWicket: true } })
  ]);

  let runs = 0; let ballsFaced = 0; let fours = 0; let sixes = 0;
  const matchSet = new Set();
  const runsByMatch = new Map();
  for (const b of batBalls) {
    matchSet.add(b.matchId);
    const ext = String(b.extraType || '').toLowerCase();
    if (ext !== 'wide') ballsFaced += 1;
    if (!['wide', 'bye', 'leg-bye'].includes(ext)) {
      runs += b.batRuns || 0;
      if (b.batRuns === 4) fours += 1;
      if (b.batRuns === 6) sixes += 1;
      runsByMatch.set(b.matchId, (runsByMatch.get(b.matchId) || 0) + (b.batRuns || 0));
    }
  }
  const highestScore = runsByMatch.size ? Math.max(...runsByMatch.values()) : 0;

  let bowlRuns = 0; let bowlLegal = 0; let bowlWickets = 0;
  for (const b of bowlBalls) {
    matchSet.add(b.matchId);
    const ext = String(b.extraType || '').toLowerCase();
    if (!['bye', 'leg-bye'].includes(ext)) bowlRuns += b.runs || 0;
    if (!['wide', 'no-ball'].includes(ext)) bowlLegal += 1;
    if (b.isWicket && !String(b.wicketType || '').toLowerCase().includes('run out')) bowlWickets += 1;
  }

  return {
    matches: matchSet.size,
    batting: {
      runs,
      balls: ballsFaced,
      fours,
      sixes,
      highestScore,
      dismissals: wickets,
      average: wickets > 0 ? Number((runs / wickets).toFixed(2)) : runs,
      strikeRate: ballsFaced > 0 ? Number(((runs / ballsFaced) * 100).toFixed(1)) : 0
    },
    bowling: {
      legalBalls: bowlLegal,
      overs: `${Math.floor(bowlLegal / 6)}.${bowlLegal % 6}`,
      runsConceded: bowlRuns,
      wickets: bowlWickets,
      economy: bowlLegal > 0 ? Number((bowlRuns / (bowlLegal / 6)).toFixed(2)) : 0
    }
  };
}

analyticsRouter.get('/players', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const role = String(req.query.role || '').trim();
    const teamId = String(req.query.teamId || '').trim();
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || '60', 10) || 60));

    const where = {};
    if (q) where.name = { contains: q, mode: 'insensitive' };
    if (role && role !== 'all') where.role = { equals: role, mode: 'insensitive' };
    if (teamId && teamId !== 'all') where.teamId = teamId;

    const players = await prisma.player.findMany({ where, orderBy: [{ teamName: 'asc' }, { name: 'asc' }], take: limit });
    res.json({ players });
  } catch (err) { next(err); }
});

analyticsRouter.get('/players/compare', async (req, res, next) => {
  try {
    const aId = String(req.query.playerA || '');
    const bId = String(req.query.playerB || '');
    if (!aId || !bId) return res.status(400).json({ error: 'Provide playerA and playerB IDs' });
    const [playerA, playerB] = await Promise.all([
      prisma.player.findUnique({ where: { id: aId } }),
      prisma.player.findUnique({ where: { id: bId } })
    ]);
    if (!playerA || !playerB) return res.status(404).json({ error: 'One or both players not found' });
    const [statsA, statsB] = await Promise.all([
      aggregatePlayerStats(playerA.name),
      aggregatePlayerStats(playerB.name)
    ]);
    res.json({
      playerA: { ...playerA, stats: statsA },
      playerB: { ...playerB, stats: statsB }
    });
  } catch (err) { next(err); }
});

analyticsRouter.get('/players/:id', async (req, res, next) => {
  try {
    const player = await prisma.player.findUnique({
      where: { id: req.params.id },
      include: { team: true }
    });
    if (!player) return res.status(404).json({ error: 'Player not found' });
    const stats = await aggregatePlayerStats(player.name);
    res.json({ player, stats });
  } catch (err) { next(err); }
});
