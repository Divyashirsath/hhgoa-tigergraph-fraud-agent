/**
 * GraphRAG seam.
 *
 * The demo returns explainable, pre-computed evidence chunks so it can run
 * offline. In a real deployment this module would call the graph adapter and a
 * document retriever, then pass only the relevant context to the LLM planner.
 */

function scoreEvidence(evidence, query) {
  const text = `${evidence.title} ${evidence.excerpt} ${evidence.category}`.toLowerCase();
  const terms = String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);
  const matches = terms.filter((term) => text.includes(term)).length;
  return Math.min(0.99, evidence.confidence + matches * 0.015);
}

function retrieveEvidence(caseData, options = {}) {
  const query = options.query || caseData.suspectedPattern || caseData.trigger?.type;
  const topK = options.topK || 6;
  return [...(caseData.evidence || [])]
    .map((evidence) => ({
      ...evidence,
      retrievalScore: Number(scoreEvidence(evidence, query).toFixed(3)),
      retrievalMethod: 'GraphRAG · connected context',
    }))
    .sort((a, b) => b.retrievalScore - a.retrievalScore)
    .slice(0, topK);
}

function retrievePolicyContext(actionTypes = []) {
  return actionTypes.map((actionType) => ({
    actionType,
    rule: actionType === 'block_card' || actionType === 'freeze_account'
      ? 'Containment requires Fraud Ops Lead approval and must include the supporting graph path in the case record.'
      : 'Evidence requests must be policy-approved, purpose-limited, and recorded in the case timeline.',
    source: 'Fraud response policy · POL-002/POL-001',
  }));
}

function retrieveCaseMemory(caseData, allCases = []) {
  const targetPattern = caseData.suspectedPattern || 'Unclassified';
  const targetCustomer = caseData.customerId;
  return allCases
    .filter((candidate) => candidate.id !== caseData.id)
    .map((candidate) => {
      let score = 0;
      if (candidate.suspectedPattern === targetPattern) score += 0.58;
      if (candidate.customerId === targetCustomer) score += 0.25;
      const sharedDevice = (candidate.network?.nodes || []).some(
        (node) => node.id === (caseData.network?.nodes || []).find((n) => n.type === 'Device')?.id,
      );
      if (sharedDevice) score += 0.2;
      return { case: candidate, score: Math.min(0.98, Number((0.18 + score).toFixed(2))) };
    })
    .filter(({ score }) => score >= 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

module.exports = {
  retrieveCaseMemory,
  retrieveEvidence,
  retrievePolicyContext,
};
