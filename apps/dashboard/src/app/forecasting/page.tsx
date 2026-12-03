import { Activity } from "lucide-react";
import { ExperimentSelector } from "@/components/selector";
import { Metric, State } from "@/components/ui";
import { endpoint, number, read, runsFor, utc, type Forecast, type ScenarioDetail } from "@/lib/api";
import { plotlySource } from "@/lib/plotly";
import { ForecastWorkbench } from "./workbench";

export const dynamic = "force-dynamic";

export default async function Forecasting({
  searchParams,
}: { searchParams: Promise<{ run?: string | string[]; scenario?: string | string[] }> }) {
  const params = await searchParams;
  const { run, runs, error } = await runsFor("joint_forecast", params.run);
  const forecast = run?.available ? await read<Forecast>(endpoint(run, "forecast?detail=ensemble")) : undefined;
  const layout = forecast?.data?.quantile_layout;
  const data = layout === "canonical" || layout === "verified_legacy_rotation" ? forecast?.data : undefined;
  const incompatible = forecast?.data && !data;
  const chosen = data?.paths.find((path) => path.id === params.scenario) ?? data?.paths[0];
  const detail = chosen && run
    ? await read<ScenarioDetail>(endpoint(run, `scenarios/${encodeURIComponent(chosen.id)}`))
    : undefined;

  return <div className="content">
    <header className="page-title">
      <div>
        <div className="page-context"><Activity size={14} aria-hidden="true" /> PROBABILISTIC FORECASTING</div>
        <h1>AI Forecasting</h1>
        <p>Inspect a 4C.2 joint ensemble and its weighted uncertainty across forecast leads.</p>
      </div>
      {run && <ExperimentSelector path="/forecasting" includeAll={false} value={run.run_id}
        runs={runs.map((entry) => ({
          run_id: entry.run_id, label: `${entry.experiment} · ${entry.provenance ? utc(entry.provenance.created_at_utc) : "Unavailable"}`,
        }))} />}
    </header>
    {!data ? <State title="Forecast archive unavailable" error={Boolean(incompatible || forecast?.error || error)}>
      {incompatible ? "Restart the local FastAPI service to load the verified quantile schema."
        : forecast?.error ?? run?.unavailable_reason ?? error ?? "No 4C.2 run is available."}
    </State> : <>
      <dl className="panel analysis-metrics">
        <Metric label="Weighted scenarios" value={number(data.count)}
          detail={`${number(data.effective_count, 2)} effective scenarios`} />
        <Metric label="Forecast grid" value={number(data.timestamps.length)} unit="steps"
          detail={`${data.step_minutes}-minute intervals from simulated issuance`} />
        <Metric label="Invalid EV probability mass" value={number(data.invalid_ev_weight * 100, 2)}
          unit="%" detail={`${number(data.invalid_ev_count)} paths retained`} tone="amber" />
        <Metric label="EV power unavailable" value={number(data.missing_ev_weight * 100, 2)}
          unit="%" detail={`${number(data.missing_ev_count)} paths with missing values`} />
      </dl>
      <dl className="run-facts">
        <div><dt>Simulated forecast issuance</dt><dd>{utc(data.issue_timestamp)}</dd></div>
        <div><dt>Archive execution</dt><dd>{utc(data.provenance.created_at_utc)}</dd></div>
        <div><dt>Ensemble method</dt><dd>{data.method.replaceAll("_", " ")} · {data.policy}</dd></div>
      </dl>
      <ForecastWorkbench key={data.run_id} data={data} detail={detail?.data}
        detailError={detail?.error} chosenId={chosen?.id ?? ""} plotlyUrl={plotlySource()} />
    </>}
  </div>;
}
