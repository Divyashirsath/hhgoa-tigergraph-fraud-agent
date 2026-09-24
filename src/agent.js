const {
  evaluateAction,
  getAction,
  getPolicy,
} = require('./policies');
const {
  retrieveCaseMemory,
  retrieveEvidence,
  retrievePolicyContext,
} = require('./graphrag');
const {
  queryInvestigationContext,
  writeCaseRecord,
} = require('./tigergraph');

const nowIso = () => new Date().toISOString();
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const round = (value, digits = 2) => Number(Number(value).toFixed(digits));

function riskLevel(score) {
  if (score >= 0.85) return 'critical';
  if (score >= 0.65) return 'high';
  if (score >= 0.4) return 'medium';
  return 'low';
}

function addTimeline(caseData, event) {
  caseData.timeline = caseData.timeline || [];
  caseData.timeline.push({
    id: `${caseData.id}-T${caseData.timeline.length + 1}`,
    at: event.at || nowIso(),
    actor: event.actor || 'TRACE agent',
    event: event.event,
    detail: event.detail,
    tone: event.tone || 'blue',
  });
}

function addEvidence(caseData, evidence) {
  caseData.evidence = caseData.evidence || [];
  const exists = caseData.evidence.some((item) => item.id === evidence.id || item.title === evidence.title);
  if (exists) return false;
  caseData.evidence.push({
    id: evidence.id || `${caseData.id}-E${String(caseData.evidence.length + 1).padStart(2, '0')}`,
    observedAt: nowIso(),
    weight: evidence.confidence >= 0.8 ? 'high' : evidence.confidence >= 0.6 ? 'medium' : 'low',
    retrievalMethod: 'GraphRAG · connected context',
    ...evidence,
  });
  return true;
}

function recommendedEvidenceType(caseData) {
  if (caseData.pendingEvidence?.type) return caseData.pendingEvidence.type;
  if (caseData.suspectedPattern === 'account_takeover') return 'request_device_verification';
  if (caseData.suspectedPattern === 'card_testing') return 'request_velocity_check';
  if (caseData.suspectedPattern === 'synthetic_identity') return 'request_identity_review';
  if (caseData.suspectedPattern === 'friendly_fraud') return 'request_customer_confirmation';
  return 'step_up_auth';
}

function evidenceAction(type) {
  return type || 'step_up_auth';
}

function assessCase(caseData) {
  const evidence = caseData.evidence || [];
  const evidenceAverage = evidence.length
    ? evidence.reduce((sum, item) => sum + Number(item.confidence || 0), 0) / evidence.length
    : 0;
  const hasDevice = evidence.some((item) => item.kind === 'device');
  const hasGraphPath = evidence.some((item) => Array.isArray(item.graphPath) && item.graphPath.length > 1);
  const hasMemory = evidence.some((item) => item.kind === 'case-memory');
  const receivedBonus = caseData.nextEvidenceResult ? 0.05 : 0;
  const pendingPenalty = caseData.pendingEvidence && caseData.pendingEvidence.status !== 'received' ? -0.08 : 0;
  const agentBonus = caseData.agentRun ? 0.1 : 0;
  const calculated = caseData.agentRun
    ? clamp(caseData.risk.confidence + agentBonus + receivedBonus + pendingPenalty + (hasGraphPath ? 0.03 : 0))
    : clamp(caseData.risk.confidence);

  const confidence = round(clamp(Math.max(calculated, evidenceAverage * 0.72 + (hasDevice ? 0.08 : 0) + (hasMemory ? 0.04 : 0))));
  const score = round(clamp(caseData.risk.score * 0.72 + confidence * 0.28));
  const uncertainty = confidence >= 0.8 ? 'Low' : confidence >= 0.62 ? 'Medium' : 'High';
  const status = caseData.status === 'resolved'
    ? 'resolved'
    : confidence >= 0.8
      ? 'action_ready'
      : caseData.pendingEvidence?.status === 'requested'
        ? 'awaiting_evidence'
        : 'investigating';

  caseData.risk = {
    ...caseData.risk,
    score,
    level: riskLevel(score),
    confidence,
    uncertainty,
  };
  caseData.status = status;

  const evidenceSummary = evidence.length
    ? `${evidence.length} evidence items`
    : 'no evidence items';
  const uncertaintyText = uncertainty === 'High'
    ? 'The leading hypothesis remains provisional because corroboration is incomplete.'
    : uncertainty === 'Medium'
      ? 'Some independent signals corroborate the hypothesis, but one controlled check is still valuable.'
      : 'Independent graph and behavior signals provide enough confidence for a policy-gated decision.';

  caseData.findings = [
    {
      id: `${caseData.id}-F1`,
      title: `${caseData.suspectedPatternLabel} is the leading hypothesis`,
      confidence,
      status: confidence >= 0.8 ? 'corroborated' : 'provisional',
      explanation: `${uncertaintyText} The case currently contains ${evidenceSummary}; connected context was retrieved before this assessment.`,
    },
  ];

  return { confidence, score, uncertainty, status };
}

function buildRecommendation(caseData) {
  const confidence = caseData.risk.confidence;
  const score = caseData.risk.score;
  if (caseData.status === 'resolved' && caseData.outcome && caseData.nextAction) {
    return { ...caseData.nextAction, status: 'executed' };
  }
  let type;
  let rationale;
  let description;

  if (caseData.status === 'resolved' && caseData.outcome === 'cleared') {
    type = 'allow_transaction';
    rationale = 'The investigation has a benign explanation with high confidence and no contradictory graph evidence.';
    description = 'Allow the disputed authorization and retain a monitoring flag.';
  } else if (confidence < 0.7) {
    type = evidenceAction(recommendedEvidenceType(caseData));
    rationale = `Confidence is ${Math.round(confidence * 100)}%; an approved, reversible evidence step is safer than taking an irreversible payment action.`;
    description = 'Request one narrowly scoped verification and update the assessment when the response arrives.';
  } else if (score >= 0.85 && confidence >= 0.8) {
    type = 'block_card';
    rationale = `Risk is ${Math.round(score * 100)}% with ${Math.round(confidence * 100)}% confidence across independent graph, identity, and behavior signals.`;
    description = 'Contain the card, preserve the evidence, and route the decision to Fraud Ops.';
  } else if (score >= 0.65 && confidence >= 0.75) {
    type = 'step_up_auth';
    rationale = 'The signal is elevated and corroborated, but an additional customer authentication step can reduce unnecessary disruption.';
    description = 'Request step-up authentication while monitoring the linked account cluster.';
  } else if (score < 0.5 && confidence >= 0.8) {
    type = 'allow_transaction';
    rationale = 'The activity is low risk relative to the customer baseline and the evidence supports a benign explanation.';
    description = 'Allow the transaction and continue passive monitoring.';
  } else {
    type = 'monitor_account';
    rationale = 'The current evidence is mixed; passive monitoring preserves optionality while the case is reviewed.';
    description = 'Place the account under enhanced monitoring and escalate if new signals arrive.';
  }

  const action = getAction(type) || getAction('escalate_analyst');
  return {
    id: `${caseData.id}-A${Date.now().toString().slice(-4)}`,
    type,
    label: action.label,
    description,
    rationale,
    approvalRoute: action.approvalRoute,
    requiresApproval: action.requiresApproval,
    status: 'recommended',
    createdAt: nowIso(),
  };
}

function runInvestigation(caseData, allCases = []) {
  const firstRun = !caseData.agentRun;
  caseData.agentRun = true;
  caseData.graphQuery = queryInvestigationContext(caseData).algorithm
    ? {
      algorithm: queryInvestigationContext(caseData).algorithm,
      depth: 4,
      nodesQueried: caseData.network.nodes.length,
      pathsFound: Math.max(2, caseData.network.edges.length - 1),
    }
    : caseData.graphQuery;

  if (firstRun) {
    addEvidence(caseData, {
      id: `${caseData.id}-E90`,
      kind: 'graph',
      category: 'Knowledge graph',
      title: 'Expanded traversal found a coherent fraud pattern',
      source: 'TigerGraph MCP · find_shared_fraud_entities',
      excerpt: `A bounded four-hop traversal linked the customer, card, device, and merchant to ${caseData.network.nodes.length} relevant entities. No unrelated customer cluster was included.`,
      confidence: 0.84,
      graphPath: [caseData.customerId, 'Card', 'Device', 'Merchant', 'Case'],
      facts: ['Four-hop traversal', 'Weighted edge scores', 'Negative-path filtering'],
    });
    addEvidence(caseData, {
      id: `${caseData.id}-E91`,
      kind: 'analysis',
      category: 'Pattern analysis',
      title: `Connected evidence supports ${caseData.suspectedPatternLabel.toLowerCase()}`,
      source: 'TRACE agent · GraphRAG synthesis',
      excerpt: `The strongest independent signals converge on ${caseData.suspectedPatternLabel.toLowerCase()}; the assessment retains uncertainty until the controlled check is complete.`,
      confidence: 0.79,
      facts: ['Synthesis over retrieved context', 'Pattern match', 'Uncertainty retained'],
    });
    addTimeline(caseData, {
      actor: 'TRACE agent',
      event: 'Investigation run',
      detail: `Traversed ${caseData.network.nodes.length} graph entities and synthesized ${caseData.evidence.length} evidence items.`,
      tone: 'purple',
    });
  }

  const assessment = assessCase(caseData);
  caseData.nextAction = buildRecommendation(caseData);
  caseData.summary = `The agent reviewed ${caseData.evidence.length} connected evidence items for a $${caseData.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} authorization at ${caseData.merchant}. Current confidence is ${Math.round(caseData.risk.confidence * 100)}% and the next step is ${caseData.nextAction.label.toLowerCase()}.`;
  caseData.updatedAt = nowIso();
  caseData.writtenToGraph = true;
  caseData.memoryMatches = retrieveCaseMemory(caseData, allCases).map(({ case: prior, score }) => ({
    caseId: prior.id,
    customerName: prior.customerName,
    pattern: prior.suspectedPatternLabel,
    outcome: prior.outcome || prior.status,
    score,
    reason: score >= 0.7 ? 'Same typology and connected entity' : 'Similar evidence profile',
  }));

  addTimeline(caseData, {
    actor: 'TRACE agent',
    event: 'Assessment updated',
    detail: `Risk ${Math.round(caseData.risk.score * 100)}% · confidence ${Math.round(caseData.risk.confidence * 100)}% · uncertainty ${assessment.uncertainty.toLowerCase()}.`,
    tone: assessment.uncertainty === 'Low' ? 'green' : 'orange',
  });

  return { case: caseData, graphWrite: writeCaseRecord(caseData) };
}

function evidenceRequestFor(caseData, type) {
  const requestType = type || recommendedEvidenceType(caseData);
  const labels = {
    request_device_verification: {
      title: 'Device verification response received',
      source: 'Approved device verification service',
      excerpt: 'The account owner completed the approved device challenge. The current device now carries a trusted session, while the pre-authentication device remains linked as a risk signal.',
      confidence: 0.94,
      facts: ['Challenge passed', 'Trusted session created', 'Prior device retained'],
    },
    request_velocity_check: {
      title: 'Expanded velocity check confirms an authorization burst',
      source: 'Issuer velocity service',
      excerpt: 'The issuer confirms 14 authorization attempts across 9 merchants in 22 minutes, including three declines after issuer checks.',
      confidence: 0.9,
      facts: ['14 attempts', '9 merchants', '3 issuer declines'],
    },
    request_identity_review: {
      title: 'Identity review resolves the synthetic-profile conflict',
      source: 'Approved identity review service',
      excerpt: 'The beneficiary and address changes are confirmed as a legitimate profile update, but the new device remains untrusted.',
      confidence: 0.91,
      facts: ['Identity verified', 'Address history checked', 'Device risk remains'],
    },
    request_customer_confirmation: {
      title: 'Customer confirmation is ambiguous',
      source: 'Customer care response',
      excerpt: 'The account owner confirms the merchant but cannot identify the device or the exact time. Confirmation reduces the likelihood of a full takeover but leaves session risk open.',
      confidence: 0.7,
      facts: ['Merchant confirmed', 'Device unknown', 'Time uncertain'],
    },
    step_up_auth: {
      title: 'Step-up authentication completed',
      source: 'Identity authentication service',
      excerpt: 'The customer passed an approved step-up challenge; the authorization context is now bound to a verified session.',
      confidence: 0.88,
      facts: ['Step-up passed', 'Session bound', 'Audit event recorded'],
    },
  };
  return {
    type: requestType,
    label: (getAction(requestType) || getAction('step_up_auth')).label,
    status: 'received',
    receivedAt: nowIso(),
    ...(labels[requestType] || labels.step_up_auth),
  };
}

function requestEvidence(caseData, requestedType) {
  if (caseData.status === 'resolved') {
    return { case: caseData, changed: false, reason: 'Resolved cases do not accept new evidence requests.' };
  }
  const type = requestedType || recommendedEvidenceType(caseData);
  if (caseData.pendingEvidence?.status === 'requested' && !requestedType) {
    return { case: caseData, changed: false, reason: 'An evidence request is already awaiting a response.' };
  }
  const action = getAction(type) || getAction('step_up_auth');
  caseData.pendingEvidence = {
    type,
    label: action.label,
    status: 'requested',
    requestedAt: nowIso(),
    purpose: 'Reduce the remaining uncertainty before taking an irreversible action.',
  };
  caseData.evidenceRequest = {
    type,
    label: action.label,
    status: 'requested',
    requestedAt: nowIso(),
    approvalRoute: action.approvalRoute,
  };
  caseData.status = 'awaiting_evidence';
  caseData.nextAction = {
    id: `${caseData.id}-REQ-${Date.now().toString().slice(-4)}`,
    type,
    label: action.label,
    description: 'Collect one approved signal, then recalculate risk and confidence.',
    rationale: 'The current evidence is not yet strong enough for a defensible irreversible action.',
    approvalRoute: action.approvalRoute,
    requiresApproval: action.requiresApproval,
    status: 'requested',
    createdAt: nowIso(),
  };
  addTimeline(caseData, {
    actor: 'TRACE agent',
    event: 'Evidence requested',
    detail: `${action.label} requested through ${action.approvalRoute}. No irreversible action taken.`,
    tone: 'orange',
  });
  caseData.updatedAt = nowIso();
  return { case: caseData, changed: true };
}

function receiveEvidence(caseData) {
  const pending = caseData.pendingEvidence;
  if (!pending || pending.status !== 'requested') {
    return { case: caseData, changed: false, reason: 'There is no outstanding evidence request to receive.' };
  }
  const result = evidenceRequestFor(caseData, pending.type);
  const added = addEvidence(caseData, {
    id: `${caseData.id}-E${String(caseData.evidence.length + 1).padStart(2, '0')}`,
    kind: result.type.includes('identity') ? 'identity' : result.type.includes('velocity') ? 'behavior' : 'device',
    category: 'Received evidence',
    title: result.title,
    source: result.source,
    excerpt: result.excerpt,
    confidence: result.confidence,
    facts: result.facts,
  });
  caseData.nextEvidenceResult = result;
  caseData.pendingEvidence = null;
  caseData.evidenceRequest = { ...(caseData.evidenceRequest || {}), status: 'received', receivedAt: nowIso() };
  caseData.status = 'investigating';
  const assessment = assessCase(caseData);
  caseData.nextAction = buildRecommendation(caseData);
  addTimeline(caseData, {
    actor: 'Evidence provider',
    event: 'Evidence received',
    detail: `${result.title}. Risk and confidence were recalculated; ${assessment.uncertainty.toLowerCase()} uncertainty remains.`,
    tone: 'green',
  });
  caseData.updatedAt = nowIso();
  return { case: caseData, changed: added };
}

function executeAction(caseData, actionType, options = {}) {
  const requestedType = actionType || caseData.nextAction?.type;
  if (!requestedType) {
    return { case: caseData, changed: false, reason: 'No recommended action is available.' };
  }
  const permission = evaluateAction(requestedType, options);
  if (!permission.allowed) {
    caseData.nextAction = {
      ...(caseData.nextAction || {}),
      type: requestedType,
      status: 'pending_approval',
      approvalRequired: true,
    };
    caseData.status = 'pending_approval';
    addTimeline(caseData, {
      actor: 'Policy control',
      event: 'Approval required',
      detail: `${permission.reason} No payment action was executed.`,
      tone: 'orange',
    });
    return { case: caseData, changed: false, permission, reason: permission.reason };
  }

  const action = getAction(requestedType) || getAction('escalate_analyst');
  const isEvidenceAction = requestedType.startsWith('request_') || requestedType === 'step_up_auth';
  if (isEvidenceAction) {
    return requestEvidence(caseData, requestedType);
  }

  caseData.nextAction = {
    ...(caseData.nextAction || {}),
    type: requestedType,
    label: action.label,
    status: 'executed',
    executedAt: nowIso(),
    executedBy: options.actorRole || 'Automated policy control',
  };
  caseData.status = ['allow_transaction', 'monitor_account'].includes(requestedType) ? 'monitoring' : 'resolved';
  caseData.outcome = ['allow_transaction', 'monitor_account'].includes(requestedType) ? 'cleared' : 'contained';
  caseData.writtenToGraph = true;
  addTimeline(caseData, {
    actor: options.actorRole || 'Policy control',
    event: `Action executed: ${action.label}`,
    detail: `${action.label} executed under ${getPolicy(action.policyId)?.name || 'policy'}. Evidence, decision, and approval route were written to the case record.`,
    tone: caseData.outcome === 'contained' ? 'red' : 'green',
  });
  return {
    case: caseData,
    changed: true,
    permission,
    graphWrite: writeCaseRecord(caseData),
  };
}

function buildCaseRecord(caseData, allCases = []) {
  const graphContext = queryInvestigationContext(caseData);
  const memory = retrieveCaseMemory(caseData, allCases);
  const policyContext = retrievePolicyContext([caseData.nextAction?.type]);
  return {
    schemaVersion: 'trace.case-record.v1',
    exportedAt: nowIso(),
    case: {
      id: caseData.id,
      customerId: caseData.customerId,
      trigger: caseData.trigger,
      status: caseData.status,
      amount: caseData.amount,
      currency: caseData.currency,
      merchant: caseData.merchant,
    },
    internalInvestigation: {
      suspectedPattern: caseData.suspectedPattern,
      risk: caseData.risk,
      summary: caseData.summary,
      findings: caseData.findings,
      graphQuery: caseData.graphQuery,
      graphContext,
      similarCases: memory.map(({ case: prior, score }) => ({ id: prior.id, score })),
      policyContext,
    },
    evidence: retrieveEvidence(caseData, { topK: 20 }),
    decisions: caseData.timeline.filter((item) => ['Assessment updated', 'Approval required', 'Action executed: Block card', 'Action executed: Allow transaction'].some((prefix) => item.event.startsWith(prefix))),
    recommendedAction: caseData.nextAction,
    approvalRoute: caseData.nextAction?.approvalRoute || 'Fraud Ops Lead',
    suspiciousActivityReport: {
      required: caseData.sarRequired !== 'not_required',
      status: caseData.sarRequired,
      narrative: caseData.sarRequired === 'not_required'
        ? 'No report indicated by current policy review.'
        : 'Draft SAR retained with the case. Compliance reviewer must confirm legal thresholds and narrative before filing.',
    },
    auditTrail: caseData.timeline,
    outcome: caseData.outcome,
  };
}

module.exports = {
  assessCase,
  buildCaseRecord,
  buildRecommendation,
  executeAction,
  receiveEvidence,
  requestEvidence,
  runInvestigation,
};
