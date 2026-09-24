const { createSeedState } = require('./seed');

class DemoStore {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = createSeedState();
    return this.state;
  }

  listCases() {
    return this.state.cases;
  }

  getCase(caseId) {
    return this.state.cases.find((caseData) => caseData.id === caseId) || null;
  }

  audit(entry) {
    this.state.auditLog = this.state.auditLog || [];
    this.state.auditLog.push({
      id: `AUD-${String(this.state.auditLog.length + 1).padStart(3, '0')}`,
      at: new Date().toISOString(),
      ...entry,
    });
    if (this.state.auditLog.length > 100) this.state.auditLog = this.state.auditLog.slice(-100);
  }

  rememberOutcome(caseData) {
    this.state.memoryEvents = this.state.memoryEvents || [];
    const pattern = caseData.suspectedPatternLabel || 'Unclassified activity';
    const existing = this.state.memoryEvents.find((event) => event.title.toLowerCase().includes(pattern.toLowerCase().split(' ')[0]));
    if (existing) {
      existing.count += 1;
      existing.trend = '+1 case';
      const entities = existing.entities || [];
      for (const node of caseData.network?.nodes || []) {
        if (['Device', 'Linked account'].includes(node.type) && !entities.includes(node.label)) entities.push(node.label);
      }
      existing.entities = entities.slice(0, 5);
      return existing;
    }
    const event = {
      id: `MEM-${String(this.state.memoryEvents.length + 1).padStart(3, '0')}`,
      title: `${pattern} outcome recorded`,
      detail: `${caseData.id} was ${caseData.outcome || 'reviewed'} after a policy-gated decision. The outcome is available for future GraphRAG retrieval.`,
      entities: (caseData.network?.nodes || []).filter((node) => ['Device', 'Linked account'].includes(node.type)).map((node) => node.label).slice(0, 4),
      count: 1,
      trend: 'new',
    };
    this.state.memoryEvents.unshift(event);
    return event;
  }

  snapshot() {
    return this.state;
  }
}

module.exports = { DemoStore };
