# TigerGraph graph setup

This folder contains a real TigerGraph schema, a small demo loading job, and installed investigation queries for the TRACE UI. The web app still defaults to its deterministic local adapter; these files are the path to a live graph.

## 1. Start local TigerGraph CE with Docker

From the project root:

```powershell
cd "C:\Users\HP\OneDrive\Documents\Default Project"
docker compose -f .\graph\docker-compose.yml up -d
```

Start TigerGraph services (the first start can take up to a minute):

```powershell
docker exec -it trace-tigergraph gadmin start all
```

The container exposes:

| Service | URL/port |
|---|---|
| GraphStudio | http://localhost:14240 |
| GSQL | port `14240` |
| REST++ / graph API | http://localhost:9000 |
| SSH | port `14022` |

Default local credentials for the Docker image are `tigergraph` / `tigergraph`. Change them before using anything outside a local demo.

## 2. Create the graph schema

Run the schema against the running container:

```powershell
docker exec trace-tigergraph gsql /home/tigergraph/trace-graph/schema.gsql
```

This creates the `HHGOA_IEEE` graph with these core vertices:

- `Customer`, `Card`, `Device`, `IPAddress`, `Merchant`, `LinkedAccount`
- `Transaction`
- `FraudCase`, `Evidence`, `AgentDecision`

The relationships include `Uses`, `SeenOn`, `ConnectsVia`, `AuthorizedAt`, `SharesSignal`, `Reviews`, `HasEvidence`, `Decides`, and `LinksDevice`.

> `schema.gsql` is intended for a fresh graph. To rebuild a demo graph, run `DROP GRAPH HHGOA_IEEE` in GSQL first; do not run that command against a graph containing real data.

## 3. Load the small demo graph

The demo files contain three customers, their cards/devices/IPs/merchants, transactions, cases, evidence, and decisions.

```powershell
docker exec trace-tigergraph gsql /home/tigergraph/trace-graph/demo_loading_job.gsql
```

Expected result: `load_trace_demo` finishes successfully.

## 4. Install investigation queries

```powershell
docker exec trace-tigergraph gsql /home/tigergraph/trace-graph/queries.gsql
```

This installs:

- `case_neighborhood`
- `shared_device_entities`
- `customer_case_history`

Run one from a GSQL shell:

```powershell
docker exec -it trace-tigergraph gsql
```

```gsql
USE GRAPH HHGOA_IEEE
RUN QUERY case_neighborhood("HHGOA-2401")
```

Or call the installed REST endpoint after GSQL installation:

```powershell
Invoke-RestMethod "http://localhost:14240/restpp/query/HHGOA_IEEE/case_neighborhood?c=HHGOA-2401"
```

## 5. Connect TigerGraph MCP

From the project root, create a Python environment and install the official MCP server:

```powershell
cd "C:\Users\HP\OneDrive\Documents\Default Project"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install tigergraph-mcp uvicorn starlite
Copy-Item .env.example .env
```

Set these values in `.env` for the local Docker graph:

```dotenv
TG_HOST=http://127.0.0.1
TG_GRAPHNAME=HHGOA_IEEE
TG_USERNAME=tigergraph
TG_PASSWORD=tigergraph
TG_RESTPP_PORT=9000
TG_GS_PORT=14240
```

Start the MCP HTTP server in a second terminal:

```powershell
tigergraph-mcp --transport streamable-http --host 127.0.0.1 --port 8000 --env-file .env
```

Check that it is alive:

```powershell
curl.exe -X POST http://127.0.0.1:8000/mcp/ `
  -H "Content-Type: application/json" `
  -H "Accept: application/json, text/event-stream" `
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"trace-check","version":"1"}}}'
```

The MCP endpoint is `http://127.0.0.1:8000/mcp/` and the trailing slash is required.

## 6. Start TRACE

The web app itself is independent of Docker:

```powershell
npm start
```

Open http://localhost:3000. The current app uses the local mock adapter so it works even before TigerGraph is started. To switch the agent to live GSQL/MCP calls, implement the adapter functions in `src/tigergraph.js` and the retrieval functions in `src/graphrag.js`.

## Stop/remove the graph container

```powershell
docker compose -f .\graph\docker-compose.yml down
```

To delete the persisted graph volume as well:

```powershell
docker compose -f .\graph\docker-compose.yml down -v
```

The `-v` command is destructive: it removes the local TigerGraph data volume.
