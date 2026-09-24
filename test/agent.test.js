const test = require('node:test');
const assert = require('node:assert/strict');
const { createSeedState } = require('../src/seed');
const {
  buildCaseRecord,
  executeAction,
  receiveEvidence,
  requestEvidence,
  runInvestigation,
} = require('../src/agent');

test('seed contains 20 benchmark-shaped cases and explicit next actions', () => {
  const state = createSeedState();
  assert.equal(state.cases.length, 20);
  assert.ok(state.cases.every((item) => item.id.startsWith('HHGOA-')));
  assert.ok(state.cases.every((item) => item.nextAction?.type));
  assert.ok(state.cases.every((item) => item.network?.nodes.length >= 2));
});

test('investigation adds connected evidence and keeps uncertainty visible', () => {
  const state = createSeedState();
  const caseData = state.cases[0];
  const initialConfidence = caseData.risk.confidence;
  const initialEvidenceCount = caseData.evidence.length;

  const result = runInvestigation(caseData, state.cases);

  assert.equal(result.graphWrite.ok, true);
  assert.equal(caseData.agentRun, true);
  assert.ok(caseData.evidence.length > initialEvidenceCount);
  assert.ok(caseData.risk.confidence > initialConfidence);
  assert.equal(caseData.writtenToGraph, true);
  assert.equal(caseData.nextAction.type, 'request_device_verification');
  assert.match(caseData.summary, /current confidence/i);
});

test('controlled evidence request progresses the case to an approval-gated action', () => {
  const state = createSeedState();
  const caseData = state.cases[0];
  runInvestigation(caseData, state.cases);
  requestEvidence(caseData);

  assert.equal(caseData.status, 'awaiting_evidence');
  assert.equal(caseData.pendingEvidence.status, 'requested');
  assert.equal(caseData.nextAction.type, 'request_device_verification');

  receiveEvidence(caseData);
  assert.equal(caseData.pendingEvidence, null);
  assert.equal(caseData.status, 'action_ready');
  assert.equal(caseData.nextAction.type, 'block_card');
  assert.ok(caseData.risk.confidence >= 0.8);
});

test('approval guard prevents an unapproved containment action', () => {
  const state = createSeedState();
  const caseData = state.cases[0];
  runInvestigation(caseData, state.cases);
  requestEvidence(caseData);
  receiveEvidence(caseData);

  const held = executeAction(caseData, 'block_card', { approved: false, actorRole: 'agent' });
  assert.equal(held.changed, false);
  assert.equal(caseData.status, 'pending_approval');
  assert.equal(caseData.nextAction.status, 'pending_approval');

  const executed = executeAction(caseData, 'block_card', { approved: true, actorRole: 'Fraud Ops Lead' });
  assert.equal(executed.changed, true);
  assert.equal(caseData.status, 'resolved');
  assert.equal(caseData.outcome, 'contained');
  assert.equal(caseData.writtenToGraph, true);
});

test('case record export includes evidence, policy context, decisions, and audit trail', () => {
  const state = createSeedState();
  const caseData = state.cases[2];
  runInvestigation(caseData, state.cases);
  const record = buildCaseRecord(caseData, state.cases);

  assert.equal(record.schemaVersion, 'trace.case-record.v1');
  assert.equal(record.case.id, caseData.id);
  assert.ok(record.evidence.length > 0);
  assert.ok(record.internalInvestigation.graphContext.nodes.length > 0);
  assert.ok(record.internalInvestigation.policyContext.length > 0);
  assert.ok(record.auditTrail.length >= 2);
  assert.ok(record.recommendedAction);
});
