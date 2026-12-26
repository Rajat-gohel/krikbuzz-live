import express from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { authRequired, publicUser, logActivity } from '../auth.js';
import { publishChatReaction } from '../realtime.js';
import { createAndPushNotification } from '../notifications.js';

export const engagementRouter = express.Router();

// Current authenticated user profile
engagementRouter.get('/auth/me', authRequired, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: publicUser(user) });
  } catch (err) { next(err); }
});

// Edit profile + avatar + notification preferences
engagementRouter.put('/profile', authRequired, async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(60).optional(),
      bio: z.string().trim().max(240).nullable().optional(),
      avatarUrl: z.string().trim().max(500).refine(v => !v || v.startsWith('http://') || v.startsWith('https://') || v.startsWith('data:image/'), 'Invalid avatar URL').nullable().optional(),
      favoriteTeam: z.string().trim().max(80).nullable().optional(),
      favoritePlayer: z.string().trim().max(80).nullable().optional(),
      notifPreferences: z.object({
        wickets: z.boolean().optional(),
        reminders: z.boolean().optional(),
        predictions: z.boolean().optional(),
        chat: z.boolean().optional()
      }).optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid profile details', details: parsed.error.flatten() });

    const data = {};
    for (const key of ['name', 'bio', 'avatarUrl', 'favoriteTeam', 'favoritePlayer', 'notifPreferences']) {
      if (parsed.data[key] !== undefined) data[key] = parsed.data[key];
    }

    const updated = await prisma.user.update({ where: { id: req.user.id }, data });
    await logActivity(req.user.id, 'profile_update', { fields: Object.keys(data) });
    res.json({ user: publicUser(updated) });
  } catch (err) { next(err); }
});

// Favorites (teams & players)
engagementRouter.get('/favorites', authRequired, async (req, res, next) => {
  try {
    const favorites = await prisma.userFavorite.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ favorites });
  } catch (err) { next(err); }
});

engagementRouter.post('/favorites', authRequired, async (req, res, next) => {
  try {
    const parsed = z.object({
      entityType: z.enum(['team', 'player']),
      entityId: z.string().trim().min(1).max(80),
      label: z.string().trim().min(1).max(100)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid favorite item' });
    const fav = await prisma.userFavorite.upsert({
      where: { userId_entityType_entityId: { userId: req.user.id, entityType: parsed.data.entityType, entityId: parsed.data.entityId } },
      update: { label: parsed.data.label },
      create: { userId: req.user.id, ...parsed.data }
    });
    await logActivity(req.user.id, `follow_${parsed.data.entityType}`, { label: parsed.data.label });
    res.status(201).json({ favorite: fav });
  } catch (err) { next(err); }
});

engagementRouter.delete('/favorites/:entityType/:entityId', authRequired, async (req, res, next) => {
  try {
    await prisma.userFavorite.deleteMany({
      where: { userId: req.user.id, entityType: req.params.entityType, entityId: req.params.entityId }
    });
    res.json({ removed: true });
  } catch (err) { next(err); }
});

// Match bookmarks
engagementRouter.get('/bookmarks', authRequired, async (req, res, next) => {
  try {
    const bookmarks = await prisma.matchBookmark.findMany({
      where: { userId: req.user.id },
      include: { match: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ bookmarks });
  } catch (err) { next(err); }
});

engagementRouter.post('/bookmarks/:matchId', authRequired, async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.matchId } });
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const bm = await prisma.matchBookmark.upsert({
      where: { userId_matchId: { userId: req.user.id, matchId: req.params.matchId } },
      update: {},
      create: { userId: req.user.id, matchId: req.params.matchId }
    });
    await logActivity(req.user.id, 'bookmark_match', { matchId: req.params.matchId });
    res.status(201).json({ bookmark: bm });
  } catch (err) { next(err); }
});

engagementRouter.delete('/bookmarks/:matchId', authRequired, async (req, res, next) => {
  try {
    await prisma.matchBookmark.deleteMany({ where: { userId: req.user.id, matchId: req.params.matchId } });
    res.json({ removed: true });
  } catch (err) { next(err); }
});

// Match reminders
engagementRouter.get('/reminders', authRequired, async (req, res, next) => {
  try {
    const reminders = await prisma.matchReminder.findMany({
      where: { userId: req.user.id },
      include: { match: true },
      orderBy: { remindAt: 'asc' }
    });
    res.json({ reminders });
  } catch (err) { next(err); }
});

engagementRouter.post('/reminders', authRequired, async (req, res, next) => {
  try {
    const parsed = z.object({
      matchId: z.string().trim().min(1),
      minutesBefore: z.number().int().min(5).max(1440).optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid reminder request' });

    const match = await prisma.match.findUnique({ where: { id: parsed.data.matchId } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const baseTime = match.scheduledAt ? new Date(match.scheduledAt).getTime() : Date.now() + 3600_000;
    const mins = parsed.data.minutesBefore ?? 30;
    const remindAt = new Date(Math.max(Date.now() + 60_000, baseTime - mins * 60_000));

    const reminder = await prisma.matchReminder.upsert({
      where: { userId_matchId: { userId: req.user.id, matchId: match.id } },
      update: { remindAt, sent: false },
      create: { userId: req.user.id, matchId: match.id, remindAt }
    });

    await createAndPushNotification({
      userId: req.user.id,
      title: 'Match Reminder Set',
      body: `Reminder scheduled for ${match.teamA} vs ${match.teamB} (${match.format}).`,
      type: 'reminder',
      matchId: match.id,
      prefKey: 'reminders'
    });
    await logActivity(req.user.id, 'set_reminder', { matchId: match.id });
    res.status(201).json({ reminder });
  } catch (err) { next(err); }
});

engagementRouter.delete('/reminders/:matchId', authRequired, async (req, res, next) => {
  try {
    await prisma.matchReminder.deleteMany({ where: { userId: req.user.id, matchId: req.params.matchId } });
    res.json({ removed: true });
  } catch (err) { next(err); }
});

// Notifications
engagementRouter.get('/notifications', authRequired, async (req, res, next) => {
  try {
    const unreadOnly = req.query.unreadOnly === 'true';
    const where = { userId: req.user.id, ...(unreadOnly ? { read: false } : {}) };
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50 }),
      prisma.notification.count({ where: { userId: req.user.id, read: false } })
    ]);
    res.json({ notifications, unreadCount });
  } catch (err) { next(err); }
});

engagementRouter.patch('/notifications/read-all', authRequired, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({ where: { userId: req.user.id, read: false }, data: { read: true } });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

engagementRouter.patch('/notifications/:id/read', authRequired, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user.id }, data: { read: true } });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

engagementRouter.delete('/notifications/:id', authRequired, async (req, res, next) => {
  try {
    const result = await prisma.notification.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    if (result.count === 0) return res.status(404).json({ error: 'Notification not found' });
    res.json({ removed: true });
  } catch (err) { next(err); }
});

engagementRouter.delete('/notifications', authRequired, async (req, res, next) => {
  try {
    const result = await prisma.notification.deleteMany({ where: { userId: req.user.id } });
    res.json({ removed: result.count });
  } catch (err) { next(err); }
});

engagementRouter.post('/notifications/test', authRequired, async (req, res, next) => {
  try {
    const notification = await createAndPushNotification({
      userId: req.user.id,
      title: 'Live Notification Test',
      body: 'Real-time Krikbuzz Live notifications are connected and working!',
      type: 'info'
    });
    res.status(201).json({ notification });
  } catch (err) { next(err); }
});

// User activity history
engagementRouter.get('/activity', authRequired, async (req, res, next) => {
  try {
    const activities = await prisma.userActivity.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json({ activities });
  } catch (err) { next(err); }
});

// Chat message history (with aggregated emoji reactions)
engagementRouter.get('/matches/:id/chat', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(10, Number.parseInt(req.query.limit || '60', 10) || 60));
    const messages = await prisma.chatMessage.findMany({
      where: { matchId: req.params.id },
      include: {
        user: { select: { id: true, name: true, avatarUrl: true, role: true } },
        reactions: { select: { emoji: true, userId: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
    const formatted = messages.reverse().map(m => {
      const grouped = {};
      for (const r of m.reactions) {
        if (!grouped[r.emoji]) grouped[r.emoji] = { emoji: r.emoji, count: 0, userIds: [] };
        grouped[r.emoji].count += 1;
        grouped[r.emoji].userIds.push(r.userId);
      }
      return {
        id: m.id,
        matchId: m.matchId,
        text: m.text,
        createdAt: m.createdAt,
        user: m.user,
        reactions: Object.values(grouped)
      };
    });
    res.json({ messages: formatted });
  } catch (err) { next(err); }
});

// Toggle emoji reaction on a chat message
engagementRouter.post('/chat/:messageId/react', authRequired, async (req, res, next) => {
  try {
    const parsed = z.object({
      emoji: z.enum(['🔥', '👏', '🎉', '😮', '💔', '🏏', '💯', '😂'])
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Unsupported emoji reaction' });

    const message = await prisma.chatMessage.findUnique({ where: { id: req.params.messageId } });
    if (!message) return res.status(404).json({ error: 'Message not found' });

    const existing = await prisma.chatReaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId: message.id,
          userId: req.user.id,
          emoji: parsed.data.emoji
        }
      }
    });
    if (existing) {
      await prisma.chatReaction.delete({ where: { id: existing.id } });
    } else {
      await prisma.chatReaction.create({
        data: { messageId: message.id, userId: req.user.id, emoji: parsed.data.emoji }
      });
    }

    const allReactions = await prisma.chatReaction.findMany({ where: { messageId: message.id } });
    const grouped = {};
    for (const r of allReactions) {
      if (!grouped[r.emoji]) grouped[r.emoji] = { emoji: r.emoji, count: 0, userIds: [] };
      grouped[r.emoji].count += 1;
      grouped[r.emoji].userIds.push(r.userId);
    }
    const reactionsList = Object.values(grouped);
    publishChatReaction(message.matchId, message.id, reactionsList);
    res.json({ messageId: message.id, reactions: reactionsList });
  } catch (err) { next(err); }
});
