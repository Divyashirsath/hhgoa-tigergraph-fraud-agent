const state = {
  route: 'overview',
  selectedCaseId: 'HHGOA-2401',
  dashboard: null,
  policies: null,
  filters: { q: '', status: 'all', risk: 'all' },
  loading: false,
};

const main = document.getElementById('main-content');
const topbarPage = document.getElementById('topbar-page');
const sidebar = document.getElementById('sidebar');

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const money = (amount, currency = 'USD') => new Intl.NumberFormat('en-US', {
  style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(Number(amount || 0));

const percent = (value) => `${Math.round(Number(value || 0) * 100)}%`;
const compactMoney = (amount) => {
  const value = Number(amount || 0);
  if (value >= 1000) return `$${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return money(value).replace('.00', '');
};
const initials = (name) => String(name || '?').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
const truncate = (value, length = 35) => String(value || '').length > length ? `${String(value).slice(0, length - 1)}…` : String(value || '');
const categoryClass = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const statusText = (value) => ({
  investigating: 'Investigating',
  awaiting_evidence: 'Awaiting evidence',
  action_ready: 'Action ready',
  pending_approval: 'Pending approval',
  resolved: 'Resolved',
  monitoring: 'Monitoring',
}[value] || String(value || 'Unknown').replace(/_/g, ' '));
const riskText = (value) => ({ critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }[value] || 'Unknown');
const statusPill = (value) => `<span class="status-pill ${escapeHtml(value || 'investigating')}">${escapeHtml(statusText(value))}</span>`;
const riskPill = (value) => `<span class="risk-level ${escapeHtml(value || 'medium')}">${escapeHtml(riskText(value))}</span>`;
const dateLabel = (value) => {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
  } catch { return '—'; }
};
const relativeTime = (value) => {
  const date = new Date(value).getTime();
  if (!Number.isFinite(date)) return '—';
  const minutes = Math.max(0, Math.round((Date.now() - date) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};
const iconForPattern = (pattern) => ({
  account_takeover: '◉',
  card_testing: '⌁',
  mule_ring: '↗',
  friendly_fraud: '◇',
  synthetic_identity: '⬡',
}[pattern] || '⌬');
const isEvidenceAction = (action) => Boolean(action && (String(action.type).startsWith('request_') || action.type === 'step_up_auth'));

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  let payload = {};
  try { payload = await response.json(); } catch { payload = {}; }
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="toast-icon">${type === 'error' ? '!' : '✓'}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function setActiveNav(route) {
  document.querySelectorAll('[data-route]').forEach((button) => {
    button.classList.toggle('active', button.dataset.route === route || (route === 'case' && button.dataset.route === 'overview'));
  });
  const labels = { overview: 'Investigation desk', case: 'Case investigation', memory: 'Case memory', graph: 'Graph explorer', policies: 'Policy center', benchmark: '20-case benchmark' };
  topbarPage.textContent = labels[route] || 'Investigation desk';
}

function setActiveRoute(route) {
  setActiveNav(route);
}

function selectedCase() {
  return state.dashboard?.cases?.find((item) => item.id === state.selectedCaseId) || state.dashboard?.cases?.[0] || null;
}

function filteredCases() {
  const { q, status, risk } = state.filters;
  const query = q.trim().toLowerCase();
  return (state.dashboard?.cases || []).filter((item) => {
    const haystack = [item.id, item.customerName, item.customerId, item.merchant, item.suspectedPatternLabel].join(' ').toLowerCase();
    const matchesQuery = !query || haystack.includes(query);
    const matchesStatus = status === 'all' || item.status === status;
    const matchesRisk = risk === 'all'
      || (risk === 'high' && item.risk.score >= .65)
      || (risk === 'medium' && item.risk.score >= .4 && item.risk.score < .65)
      || (risk === 'low' && item.risk.score < .4);
    return matchesQuery && matchesStatus && matchesRisk;
  });
}

function metricCard(label, value, foot, icon, tone = '') {
  return `<article class="metric-card ${tone}">
    <div class="metric-head"><span>${escapeHtml(label)}</span><span class="metric-icon">${icon}</span></div>
    <div class="metric-value">${escapeHtml(value)}</div>
    <div class="metric-foot"><span>${foot}</span></div>
  </article>`;
}

function renderQueueRow(item, selected) {
  return `<div class="queue-row ${selected ? 'selected' : ''}" data-open-case="${escapeHtml(item.id)}" role="button" tabindex="0" aria-label="Open case ${escapeHtml(item.id)}">
    <div class="queue-customer">
      <div class="person-avatar">${escapeHtml(item.initials || initials(item.customerName))}</div>
      <div class="queue-customer-copy"><strong>${escapeHtml(item.customerName)}</strong><span>${escapeHtml(item.id)} · ${escapeHtml(item.customerId)}</span></div>
    </div>
    <div class="queue-pattern"><strong>${iconForPattern(item.suspectedPattern)} ${escapeHtml(item.suspectedPatternLabel)}</strong><span>${escapeHtml(item.trigger.label)}</span></div>
    <div class="queue-trigger"><strong>${escapeHtml(compactMoney(item.amount))}</strong><span>${escapeHtml(item.merchant)}</span></div>
    <div class="risk-cell"><i class="risk-dot ${escapeHtml(item.risk.level)}"></i><span>${percent(item.risk.score)}</span></div>
    <div>${statusPill(item.status)}</div>
  </div>`;
}

function renderActionButton(caseItem) {
  if (!caseItem.agentRun) {
    return `<button class="btn btn-primary btn-small" data-action="run-case" data-case-id="${escapeHtml(caseItem.id)}">Run agent <span>→</span></button>`;
  }
  const pending = caseItem.pendingEvidence;
  if (pending?.status === 'requested') {
    return `<button class="btn btn-secondary btn-small" data-action="receive-evidence" data-case-id="${escapeHtml(caseItem.id)}">Receive evidence <span>↗</span></button>`;
  }
  const action = caseItem.nextAction;
  if (!action) {
    return `<button class="btn btn-primary btn-small" data-action="run-case" data-case-id="${escapeHtml(caseItem.id)}">Run agent <span>→</span></button>`;
  }
  if (isEvidenceAction(action)) {
    return `<button class="btn btn-secondary btn-small" data-action="request-evidence" data-case-id="${escapeHtml(caseItem.id)}">Request check <span>↗</span></button>`;
  }
  if (action.status === 'executed') return `<span class="control-ok">Action recorded</span>`;
  const approved = action.requiresApproval;
  return `<button class="btn ${approved ? 'btn-danger' : 'btn-primary'} btn-small" data-action="execute-action" data-case-id="${escapeHtml(caseItem.id)}" data-approved="${approved}">${approved ? 'Approve & execute' : 'Execute action'} <span>→</span></button>`;
}

function renderFocus(caseItem) {
  if (!caseItem) return `<div class="panel-body"><div class="queue-empty">Select a case to inspect the investigation.</div></div>`;
  const risk = caseItem.risk;
  const evidence = (caseItem.evidence || []).slice(0, 2);
  const action = caseItem.nextAction;
  const displayAction = caseItem.agentRun
    ? action
    : { label: 'Run agent investigation', description: 'Traverse the graph and synthesize connected evidence before taking action.', approvalRoute: 'Policy controlled' };
  return `<div class="focus-top">
    <div class="focus-label"><span>Focused investigation</span>${statusPill(caseItem.status)}</div>
    <div class="focus-name"><div class="person-avatar">${escapeHtml(caseItem.initials || initials(caseItem.customerName))}</div><div><h2>${escapeHtml(caseItem.customerName)}</h2><p>${escapeHtml(caseItem.id)} · ${escapeHtml(caseItem.customerId)}</p></div></div>
    <div class="focus-signal"><div><strong>${percent(risk.score)}</strong><span>risk score</span></div><div class="risk-meter"><div class="meter-label"><span>${escapeHtml(riskText(risk.level))}</span><span>${percent(risk.confidence)} conf.</span></div><div class="meter-track"><div class="meter-fill" style="width:${Math.max(3, Number(risk.score) * 100)}%"></div></div></div></div>
  </div>
  <div class="focus-body">
    <div class="focus-section"><div class="focus-section-label">Leading hypothesis</div><div class="focus-pattern"><span>${iconForPattern(caseItem.suspectedPattern)}</span> ${escapeHtml(caseItem.suspectedPatternLabel)}</div></div>
    <div class="focus-section"><div class="focus-section-label">Agent readout</div><p class="focus-summary">${escapeHtml(caseItem.summary || 'Run the agent to retrieve connected evidence and synthesize a case assessment.')}</p></div>
    <div class="focus-section"><div class="focus-section-label">Retrieved context</div>${evidence.map((item) => `<div class="evidence-snippet"><span class="snippet-icon">✦</span><div><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.source)} · ${percent(item.confidence)} confidence</span></div></div>`).join('') || '<span class="muted-copy">No evidence retrieved yet.</span>'}</div>
    <div class="focus-section"><div class="focus-section-label">Next best action</div><div class="focus-action"><div class="focus-action-head"><strong>${escapeHtml(displayAction?.label || 'Run agent investigation')}</strong><span class="policy-chip">${escapeHtml(displayAction?.approvalRoute || 'Policy controlled')}</span></div><p>${escapeHtml(displayAction?.description || 'Traverse the graph and assess the trigger before taking action.')}</p>${renderActionButton(caseItem)}</div></div>
  </div>`;
}

function recentActivity(cases) {
  const events = cases.flatMap((item) => (item.timeline || []).map((event) => ({ ...event, caseId: item.id, customerName: item.customerName })));
  return events.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 4);
}

function renderOverview() {
  const dashboard = state.dashboard;
  const metrics = dashboard.metrics;
  const cases = filteredCases();
  const focus = selectedCase();
  const activity = recentActivity(dashboard.cases);
  return `<div class="page">
    <div class="page-heading">
      <div><div class="eyebrow"><span class="status-pulse"></span>Live workspace</div><h1>Investigation desk</h1><p>Move uncertain fraud signals to defensible next actions with connected evidence, case memory, and policy-aware control.</p></div>
      <div class="heading-actions"><button class="btn btn-ghost" data-route="benchmark">View benchmark <span>↗</span></button><button class="btn btn-primary" data-action="new-case">New investigation <span>＋</span></button></div>
    </div>
    <div class="metric-grid">
      ${metricCard('Open investigations', String(metrics.open), `<span class="metric-trend">●</span> active in queue`, '⌁')}
      ${metricCard('High-risk signals', String(metrics.highRisk), `<span class="metric-trend warn">●</span> require attention`, '!', 'risk')}
      ${metricCard('Awaiting evidence', String(metrics.awaitingEvidence), `<span class="metric-trend warn">●</span> controlled follow-up`, '◌', 'waiting')}
      ${metricCard('Action ready', String(metrics.actionReady), `<span class="metric-trend">●</span> within policy guardrails`, '✓', 'ready')}
    </div>
    <div class="overview-grid">
      <section class="panel queue-panel">
        <div class="panel-header"><div class="panel-title"><h2>Investigation queue</h2><p>Prioritized by risk and uncertainty</p></div><div class="queue-toolbar"><label class="search-box"><span>⌕</span><input data-filter="q" value="${escapeHtml(state.filters.q)}" placeholder="Search cases" aria-label="Search cases" /></label><select class="select-control" data-filter="status" aria-label="Filter by status"><option value="all" ${state.filters.status === 'all' ? 'selected' : ''}>All status</option><option value="investigating" ${state.filters.status === 'investigating' ? 'selected' : ''}>Investigating</option><option value="awaiting_evidence" ${state.filters.status === 'awaiting_evidence' ? 'selected' : ''}>Awaiting evidence</option><option value="action_ready" ${state.filters.status === 'action_ready' ? 'selected' : ''}>Action ready</option><option value="resolved" ${state.filters.status === 'resolved' ? 'selected' : ''}>Resolved</option></select></div></div>
        <div class="queue-list">${cases.length ? cases.map((item) => renderQueueRow(item, item.id === focus?.id)).join('') : '<div class="queue-empty">No cases match these filters.</div>'}</div>
        <div class="queue-footer"><span>Showing ${cases.length} of ${dashboard.cases.length} cases</span><span class="mono">${dashboard.dataset.name}</span></div>
      </section>
      <section class="panel focus-panel">${renderFocus(focus)}</section>
    </div>
    <div class="bottom-grid">
      <section class="panel"><div class="panel-header"><div class="panel-title"><h2>Recent activity</h2><p>Agent and case events across the workspace</p></div><button class="text-link" data-route="memory">Open memory →</button></div><div class="panel-body"><div class="activity-list">${activity.map((event) => `<div class="activity-item"><div class="activity-marker"></div><div class="activity-copy"><strong>${escapeHtml(event.event)}</strong><p><button class="text-link" data-open-case="${escapeHtml(event.caseId)}">${escapeHtml(event.caseId)}</button> · ${escapeHtml(event.detail)}</p></div><span class="activity-time">${relativeTime(event.at)}</span></div>`).join('') || '<span class="muted-copy">No activity yet.</span>'}</div></div></section>
      <section class="panel explain-card"><div class="eyebrow">Agent operating model</div><h3>Evidence before irreversible action.</h3><p>TRACE keeps uncertainty visible. It traverses only relevant entities, retrieves policy context through GraphRAG, and records why a decision changed before it progresses.</p><div class="explain-points"><div class="explain-point"><i>1</i><span><strong>Investigate</strong> bounded graph traversal connects the card, device, identity, merchant, and prior cases.</span></div><div class="explain-point"><i>2</i><span><strong>Reduce uncertainty</strong> approved evidence steps fill the most important missing signal.</span></div><div class="explain-point"><i>3</i><span><strong>Decide with guardrails</strong> containment is separated from execution and human approval.</span></div></div></section>
    </div>
  </div>`;
}

function graphSvg(caseItem, large = false) {
  const network = caseItem.network || { nodes: [], edges: [] };
  const positions = [
    { x: 70, y: 145 }, { x: 190, y: 55 }, { x: 365, y: 48 }, { x: 530, y: 135 }, { x: 365, y: 238 }, { x: 190, y: 240 },
  ];
  const width = large ? 720 : 620;
  const height = large ? 400 : 290;
  const nodeMap = new Map();
  const nodes = network.nodes.map((node, index) => {
    const position = positions[index] || positions[index % positions.length];
    nodeMap.set(node.id, { ...node, ...position });
    return { ...node, ...position };
  });
  const colors = { Customer: '#6696ff', Card: '#ad8cff', Device: '#f5b94c', 'IP address': '#4fe0d0', Merchant: '#39d49a', 'Linked account': '#f2788f' };
  const nodeColor = (node) => colors[node.type] || '#8294ad';
  const edges = network.edges.map((edge) => {
    const source = nodeMap.get(edge.source);
    const target = nodeMap.get(edge.target);
    if (!source || !target) return '';
    const midX = (source.x + target.x) / 2;
    const midY = (source.y + target.y) / 2 - 10;
    return `<g><line class="graph-edge ${edge.tone === 'risk' ? 'risk' : ''}" x1="${source.x}" y1="${source.y}" x2="${target.x}" y2="${target.y}" /><text x="${midX}" y="${midY}" fill="#607895" font-size="8" text-anchor="middle">${escapeHtml(edge.label)}</text></g>`;
  }).join('');
  const nodeMarkup = nodes.map((node) => `<g class="graph-node"><circle class="node-halo" cx="${node.x}" cy="${node.y}" r="${node.type === 'Customer' ? 22 : 19}" /><circle cx="${node.x}" cy="${node.y}" r="${node.type === 'Customer' ? 10 : 8}" fill="${nodeColor(node)}" fill-opacity=".86" stroke="${nodeColor(node)}" stroke-opacity=".65" /><text class="node-label" x="${node.x}" y="${node.y + 30}" text-anchor="middle">${escapeHtml(truncate(node.label, large ? 22 : 18))}</text><text class="node-type" x="${node.x}" y="${node.y + 43}" text-anchor="middle">${escapeHtml(node.type)}</text></g>`).join('');
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Connected entity graph for ${escapeHtml(caseItem.id)}"><defs><filter id="nodeGlow"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>${edges}${nodeMarkup}</svg>`;
}

function renderEvidenceCard(item) {
  return `<article class="evidence-card">
    <div class="evidence-card-top"><span class="category-chip ${categoryClass(item.category)}">${escapeHtml(item.category)}</span><span class="confidence-score"><strong>${percent(item.confidence)}</strong> confidence</span></div>
    <h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.excerpt)}</p>
    <div class="evidence-card-source">${escapeHtml(item.source)}</div>
    ${(item.facts || []).length ? `<div class="evidence-facts">${item.facts.slice(0, 3).map((fact) => `<span class="fact-chip">${escapeHtml(fact)}</span>`).join('')}</div>` : ''}
    ${(item.graphPath || []).length ? `<div class="graph-path">${item.graphPath.map((part, index) => `${index ? '<span class="path-arrow">›</span>' : ''}<span>${escapeHtml(truncate(part, 17))}</span>`).join('')}</div>` : ''}
  </article>`;
}

function renderTimeline(caseItem) {
  return [...(caseItem.timeline || [])].reverse().map((item) => `<div class="timeline-item"><div class="timeline-time">${dateLabel(item.at)}</div><div class="timeline-marker ${escapeHtml(item.tone || 'blue')}"></div><div class="timeline-content"><strong>${escapeHtml(item.event)}</strong><p>${escapeHtml(item.detail)}</p><span class="timeline-actor">${escapeHtml(item.actor)}</span></div></div>`).join('');
}

function renderActionPanel(caseItem) {
  const action = caseItem.nextAction;
  const pending = caseItem.pendingEvidence;
  let body = '';
  if (!caseItem.agentRun) {
    body = `<h3>Run investigation first</h3><p class="action-description">The trigger is recorded, but the agent has not yet traversed the graph or synthesized evidence.</p><p class="action-rationale"><strong>Safe first step:</strong> investigate before recommending an irreversible payment action.</p><div class="action-buttons"><button class="btn btn-primary" data-action="run-case" data-case-id="${escapeHtml(caseItem.id)}">Run agent investigation <span>→</span></button></div>`;
  } else if (pending?.status === 'requested') {
    body = `<div class="pending-request"><strong>Evidence request pending</strong><p>${escapeHtml(pending.label)} is waiting for the approved response. No irreversible action has been taken.</p></div><div class="action-buttons"><button class="btn btn-primary" data-action="receive-evidence" data-case-id="${escapeHtml(caseItem.id)}">Receive response <span>→</span></button></div><div class="approval-route"><span>⌁</span> Purpose: ${escapeHtml(pending.purpose || 'reduce remaining uncertainty')}</div>`;
  } else if (!action) {
    body = `<p class="action-description">The agent has not generated a recommendation yet. Run the first investigation to retrieve connected evidence.</p><div class="action-buttons"><button class="btn btn-primary" data-action="run-case" data-case-id="${escapeHtml(caseItem.id)}">Run agent investigation <span>→</span></button></div>`;
  } else {
    const executed = action.status === 'executed';
    body = `<h3>${escapeHtml(action.label)}</h3><p class="action-description">${escapeHtml(action.description || '')}</p><p class="action-rationale"><strong>Why:</strong> ${escapeHtml(action.rationale || 'The current case evidence supports this next step.')}</p><div class="action-meta"><span class="policy-chip">${escapeHtml(action.requiresApproval ? 'Approval gated' : 'Policy automated')}</span><span class="policy-chip">${escapeHtml(action.approvalRoute || 'Policy route')}</span></div>`;
    if (!executed) body += `<div class="action-buttons">${renderActionButton(caseItem)}</div>`;
    else body += `<div class="action-buttons"><span class="control-ok">✓ Executed and written to graph</span></div>`;
  }
  return `<section class="panel next-action-card"><div class="panel-body"><div class="action-label">Next best action</div>${body}</div></section>`;
}

function renderCaseDetail(caseItem) {
  const risk = caseItem.risk;
  const evidence = caseItem.evidence || [];
  const memory = (caseItem.memoryMatches || []).slice(0, 3);
  const graph = caseItem.graphQuery || { pathsFound: 0, nodesQueried: 0, depth: 0 };
  return `<div class="case-page">
    <div class="case-breadcrumb"><button data-route="overview">Investigation desk</button><span>/</span><span>${escapeHtml(caseItem.customerName)}</span><span>/</span><span class="current">${escapeHtml(caseItem.id)}</span></div>
    <div class="case-heading"><div class="case-heading-left"><div class="person-avatar">${escapeHtml(caseItem.initials || initials(caseItem.customerName))}</div><div><h1>${escapeHtml(caseItem.customerName)}</h1><div class="case-heading-sub"><span class="mono">${escapeHtml(caseItem.id)}</span><span class="sep">·</span><span>${escapeHtml(caseItem.customerId)}</span><span class="sep">·</span>${statusPill(caseItem.status)}<span class="sep">·</span><span>updated ${relativeTime(caseItem.updatedAt)}</span></div></div></div><div class="case-heading-actions"><button class="btn btn-ghost btn-small" data-action="export-case" data-case-id="${escapeHtml(caseItem.id)}">Export record <span>↓</span></button>${!caseItem.agentRun ? `<button class="btn btn-primary btn-small" data-action="run-case" data-case-id="${escapeHtml(caseItem.id)}">Run agent <span>→</span></button>` : ''}</div></div>
    <div class="case-stat-strip"><div class="case-stat"><span class="case-stat-label">Authorization</span><strong class="case-stat-value amount">${escapeHtml(money(caseItem.amount, caseItem.currency))}</strong></div><div class="case-stat"><span class="case-stat-label">Merchant</span><strong class="case-stat-value">${escapeHtml(caseItem.merchant)}</strong></div><div class="case-stat"><span class="case-stat-label">Leading typology</span><strong class="case-stat-value">${escapeHtml(caseItem.suspectedPatternLabel)}</strong></div><div class="case-stat"><span class="case-stat-label">Trigger</span><strong class="case-stat-value">${escapeHtml(caseItem.trigger.label)}</strong></div></div>
    <div class="case-layout">
      <div class="case-main-column">
        <section class="panel decision-hero"><div class="decision-hero-main"><div class="decision-icon">${iconForPattern(caseItem.suspectedPattern)}</div><div class="decision-copy"><div class="eyebrow">Agent assessment · ${escapeHtml(caseItem.graphQuery?.algorithm || 'GraphRAG synthesis')}</div><h2>${escapeHtml(caseItem.suspectedPatternLabel)} <span class="muted-copy">· ${escapeHtml(riskText(risk.level))} risk</span></h2><p>${escapeHtml(caseItem.summary || 'Run the agent to synthesize a case assessment.')}</p></div><div class="decision-confidence"><strong>${percent(risk.confidence)}</strong><span>confidence</span></div></div><div class="decision-details"><div class="detail-block"><div class="detail-block-label">Agent explanation</div><p>${escapeHtml(caseItem.findings?.[0]?.explanation || 'The agent will explain the evidence, remaining uncertainty, and selected action here.')}</p></div><div class="detail-block"><div class="detail-block-label">Evidence basis</div><div class="detail-pills"><span class="detail-pill">${evidence.length} evidence items</span><span class="detail-pill">${graph.pathsFound || 0} graph paths</span><span class="detail-pill">${escapeHtml(risk.uncertainty)} uncertainty</span></div></div></div></section>
        <section class="panel evidence-section"><div class="panel-header"><div class="panel-title"><h2>Retrieved evidence</h2><p>GraphRAG context passed to the agent</p></div><span class="evidence-count">${evidence.length} items · ${percent(caseItem.risk.confidence)} avg confidence</span></div><div class="evidence-grid">${evidence.map(renderEvidenceCard).join('') || '<div class="queue-empty">No evidence yet. Run the agent to begin graph retrieval.</div>'}</div></section>
        <section class="panel graph-panel"><div class="panel-header"><div class="panel-title"><h2>Connected evidence graph</h2><p>${escapeHtml(graph.algorithm || 'Bounded traversal')} · ${escapeHtml(graph.nodesQueried || caseItem.network?.nodes?.length || 0)} entities · ${escapeHtml(graph.pathsFound || 0)} paths</p></div><button class="text-link" data-route="graph">Open explorer →</button></div><div class="graph-canvas">${graphSvg(caseItem)}<div class="graph-legend"><span class="legend-item"><i class="legend-dot customer"></i>Customer</span><span class="legend-item"><i class="legend-dot device"></i>Device</span><span class="legend-item"><i class="legend-dot account"></i>Linked account</span><span class="legend-item"><i class="legend-dot merchant"></i>Merchant</span></div></div></section>
        <section class="panel timeline-section"><div class="panel-header"><div class="panel-title"><h2>Case timeline</h2><p>Every decision and evidence update is retained</p></div><span class="evidence-count">${(caseItem.timeline || []).length} events</span></div><div class="panel-body">${renderTimeline(caseItem)}</div></section>
      </div>
      <aside class="case-aside">
        <section class="panel risk-card"><div class="risk-card-header"><h3>Risk & uncertainty</h3>${riskPill(risk.level)}</div><div class="risk-number"><strong>${percent(risk.score)}</strong><span>risk score</span></div><div class="risk-track"><span style="width:${Math.max(3, Number(risk.score) * 100)}%"></span></div><div class="risk-caption"><span>Baseline ${percent(risk.baseline)}</span><span>High confidence threshold 80%</span></div><div class="confidence-card"><div class="confidence-head"><span>Evidence confidence</span><strong>${percent(risk.confidence)}</strong></div><div class="confidence-track"><span style="width:${Math.max(3, Number(risk.confidence) * 100)}%"></span></div><div class="uncertainty-row"><span>Remaining uncertainty</span><strong>${escapeHtml(risk.uncertainty)}</strong></div></div></section>
        ${renderActionPanel(caseItem)}
        <section class="panel memory-mini"><h3>Case memory</h3><p>${caseItem.agentRun ? 'Similar entities and outcomes retrieved through GraphRAG.' : 'Run the agent to retrieve similar cases and recurring entities.'}</p>${memory.length ? memory.map((item) => `<div class="memory-match"><div class="memory-match-icon">◌</div><div class="memory-match-copy"><strong>${escapeHtml(item.caseId)} · ${escapeHtml(item.pattern)}</strong><span>${escapeHtml(item.outcome || 'Prior case')} · ${escapeHtml(item.reason)}</span></div><span class="memory-score">${percent(item.score)}</span></div>`).join('') : '<div class="muted-copy" style="font-size:10px">No similar cases cached for this trigger.</div>'}<button class="text-link" data-route="memory" style="margin-top:12px">Open memory →</button></section>
        <section class="panel control-card"><h3>Control status</h3><div class="control-row"><span>TigerGraph adapter</span><span class="control-ok">Connected</span></div><div class="control-row"><span>Policy engine</span><span class="control-ok">Enforced</span></div><div class="control-row"><span>Case write-back</span><span class="${caseItem.writtenToGraph ? 'control-ok' : 'muted-copy'}">${caseItem.writtenToGraph ? 'Recorded' : 'Pending'}</span></div><div class="control-row"><span>SAR / regulatory</span><span class="${caseItem.sarRequired === 'not_required' ? 'control-ok' : 'permission-review'}">${escapeHtml(caseItem.sarRequired === 'not_required' ? 'Not required' : 'Review draft')}</span></div></section>
      </aside>
    </div>
  </div>`;
}

function renderMemory() {
  const dashboard = state.dashboard;
  const counts = dashboard.cases.reduce((map, item) => { map[item.suspectedPatternLabel] = (map[item.suspectedPatternLabel] || 0) + 1; return map; }, {});
  const resolved = dashboard.cases.filter((item) => ['resolved', 'monitoring'].includes(item.status));
  return `<div class="page"><div class="page-heading"><div><div class="eyebrow"><span class="status-pulse"></span>Persistent learning layer</div><h1>Case memory</h1><p>Prior investigations become weak evidence: similar typologies, shared entities, and analyst outcomes are retrieved with their original context.</p></div><div class="heading-actions"><button class="btn btn-ghost" data-route="overview">Back to queue <span>↗</span></button></div></div>
    <div class="subpage-grid"><div class="panel"><div class="panel-header"><div class="panel-title"><h2>Recurring typologies</h2><p>Patterns observed across the current benchmark queue</p></div><span class="evidence-count">${Object.keys(counts).length} patterns</span></div><div class="panel-body"><div class="typology-grid">${Object.entries(counts).map(([name, count], index) => `<article class="typology-card"><div class="typology-card-top"><div class="typology-symbol">${iconForPattern(Object.keys(counts)[index] === name ? name : name)}</div><span class="typology-trend">${index === 0 ? '+18%' : index === 1 ? '+11%' : 'stable'}</span></div><h3>${escapeHtml(name)}</h3><p>${index === 0 ? 'New device, velocity spike, and linked-account paths remain the strongest connected combination.' : index === 1 ? 'Beneficiaries move quickly after high-risk transfers; timing is a useful discriminator.' : 'Prior benign explanations help separate true risk from expected profile changes.'}</p><div class="typology-foot"><span>${count} cases</span><span>${index === 2 ? 'reviewed' : 'monitor'}</span></div></article>`).slice(0, 3).join('')}</div></div></div>
      <section class="panel"><div class="panel-header"><div class="panel-title"><h2>Memory events</h2><p>Signals learned from completed investigations</p></div></div><div class="panel-body"><div class="memory-events">${(dashboard.memoryEvents || []).map((event) => `<article class="memory-event"><div class="memory-event-head"><h3>${escapeHtml(event.title)}</h3><span class="event-count">${event.count} cases · ${escapeHtml(event.trend)}</span></div><p>${escapeHtml(event.detail)}</p><div class="entity-list">${event.entities.map((entity) => `<span class="entity-chip">${escapeHtml(entity)}</span>`).join('')}</div></article>`).join('')}</div></div></section></div>
    <section class="panel" style="margin-top:18px"><div class="panel-header"><div class="panel-title"><h2>Recent outcomes</h2><p>Cases available as retrieval context for future investigations</p></div><span class="evidence-count">${resolved.length} closed or monitored</span></div><div class="panel-body" style="overflow-x:auto"><table class="resolved-table"><thead><tr><th>Case</th><th>Customer</th><th>Typology</th><th>Outcome</th><th>Confidence</th><th></th></tr></thead><tbody>${resolved.map((item) => `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.customerName)}</td><td>${escapeHtml(item.suspectedPatternLabel)}</td><td><span class="outcome-chip ${item.outcome === 'contained' ? 'contained' : ''}">${escapeHtml(item.outcome || statusText(item.status))}</span></td><td class="mono">${percent(item.risk.confidence)}</td><td><button class="text-link" data-open-case="${escapeHtml(item.id)}">Inspect →</button></td></tr>`).join('') || '<tr><td colspan="6">No resolved cases in the current demo state.</td></tr>'}</tbody></table></div></section>
  </div>`;
}

function renderGraphPage() {
  const caseItem = selectedCase() || state.dashboard.cases[0];
  const entities = caseItem?.network?.nodes || [];
  return `<div class="page"><div class="page-heading"><div><div class="eyebrow"><span class="status-pulse"></span>TigerGraph connection</div><h1>Graph explorer</h1><p>Inspect the bounded entity neighborhood used by the agent. Red dashed edges mark relationships contributing to the current risk hypothesis.</p></div><div class="heading-actions"><select class="select-control" data-case-selector>${state.dashboard.cases.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === caseItem?.id ? 'selected' : ''}>${escapeHtml(item.id)} · ${escapeHtml(item.customerName)}</option>`).join('')}</select></div></div>
    <div class="graph-explorer-layout"><section class="panel graph-large"><div class="panel-header"><div class="panel-title"><h2>${escapeHtml(caseItem?.id || 'Select a case')}</h2><p>${escapeHtml(caseItem?.suspectedPatternLabel || '')} · ${escapeHtml(caseItem?.graphQuery?.algorithm || 'bounded traversal')}</p></div>${statusPill(caseItem?.status)}</div><div class="graph-canvas">${graphSvg(caseItem || { network: { nodes: [], edges: [] } }, true)}<div class="graph-legend"><span class="legend-item"><i class="legend-dot customer"></i>Customer</span><span class="legend-item"><i class="legend-dot device"></i>Device</span><span class="legend-item"><i class="legend-dot account"></i>Linked account</span><span class="legend-item"><i class="legend-dot merchant"></i>Merchant</span></div></div></section><aside class="panel"><div class="panel-header"><div class="panel-title"><h2>Connected entities</h2><p>Only the retained investigation neighborhood</p></div></div><div class="panel-body"><div class="graph-entity-list">${entities.map((node) => { const colors = { Customer: '#6696ff', Card: '#ad8cff', Device: '#f5b94c', 'IP address': '#4fe0d0', Merchant: '#39d49a', 'Linked account': '#f2788f' }; return `<div class="graph-entity"><i class="graph-entity-dot" style="background:${colors[node.type] || '#8294ad'}"></i><div class="graph-entity-copy"><strong>${escapeHtml(node.label)}</strong><span>${escapeHtml(node.type)} · ${escapeHtml(node.detail || '')}</span></div></div>`; }).join('') || '<div class="queue-empty">No graph entities.</div>'}</div><div class="control-row" style="margin-top:18px"><span>Traversal depth</span><strong class="mono">${escapeHtml(caseItem?.graphQuery?.depth || 0)} hops</strong></div><div class="control-row"><span>Nodes queried</span><strong class="mono">${escapeHtml(caseItem?.graphQuery?.nodesQueried || 0)}</strong></div><div class="control-row"><span>Paths found</span><strong class="mono">${escapeHtml(caseItem?.graphQuery?.pathsFound || 0)}</strong></div></div></aside></div>
  </div>`;
}

function renderPolicies() {
  const snapshot = state.policies || { policies: [], actions: [] };
  return `<div class="page"><div class="page-heading"><div><div class="eyebrow"><span class="status-pulse"></span>Control plane</div><h1>Policy center</h1><p>Recommendations and execution are separated by explicit permissions, approval routes, and a complete decision record.</p></div><div class="heading-actions"><button class="btn btn-ghost" data-action="reload-policies">Reload policy snapshot <span>↻</span></button></div></div>
    <div class="policy-grid">${snapshot.policies.map((policy) => `<article class="policy-card"><div class="policy-card-head"><h3>${escapeHtml(policy.name)}</h3><span class="policy-id">${escapeHtml(policy.id)}</span></div><p>${escapeHtml(policy.description)}</p><div class="policy-meta"><span>Applies to <strong>${policy.appliesTo.length} actions</strong></span><span>SLA <strong>${escapeHtml(policy.sla)}</strong></span></div><div class="policy-meta"><span>Route <strong>${escapeHtml(policy.approvalRoutes.join(' · '))}</strong></span></div></article>`).join('')}</div>
    <section class="panel" style="margin-top:18px"><div class="panel-header"><div class="panel-title"><h2>Action permission matrix</h2><p>Agent can recommend every listed action; only policy-approved routes can execute.</p></div><span class="evidence-count">${snapshot.actions.length} actions</span></div><div class="panel-body" style="overflow-x:auto"><table class="permission-matrix"><thead><tr><th>Action</th><th>Permission</th><th>Policy</th><th>Execution</th><th>Approval route</th></tr></thead><tbody>${snapshot.actions.map((action) => `<tr><td>${escapeHtml(action.label)}</td><td class="mono">${escapeHtml(action.permission)}</td><td class="mono">${escapeHtml(action.policyId)}</td><td class="${action.requiresApproval ? 'permission-review' : 'permission-yes'}">${action.requiresApproval ? 'Human approval' : 'Automated'}</td><td>${escapeHtml(action.approvalRoute)}</td></tr>`).join('')}</tbody></table></div></section>
  </div>`;
}

function renderBenchmark() {
  const cases = state.dashboard.cases;
  const completed = cases.filter((item) => item.writtenToGraph).length;
  return `<div class="page"><div class="page-heading"><div><div class="eyebrow"><span class="status-pulse"></span>Evaluation workspace</div><h1>20-case benchmark</h1><p>Each case is a complete investigation record: evidence, findings, decision, approval route, graph write-back, and SAR status.</p></div><div class="heading-actions"><button class="btn btn-ghost" data-action="export-all">Export all answers <span>↓</span></button><button class="btn btn-primary" data-route="overview">Open investigation desk <span>→</span></button></div></div>
    <div class="benchmark-banner"><div class="banner-copy"><div class="banner-icon">▦</div><div><h2>HHGOA-style evaluation set</h2><p>Synthetic offline data · swap in the official HHGOA_IEEE loader for scoring.</p></div></div><div class="banner-progress"><div class="banner-progress-head"><span>Case records written</span><strong>${completed}/${cases.length}</strong></div><div class="meter-track"><div class="meter-fill" style="width:${cases.length ? completed / cases.length * 100 : 0}%"></div></div></div></div>
    <section class="panel"><div class="panel-header"><div class="panel-title"><h2>Benchmark cases</h2><p>Click any row to continue its investigation</p></div><span class="evidence-count">Same question format for every team</span></div><div class="benchmark-table-wrap"><table class="benchmark-table"><thead><tr><th>Case</th><th>Customer</th><th>Pattern</th><th>Status</th><th>Risk</th><th>Next best action</th><th>Graph</th></tr></thead><tbody>${cases.map((item) => `<tr data-open-case="${escapeHtml(item.id)}"><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.customerName)}</td><td>${escapeHtml(item.suspectedPatternLabel)}</td><td>${statusPill(item.status)}</td><td><span class="risk-cell"><i class="risk-dot ${escapeHtml(item.risk.level)}"></i>${percent(item.risk.score)}</span></td><td class="answer-cell">${escapeHtml(item.nextAction?.label || 'Run investigation')}</td><td><span class="graph-state ${item.writtenToGraph ? '' : 'pending'}">${item.writtenToGraph ? '✓ written' : 'pending'}</span></td></tr>`).join('')}</tbody></table></div></section>
  </div>`;
}

function render() {
  if (!state.dashboard) {
    main.innerHTML = `<div class="loading-state"><div class="loading-spinner"></div><span>Connecting to the investigation workspace…</span></div>`;
    return;
  }
  setActiveRoute(state.route);
  if (state.route === 'overview') main.innerHTML = renderOverview();
  else if (state.route === 'case') main.innerHTML = renderCaseDetail(selectedCase());
  else if (state.route === 'memory') main.innerHTML = renderMemory();
  else if (state.route === 'graph') main.innerHTML = renderGraphPage();
  else if (state.route === 'policies') main.innerHTML = renderPolicies();
  else if (state.route === 'benchmark') main.innerHTML = renderBenchmark();
  document.getElementById('nav-open-count').textContent = state.dashboard.metrics.open;
  document.getElementById('nav-benchmark-count').textContent = `${state.dashboard.metrics.benchmarkProgress}/${state.dashboard.cases.length}`;
}

async function refreshDashboard() {
  const payload = await api('/api/dashboard');
  state.dashboard = payload;
  if (!state.dashboard.cases.some((item) => item.id === state.selectedCaseId)) state.selectedCaseId = state.dashboard.cases[0]?.id;
  render();
}

async function navigate(route, caseId = null) {
  state.route = route;
  if (caseId) state.selectedCaseId = caseId;
  if (route === 'policies' && !state.policies) await loadPolicies();
  const hash = route === 'case' ? `#case/${state.selectedCaseId}` : `#${route}`;
  if (window.location.hash !== hash) history.replaceState(null, '', hash);
  render();
  main.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  sidebar.classList.remove('open');
}

async function loadPolicies() {
  state.policies = await api('/api/policies');
}

async function runCase(caseId) {
  const result = await api(`/api/cases/${encodeURIComponent(caseId)}/run`, { method: 'POST', body: JSON.stringify({}) });
  state.selectedCaseId = caseId;
  showToast(result.case?.agentRun ? 'Agent completed the graph investigation and updated the case.' : 'Agent updated the case.');
  await refreshDashboard();
}

async function requestEvidence(caseId) {
  const result = await api(`/api/cases/${encodeURIComponent(caseId)}/evidence`, { method: 'POST', body: JSON.stringify({ operation: 'request' }) });
  state.selectedCaseId = caseId;
  showToast(result.changed ? 'Controlled evidence request created. No irreversible action was taken.' : result.reason || 'Evidence request unchanged.', result.changed ? 'success' : 'error');
  await refreshDashboard();
}

async function receiveEvidence(caseId) {
  const result = await api(`/api/cases/${encodeURIComponent(caseId)}/evidence`, { method: 'POST', body: JSON.stringify({ operation: 'receive' }) });
  state.selectedCaseId = caseId;
  showToast(result.changed ? 'Evidence received. Risk and recommendation were recalculated.' : result.reason || 'No response was received.', result.changed ? 'success' : 'error');
  await refreshDashboard();
}

async function executeAction(caseId, approved) {
  const current = state.dashboard.cases.find((item) => item.id === caseId);
  const result = await api(`/api/cases/${encodeURIComponent(caseId)}/action`, { method: 'POST', body: JSON.stringify({ actionType: current?.nextAction?.type, approved }) });
  state.selectedCaseId = caseId;
  showToast(result.changed ? 'Action recorded and written to the case graph.' : result.reason || 'Action held by policy control.', result.changed ? 'success' : 'error');
  await refreshDashboard();
}

function openNewCaseModal() {
  document.getElementById('modal-root').innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="new-case-title" data-modal-content><div class="modal-header"><div><h2 id="new-case-title">Start an investigation</h2><p>Create a case from a signal, report, or analyst request.</p></div><button class="modal-close" data-action="close-modal" aria-label="Close">×</button></div><form id="new-case-form"><div class="modal-body"><div class="form-grid"><div class="form-field"><label for="new-customer">Customer name</label><input id="new-customer" name="customerName" required placeholder="e.g. Jordan Lee" /></div><div class="form-field"><label for="new-customer-id">Customer ID</label><input id="new-customer-id" name="customerId" required placeholder="CUS-00000" /></div><div class="form-field"><label for="new-amount">Amount (USD)</label><input id="new-amount" name="amount" type="number" min="0" step="0.01" value="499.00" /></div><div class="form-field"><label for="new-risk">Risk signal</label><select id="new-risk" name="riskScore"><option value="0.94">Critical · 94%</option><option value="0.78">High · 78%</option><option value="0.56">Medium · 56%</option></select></div><div class="form-field full"><label for="new-merchant">Merchant or source</label><input id="new-merchant" name="merchant" required placeholder="Merchant / channel" /></div><div class="form-field full"><label for="new-label">Trigger description</label><input id="new-label" name="label" value="Analyst requested review" placeholder="What initiated the signal?" /></div></div><div class="modal-footer"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Create case <span>→</span></button></div></div></form></section></div>`;
  document.getElementById('new-customer').focus();
}

function closeModal() { document.getElementById('modal-root').innerHTML = ''; }

async function submitNewCase(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  data.riskScore = Number(data.riskScore);
  data.amount = Number(data.amount);
  const result = await api('/api/cases', { method: 'POST', body: JSON.stringify(data) });
  closeModal();
  state.dashboard.cases.unshift(result.case);
  state.dashboard.metrics.open += 1;
  if (result.case.risk.score >= 0.65) state.dashboard.metrics.highRisk += 1;
  state.selectedCaseId = result.case.id;
  showToast(`${result.case.id} created. The agent is ready to investigate.`);
  await navigate('case', result.case.id);
}

function handleError(error) {
  showToast(error.message || 'Something went wrong. Is the TRACE server running?', 'error');
}

document.addEventListener('click', async (event) => {
  const routeButton = event.target.closest('[data-route]');
  if (routeButton) {
    event.preventDefault();
    try { await navigate(routeButton.dataset.route); } catch (error) { handleError(error); }
    return;
  }
  const caseTarget = event.target.closest('[data-open-case]');
  if (caseTarget && !event.target.closest('button')) {
    event.preventDefault();
    await navigate('case', caseTarget.dataset.openCase);
    return;
  }
  const actionTarget = event.target.closest('[data-action]');
  if (!actionTarget) return;
  if (actionTarget.classList.contains('modal-backdrop') && event.target !== actionTarget) return;
  const action = actionTarget.dataset.action;
  try {
    if (action === 'new-case') openNewCaseModal();
    else if (action === 'close-modal') closeModal();
    else if (action === 'reset-demo') {
      if (window.confirm('Reset all demo cases to their initial state?')) {
        await api('/api/reset', { method: 'POST', body: '{}' });
        state.selectedCaseId = 'HHGOA-2401';
        state.filters = { q: '', status: 'all', risk: 'all' };
        showToast('Demo state reset.');
        await refreshDashboard();
      }
    } else if (action === 'notifications') showToast('No new critical alerts. The agent is monitoring the queue.');
    else if (action === 'run-case') await runCase(actionTarget.dataset.caseId);
    else if (action === 'request-evidence') await requestEvidence(actionTarget.dataset.caseId);
    else if (action === 'receive-evidence') await receiveEvidence(actionTarget.dataset.caseId);
    else if (action === 'execute-action') await executeAction(actionTarget.dataset.caseId, actionTarget.dataset.approved === 'true');
    else if (action === 'export-case') { window.location.href = `/api/export/${encodeURIComponent(actionTarget.dataset.caseId)}`; showToast('Case record export started.'); }
    else if (action === 'export-all') { window.location.href = '/api/cases/export-all'; showToast('Benchmark answer export started.'); }
    else if (action === 'reload-policies') { await loadPolicies(); render(); showToast('Policy snapshot reloaded.'); }
  } catch (error) { handleError(error); }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.matches('[data-open-case]')) navigate('case', event.target.dataset.openCase);
  if (event.key === 'Escape') closeModal();
});

document.addEventListener('input', (event) => {
  const filter = event.target.dataset.filter;
  if (!filter) return;
  state.filters[filter] = event.target.value;
  if (state.route === 'overview') render();
});

document.addEventListener('change', async (event) => {
  if (event.target.dataset.filter) {
    state.filters[event.target.dataset.filter] = event.target.value;
    if (state.route === 'overview') render();
  }
  if (event.target.matches('[data-case-selector]')) {
    await navigate('case', event.target.value);
  }
});

document.addEventListener('submit', async (event) => {
  if (event.target.id !== 'new-case-form') return;
  event.preventDefault();
  try { await submitNewCase(event.target); } catch (error) { handleError(error); }
});

document.getElementById('mobile-menu').addEventListener('click', () => sidebar.classList.toggle('open'));

window.addEventListener('hashchange', () => {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return;
  if (hash.startsWith('case/')) navigate('case', hash.slice(5));
  else navigate(hash);
});

(async function boot() {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('case/')) { state.route = 'case'; state.selectedCaseId = hash.slice(5); }
  else if (hash) state.route = hash;
  try {
    await refreshDashboard();
  } catch (error) {
    main.innerHTML = `<div class="page"><div class="panel" style="max-width:620px;margin:8vh auto;padding:28px"><div class="eyebrow">Connection error</div><h1 style="margin:0;font-size:24px">Start the TRACE server</h1><p style="color:var(--muted);font-size:12px;line-height:1.6">The browser could not reach the local API. Run <span class="mono" style="color:var(--blue-bright)">npm start</span> from the project directory, then refresh this page.</p><p style="color:var(--red);font-size:11px">${escapeHtml(error.message)}</p></div></div>`;
  }
}());
