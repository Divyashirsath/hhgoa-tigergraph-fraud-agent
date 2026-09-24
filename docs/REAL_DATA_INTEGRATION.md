# Real HHGOA_IEEE / TigerGraph integration

The demo is intentionally deterministic so a reviewer can run the complete loop without credentials. To use the official hackathon data, keep the UI and agent contract and replace the local adapter boundary.

## 1. Load the graph

Create the HHGOA_IEEE graph schema for customers, cards, devices, transactions, IP addresses, merchants, cases, and their relationships. Preserve the original transaction and device columns in the transaction/connection vertices. Load the four-month closed investigations and the twenty benchmark cases into the case/decision portion of the schema.

## 2. Map the evidence adapter

`src/tigergraph.js` is the only graph read/write boundary used by the agent. Implement these two functions first:

```js
queryInvestigationContext(caseData) {
  // 1. Resolve the customer/card seed.
  // 2. Run bounded GSQL traversal.
  // 3. Run a graph algorithm for shared entities or pattern paths.
  // 4. Return nodes, edges, paths, scores, and the query IDs used.
}

writeCaseRecord(caseData) {
  // Upsert Case, CaseEvidence, CaseEntity, CaseDecision, and outcome edges.
  // Return the graph write receipt for the audit timeline.
}
```

The illustrative GSQL templates are exposed from `adapterStatus().gsqlExamples`. They are intentionally schema-shaped examples, not a claim that they match the official graph definition; adjust vertex and edge names to the loaded schema.

## 3. Register TigerGraph MCP tools

The local `MCP_TOOLS` list is the agent-facing contract. Map each tool to a small, auditable query:

- `investigate_transaction_paths`
- `find_shared_fraud_entities`
- `get_prior_cases_for_entities`
- `write_case_record`

Do not expose a raw `run_query` tool to the LLM. Validate parameters, enforce a graph/tenant scope, cap traversal depth and result count, and redact sensitive customer fields before returning evidence.

## 4. Add GraphRAG retrieval

Implement `retrieveEvidence()` in `src/graphrag.js` with two retrievers:

1. Graph-connected context: the bounded entity neighborhood and prior case paths.
2. Document context: fraud policy, typology definitions, and regulatory references.

Return evidence objects with `id`, `source`, `excerpt`, `confidence`, `graphPath`, and `retrievalMethod`. Pass this bounded structure to the planner; do not put the entire graph into a prompt.

## 5. Replace the deterministic planner

The current `runInvestigation()` is a reproducible reference planner. For an LLM-backed version, keep the same state transitions and policy functions, but ask the model to select from registered tools and return a structured decision:

```json
{
  "pattern": "account_takeover",
  "risk": { "score": 0.86, "confidence": 0.82, "uncertainty": "Low" },
  "evidenceIds": ["E-101", "E-104"],
  "nextAction": "block_card",
  "rationale": "Independent device, graph, and behavior signals corroborate the hypothesis.",
  "additionalEvidence": "none"
}
```

Validate model output against the case schema and run it through `evaluateAction()` before any execution. Human approval remains mandatory for containment and customer-facing actions.

## 6. Persist and evaluate

Store the exported case record for each benchmark case. Include evidence before and after any controlled request, the selected next action, approval route, graph write receipt, and SAR status. The `buildCaseRecord()` output is the submission-friendly record shape.
