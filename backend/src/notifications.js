import { prisma } from './db.js';
import { publishNotification, broadcastNotification } from './realtime.js';

let reminderTimer = null;

function isPreferenceEnabled(notifPreferences, prefKey) {
  if (!prefKey) return true;
  if (!notifPreferences || typeof notifPreferences !== 'object') {
    return prefKey !== 'chat'; // wickets, reminders, predictions default ON
  }
  if (typeof notifPreferences[prefKey] === 'boolean') {
    return notifPreferences[prefKey];
  }
  return prefKey !== 'chat';
}

export async function createAndPushNotification({
  userId,
  title,
  body,
  type = 'info',
  matchId = null,
  prefKey = null
}) {
  if (!userId || !title || !body) return null;

  try {
    if (prefKey) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { isActive: true, notifPreferences: true }
      });
      if (!user || user.isActive === false) return null;
      if (!isPreferenceEnabled(user.notifPreferences, prefKey)) return null;
    }

    const notification = await prisma.notification.create({
      data: { userId, title, body, type, matchId, read: false }
    });
    publishNotification(userId, notification);
    return notification;
  } catch (err) {
    console.error('Notification error:', err.message);
    return null;
  }
}

export async function notifyMatchSubscribers(matchId, { title, body, type = 'match', prefKey = 'wickets' }) {
  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, teamA: true, teamB: true }
    });
    if (!match) return 0;

    const [bookmarks, reminders, favorites] = await Promise.all([
      prisma.matchBookmark.findMany({ where: { matchId }, select: { userId: true } }),
      prisma.matchReminder.findMany({ where: { matchId }, select: { userId: true } }),
      prisma.userFavorite.findMany({
        where: {
          entityType: 'team',
          OR: [
            { label: { equals: match.teamA, mode: 'insensitive' } },
            { label: { equals: match.teamB, mode: 'insensitive' } }
          ]
        },
        select: { userId: true }
      })
    ]);

    const userIds = new Set([
      ...bookmarks.map(b => b.userId),
      ...reminders.map(r => r.userId),
      ...favorites.map(f => f.userId)
    ]);

    let sent = 0;
    for (const userId of userIds) {
      const n = await createAndPushNotification({ userId, title, body, type, matchId, prefKey });
      if (n) sent += 1;
    }
    return sent;
  } catch (err) {
    console.error('Subscriber notification error:', err.message);
    return 0;
  }
}

export async function broadcastToAllUsers({ title, body, type = 'announcement', matchId = null }) {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true }
  });
  if (!users.length) return 0;

  const created = await Promise.all(
    users.map(u =>
      prisma.notification.create({
        data: { userId: u.id, title, body, type, matchId, read: false }
      }).catch(() => null)
    )
  );
  const valid = created.filter(Boolean);
  for (const n of valid) {
    publishNotification(n.userId, n);
  }
  return valid.length;
}

export async function processDueReminders() {
  try {
    const due = await prisma.matchReminder.findMany({
      where: { sent: false, remindAt: { lte: new Date() } },
      include: { match: true }
    });
    for (const r of due) {
      // Mark sent first to avoid duplicate pushes on slow ticks
      await prisma.matchReminder.update({ where: { id: r.id }, data: { sent: true } });
      await createAndPushNotification({
        userId: r.userId,
        title: `Match Starting Soon: ${r.match.teamA} vs ${r.match.teamB}`,
        body: `${r.match.format} fixture at ${r.match.venue || 'match venue'} is coming up. Open Krikbuzz Live now!`,
        type: 'reminder',
        matchId: r.matchId,
        prefKey: 'reminders'
      });
    }
    return due.length;
  } catch (err) {
    console.error('Reminder dispatcher error:', err.message);
    return 0;
  }
}

export function startReminderDispatcher() {
  if (reminderTimer) return;
  // Run once soon after startup, then every 30s
  setTimeout(() => processDueReminders(), 3000);
  reminderTimer = setInterval(() => processDueReminders(), 30_000);
  console.log('Reminder notification dispatcher started (every 30s)');
}

export function stopReminderDispatcher() {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
}

export { broadcastNotification };
