import { Cable } from "lucide-react";
import { ExperimentSelector } from "@/components/selector";
import { State } from "@/components/ui";
import { endpoint, read, runsFor, utc, type Network } from "@/lib/api";
import { plotlySource } from "@/lib/plotly";
import { GridWorkbench } from "./workbench";

export const dynamic = "force-dynamic";

export default async function GridDigitalTwin({ searchParams }: {
  searchParams: Promise<{ run?: string | string[] }>;
}) {
  const { run, runs, error } = await runsFor("deterministic_ac", (await searchParams).run);
  const response = run?.available ? await read<Network>(endpoint(run, "network?detail=full")) : undefined;
  const data = response?.data;
  const configured = process.env.FLEXIGRID_CYTOSCAPE_URL;
  const graphUrl = configured === "off" ? undefined :
    configured || "https://cdn.jsdelivr.net/npm/cytoscape@3.34.3/dist/cytoscape.min.js";

  return <div className="content">
    <header className="page-title">
      <div>
        <div className="page-context"><Cable size={14} aria-hidden="true" /> INDEPENDENT AC REPLAY</div>
        <h1>Grid Digital Twin</h1>
        <p>Inspect archived topology, electrical trajectories and violations by simulation step.</p>
      </div>
      {run && <ExperimentSelector path="/network" includeAll={false} value={run.run_id}
        runs={runs.map((entry) => ({
          run_id: entry.run_id, label: `${entry.experiment} · ${entry.provenance ? utc(entry.provenance.created_at_utc) : "Unavailable"}`,
        }))} />}
    </header>
    {data?.request ? <GridWorkbench key={data.run_id} data={data} plotlyUrl={plotlySource()} graphUrl={graphUrl} />
      : <State title="Grid archive unavailable" error={Boolean(response?.error ?? error)}>
        {data ? "Restart the local FastAPI service to load the archived time axis."
          : response?.error ?? run?.unavailable_reason ?? error ?? "No archived AC run is available."}
      </State>}
  </div>;
}
