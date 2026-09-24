const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');

let server;
let baseUrl;

test.before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await fetch(`${baseUrl}/api/reset`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
});

test.after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await response.json();
  return { response, body };
}

test('serves the dashboard and exposes the TigerGraph adapter status', async () => {
  const { response, body } = await request('/api/dashboard');
  assert.equal(response.status, 200);
  assert.equal(body.cases.length, 20);
  assert.equal(body.metrics.open, 16);

  const config = await request('/api/config');
  assert.equal(config.response.status, 200);
  assert.equal(config.body.tigerGraph.mode, 'local-mock');
  assert.ok(config.body.tigerGraph.mcpTools.length >= 4);

  const exportResponse = await fetch(`${baseUrl}/api/cases/export-all`);
  assert.equal(exportResponse.status, 200);
  assert.match(exportResponse.headers.get('content-disposition'), /attachment/);
});

test('API progresses a case from investigation to approved containment', async () => {
  const run = await request('/api/cases/HHGOA-2401/run', { method: 'POST', body: '{}' });
  assert.equal(run.response.status, 200);
  assert.equal(run.body.case.nextAction.type, 'request_device_verification');

  const requestEvidence = await request('/api/cases/HHGOA-2401/evidence', {
    method: 'POST',
    body: JSON.stringify({ operation: 'request' }),
  });
  assert.equal(requestEvidence.response.status, 200);
  assert.equal(requestEvidence.body.case.pendingEvidence.status, 'requested');

  const receive = await request('/api/cases/HHGOA-2401/evidence', {
    method: 'POST',
    body: JSON.stringify({ operation: 'receive' }),
  });
  assert.equal(receive.response.status, 200);
  assert.equal(receive.body.case.status, 'action_ready');
  assert.equal(receive.body.case.nextAction.type, 'block_card');

  const held = await request('/api/cases/HHGOA-2401/action', {
    method: 'POST',
    body: JSON.stringify({ approved: false }),
  });
  assert.equal(held.response.status, 200);
  assert.equal(held.body.changed, false);
  assert.equal(held.body.case.status, 'pending_approval');

  const approved = await request('/api/cases/HHGOA-2401/action', {
    method: 'POST',
    body: JSON.stringify({ approved: true }),
  });
  assert.equal(approved.response.status, 200);
  assert.equal(approved.body.changed, true);
  assert.equal(approved.body.case.status, 'resolved');

  const memory = await request('/api/memory');
  assert.equal(memory.response.status, 200);
  assert.ok(memory.body.events.some((event) => event.title.includes('Account takeover')));
});
