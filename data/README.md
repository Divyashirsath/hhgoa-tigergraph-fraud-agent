# Data boundary

The app uses deterministic synthetic cases in `src/seed.js` so the full investigation, evidence request, approval, export, and graph write-back flow can be demonstrated offline.

It is shaped like the official `HHGOA_IEEE` dataset but is **not** the official dataset and does not contain the IEEE-CIS transaction rows. Replace the seed loader with the real dataset before benchmark scoring. See `docs/REAL_DATA_INTEGRATION.md` for the graph and case mapping contract.
