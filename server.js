const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { DemoStore } = require('./src/store');
const { adapterStatus, queryInvestigationContext } = require('./src/tigergraph');
const { getPolicySnapshot } = require('./src/policies');
const {
  buildCaseRecord,
  executeAction,
  receiveEvidence,
  requestEvidence,
  runInvestigation,
} = require('./src/agent');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const store = new DemoStore();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function text(res, statusCode, body, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Request body must be valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function dashboardPayload() {
  const { cases, dataset } = store.snapshot();
  const openCases = cases.filter((item) => !['resolved', 'monitoring'].includes(item.status));
  const highRisk = openCases.filter((item) => item.risk.score >= 0.65);
  const awaiting = openCases.filter((item) => item.status === 'awaiting_evidence');
  const actionReady = openCases.filter((item) => ['action_ready', 'pending_approval'].includes(item.status));
  const closed = cases.filter((item) => ['resolved', 'monitoring'].includes(item.status));
  const avgConfidence = cases.reduce((sum, item) => sum + item.risk.confidence, 0) / cases.length;
  return {
    dataset,
    metrics: {
      open: openCases.length,
      highRisk: highRisk.length,
      awaitingEvidence: awaiting.length,
      actionReady: actionReady.length,
      closed: closed.length,
      averageConfidence: Number(avgConfidence.toFixed(2)),
      benchmarkProgress: cases.filter((item) => item.writtenToGraph).length,
    },
    cases: cases.map((item) => item),
    generatedAt: new Date().toISOString(),
  };
}

function filterCases(searchParams) {
  const query = (searchParams.get('q') || '').trim().toLowerCase();
  const status = searchParams.get('status') || 'all';
  const risk = searchParams.get('risk') || 'all';
  return store.listCases().filter((item) => {
    const matchesQuery = !query || [item.id, item.customerName, item.customerId, item.merchant, item.suspectedPatternLabel]
      .some((value) => String(value).toLowerCase().includes(query));
    const matchesStatus = status === 'all' || item.status === status;
    const matchesRisk = risk === 'all'
      || (risk === 'high' && item.risk.score >= 0.65)
      || (risk === 'medium' && item.risk.score >= 0.4 && item.risk.score < 0.65)
      || (risk === 'low' && item.risk.score < 0.4);
    return matchesQuery && matchesStatus && matchesRisk;
  });
}

function createCaseFromTrigger(payload, allCases) {
  const nextNumber = 2401 + allCases.length;
  const id = `HHGOA-${nextNumber}`;
  const customerName = String(payload.customerName || 'New customer').slice(0, 80);
  const customerId = String(payload.customerId || `CUS-${String(13000 + allCases.length)}`).slice(0, 40);
  const parsedRisk = Number(payload.riskScore);
  const riskScore = Math.min(0.99, Math.max(0.05, Number.isFinite(parsedRisk) ? parsedRisk : 0.68));
  const parsedAmount = Number(payload.amount);
  const amount = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0;
  const createdAt = new Date().toISOString();
  const caseData = {
    id,
    benchmark: false,
    dataset: 'HHGOA_IEEE_demo',
    createdAt,
    updatedAt: createdAt,
    status: 'investigating',
    customerId,
    customerName,
    initials: customerName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(),
    cardLast4: String(payload.cardLast4 || '0000').slice(-4),
    amount,
    currency: 'USD',
    merchant: String(payload.merchant || 'Unconfirmed merchant'),
    merchantCategory: 'New signal',
    caseType: 'Analyst-created investigation',
    trigger: {
      type: payload.type || 'analyst_request',
      label: payload.label || 'Analyst created investigation',
      source: payload.source || 'Fraud operations',
      value: riskScore,
      receivedAt: createdAt,
    },
    suspectedPattern: 'unclassified',
    suspectedPatternLabel: 'Unclassified activity',
    risk: { score: riskScore, level: riskScore >= 0.85 ? 'critical' : riskScore >= 0.65 ? 'high' : 'medium', confidence: 0.2, uncertainty: 'High', baseline: 0.3 },
    summary: `A new investigation was created for ${customerName}. The agent has not yet gathered evidence.`,
    evidence: [],
    findings: [],
    nextAction: null,
    pendingEvidence: null,
    evidenceRequest: null,
    timeline: [{ id: `${id}-T1`, at: createdAt, actor: payload.source || 'Fraud operations', event: 'Case created', detail: payload.label || 'Manual investigation request received.', tone: 'blue' }],
    graphQuery: null,
    network: {
      nodes: [
        { id: `${customerId}-customer`, label: customerName, type: 'Customer', detail: customerId, tone: 'blue' },
        { id: `${customerId}-card`, label: `•••• ${String(payload.cardLast4 || '0000').slice(-4)}`, type: 'Card', detail: 'Payment token', tone: 'purple' },
      ],
      edges: [{ id: `${id}-edge`, source: `${customerId}-customer`, target: `${customerId}-card`, label: 'uses', tone: 'default' }],
    },
    memoryMatches: [],
    sarRequired: 'under_review',
    outcome: null,
    agentRun: false,
    writtenToGraph: false,
    nextEvidenceResult: null,
  };
  return caseData;
}

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method || 'GET';
  const parts = pathname.split('/').filter(Boolean);

  if (method === 'GET' && pathname === '/api/health') {
    return json(res, 200, { ok: true, service: 'trace-fraud-investigation', mode: 'local-mock', time: new Date().toISOString() });
  }
  if (method === 'GET' && pathname === '/api/config') {
    return json(res, 200, { tigerGraph: adapterStatus(), demo: true });
  }
  if (method === 'GET' && pathname === '/api/dashboard') {
    return json(res, 200, dashboardPayload());
  }
  if (method === 'GET' && pathname === '/api/cases') {
    return json(res, 200, { cases: filterCases(searchParams), total: store.listCases().length });
  }
  if (method === 'POST' && pathname === '/api/cases') {
    const body = await readBody(req);
    const caseData = createCaseFromTrigger(body, store.listCases());
    store.listCases().unshift(caseData);
    store.audit({ actor: body.source || 'Fraud operations', event: 'Case created', detail: `${caseData.id} created for ${caseData.customerName}.` });
    return json(res, 201, { case: caseData });
  }
  if (method === 'GET' && pathname === '/api/cases/export-all') {
    const body = JSON.stringify({ exportedAt: new Date().toISOString(), cases: store.listCases().map((item) => buildCaseRecord(item, store.listCases())) }, null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="hhgoa-benchmark-answers.json"',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    return res.end(body);
  }
  if (method === 'GET' && parts[0] === 'api' && parts[1] === 'cases' && parts[2] && parts.length === 3) {
    const caseData = store.getCase(parts[2]);
    return caseData
      ? json(res, 200, { case: caseData, graph: queryInvestigationContext(caseData) })
      : json(res, 404, { error: 'Case not found' });
  }
  if (method === 'GET' && parts[0] === 'api' && parts[1] === 'graph' && parts[2]) {
    const caseData = store.getCase(parts[2]);
    return caseData
      ? json(res, 200, queryInvestigationContext(caseData))
      : json(res, 404, { error: 'Case not found' });
  }
  if (method === 'POST' && parts[0] === 'api' && parts[1] === 'cases' && parts[3]) {
    const caseId = parts[2];
    const action = parts[3];
    if (action !== 'run' && action !== 'evidence' && action !== 'action') {
      return json(res, 404, { error: 'Unknown case operation' });
    }
    const caseData = store.getCase(caseId);
    if (!caseData) return json(res, 404, { error: 'Case not found' });
    const body = await readBody(req);

    if (action === 'run') {
      const result = runInvestigation(caseData, store.listCases());
      store.audit({ actor: 'TRACE agent', event: 'Investigation run', detail: `${caseData.id} assessed ${caseData.evidence.length} evidence items.` });
      return json(res, 200, result);
    }
    if (action === 'evidence') {
      const result = body.operation === 'receive'
        ? receiveEvidence(caseData)
        : requestEvidence(caseData, body.type);
      store.audit({ actor: 'TRACE agent', event: body.operation === 'receive' ? 'Evidence received' : 'Evidence requested', detail: `${caseData.id}: ${caseData.nextAction?.label || 'controlled evidence step'}.` });
      return json(res, 200, result);
    }

    const result = executeAction(caseData, body.actionType, {
      approved: Boolean(body.approved),
      actorRole: body.approved ? (caseData.nextAction?.approvalRoute || 'Fraud Ops Lead') : 'agent',
    });
    store.audit({ actor: body.approved ? (caseData.nextAction?.approvalRoute || 'Fraud Ops Lead') : 'TRACE agent', event: result.changed ? 'Action executed' : 'Action held for approval', detail: `${caseData.id}: ${caseData.nextAction?.label || body.actionType || 'recommended action'}.` });
    if (result.changed && caseData.outcome) store.rememberOutcome(caseData);
    return json(res, 200, result);
  }
  if (method === 'GET' && pathname === '/api/memory') {
    const state = store.snapshot();
    const counts = state.cases.reduce((accumulator, item) => {
      accumulator[item.suspectedPatternLabel] = (accumulator[item.suspectedPatternLabel] || 0) + 1;
      return accumulator;
    }, {});
    return json(res, 200, { events: state.memoryEvents, typologies: Object.entries(counts).map(([name, count]) => ({ name, count })), cases: state.cases.filter((item) => item.memoryMatches?.length).map((item) => ({ id: item.id, customerName: item.customerName, matches: item.memoryMatches })) });
  }
  if (method === 'GET' && pathname === '/api/policies') {
    return json(res, 200, getPolicySnapshot());
  }
  if (method === 'GET' && pathname === '/api/benchmark') {
    const cases = store.listCases().map((item) => ({
      id: item.id,
      customerName: item.customerName,
      status: item.status,
      pattern: item.suspectedPatternLabel,
      risk: item.risk.score,
      confidence: item.risk.confidence,
      answer: item.nextAction,
      writtenToGraph: item.writtenToGraph,
      sarRequired: item.sarRequired,
    }));
    return json(res, 200, { total: cases.length, completed: cases.filter((item) => item.writtenToGraph).length, cases });
  }
  if (method === 'GET' && parts[0] === 'api' && parts[1] === 'export' && parts[2]) {
    const caseData = store.getCase(parts[2]);
    if (!caseData) return json(res, 404, { error: 'Case not found' });
    const body = JSON.stringify(buildCaseRecord(caseData, store.listCases()), null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${caseData.id}-case-record.json"`,
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    return res.end(body);
  }
  if (method === 'GET' && pathname === '/api/audit') {
    return json(res, 200, { events: store.snapshot().auditLog.slice(-50).reverse() });
  }
  if (method === 'POST' && pathname === '/api/reset') {
    store.reset();
    return json(res, 200, { ok: true, message: 'Demo state reset.' });
  }
  return json(res, 404, { error: 'API route not found' });
}

function serveStatic(req, res, url) {
  let requestedPath = decodeURIComponent(url.pathname);
  if (requestedPath === '/') requestedPath = '/index.html';
  const normalized = path.normalize(requestedPath).replace(/^([.][.][/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, normalized);
  if (!filePath.startsWith(PUBLIC_DIR)) return text(res, 403, 'Forbidden');
  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) return text(res, 404, 'Not found');
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    fs.createReadStream(filePath).pipe(res);
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
      return res.end();
    }
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      return serveStatic(req, res, url);
    } catch (error) {
      console.error(error);
      return json(res, 500, { error: error.message || 'Internal server error' });
    }
  });
}

if (require.main === module) {
  createServer().listen(PORT, HOST, () => {
    console.log(`TRACE fraud investigation demo running at http://${HOST}:${PORT}`);
    console.log('Mode: local-mock (no external API keys required)');
  });
}

module.exports = {
  createServer,
  dashboardPayload,
  filterCases,
};
