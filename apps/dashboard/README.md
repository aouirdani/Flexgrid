# FlexiGrid-FR Research Dashboard

## Start locally

Prepare the archive using the [integrated demonstration](../../docs/installation.md#amorçage-de-la-démonstration).
The API uses `experiments/runs/` by default, with a `FLEXIGRID_ARCHIVE_DIR`
override. Follow the [API instructions](../../services/api/README.md) to start it
on port 8000, then run:

```bash
cd apps/dashboard
npm ci
npm run dev
```

Open <http://127.0.0.1:3000/overview>. The server-side
`FLEXIGRID_API_URL` variable defaults to `http://127.0.0.1:8000`. The app
reads the API at request time, including in the standalone production build.

Overview shows both independent experiments from the latest available report
or a single archived run. **AI Forecasting** provides weighted trajectories,
quantiles by lead, EV diagnostics and an individual path inspector.
**Flexibility Optimization** provides baseline and dispatch profiles, a
category and asset browser, equipment parameters and the AC violation register.
**Grid Digital Twin** displays a schematic network, archived baseline and
dispatch profiles, and step-specific violations. The **Experiments &
Validation** catalog covers 4B.1, 4B.2, 4C.1, 4C.2, 3A and 3B with metrics,
validation results, assumptions and source hashes. The deterministic timeline
uses elapsed time. The 4C.2 simulated issuance uses its own UTC calendar and
the archive execution date is displayed separately.

Restart a running FastAPI instance after updating it so the browser can load
the experiment catalog and the archived grid time axis.

Charts use the pinned Plotly.js 4.1.1 bundle by default. For local rendering
without a CDN, serve a trusted Plotly bundle from `apps/dashboard/public/` and
set `FLEXIGRID_PLOTLY_URL` to its root-relative URL. Set the variable to
`off` to use only the local Canvas renderer. Canvas also takes over when the
bundle fails to load. Both renderers leave gaps at null values.

Cytoscape.js 3.34.3 renders schematic connectivity without geographic
coordinates. The equipment selector and inspector remain usable if the renderer
is unavailable. To serve a trusted local bundle, set
`FLEXIGRID_CYTOSCAPE_URL` to its root-relative URL under `apps/dashboard/public/`.
Set it to `off` to use just the equipment list and inspector.

## Local Compose

From the repository root:

```bash
docker compose -f infra/compose.dashboard.yml config --quiet
docker compose -f infra/compose.dashboard.yml up --build
```

The independent configuration mounts the archive read-only. The dashboard
port is published on loopback and the API remains on the Compose network.
The existing database and cache services are outside this configuration.

## Build checks

```bash
npm run typecheck
NEXT_TELEMETRY_DISABLED=1 npm run build
npm run test:ui
```

The React components live in `src/components/`, route boundaries in `src/app/`
and typed server-side data access in `src/lib/api.ts`.

The Playwright suite uses the running local dashboard on port 3000 by default.
It tests a 1600 × 1000 desktop, an 820 × 1180 tablet and a 390 × 844 mobile
viewport with the integrated archives loaded.
Set `FLEXIGRID_BROWSER_PATH` to an existing Chromium executable
if needed. Set `FLEXIGRID_EXPECT_PLOTLY=1` to require Plotly-rendered charts.
Set `FLEXIGRID_EXPECT_CYTOSCAPE=1` to require the Cytoscape renderer in the
network test.

Run `npm run release:browser` to test and capture a standalone production build
with local FastAPI and Chromium. The command starts its own loopback services,
loads the real archives and writes the gallery once the browser checks and all
six captures succeed. [Release capture procedure](../../docs/screenshots/release-v0.1.0/README.md)
