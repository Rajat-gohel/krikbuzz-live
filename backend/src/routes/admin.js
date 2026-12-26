import express from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { authRequired, adminRequired, publicUser } from '../auth.js';
import { getActiveConnectionCount, publishMatchStatus } from '../realtime.js';
import { broadcastToAllUsers } from '../notifications.js';
import { resetMatchData } from '../simulator.js';
import { scoreMatchPredictions } from '../match.js';

export const adminRouter = express.Router();

// Every route under /api/admin requires BOTH valid JWT and admin role verified on the backend.
adminRouter.use('/admin', authRequired, adminRequired);

async function audit(adminId, action, targetType, targetId = null, details = null) {
  await prisma.adminAuditLog.create({
    data: { adminId, action, targetType, targetId, details }
  }).catch(() => {});
}

// 1. Admin dashboard overview KPIs
adminRouter.get('/admin/overview', async (_req, res, next) => {
  try {
    const [
      usersCount,
      activeUsers,
      adminCount,
      matchesCount,
      liveMatches,
      ballsCount,
      predictionsCount,
      matchPredictionsCount,
      chatCount,
      quizAttemptsCount,
      fantasyCount
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.count({ where: { role: 'admin' } }),
      prisma.match.count(),
      prisma.match.count({ where: { status: 'live' } }),
      prisma.ball.count(),
      prisma.prediction.count(),
      prisma.matchPrediction.count(),
      prisma.chatMessage.count(),
      prisma.quizAttempt.count(),
      prisma.fantasyTeam.count()
    ]);

    res.json({
      kpis: {
        usersCount,
        activeUsers,
        adminCount,
        matchesCount,
        liveMatches,
        ballsCount,
        totalPredictions: predictionsCount + matchPredictionsCount,
        chatCount,
        quizAttemptsCount,
        fantasyCount,
        activeWebSockets: getActiveConnectionCount()
      }
    });
  } catch (err) { next(err); }
});

// 2. User management with search & role/status filters + pagination
adminRouter.get('/admin/users', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const role = String(req.query.role || 'all').toLowerCase();
    const status = String(req.query.status || 'all').toLowerCase();
    const page = Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(50, Math.max(5, Number.parseInt(req.query.limit || '20', 10) || 20));

    const where = {};
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } }
      ];
    }
    if (role === 'admin' || role === 'fan') where.role = role;
    if (status === 'active') where.isActive = true;
    if (status === 'suspended') where.isActive = false;

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { _count: { select: { predictions: true, matchPredictions: true, messages: true, quizAttempts: true } } }
      })
    ]);

    res.json({
      total,
      page,
      pages: Math.ceil(total / limit),
      users: users.map(u => ({ ...publicUser(u), counts: u._count }))
    });
  } catch (err) { next(err); }
});

// 3. Role management & account status toggle
adminRouter.patch('/admin/users/:id/role', async (req, res, next) => {
  try {
    const parsed = z.object({ role: z.enum(['fan', 'admin']) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Role must be fan or admin' });
    if (req.params.id === req.user.id && parsed.data.role !== 'admin') {
      return res.status(400).json({ error: 'Cannot remove your own admin role' });
    }
    const updated = await prisma.user.update({ where: { id: req.params.id }, data: { role: parsed.data.role } });
    await audit(req.user.id, 'update_role', 'user', updated.id, { email: updated.email, role: updated.role });
    res.json({ user: publicUser(updated) });
  } catch (err) { next(err); }
});

adminRouter.patch('/admin/users/:id/status', async (req, res, next) => {
  try {
    const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });
    if (req.params.id === req.user.id && !parsed.data.isActive) {
      return res.status(400).json({ error: 'Cannot suspend your own account' });
    }
    const updated = await prisma.user.update({ where: { id: req.params.id }, data: { isActive: parsed.data.isActive } });
    await audit(req.user.id, updated.isActive ? 'reactivate_user' : 'suspend_user', 'user', updated.id, { email: updated.email });
    res.json({ user: publicUser(updated) });
  } catch (err) { next(err); }
});

// 4. Match management (create, update status/result, reset)
adminRouter.post('/admin/matches', async (req, res, next) => {
  try {
    const parsed = z.object({
      id: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/i, 'Match ID must be alphanumeric with hyphens'),
      teamA: z.string().trim().min(2).max(60),
      teamB: z.string().trim().min(2).max(60),
      format: z.enum(['T20', 'ODI', 'Test']).default('T20'),
      category: z.enum(['international', 'domestic']).default('international'),
      status: z.enum(['upcoming', 'live', 'completed']).default('upcoming'),
      venue: z.string().trim().max(120).optional(),
      seriesName: z.string().trim().max(120).optional(),
      maxOvers: z.number().int().min(1).max(90).optional(),
      scheduledAt: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid match details' });

    const d = parsed.data;
    const defaultOvers = d.format === 'ODI' ? 50 : d.format === 'Test' ? 90 : 20;
    const match = await prisma.match.create({
      data: {
        id: d.id.toLowerCase(),
        teamA: d.teamA,
        teamB: d.teamB,
        format: d.format,
        category: d.category,
        status: d.status,
        venue: d.venue || null,
        seriesName: d.seriesName || null,
        maxOvers: d.maxOvers || defaultOvers,
        scheduledAt: d.scheduledAt ? new Date(d.scheduledAt) : new Date()
      }
    });
    await audit(req.user.id, 'create_match', 'match', match.id, { teamA: match.teamA, teamB: match.teamB, format: match.format });
    res.status(201).json({ match });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'A match with that ID already exists' });
    next(err);
  }
});

adminRouter.patch('/admin/matches/:id', async (req, res, next) => {
  try {
    const parsed = z.object({
      status: z.enum(['upcoming', 'live', 'completed']).optional(),
      tossWinner: z.string().trim().max(60).nullable().optional(),
      tossDecision: z.enum(['bat', 'bowl']).nullable().optional(),
      winner: z.string().trim().max(60).nullable().optional(),
      resultText: z.string().trim().max(160).nullable().optional(),
      venue: z.string().trim().max(120).optional(),
      currentInnings: z.number().int().min(1).max(2).optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid match update' });

    const data = { ...parsed.data };
    if (data.status === 'completed') data.completedAt = new Date();
    const updated = await prisma.match.update({ where: { id: req.params.id }, data });
    publishMatchStatus(updated.id, { status: updated.status, winner: updated.winner, resultText: updated.resultText, currentInnings: updated.currentInnings });
    await scoreMatchPredictions(updated.id, updated);
    await audit(req.user.id, 'update_match', 'match', updated.id, parsed.data);
    res.json({ match: updated });
  } catch (err) { next(err); }
});

adminRouter.post('/admin/matches/:id/reset', async (req, res, next) => {
  try {
    const updated = await resetMatchData(req.params.id);
    if (!updated) return res.status(404).json({ error: 'Match not found' });
    await audit(req.user.id, 'reset_match', 'match', updated.id, { note: 'Cleared balls & over predictions' });
    res.json({ match: updated });
  } catch (err) { next(err); }
});

// 5. User activity overview
adminRouter.get('/admin/activity', async (_req, res, next) => {
  try {
    const activities = await prisma.userActivity.findMany({
      include: { user: { select: { id: true, name: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 60
    });
    res.json({ activities });
  } catch (err) { next(err); }
});

// 6. Reports & platform analytics
adminRouter.get('/admin/reports', async (_req, res, next) => {
  try {
    const [formatGroups, statusGroups, categoryGroups, topChatMatches, activityGroups] = await Promise.all([
      prisma.match.groupBy({ by: ['format'], _count: { id: true } }),
      prisma.match.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.match.groupBy({ by: ['category'], _count: { id: true } }),
      prisma.chatMessage.groupBy({ by: ['matchId'], _count: { id: true }, orderBy: { _count: { id: 'desc' } }, take: 5 }),
      prisma.userActivity.groupBy({ by: ['action'], _count: { id: true }, orderBy: { _count: { id: 'desc' } }, take: 10 })
    ]);

    res.json({
      matchesByFormat: formatGroups.map(g => ({ label: g.format, count: g._count.id })),
      matchesByStatus: statusGroups.map(g => ({ label: g.status, count: g._count.id })),
      matchesByCategory: categoryGroups.map(g => ({ label: g.category, count: g._count.id })),
      topChatMatches: topChatMatches.map(g => ({ matchId: g.matchId, count: g._count.id })),
      topActions: activityGroups.map(g => ({ action: g.action, count: g._count.id }))
    });
  } catch (err) { next(err); }
});

// 7. Admin action history (audit logs)
adminRouter.get('/admin/audit-logs', async (_req, res, next) => {
  try {
    const logs = await prisma.adminAuditLog.findMany({
      include: { admin: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 80
    });
    res.json({ logs });
  } catch (err) { next(err); }
});

// 8. Admin broadcast notification to all active users
adminRouter.post('/admin/notifications/broadcast', async (req, res, next) => {
  try {
    const parsed = z.object({
      title: z.string().trim().min(2).max(100),
      body: z.string().trim().min(3).max(300),
      type: z.enum(['announcement', 'match', 'info']).default('announcement'),
      matchId: z.string().trim().optional().nullable()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid broadcast payload' });

    const count = await broadcastToAllUsers({
      title: parsed.data.title,
      body: parsed.data.body,
      type: parsed.data.type,
      matchId: parsed.data.matchId || null
    });
    await audit(req.user.id, 'broadcast_notification', 'notification', parsed.data.matchId || 'all', { title: parsed.data.title, recipients: count });
    res.status(201).json({ sent: count });
  } catch (err) { next(err); }
});
