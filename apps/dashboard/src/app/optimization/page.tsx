import { Activity, ArrowLeftRight, ShieldCheck } from "lucide-react";
import { ExperimentSelector } from "@/components/selector";
import { Timeline } from "@/components/timeline";
import { Metric, State, Status } from "@/components/ui";
import { endpoint, number, read, runsFor, utc, type Network, type Optimization } from "@/lib/api";
import { recoveryDefinition } from "@/lib/format";
import { plotlySource } from "@/lib/plotly";
import { PortfolioWorkbench } from "./portfolio";
import { AcReview } from "./ac-review";

export const dynamic = "force-dynamic";

export default async function OptimizationPage({ searchParams }: {
  searchParams: Promise<{ run?: string | string[] }>;
}) {
  const { run, runs, error } = await runsFor("deterministic_ac", (await searchParams).run);
  const [optimized, network] = run?.available ? await Promise.all([
    read<Optimization>(endpoint(run, "optimization")),
    read<Network>(endpoint(run, "network?detail=summary")),
  ]) : [];
  const data = optimized?.data;
  const plotlyUrl = plotlySource();
  const solverStatus = data?.solver.optimality === "optimal_with_configured_gap"
    ? data.solver.optimality : data?.solver.termination;
  return <div className="content">
    <header className="page-title">
      <div>
        <div className="page-context"><ArrowLeftRight size={14} aria-hidden="true" /> DETERMINISTIC EXPERIMENT</div>
        <h1>Flexibility Optimization</h1>
        <p>Inspect portfolio dispatch, physical replay and the independent AC assessment.</p>
      </div>
      {run && <ExperimentSelector path="/optimization" includeAll={false} value={run.run_id}
        runs={runs.map((entry) => ({
          run_id: entry.run_id, label: `${entry.experiment} · ${entry.provenance ? utc(entry.provenance.created_at_utc) : "Unavailable"}`,
        }))} />}
    </header>
    {!data ? <State title="Optimization archive unavailable" error={Boolean(optimized?.error ?? error)}>
      {optimized?.error ?? run?.unavailable_reason ?? error ?? "No deterministic run is available."}
    </State> : <>
      <section className="panel study-panel">
        <dl className="analysis-metrics">
          <Metric label="Solver candidate" value={number(data.optimized_kw, 2)} unit="kW"
            detail={data.request.direction === "reduce_net_demand" ? "Net demand reduction" : "Net demand increase"} tone="teal" />
          <Metric label="Portfolio assets" value={number(data.asset_count)} detail={data.request.request_id} />
          <Metric label="Physically verified amplitude" value={number(data.physically_verified_kw, 2)} unit="kW"
            detail="Independent equipment replay" />
          <Metric label="Recovery energy" value={number(data.recovery_kwh, 2)} unit="kWh"
            detail="Opposite-direction deviation vs baseline" />
        </dl>
        <div className="evidence-status">
          <div><span>Solver</span><Status code={solverStatus ?? "not_run"} /></div>
          <div><span>Physical replay</span><Status code={data.physical_replay_status} /></div>
          <div><span>Dispatch AC</span>{network?.data
            ? <Status code={network.data.dispatch.status} /> : <span className="status neutral">AC result unavailable</span>}</div>
        </div>
      </section>
      <div className="study-grid">
        <section className="panel dispatch-panel">
          <div className="panel-heading"><div className="heading-with-icon">
            <Activity size={18} aria-hidden="true" /><div><h2>Portfolio power</h2><p>{data.request.request_id} · elapsed simulation time</p></div>
          </div><span className="code-chip">{data.request.horizon_steps} steps</span></div>
          <Timeline baseline={data.baseline_kw} dispatch={data.dispatch_kw} request={data.request}
            plotlyUrl={plotlyUrl} showTable />
          <p className="inline-note">{recoveryDefinition}</p>
        </section>
        <section className="panel">
          <div className="panel-heading"><div className="heading-with-icon">
            <ShieldCheck size={18} aria-hidden="true" /><div><h2>Solver and physical evidence</h2><p>Archived constraints and result</p></div>
          </div></div>
          <dl className="comparison">
            <div><dt>Objective · kW</dt><dd>{number(data.solver.objective_value, 2)}</dd></div>
            <div><dt>Objective bound · kW</dt><dd>{number(data.solver.objective_bound, 2)}</dd></div>
            <div><dt>Relative gap</dt><dd>{data.solver.relative_gap == null ? "Unavailable" : `${number(data.solver.relative_gap * 100, 4)}%`}</dd></div>
            <div><dt>Solver runtime · s</dt><dd>{number(data.solver.runtime_seconds, 4)}</dd></div>
            <div><dt>Activation window · steps</dt><dd>[{data.request.activation_start_step}, {data.request.activation_end_step})</dd></div>
            <div><dt>Recovery window · steps</dt><dd>[{data.request.activation_end_step}, {data.request.recovery_end_step})</dd></div>
          </dl>
          {data.request.recovery_policy && <dl className="constraints-list">
            {Object.entries(data.request.recovery_policy).map(([family, policy]) => <div key={family}>
              <dt>{family} recovery policy</dt><dd>{policy.replaceAll("_", " ")}</dd>
            </div>)}
          </dl>}
          {data.physical_diagnostics.length
            ? <ul className="diagnostic-list">{data.physical_diagnostics.map((item, index) =>
              <li key={index}>{item.asset_id && `${item.asset_id} · `}{item.message}</li>)}</ul>
            : <p className="inline-note">No failed physical checks recorded.</p>}
        </section>
      </div>
      <PortfolioWorkbench data={data} plotlyUrl={plotlyUrl} />
      {network?.data ? <AcReview data={network.data} request={data.request} plotlyUrl={plotlyUrl} />
        : <State title="AC assessment unavailable" error>{network?.error ?? "No independent AC results were returned."}</State>}
    </>}
  </div>;
}
