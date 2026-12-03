import {
  Activity, ArrowDown, ArrowRight, Cable, ChevronRight, CircleAlert,
  Database, FlaskConical, Gauge, Layers3, Zap,
} from "lucide-react";
import Link from "next/link";
import { ExperimentSelector } from "@/components/selector";
import { Timeline } from "@/components/timeline";
import { Metric, State, Status } from "@/components/ui";
import {
  endpoint, number, read, utc,
  type Catalog, type Forecast, type Network, type Optimization, type Run, type Validation,
} from "@/lib/api";
import { recoveryDefinition } from "@/lib/format";
import { plotlySource } from "@/lib/plotly";

export const dynamic = "force-dynamic";

const assetLabels: Record<string, string> = {
  electric_vehicle: "EVs", heat_pump: "heat pumps", battery: "batteries", photovoltaic: "PV site",
};

function ExperimentTitle({ run }: { run: Run }) {
  const forecast = run.kind === "joint_forecast";
  const Icon = forecast ? Layers3 : Zap;
  return (
    <div className="experiment-heading">
      <span className="icon-tile"><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
      <div>
        <span className="eyebrow">{run.experiment}</span>
        <h2>{forecast ? "Joint scenario ensemble" : "Deterministic portfolio"}</h2>
      </div>
    </div>
  );
}

function ForecastCard({ run, data }: { run: Run; data: Forecast }) {
  return (
    <section className="panel experiment-card" aria-label="Joint scenario experiment">
      <ExperimentTitle run={run} />
      <dl className="metric-pair">
        <Metric label="Weighted scenarios" value={number(data.count)}
          detail={`${data.timestamps.length} intervals · ${data.step_minutes}-minute grid`} />
        <Metric label="Invalid EV probability mass" value={number(data.invalid_ev_weight * 100, 2)}
          unit="%" detail={`${number(data.invalid_ev_count)} paths retained`} tone="amber" />
      </dl>
      <div className="experiment-detail">
        <span>Simulated issuance <b>{utc(data.issue_timestamp)}</b></span>
        <span>Effective scenarios <b>{number(data.effective_count, 2)}</b></span>
      </div>
    </section>
  );
}

function DeterministicCard({ run, data, acStatus }: { run: Run; data: Optimization; acStatus?: string }) {
  const assets = Object.entries(data.asset_counts).map(([type, count]) =>
    `${count} ${assetLabels[type] ?? type}`).join(" · ");
  const solver = data.solver.optimality === "optimal_with_configured_gap"
    ? data.solver.optimality : data.solver.termination;
  return (
    <section className="panel experiment-card" aria-label="Deterministic optimization experiment">
      <ExperimentTitle run={run} />
      <dl className="metric-pair">
        <Metric label="Portfolio assets" value={number(data.asset_count)} detail={assets} />
        <Metric label="Solver candidate" value={number(data.optimized_kw, 2)} unit="kW" tone="teal"
          detail={data.request.direction === "reduce_net_demand" ? "Net demand reduction" : "Net demand increase"} />
      </dl>
      <div className="experiment-detail statuses">
        <Status code={solver} />
        <Status code={data.physical_replay_status} />
        <Status code={acStatus ?? "ac_unavailable"} />
      </div>
    </section>
  );
}

function DispatchPanel({ data }: { data: Optimization }) {
  const { request } = data;
  return (
    <section className="panel dispatch-panel" aria-labelledby="dispatch-title">
      <div className="panel-heading">
        <div className="heading-with-icon">
          <Activity size={18} aria-hidden="true" />
          <div><h2 id="dispatch-title">Flexibility dispatch</h2><p>Managed portfolio power · {request.request_id}</p></div>
        </div>
        <span className="code-chip">{request.horizon_steps} steps</span>
      </div>
      <Timeline key={data.run_id} baseline={data.baseline_kw} dispatch={data.dispatch_kw}
        request={data.request} plotlyUrl={plotlySource()} showTable />
      <div className="dispatch-summary">
        <span><b>Activation</b> {request.activation_start_step * request.dt_hours}–{request.activation_end_step * request.dt_hours} h</span>
        <span><b>Recovery</b> {request.activation_end_step * request.dt_hours}–{request.recovery_end_step * request.dt_hours} h</span>
        <span><b title={recoveryDefinition}>Recovery energy</b> {number(data.recovery_kwh, 2)}{data.recovery_kwh !== null && " kWh"}</span>
      </div>
      <p className="inline-note">{recoveryDefinition}</p>
    </section>
  );
}

function phaseText(before: number | null | undefined, after: number | null | undefined) {
  return <>{number(before, 2)}{before != null && "%"} <ArrowRight size={13} aria-label="to" /> {number(after, 2)}{after != null && "%"}</>;
}

function NetworkPanel({ data }: { data: Network }) {
  const beforeActivation = data.phase_comparisons[0];
  const activation = data.phase_comparisons[1];
  const recovery = data.phase_comparisons[2];
  const loading = recovery?.dispatch_line_max ?? null;
  const limit = data.limits.max_line_loading_percent;
  const overloaded = loading !== null && limit !== null && loading > limit;
  return (
    <section className="panel network-panel" aria-labelledby="network-title">
      <div className="panel-heading heading-with-icon">
        <Cable size={18} aria-hidden="true" />
        <div><h2 id="network-title">AC network assessment</h2><p>Baseline vs dispatch</p></div>
      </div>
      <div className={`network-highlight ${overloaded ? "warning" : ""}`}>
        <p><CircleAlert size={16} aria-hidden="true" /> {overloaded ? "Recovery overload" : "Recovery branch loading"}</p>
        <strong>{number(loading, 2)}{loading !== null && <span>%</span>}</strong>
        <div>{data.target_line} · {limit === null ? "Limit unavailable" : `${number(limit, 2)}% limit`}</div>
      </div>
      <dl className="comparison">
        <div><dt>Baseline violations before activation</dt><dd>{number(beforeActivation?.baseline_observed)}</dd></div>
        <div><dt>Activation peak</dt><dd>{phaseText(activation?.baseline_line_max, activation?.dispatch_line_max)}</dd></div>
        <div><dt>Recovery peak</dt><dd>{phaseText(recovery?.baseline_line_max, recovery?.dispatch_line_max)}</dd></div>
        <div><dt>New recovery violations</dt><dd>{number(recovery?.new)}</dd></div>
      </dl>
      <div className="network-status">
        <Status code={data.dispatch.status} />
        <span>{data.dispatch.complete}/{data.dispatch.n} steps evaluated</span>
      </div>
    </section>
  );
}

function ProvenancePanel({ rows }: { rows: { run: Run; data?: Validation }[] }) {
  return (
    <section className="panel provenance-panel" aria-labelledby="provenance-title">
      <div className="panel-heading">
        <div className="heading-with-icon">
          <Database size={18} aria-hidden="true" />
          <div><h2 id="provenance-title">Experiment provenance</h2><p>Recent archived executions</p></div>
        </div>
        <Link href="/experiments" className="text-link">Validation <ChevronRight size={15} /></Link>
      </div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Experiment</th><th>Archived at</th><th>Report SHA-256</th><th>Integrity</th></tr></thead>
          <tbody>{rows.map(({ run, data }) => {
            const source = run.provenance?.sources.find((entry) => entry.file.endsWith("/resultats.json"));
            return (
              <tr key={run.run_id}>
                <td><FlaskConical size={15} aria-hidden="true" /> <b>{run.experiment}</b></td>
                <td>{run.provenance ? utc(run.provenance.created_at_utc) : "Unavailable"}</td>
                <td>{source ? <code title={source.sha256}>{source.sha256.slice(0, 12)}</code> : "Unavailable"}</td>
                <td>{data ? `${number(data.integrity_count)} file paths checked before and after` : "Validation unavailable"}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

export default async function Overview({
  searchParams,
}: {
  searchParams: Promise<{ run?: string | string[] }>;
}) {
  const filters = await searchParams;
  const catalog = await read<Catalog>();
  const entries = catalog.data?.runs ?? [];
  const selected = entries.find((run) => run.run_id === filters.run);
  const latest = entries.find((run) => run.available)?.provenance?.report_id;
  const runs = selected
    ? [selected]
    : entries.filter((run) => run.provenance?.report_id === latest);
  const forecastRun = runs.find((run) => run.kind === "joint_forecast");
  const acRun = runs.find((run) => run.kind === "deterministic_ac");
  const [forecast, optimization, network, validations] = await Promise.all([
    forecastRun?.available ? read<Forecast>(endpoint(forecastRun, "forecast")) : undefined,
    acRun?.available ? read<Optimization>(endpoint(acRun, "optimization")) : undefined,
    acRun?.available ? read<Network>(endpoint(acRun, "network?detail=summary")) : undefined,
    Promise.all(runs.map(async (run) => ({
      run,
      data: run.available ? (await read<Validation>(endpoint(run, "validation"))).data : undefined,
    }))),
  ]);
  const options = entries.map((run) => ({
    run_id: run.run_id,
    label: `${run.experiment} · ${run.kind === "joint_forecast" ? "Joint scenarios" : "Deterministic AC"}${!run.available ? " · unavailable" : ""}`,
  }));

  return (
    <div className="content">
      <header className="page-title">
        <div>
          <div className="page-context"><Gauge size={14} aria-hidden="true" /> ENERGY FLEXIBILITY</div>
          <h1>Overview</h1>
          <p>Portfolio flexibility and uncertainty across independent archive experiments.</p>
        </div>
        {options.length > 0 && <ExperimentSelector runs={options} value={selected?.run_id ?? ""} />}
      </header>
      {catalog.error && <State title="Research API unavailable" error>{catalog.error}</State>}
      {catalog.data?.availability === "unavailable" &&
        <State title="No experiment results available">{catalog.data.message}</State>}
      {catalog.data?.availability !== "unavailable" && runs.length > 0 && <>
        <div className={`kpi-grid ${selected ? "single" : ""}`}>
          {acRun && (optimization?.data ? <DeterministicCard run={acRun} data={optimization.data} acStatus={network?.data?.dispatch.status} /> :
            <State title="Deterministic results unavailable" error>{optimization?.error ?? acRun.unavailable_reason}</State>)}
          {forecastRun && (forecast?.data ? <ForecastCard run={forecastRun} data={forecast.data} /> :
            <State title="Forecast results unavailable" error>{forecast?.error ?? forecastRun.unavailable_reason}</State>)}
        </div>
        {acRun?.available && <div className="analysis-grid">
          {optimization?.data ? <DispatchPanel data={optimization.data} /> :
            <State title="Dispatch timeline unavailable" error>{optimization?.error}</State>}
          {network?.data ? <NetworkPanel data={network.data} /> :
            <State title="AC assessment unavailable" error>{network?.error}</State>}
        </div>}
        {forecast?.data && selected?.kind === "joint_forecast" && <div className="forecast-note">
          <ArrowDown size={16} aria-hidden="true" />
          <p>EV power unavailable in {number(forecast.data.missing_ev_count)} paths.
            Scenario weights and diagnostics are preserved in the archive.</p>
        </div>}
        <ProvenancePanel rows={validations} />
      </>}
      <footer className="footer">
        <span>FlexiGrid-FR Research Preview</span>
        <span>Synthetic simulations · Independent experiments</span>
      </footer>
    </div>
  );
}
