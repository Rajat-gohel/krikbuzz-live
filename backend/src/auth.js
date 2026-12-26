import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from './db.js';

const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
  return process.env.JWT_SECRET;
};

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl || null,
    bio: user.bio || null,
    favoriteTeam: user.favoriteTeam || null,
    favoritePlayer: user.favoritePlayer || null,
    notifPreferences: user.notifPreferences || { wickets: true, reminders: true, predictions: true, chat: false },
    isActive: user.isActive !== false,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt
  };
}

export async function logActivity(userId, action, metadata = null) {
  if (!userId) return;
  await prisma.userActivity.create({ data: { userId, action, metadata } }).catch(() => {});
}

export async function signup(req, res) {
  const parsed = z.object({
    email: z.string().email().transform(v => v.toLowerCase()),
    password: z.string().min(8).max(128),
    name: z.string().trim().min(2).max(60)
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid signup details', details: parsed.error.flatten() });
  }
  const { email, password, name } = parsed.data;
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ error: 'Email already registered' });

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { email, name, passwordHash, role: 'fan', lastLoginAt: new Date() }
  });
  await logActivity(user.id, 'signup', { email });
  await prisma.notification.create({
    data: {
      userId: user.id,
      title: 'Welcome to Krikbuzz Live!',
      body: 'Follow your favorite teams, make predictions, and build your Fantasy XI.',
      type: 'welcome'
    }
  }).catch(() => {});

  const token = jwt.sign({ sub: user.id, role: user.role }, secret(), { expiresIn: '7d' });
  res.status(201).json({ token, user: publicUser(user) });
}

export async function login(req, res) {
  const parsed = z.object({
    email: z.string().email().transform(v => v.toLowerCase()),
    password: z.string().min(1)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid login details' });

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (user.isActive === false) {
    return res.status(403).json({ error: 'Your account has been suspended. Contact an administrator.' });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() }
  });
  await logActivity(user.id, 'login');

  const token = jwt.sign({ sub: updated.id, role: updated.role }, secret(), { expiresIn: '7d' });
  res.json({ token, user: publicUser(updated) });
}

export async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = jwt.verify(token, secret());
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, isActive: true, name: true }
    });
    if (!user || user.isActive === false) {
      return res.status(401).json({ error: 'Session is invalid or account is disabled' });
    }
    req.user = { id: user.id, role: user.role, name: user.name };
    next();
  } catch {
    res.status(401).json({ error: 'Authentication required' });
  }
}

export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return next();
  try {
    const payload = jwt.verify(token, secret());
    req.user = { id: payload.sub, role: payload.role };
  } catch { /* ignore invalid optional token */ }
  next();
}

export function adminRequired(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}
