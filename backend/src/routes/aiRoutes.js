import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.js';
import { computeMatchSummary } from '../cricketEngine.js';
import {
  askMatchAssistant,
  generateMatchSummary,
  generatePlayerAnalysis,
  generateTeamComparison,
  generateMatchInsights,
  answerGeneralCricketQuestion,
  commentaryFor
} from '../ai.js';

export const aiRouter = express.Router();

const aiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI rate limit reached (20 requests/min). Please wait a moment.' }
});

aiRouter.use('/ai', aiLimiter);

async function loadMatchContext(matchId) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return null;
  const balls = await prisma.ball.findMany({ where: { matchId }, orderBy: { seq: 'asc' } });
  const summary = computeMatchSummary(match, balls);
  return { match, balls, summary };
}

aiRouter.post('/ai/matches/:id/ask', async (req, res, next) => {
  try {
    const parsed = z.object({ question: z.string().trim().min(3).max(400) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please enter a question (3-400 chars).' });
    const ctx = await loadMatchContext(req.params.id);
    if (!ctx) return res.status(404).json({ error: 'Match not found' });
    const result = await askMatchAssistant({ question: parsed.data.question, ...ctx });
    res.json({ ...result, matchId: ctx.match.id });
  } catch (err) { next(err); }
});

aiRouter.post('/ai/matches/:id/summary', async (req, res, next) => {
  try {
    const ctx = await loadMatchContext(req.params.id);
    if (!ctx) return res.status(404).json({ error: 'Match not found' });
    const postMatch = ctx.match.status === 'completed' || Boolean(req.body?.postMatch);
    const result = await generateMatchSummary({ ...ctx, postMatch });
    res.json({ ...result, postMatch, matchId: ctx.match.id });
  } catch (err) { next(err); }
});

aiRouter.post('/ai/matches/:id/post-match', async (req, res, next) => {
  try {
    const ctx = await loadMatchContext(req.params.id);
    if (!ctx) return res.status(404).json({ error: 'Match not found' });
    const result = await generateMatchSummary({ ...ctx, postMatch: true });
    res.json({ ...result, matchId: ctx.match.id });
  } catch (err) { next(err); }
});

aiRouter.post('/ai/matches/:id/player-analysis', async (req, res, next) => {
  try {
    const parsed = z.object({ playerName: z.string().trim().min(1).max(80) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Provide a valid playerName' });
    const ctx = await loadMatchContext(req.params.id);
    if (!ctx) return res.status(404).json({ error: 'Match not found' });
    const allBat = [...ctx.summary.innings1.batting, ...(ctx.summary.innings2?.batting || [])];
    const allBowl = [...ctx.summary.innings1.bowling, ...(ctx.summary.innings2?.bowling || [])];
    const battingStats = allBat.find(b => b.name.toLowerCase() === parsed.data.playerName.toLowerCase()) || null;
    const bowlingStats = allBowl.find(b => b.name.toLowerCase() === parsed.data.playerName.toLowerCase()) || null;
    const result = await generatePlayerAnalysis({ playerName: parsed.data.playerName, battingStats, bowlingStats, match: ctx.match });
    res.json({ ...result, battingStats, bowlingStats, playerName: parsed.data.playerName });
  } catch (err) { next(err); }
});

aiRouter.post('/ai/matches/:id/compare-teams', async (req, res, next) => {
  try {
    const ctx = await loadMatchContext(req.params.id);
    if (!ctx) return res.status(404).json({ error: 'Match not found' });
    const result = await generateTeamComparison(ctx);
    res.json({ ...result, matchId: ctx.match.id });
  } catch (err) { next(err); }
});

aiRouter.post('/ai/matches/:id/insights', async (req, res, next) => {
  try {
    const ctx = await loadMatchContext(req.params.id);
    if (!ctx) return res.status(404).json({ error: 'Match not found' });
    const result = await generateMatchInsights(ctx);
    res.json({ ...result, matchId: ctx.match.id });
  } catch (err) { next(err); }
});

aiRouter.post('/ai/matches/:id/commentary', async (req, res, next) => {
  try {
    const ctx = await loadMatchContext(req.params.id);
    if (!ctx) return res.status(404).json({ error: 'Match not found' });
    const last = ctx.balls.at(-1);
    if (!last) return res.json({ content: 'Waiting for the first delivery.', source: 'database-fallback', aiGenerated: false });
    const line = await commentaryFor(last);
    res.json({ content: line, ball: last, source: 'gemini-commentary', aiGenerated: true });
  } catch (err) { next(err); }
});

aiRouter.post('/ai/question', async (req, res, next) => {
  try {
    const parsed = z.object({ question: z.string().trim().min(3).max(400) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please enter a valid cricket question.' });
    const result = await answerGeneralCricketQuestion(parsed.data.question);
    res.json(result);
  } catch (err) { next(err); }
});
