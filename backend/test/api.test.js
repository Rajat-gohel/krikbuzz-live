import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const API = 'http://localhost:5000';
const WS_URL = 'ws://localhost:5000';

async function isUp() {
  try {
    const r = await fetch(`${API}/api/health`);
    return r.ok;
  } catch { return false; }
}

test('full API integration: auth, RBAC, matches, analytics, predictions, chat, AI & WebSocket replay', async (t) => {
  if (!(await isUp())) {
    t.skip('Backend server not running on localhost:5000');
    return;
  }

  // 1. Public match endpoints
  const matchesRes = await fetch(`${API}/api/matches`);
  assert.equal(matchesRes.status, 200);
  const matches = await matchesRes.json();
  assert.ok(Array.isArray(matches) && matches.length >= 4);

  const fullRes = await fetch(`${API}/api/matches/ind-aus-t20/full`);
  assert.equal(fullRes.status, 200);
  const full = await fullRes.json();
  assert.ok(full.innings1.batting.length > 0);
  assert.ok(full.innings1.bowling.length > 0);
  assert.equal(full.winProbability.estimated, true);

  const analyticsRes = await fetch(`${API}/api/matches/ind-aus-t20/analytics`);
  assert.equal(analyticsRes.status, 200);
  const analytics = await analyticsRes.json();
  assert.ok(analytics.overComparison.length > 0);

  // 2. Teams, players, compare
  const teamsRes = await fetch(`${API}/api/teams`);
  assert.equal(teamsRes.status, 200);
  const teamsData = await teamsRes.json();
  assert.ok(teamsData.teams.length >= 6);

  const cmpRes = await fetch(`${API}/api/players/compare?playerA=ind-1&playerB=aus-1`);
  assert.equal(cmpRes.status, 200);

  // 3. Quiz & challenges
  const quizRes = await fetch(`${API}/api/quiz`);
  assert.equal(quizRes.status, 200);
  const chRes = await fetch(`${API}/api/challenges`);
  assert.equal(chRes.status, 200);

  // 4. Signup -> Login -> /api/auth/me
  const email = `smoke-${Date.now()}@krikbuzz.test`;
  const signupRes = await fetch(`${API}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Fan', email, password: 'Password@123' })
  });
  assert.equal(signupRes.status, 201);
  const { token } = await signupRes.json();
  assert.ok(token);

  // Duplicate signup blocked (409)
  const dupSignup = await fetch(`${API}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Fan', email, password: 'Password@123' })
  });
  assert.equal(dupSignup.status, 409);

  // Bad password rejected (401)
  const badLogin = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'wrongpassword' })
  });
  assert.equal(badLogin.status, 401);

  // /api/auth/me returns profile
  const meRes = await fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(meRes.status, 200);

  // 5. RBAC: Fan MUST receive 403 on admin endpoints
  const adminOverview = await fetch(`${API}/api/admin/overview`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(adminOverview.status, 403);
  const adminUsers = await fetch(`${API}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(adminUsers.status, 403);

  // 6. Unauthenticated request returns 401
  const noAuthAdmin = await fetch(`${API}/api/admin/overview`);
  assert.equal(noAuthAdmin.status, 401);

  // 7. Match prediction duplicate & deadline validation on upcoming match mi-csk-t20
  const pred1 = await fetch(`${API}/api/matches/mi-csk-t20/match-predictions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ type: 'toss', selection: 'Mumbai Indians' })
  });
  assert.equal(pred1.status, 201);

  const predDup = await fetch(`${API}/api/matches/mi-csk-t20/match-predictions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ type: 'toss', selection: 'Chennai Super Kings' })
  });
  assert.equal(predDup.status, 409);

  // Deadline locked on completed match
  const predLocked = await fetch(`${API}/api/matches/aus-sa-t20-done/match-predictions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ type: 'winner', selection: 'Australia' })
  });
  assert.equal(predLocked.status, 409);

  // 8. Chat send + history fetch
  const chatRes = await fetch(`${API}/api/matches/ind-aus-t20/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ text: 'Great game India!' })
  });
  assert.equal(chatRes.status, 201);
  const chatBody = await chatRes.json();
  assert.ok(chatBody.message.id);

  // Reaction toggle
  const reactRes = await fetch(`${API}/api/chat/${chatBody.message.id}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ emoji: '🔥' })
  });
  assert.equal(reactRes.status, 200);

  // 9. Grounded AI endpoint (works with Gemini OR fallback cleanly)
  const aiRes = await fetch(`${API}/api/ai/matches/ind-aus-t20/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'What is the current score?' })
  });
  assert.equal(aiRes.status, 200);
  const aiData = await aiRes.json();
  assert.ok(typeof aiData.answer === 'string' && aiData.answer.length > 5);

  // 10. WebSocket connect & replay without duplicates
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_URL}/ws?matchId=ind-aus-t20&since=0`);
    const seen = new Set();
    let timer = setTimeout(() => { ws.close(); reject(new Error('WS replay timeout')); }, 6000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'ball') {
        assert.ok(!seen.has(msg.seq), `Duplicate seq received: ${msg.seq}`);
        seen.add(msg.seq);
      }
      if (msg.type === 'connected') {
        clearTimeout(timer);
        assert.ok(seen.size > 0, 'Expected replayed balls');
        ws.close();
        resolve();
      }
    });
    ws.on('error', (err) => { clearTimeout(timer); reject(err); });
  });

  // Clean up test user so DB stays tidy
  const { prisma } = await import('../src/db.js');
  await prisma.user.delete({ where: { email } }).catch(() => {});
  await prisma.$disconnect();
});
