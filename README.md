# TRACE — TigerGraph Agentic Fraud Investigation

TRACE is a runnable reference application for the **TigerGraph Agentic Fraud Investigation** hackathon brief. It demonstrates an agent that turns an uncertain fraud signal into a defensible, policy-aware next action.

The app is intentionally runnable with **Node.js 18+ and no third-party packages**. It ships with a deterministic local graph/data adapter so the complete investigation loop works offline. The adapter mirrors the boundaries you would use in production: TigerGraph graph queries, TigerGraph MCP tools, GraphRAG retrieval, policy checks, and human approvals are represented as explicit services and can be replaced independently.

## Run it

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000).

Other useful commands:

```bash
npm test       # run the agent/state tests
npm run dev    # restart the server when files change
```

No `npm install` step is required.

## What is implemented

- **Investigation desk:** a responsive analyst dashboard with case queue, risk/confidence metrics, filters, and a live case detail view.
- **Agent workflow:** trigger → graph investigation → evidence synthesis → uncertainty assessment → controlled evidence request → next action → case outcome.
- **Case lifecycle:** new/open, investigating, awaiting evidence, action ready, pending approval, and resolved states, with an audit timeline.
- **GraphRAG evidence:** evidence cards show the source, retrieval method, confidence, supporting graph path, and why it matters.
- **Graph explorer:** a relationship view for customer, card, device, IP address, merchant, and linked-account entities.
- **Case memory:** recurring typology/entity summaries and similar prior cases used as weak supporting context.
- **Policy and permissions:** actions expose their required approval route; unapproved actions cannot be executed by the agent.
- **Benchmark view:** 20 synthetic HHGOA-style cases with progress, answer export, and a SAR preview.
- **Integration seams:** `src/tigergraph.js`, `src/graphrag.js`, and `src/policies.js` document and isolate the real integration points.

## Demo walkthrough

1. Start the app and open **Investigation desk**.
2. Select `HHGOA-2401` (Maya Chen). It begins with an ambiguous account-takeover signal.
3. Click **Run agent investigation**. The agent adds graph and behavior findings, updates uncertainty, and recommends the next controlled step.
4. Click **Request device verification**, then **Receive evidence** to progress the case without pretending uncertain evidence is already known.
5. Review the policy-gated recommendation, then click **Approve & execute** as the mock Fraud Ops approver.
6. Open **Case memory** to see how the completed decision is retained for future investigations.
7. Open **Benchmark** to inspect or export the 20 case answer records.

The data is synthetic and is not a copy of HHGOA_IEEE. To use the real hackathon dataset, replace the adapter in `src/seed.js` or provide a loader that maps the dataset into the documented case model.

## Real TigerGraph integration

The demo adapter is deliberately small and deterministic. For a production/hackathon deployment:

1. Create the graph schema and load the HHGOA_IEEE data into TigerGraph Community Edition or Savanna.
2. Implement the query functions in `src/tigergraph.js` with GSQL traversal and TigerGraph graph algorithms.
3. Expose those functions through TigerGraph MCP and register the MCP tools with the agent runtime.
4. Implement `retrieveEvidence()` in `src/graphrag.js` using graph-connected context plus policy/document retrieval. Pass the retrieved context to the LLM; do not send the entire graph as an unstructured prompt.
5. Replace the deterministic analyst in `src/agent.js` with an LLM-backed planner that can call only the registered tools.
6. Persist cases, evidence requests, decisions, approvals, and outcomes in a durable store while continuing to write the case record to the graph.

The local adapter labels all source types and reasoning steps so the demo remains inspectable and reproducible without an API key.

## Create and query the TigerGraph graph

A complete local graph setup is included in [`graph/README.md`](graph/README.md):

```powershell
cd "C:\Users\HP\OneDrive\Documents\Default Project"
docker compose -f .\\graph\\docker-compose.yml up -d
docker exec -it trace-tigergraph gadmin start all
docker exec trace-tigergraph gsql /home/tigergraph/trace-graph/schema.gsql
docker exec trace-tigergraph gsql /home/tigergraph/trace-graph/demo_loading_job.gsql
docker exec trace-tigergraph gsql /home/tigergraph/trace-graph/queries.gsql
```

Open GraphStudio at [http://localhost:14240](http://localhost:14240). The schema creates the `HHGOA_IEEE` graph, the demo loader adds sample customers/transactions/cases/evidence, and the query file installs `case_neighborhood`, `shared_device_entities`, and `customer_case_history`.

## Deploy to GitHub and Render

The repository includes `render.yaml`, `Dockerfile`, and a GitHub Actions CI workflow. GitHub Pages is not used because TRACE has a Node API.

1. Create an empty GitHub repository.
2. From this folder, run:

```powershell
git init
git add .
git commit -m "Build TRACE fraud investigation agent"
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

3. In Render, choose **New → Blueprint**, connect the GitHub repository, and apply `render.yaml`.
4. Render will use `npm install`, `npm start`, and `/api/health`; the deployed URL will look like `https://trace-fraud-investigation.onrender.com`.

See [`DEPLOY.md`](DEPLOY.md) for the complete command list and troubleshooting.

## Project layout

```text
.
├── public/
│   ├── index.html       # application shell
│   ├── styles.css       # dashboard visual system
│   └── app.js           # browser UI and API interaction
├── src/
│   ├── agent.js         # deterministic agent workflow
│   ├── seed.js          # 20 synthetic benchmark cases
│   ├── tigergraph.js   # graph/MCP adapter seam + GSQL templates
│   ├── graphrag.js      # evidence retrieval seam
│   ├── policies.js      # policy and approval guardrails
│   └── store.js         # in-memory repository
├── data/
│   └── README.md        # synthetic-data boundary and loader notes
├── graph/
│   ├── schema.gsql      # HHGOA_IEEE graph schema
│   ├── demo_loading_job.gsql
│   ├── queries.gsql     # installed investigation queries
│   ├── data/            # small graph demo dataset
│   └── docker-compose.yml
├── docs/
│   ├── REAL_DATA_INTEGRATION.md
│   └── DEPLOY.md
├── .github/workflows/ci.yml
├── Dockerfile
├── render.yaml
├── test/
│   ├── agent.test.js
│   └── server.test.js
├── server.js            # dependency-free HTTP API/static server
└── package.json
```

## Safety note

The UI uses mock customer data and mock actions. Do not connect real payment, identity, or customer-messaging systems without adding authentication, tenant isolation, secret management, redaction, audit retention, and a formal approval service.
