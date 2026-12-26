import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const API = 'http://localhost:5000';
const WS_URL = 'ws://localhost:5000';

async function isUp() {
  try { return (await fetch(`${API}/api/health`)).ok; }
  catch { return false; }
}

test('end-to-end notifications: WS auth, live push, unread filter, mark read, delete, clear, RBAC', async (t) => {
  if (!(await isUp())) { t.skip('Backend not running'); return; }

  const email = `notif-${Date.now()}@krikbuzz.test`;
  const signup = await fetch(`${API}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Notif Tester', email, password: 'Password@123' })
  });
  assert.equal(signup.status, 201);
  const { token } = await signup.json();

  // Verify admin broadcast is forbidden (403) for regular fan
  const badBroadcast = await fetch(`${API}/api/admin/notifications/broadcast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title: 'Hi', body: 'Blocked broadcast' })
  });
  assert.equal(badBroadcast.status, 403);

  // Connect WebSocket, authenticate with JWT, and verify live push when POST /api/notifications/test runs
  const receivedPush = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=999999`);
    const timer = setTimeout(() => { ws.close(); reject(new Error('WS notification push timed out')); }, 6000);
    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'auth', token }));
    });
    ws.on('message', async (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'auth_ok') {
        const res = await fetch(`${API}/api/notifications/test`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(res.status, 201);
      } else if (msg.type === 'notification') {
        clearTimeout(timer);
        ws.close();
        resolve(msg.notification);
      }
    });
    ws.on('error', (err) => { clearTimeout(timer); reject(err); });
  });

  assert.equal(receivedPush.title, 'Live Notification Test');
  assert.equal(receivedPush.read, false);

  // Unread filter
  const unreadRes = await fetch(`${API}/api/notifications?unreadOnly=true`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(unreadRes.status, 200);
  const unreadData = await unreadRes.json();
  assert.ok(unreadData.unreadCount >= 1);
  assert.ok(unreadData.notifications.some(n => n.id === receivedPush.id));

  // Mark single read
  const readRes = await fetch(`${API}/api/notifications/${receivedPush.id}/read`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(readRes.status, 200);

  // Delete single notification
  const delRes = await fetch(`${API}/api/notifications/${receivedPush.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(delRes.status, 200);

  // Clear all remaining notifications (welcome notification)
  const clearRes = await fetch(`${API}/api/notifications`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(clearRes.status, 200);

  const afterClear = await fetch(`${API}/api/notifications`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const afterData = await afterClear.json();
  assert.equal(afterData.notifications.length, 0);
  assert.equal(afterData.unreadCount, 0);

  // Clean up test user
  const { prisma } = await import('../src/db.js');
  await prisma.user.delete({ where: { email } }).catch(() => {});
  await prisma.$disconnect();
});
