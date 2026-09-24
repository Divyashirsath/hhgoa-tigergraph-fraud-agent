/**
 * TigerGraph / TigerGraph MCP adapter seam.
 *
 * The local adapter uses the same case-shaped network as the demo seed. A real
 * implementation can replace these functions with GSQL queries and MCP tool
 * calls without changing the agent workflow or the UI.
 */

const GSQL_EXAMPLES = {
  connectedEntityNeighborhood: `INSTALL QUERY connectedEntityNeighborhood FOR GRAPH HHGOA_IEEE {
  CREATE OR REPLACE QUERY connectedEntityNeighborhood(@customerId, @cardToken, @timeWindow) FOR GRAPH HHGOA_IEEE {
    Seed = {customerId, cardToken};
    Connected = {Seed};
    Result = SELECT customer, card, device, ip, merchant, account
      FROM Connected
      WHERE DateAdded >= @timeWindow;
    RETURN Result;
  }
}`,
  sharedFraudEntities: `INSTALL QUERY sharedFraudEntities FOR GRAPH HHGOA_IEEE {
  CREATE OR REPLACE QUERY sharedFraudEntities(@entityId, @depth) FOR GRAPH HHGOA_IEEE {
    Seed = {entityId};
    Connected = {Seed};
    Neighbors = SELECT t, e FROM Connected, {TYPENAME: ACCOUNTS_CARD}-e:ACCOUNTS_USED_DEVICE->t
      WHERE t.is_risk = true;
    RETURN Neighbors;
  }
}`,
};

const MCP_TOOLS = [
  {
    name: 'investigate_transaction_paths',
    description: 'Traverse customer, card, device, IP, merchant, and account relationships in TigerGraph.',
    parameters: ['customerId', 'cardToken', 'timeWindow'],
  },
  {
    name: 'find_shared_fraud_entities',
    description: 'Run a weighted-neighbor or pattern-match query to identify connected fraud entities.',
    parameters: ['entityType', 'entityId', 'depth'],
  },
  {
    name: 'get_prior_cases_for_entities',
    description: 'Retrieve prior confirmed or cleared cases connected to the same entities.',
    parameters: ['entityIds', 'limit'],
  },
  {
    name: 'write_case_record',
    description: 'Write the investigation, evidence, decision, approval, and outcome to the graph.',
    parameters: ['caseId', 'caseRecord'],
  },
];

function queryInvestigationContext(caseData) {
  return {
    graphName: 'HHGOA_IEEE_demo',
    algorithm: 'weighted neighbor + connected component',
    nodes: caseData.network?.nodes || [],
    edges: caseData.network?.edges || [],
    paths: (caseData.evidence || [])
      .filter((item) => item.graphPath?.length)
      .map((item) => ({ evidenceId: item.id, path: item.graphPath })),
    mcpToolsUsed: ['investigate_transaction_paths', 'find_shared_fraud_entities'],
  };
}

function writeCaseRecord(caseData) {
  return {
    ok: true,
    graphName: 'HHGOA_IEEE_demo',
    vertex: `Case:${caseData.id}`,
    edgeTypes: ['CaseEvidence', 'CaseEntity', 'CaseDecision'],
    writtenAt: new Date().toISOString(),
  };
}

function adapterStatus() {
  return {
    mode: 'local-mock',
    ready: true,
    graph: 'HHGOA_IEEE_demo',
    mcpServer: 'tigergraph-mcp (adapter boundary)',
    mcpTools: MCP_TOOLS,
    gsqlExamples: GSQL_EXAMPLES,
    note: 'Illustrative GSQL templates only; replace queryInvestigationContext() and writeCaseRecord() with the live graph schema and MCP calls for the hackathon deployment.',
  };
}

module.exports = {
  GSQL_EXAMPLES,
  MCP_TOOLS,
  adapterStatus,
  queryInvestigationContext,
  writeCaseRecord,
};
