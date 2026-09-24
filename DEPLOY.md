# Deploy TRACE to GitHub and Render

This project is a Node web app with a small HTTP API, so use a Node host such as Render. GitHub Pages cannot run `server.js` or the `/api/*` routes.

## A. Push to GitHub

Create a new **empty** repository on GitHub first. Do not add a README, license, or `.gitignore` during creation; this folder already contains them.

Open PowerShell in the project folder:

```powershell
cd "C:\Users\HP\OneDrive\Documents\Default Project"
```

Initialize and commit:

```powershell
git init
git add .
git commit -m "Build TRACE fraud investigation agent"
git branch -M main
```

Add the GitHub remote. Replace the placeholders:

```powershell
git remote add origin https://github.com/<your-github-user>/<your-repository>.git
git push -u origin main
```

Git Credential Manager will ask you to sign in. Do not put a personal access token in a command, README, or committed file.

Useful checks:

```powershell
git status
git remote -v
git log --oneline -1
```

## B. Deploy the live app with Render Blueprint

1. Sign in at [https://render.com](https://render.com).
2. Select **New → Blueprint**.
3. Connect the GitHub repository you just pushed.
4. Confirm that Render detects `render.yaml` at the repository root.
5. Select **Apply**. Render creates a Node web service named `trace-fraud-investigation`.
6. Wait for the first deploy to finish.
7. Open the generated `onrender.com` URL.

The Blueprint uses:

- Build command: `npm install`
- Start command: `npm start`
- Health check: `/api/health`
- Automatic deploys: every commit to the connected branch

Verify the live service:

```powershell
Invoke-RestMethod "https://<your-render-host>/api/health"
```

The response should include `"ok": true`.

## C. Manual Render setup alternative

If you do not want to use Blueprints:

1. Select **New → Web Service** and connect the GitHub repository.
2. Choose **Node**.
3. Build command: `npm install`
4. Start command: `npm start`
5. Health check path: `/api/health`
6. Deploy.

The root `Dockerfile` is also supported if you prefer a Docker web service. Render sets `PORT`; `server.js` reads it automatically.

## D. Add TigerGraph/MCP later

The hosted app currently uses the deterministic local adapter, so no secrets are required. For a local real-data loader, set `HHGOA_DATA` to the extracted `HHGOA_IEEE` directory; do not commit that folder or credentials. The exact spelling is `HHGOA_IEEE` (with `IEEE`, not `JEE`).

To connect a live graph:

1. Create the graph using [`graph/README.md`](graph/README.md).
2. Add these Render environment variables in the service settings:

```dotenv
TG_HOST=https://your-tigergraph-host
TG_GRAPHNAME=HHGOA_IEEE
TG_USERNAME=your-user
TG_PASSWORD=your-secret
TG_RESTPP_PORT=9000
TG_GS_PORT=14240
```

3. Implement the live GSQL/MCP calls in `src/tigergraph.js`.
4. Implement document-plus-graph retrieval in `src/graphrag.js`.
5. Never commit credentials or put them in `render.yaml`.

## Important hosting note

The demo repository uses an in-memory case store. A Render free instance may sleep and lose in-memory state after a restart. That is fine for a demo. For a production or hackathon evaluation, persist case records in a database/object store and keep TigerGraph as the graph/evidence system of record.
