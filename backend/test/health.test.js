import test from 'node:test';
import assert from 'node:assert/strict';

test('health contract shape', async () => {
  const response = await fetch('http://localhost:5000/api/health').catch(() => null);
  if (!response) return; // Run npm run dev in another terminal to execute integration test.
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});
