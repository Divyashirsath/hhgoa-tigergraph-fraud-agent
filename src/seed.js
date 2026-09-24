const { getAction } = require('./policies');

const BASE_TIME = Date.parse('2026-09-18T09:00:00Z');
const at = (hours) => new Date(BASE_TIME + hours * 60 * 60 * 1000).toISOString();

const people = [
  ['Maya Chen', 'CUS-10482', 'MC'],
  ['Jon Bell', 'CUS-08831', 'JB'],
  ['Priya Nair', 'CUS-12007', 'PN'],
  ['Luis Romero', 'CUS-06119', 'LR'],
  ['Amara Okafor', 'CUS-11764', 'AO'],
  ['Ethan Brooks', 'CUS-09342', 'EB'],
  ['Sofia Rossi', 'CUS-10277', 'SR'],
  ['Noah Williams', 'CUS-07310', 'NW'],
  ['Aisha Rahman', 'CUS-11903', 'AR'],
  ['Oliver Smith', 'CUS-06544', 'OS'],
  ['Hana Suzuki', 'CUS-11182', 'HS'],
  ['Daniel Kim', 'CUS-09018', 'DK'],
  ['Nia Johnson', 'CUS-12331', 'NJ'],
  ['Rafael Silva', 'CUS-08102', 'RS'],
  ['Fatima Zahra', 'CUS-11648', 'FZ'],
  ['Grace Miller', 'CUS-05771', 'GM'],
  ['Tariq Hassan', 'CUS-10991', 'TH'],
  ['Elena Petrova', 'CUS-09624', 'EP'],
  ['Marcus Brown', 'CUS-06880', 'MB'],
  ['Lina Haddad', 'CUS-12506', 'LH'],
];

const templates = [
  {
    customer: 'Maya Chen', customerId: 'CUS-10482', triggerType: 'risk_score', triggerLabel: 'High-risk authorization', triggerSource: 'Decision manager', triggerValue: 0.94,
    pattern: 'account_takeover', patternLabel: 'Account takeover', amount: 1280.00, merchant: 'Northstar Digital', merchantCategory: 'Digital goods', status: 'investigating', riskScore: 0.94, confidence: 0.63, pendingEvidence: 'request_device_verification', deviceId: 'DEV-8841', ip: '185.22.41.19', cardLast4: '4418', linkedAccount: 'CUS-09914', caseType: 'High-value card-not-present',
  },
  {
    customer: 'Jon Bell', customerId: 'CUS-08831', triggerType: 'customer_report', triggerLabel: 'Customer reports card testing', triggerSource: 'Customer care', triggerValue: 0.88,
    pattern: 'card_testing', patternLabel: 'Card testing', amount: 214.50, merchant: 'Marketline Outlet', merchantCategory: 'General retail', status: 'awaiting_evidence', riskScore: 0.81, confidence: 0.42, pendingEvidence: 'request_velocity_check', deviceId: 'DEV-2210', ip: '103.44.12.8', cardLast4: '1093', linkedAccount: null, caseType: 'Multi-merchant authorization burst',
  },
  {
    customer: 'Priya Nair', customerId: 'CUS-12007', triggerType: 'analyst_request', triggerLabel: 'Analyst escalation', triggerSource: 'Fraud operations', triggerValue: 0.91,
    pattern: 'mule_ring', patternLabel: 'Mule ring / cash-out', amount: 8450.00, merchant: 'QuickBridge Transfer', merchantCategory: 'Money movement', status: 'action_ready', riskScore: 0.97, confidence: 0.88, pendingEvidence: null, deviceId: 'DEV-5530', ip: '91.203.18.44', cardLast4: '7730', linkedAccount: 'CUS-12008', caseType: 'New account receiving rapid transfers',
  },
  {
    customer: 'Luis Romero', customerId: 'CUS-06119', triggerType: 'device_signal', triggerLabel: 'New device after profile change', triggerSource: 'Device intelligence', triggerValue: 0.76,
    pattern: 'friendly_fraud', patternLabel: 'Friendly fraud', amount: 74.99, merchant: 'Urban Thread', merchantCategory: 'Apparel', status: 'resolved', riskScore: 0.38, confidence: 0.91, pendingEvidence: null, deviceId: 'DEV-9007', ip: '72.14.77.21', cardLast4: '6204', linkedAccount: null, caseType: 'Recent credential change with low-value order',
  },
  {
    customer: 'Amara Okafor', customerId: 'CUS-11764', triggerType: 'risk_score', triggerLabel: 'Synthetic identity risk', triggerSource: 'Decision manager', triggerValue: 0.85,
    pattern: 'synthetic_identity', patternLabel: 'Synthetic identity', amount: 3210.00, merchant: 'Vertex Home', merchantCategory: 'Home goods', status: 'awaiting_evidence', riskScore: 0.86, confidence: 0.56, pendingEvidence: 'request_identity_review', deviceId: 'DEV-6712', ip: '45.77.204.6', cardLast4: '3910', linkedAccount: 'CUS-11765', caseType: 'New account with identity and velocity conflicts',
  },
  {
    customer: 'Ethan Brooks', customerId: 'CUS-09342', triggerType: 'customer_report', triggerLabel: 'Customer does not recognize purchase', triggerSource: 'Customer care', triggerValue: 0.82,
    pattern: 'account_takeover', patternLabel: 'Account takeover', amount: 679.00, merchant: 'CloudNine Travel', merchantCategory: 'Travel', status: 'investigating', riskScore: 0.79, confidence: 0.58, pendingEvidence: 'request_customer_confirmation', deviceId: 'DEV-3328', ip: '198.51.100.27', cardLast4: '8827', linkedAccount: 'CUS-09343', caseType: 'Unrecognized travel authorization',
  },
];

const generatedPatterns = [
  ['card_testing', 'Card testing', 'Marketline Outlet', 0.78, 0.47, 'awaiting_evidence', 'request_velocity_check'],
  ['account_takeover', 'Account takeover', 'Northstar Digital', 0.92, 0.68, 'investigating', 'request_device_verification'],
  ['mule_ring', 'Mule ring / cash-out', 'QuickBridge Transfer', 0.97, 0.86, 'action_ready', null],
  ['friendly_fraud', 'Friendly fraud', 'Urban Thread', 0.34, 0.84, 'resolved', null],
  ['synthetic_identity', 'Synthetic identity', 'Vertex Home', 0.88, 0.59, 'awaiting_evidence', 'request_identity_review'],
  ['card_testing', 'Card testing', 'Nimbus Subscriptions', 0.83, 0.72, 'investigating', 'request_customer_confirmation'],
  ['account_takeover', 'Account takeover', 'CloudNine Travel', 0.88, 0.74, 'action_ready', null],
  ['mule_ring', 'Mule ring / cash-out', 'Harbor Pay', 0.95, 0.81, 'action_ready', null],
  ['friendly_fraud', 'Friendly fraud', 'Glow Beauty', 0.29, 0.88, 'resolved', null],
  ['synthetic_identity', 'Synthetic identity', 'Lumen Electronics', 0.84, 0.53, 'awaiting_evidence', 'request_identity_review'],
  ['card_testing', 'Card testing', 'Nimbus Subscriptions', 0.77, 0.39, 'investigating', 'request_velocity_check'],
  ['account_takeover', 'Account takeover', 'Atlas Tickets', 0.9, 0.7, 'action_ready', null],
  ['mule_ring', 'Mule ring / cash-out', 'QuickBridge Transfer', 0.96, 0.9, 'resolved', null],
  ['friendly_fraud', 'Friendly fraud', 'Urban Thread', 0.31, 0.79, 'action_ready', null],
];

for (let index = 0; index < generatedPatterns.length; index += 1) {
  const [person, customerId] = people[index + 6];
  const [pattern, patternLabel, merchant, riskScore, confidence, status, pendingEvidence] = generatedPatterns[index];
  templates.push({
    customer: person,
    customerId,
    triggerType: index % 3 === 0 ? 'risk_score' : index % 3 === 1 ? 'customer_report' : 'device_signal',
    triggerLabel: index % 3 === 0 ? 'Elevated authorization score' : index % 3 === 1 ? 'Customer dispute' : 'Device risk signal',
    triggerSource: index % 3 === 0 ? 'Decision manager' : index % 3 === 1 ? 'Customer care' : 'Device intelligence',
    triggerValue: Number((riskScore * 0.95).toFixed(2)),
    pattern,
    patternLabel,
    amount: [48.2, 399.99, 2100, 74.99, 1680, 24.99, 640, 5400, 92.5, 2220, 31.4, 910, 3760, 118.75][index],
    merchant,
    merchantCategory: ['Digital goods', 'Travel', 'Money movement', 'Apparel', 'Home goods'][index % 5],
    status,
    riskScore,
    confidence,
    pendingEvidence,
    deviceId: `DEV-${3000 + index * 73}`,
    ip: `172.${16 + index}.${41 + index}.${8 + index}`,
    cardLast4: String(2000 + index * 137).slice(-4),
    linkedAccount: index % 4 === 0 ? `CUS-${String(13000 + index)}` : null,
    caseType: 'Benchmark investigation',
  });
}

function makeNetwork(template) {
  const customerNode = `${template.customerId}-customer`;
  const cardNode = `${template.customerId}-card`;
  const deviceNode = template.deviceId;
  const ipNode = `${template.customerId}-ip`;
  const merchantNode = `${template.merchantId || `${template.customerId}-merchant`}`;
  const nodes = [
    { id: customerNode, label: template.customer, type: 'Customer', detail: template.customerId, tone: 'blue' },
    { id: cardNode, label: `•••• ${template.cardLast4}`, type: 'Card', detail: 'Payment token', tone: 'purple' },
    { id: deviceNode, label: template.deviceId, type: 'Device', detail: 'Fingerprint cluster', tone: 'orange' },
    { id: ipNode, label: template.ip, type: 'IP address', detail: 'Connection', tone: 'teal' },
    { id: merchantNode, label: template.merchant, type: 'Merchant', detail: template.merchantCategory, tone: 'green' },
  ];
  const edges = [
    { id: 'e-customer-card', source: customerNode, target: cardNode, label: 'uses', tone: 'default' },
    { id: 'e-card-device', source: cardNode, target: deviceNode, label: 'seen on', tone: 'risk' },
    { id: 'e-device-ip', source: deviceNode, target: ipNode, label: 'connected via', tone: 'default' },
    { id: 'e-card-merchant', source: cardNode, target: merchantNode, label: 'authorized at', tone: 'risk' },
  ];
  if (template.linkedAccount) {
    const linkedNode = `${template.linkedAccount}-linked`;
    nodes.push({ id: linkedNode, label: template.linkedAccount, type: 'Linked account', detail: 'Shared beneficiary', tone: 'red' });
    edges.push({ id: 'e-card-linked', source: cardNode, target: linkedNode, label: 'shares signal', tone: 'risk' });
  }
  return { nodes, edges };
}

function evidence(caseId, index, details) {
  return {
    id: `${caseId}-E${String(index).padStart(2, '0')}`,
    kind: details.kind,
    category: details.category,
    title: details.title,
    source: details.source,
    excerpt: details.excerpt,
    confidence: details.confidence,
    weight: details.confidence >= 0.8 ? 'high' : details.confidence >= 0.6 ? 'medium' : 'low',
    observedAt: details.observedAt || at(-12 + index),
    graphPath: details.graphPath || [],
    facts: details.facts || [],
    retrievalMethod: 'GraphRAG · connected context',
  };
}

function makeEvidence(template, caseId) {
  const base = [
    evidence(caseId, 1, {
      kind: 'transaction',
      category: 'Transaction history',
      title: `Card used for $${template.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} at ${template.merchant}`,
      source: 'TigerGraph · Transaction vertex',
      excerpt: `The authorization is ${template.amount < 500 ? 'below' : 'above'} the customer’s recent baseline and occurred outside the usual local pattern.`,
      confidence: template.pattern === 'friendly_fraud' ? 0.73 : 0.84,
      facts: ['Authorization amount', 'Merchant category', 'Local time'],
    }),
    evidence(caseId, 2, {
      kind: 'graph',
      category: 'Knowledge graph',
      title: 'Card, device, and merchant form a connected path',
      source: 'TigerGraph · connected entity path',
      excerpt: `Traversal links the card to ${template.deviceId}, ${template.ip}, and ${template.merchant}; the path contains ${template.linkedAccount ? 'a linked account and ' : ''}two risk-bearing relationships.`,
      confidence: template.pattern === 'friendly_fraud' ? 0.58 : 0.86,
      graphPath: [template.customerId, `Card •${template.cardLast4}`, template.deviceId, template.merchant],
      facts: ['4-hop graph path', 'Entity relationship confidence', 'Pattern contribution'],
    }),
    evidence(caseId, 3, {
      kind: 'behavior',
      category: 'Account behavior',
      title: template.pattern === 'card_testing' ? 'Multiple low-value authorizations in a short window' : 'Recent behavior deviates from the customer baseline',
      source: 'Behavior feature store',
      excerpt: template.pattern === 'card_testing'
        ? '14 authorizations across 9 merchants in 22 minutes; 3 were declined after issuer checks.'
        : 'Velocity, device age, and time-of-day features are all outside the normal range for this profile.',
      confidence: template.pattern === 'friendly_fraud' ? 0.67 : 0.79,
      facts: ['Velocity window', 'Baseline distance', 'Decline rate'],
    }),
  ];

  if (template.pattern === 'account_takeover') {
    base.splice(1, 0, evidence(caseId, 4, {
      kind: 'device',
      category: 'Device & identity',
      title: 'Device fingerprint is not recognized for this customer',
      source: 'Device intelligence',
      excerpt: `${template.deviceId} was first seen ${template.customerId === 'CUS-10482' ? '11 days' : '23 days'} ago and has no trusted history with the card.`,
      confidence: template.customerId === 'CUS-10482' ? 0.77 : 0.82,
      facts: ['Device age', 'Prior trusted devices', 'Impersonation score'],
    }));
  }
  if (template.pattern === 'mule_ring') {
    base.splice(1, 0, evidence(caseId, 4, {
      kind: 'graph',
      category: 'Knowledge graph',
      title: 'Beneficiary account is shared with a prior confirmed case',
      source: 'TigerGraph · CaseEntity relationship',
      excerpt: `${template.linkedAccount} received a transfer from this account and appears in a confirmed mule-ring case from the same device cluster.`,
      confidence: 0.94,
      graphPath: [template.customerId, 'Transfer', template.linkedAccount, 'Case HHGOA-2318'],
      facts: ['Shared beneficiary', 'Prior confirmed outcome', 'Fund movement path'],
    }));
  }
  if (template.pattern === 'synthetic_identity') {
    base.splice(1, 0, evidence(caseId, 4, {
      kind: 'identity',
      category: 'Device & identity',
      title: 'Identity attributes changed inside the observation window',
      source: 'Identity verification graph',
      excerpt: 'A newly added beneficiary and an address change occurred within 36 hours of the first authorization.',
      confidence: 0.81,
      facts: ['Address change', 'Beneficiary addition', 'Verification status'],
    }));
  }
  if (template.pattern === 'friendly_fraud') {
    base.push(evidence(caseId, 4, {
      kind: 'case-memory',
      category: 'Prior cases',
      title: 'Similar cleared case explains the recent profile change',
      source: 'Case memory · GraphRAG',
      excerpt: 'A prior case for the same customer cleared after a confirmed self-service credential change; the merchant pattern is consistent.',
      confidence: 0.89,
      facts: ['Prior outcome: cleared', 'Same customer', 'Similar merchant pattern'],
    }));
  }
  return base;
}

function makeAction(template) {
  let type = 'escalate_analyst';
  if (template.status === 'resolved' || template.pattern === 'friendly_fraud') type = 'allow_transaction';
  if (template.status === 'action_ready' && template.riskScore >= 0.85) type = 'block_card';
  if (template.status === 'action_ready' && template.riskScore < 0.85) type = 'monitor_account';
  if (template.status === 'awaiting_evidence') type = template.pendingEvidence || 'request_identity_review';
  if (template.status === 'investigating') type = 'escalate_analyst';
  const action = getAction(type);
  return {
    id: `${template.caseId || 'HHGOA'}-A1`,
    type,
    label: action.label,
    description: action.permission,
    rationale: template.status === 'resolved'
      ? 'The strongest evidence is consistent with a known benign profile change and the customer confirmed the activity.'
      : template.status === 'action_ready'
        ? 'The graph path and corroborating behavior evidence support containment while preserving an audit trail.'
        : 'The current signal is meaningful but not yet strong enough for an irreversible payment action.',
    approvalRoute: action.approvalRoute,
    requiresApproval: action.requiresApproval,
    status: 'recommended',
    createdAt: at(-1),
  };
}

function makeCase(template, index) {
  const caseId = `HHGOA-${2401 + index}`;
  const network = makeNetwork(template);
  const evidenceList = makeEvidence(template, caseId);
  const action = makeAction({ ...template, caseId });
  if (template.status === 'resolved') {
    action.status = 'executed';
    action.executedAt = at(-2);
    action.executedBy = 'Fraud Ops Lead';
  }
  const riskLevel = template.riskScore >= 0.85 ? 'critical' : template.riskScore >= 0.65 ? 'high' : 'medium';
  return {
    id: caseId,
    benchmark: true,
    dataset: 'HHGOA_IEEE_demo',
    createdAt: at(-18 + index),
    updatedAt: at(-1),
    status: template.status,
    customerId: template.customerId,
    customerName: template.customer,
    initials: people[index][2],
    cardLast4: template.cardLast4,
    amount: template.amount,
    currency: 'USD',
    merchant: template.merchant,
    merchantCategory: template.merchantCategory,
    caseType: template.caseType,
    trigger: {
      type: template.triggerType,
      label: template.triggerLabel,
      source: template.triggerSource,
      value: template.triggerValue,
      receivedAt: at(-18 + index),
    },
    suspectedPattern: template.pattern,
    suspectedPatternLabel: template.patternLabel,
    risk: {
      score: template.riskScore,
      level: riskLevel,
      confidence: template.confidence,
      uncertainty: template.confidence >= 0.8 ? 'Low' : template.confidence >= 0.6 ? 'Medium' : 'High',
      baseline: 0.31,
    },
    summary: `A ${template.triggerLabel.toLowerCase()} triggered a review of a $${template.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} authorization at ${template.merchant}. The current leading hypothesis is ${template.patternLabel.toLowerCase()}.`,
    evidence: evidenceList,
    findings: [
      {
        id: `${caseId}-F1`,
        title: `${template.patternLabel} is the leading hypothesis`,
        confidence: template.confidence,
        status: template.confidence >= 0.8 ? 'corroborated' : 'provisional',
        explanation: `Connected evidence currently supports ${template.patternLabel.toLowerCase()}, but the case should retain its uncertainty until the pending verification is complete.`,
      },
    ],
    nextAction: action,
    pendingEvidence: template.pendingEvidence ? {
      type: template.pendingEvidence,
      label: getAction(template.pendingEvidence).label,
      status: template.status === 'awaiting_evidence' ? 'requested' : 'recommended',
      requestedAt: template.status === 'awaiting_evidence' ? at(-2) : null,
    } : null,
    evidenceRequest: null,
    timeline: [
      {
        id: `${caseId}-T1`,
        at: template.trigger?.receivedAt || at(-18 + index),
        actor: 'Signal intake',
        event: 'Case created',
        detail: `${template.triggerLabel} received from ${template.triggerSource}. Policy control initialized.`,
        tone: 'blue',
      },
      {
        id: `${caseId}-T2`,
        at: at(-16 + index),
        actor: 'Case manager',
        event: 'Investigation queued',
        detail: `Case routed to the ${template.patternLabel.toLowerCase()} investigation playbook.`,
        tone: 'purple',
      },
    ],
    graphQuery: {
      algorithm: 'weighted neighbor + connected component',
      depth: 4,
      nodesQueried: network.nodes.length,
      pathsFound: Math.max(1, evidenceList.filter((item) => item.graphPath.length).length),
    },
    network,
    memoryMatches: [],
    sarRequired: template.pattern === 'mule_ring' || template.pattern === 'synthetic_identity' ? 'under_review' : 'not_required',
    outcome: template.status === 'resolved' ? 'cleared' : null,
    agentRun: false,
    writtenToGraph: ['resolved', 'monitoring'].includes(template.status),
    nextEvidenceResult: null,
  };
}

function createSeedState() {
  const cases = templates.map(makeCase);
  const memoryEvents = [
    {
      id: 'MEM-001',
      title: 'Account takeover pattern recurs',
      detail: '3 of the last 8 confirmed cases involved a new device plus a velocity spike within 24 hours.',
      entities: ['DEV-8841', '185.22.41.19', 'CUS-09914'],
      count: 3,
      trend: '+18%',
    },
    {
      id: 'MEM-002',
      title: 'Mule beneficiaries move quickly',
      detail: 'Funds from high-risk accounts reach newly created beneficiaries within 42 minutes in 71% of confirmed ring cases.',
      entities: ['QuickBridge Transfer', 'CUS-12008', 'CUS-12116'],
      count: 6,
      trend: '+11%',
    },
    {
      id: 'MEM-003',
      title: 'Cleared cases have a strong benign explanation',
      detail: 'Credential changes confirmed by the account owner resolved 4 of 5 recent friendly-fraud investigations.',
      entities: ['Urban Thread', 'Vertex Home', 'CUS-06119'],
      count: 4,
      trend: 'stable',
    },
  ];
  return {
    version: 1,
    dataset: {
      name: 'HHGOA_IEEE_demo',
      description: 'Deterministic offline adapter shaped like the TigerGraph HHGOA_IEEE hackathon dataset.',
      cases: cases.length,
      source: 'Synthetic demo data — replace with HHGOA_IEEE loader for live evaluation.',
    },
    cases,
    memoryEvents,
    auditLog: [
      {
        id: 'AUD-001',
        at: at(0),
        actor: 'TRACE agent',
        event: 'Demo workspace initialized',
        detail: '20 benchmark-shaped cases and policy controls are available in local-mock mode.',
      },
    ],
  };
}

module.exports = {
  BASE_TIME,
  createSeedState,
  templates,
};
