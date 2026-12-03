"use client";

import { Activity, CircleAlert, Layers3, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChartLegend, chartColors, ScientificChart, type ChartSpec } from "@/components/scientific-chart";
import { State } from "@/components/ui";
import type { Forecast, Quantity, ScenarioDetail } from "@/lib/api";
import { number, utc } from "@/lib/format";

const quantities: { id: Quantity; description: string }[] = [
  { id: "demand", description: "Nodal demand" },
  { id: "temperature", description: "Outdoor temperature" },
  { id: "irradiance", description: "Irradiance" },
];

const mass = (weight: number) => `${number(weight * 100, 3)}%`;

function Diagnostics({ detail }: { detail: ScenarioDetail }) {
  return <div className="table-scroll">
    <table>
      <thead><tr><th>Step</th><th>Asset</th><th>Diagnostic</th></tr></thead>
      <tbody>{detail.diagnostics.map((item, index) => <tr key={index}>
        <td>{item.step}</td><td><code>{item.asset_id}</code></td>
        <td className="wrap"><b>{item.code.replaceAll("_", " ")}</b><small>{item.detail}</small></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function EvInspector({ detail, x, plotlyUrl }: { detail: ScenarioDetail; x: number[]; plotlyUrl?: string }) {
  const colors = [chartColors.dispatch, chartColors.blue, chartColors.amber];
  const unit = "kW";
  const traces = detail.ev.map((vehicle, i) => ({
    name: vehicle.asset_id, values: vehicle.charge_kw, color: colors[i % colors.length], step: true,
  }));
  return <>
    <div className="panel-heading">
      <div><h3>EV charging trajectories</h3><p>Gaps indicate unavailable charging power.</p></div>
    </div>
    <ChartLegend items={traces.map(({ name, color }) => ({ label: name, color, line: true }))} />
    <ScientificChart plotlyUrl={plotlyUrl} spec={{
      x, traces, title: "Scenario EV charging power", xTitle: "Forecast lead · h", unit,
    }} />
    <div className="table-scroll inset">
      <table>
        <thead><tr><th>EV</th><th>Missing power steps</th><th>Recorded sessions</th></tr></thead>
        <tbody>{detail.ev.map((vehicle) => <tr key={vehicle.asset_id}>
          <td><code>{vehicle.asset_id}</code></td>
          <td>{vehicle.charge_kw.filter((power) => power === null).length} / {vehicle.charge_kw.length}</td>
          <td>{vehicle.sessions.length}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <details className="data-table">
      <summary>Inspect EV sessions</summary>
      <div className="table-scroll">
        <table>
          <thead><tr><th>EV</th><th>Arrival step</th><th>Departure step</th><th>Required · kWh</th><th>Contractual · kWh</th></tr></thead>
          <tbody>{detail.ev.flatMap((vehicle) => vehicle.sessions.map((session, index) => <tr key={`${vehicle.asset_id}-${index}`}>
            <td><code>{vehicle.asset_id}</code></td><td>{session.arrival_step}</td>
            <td>{number(session.departure_step)}</td><td>{number(session.required_kwh, 2)}</td>
            <td>{number(session.contractual_kwh, 2)}</td>
          </tr>))}</tbody>
        </table>
      </div>
    </details>
  </>;
}

export function ForecastWorkbench({ data, detail, detailError, chosenId, plotlyUrl }: {
  data: Forecast; detail?: ScenarioDetail; detailError?: string; chosenId: string; plotlyUrl?: string;
}) {
  const [quantity, setQuantity] = useState<Quantity>("demand");
  const [steps, setSteps] = useState(data.timestamps.length);
  const [showMembers, setShowMembers] = useState(true);
  const [filter, setFilter] = useState("all");
  const [horizonA, setHorizonA] = useState(Math.max(1, Math.floor(data.timestamps.length / 4)));
  const [horizonB, setHorizonB] = useState(data.timestamps.length);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const x = data.timestamps.map((_, index) => (index + 1) * data.step_minutes / 60);
  const unit = data.units[quantity];
  const caption = quantities.find((item) => item.id === quantity)?.description ?? quantity;
  const weights = new Map(data.paths.map((path) => [path.id, path]));
  const ensemble = data.trajectories ?? [];
  const selected = ensemble.find((path) => path.scenario_id === chosenId);
  const paths = data.paths.filter((path) => filter === "all" ||
    (filter === "invalid" && path.invalid_ev) || (filter === "missing" && path.missing_ev));
  const lead = (step: number) => `${number(step * data.step_minutes / 60, 2)} h`;
  const shown = x.slice(0, steps);
  const windows = [...new Set([6 * 60 / data.step_minutes, 12 * 60 / data.step_minutes, data.timestamps.length])]
    .filter((window) => window <= data.timestamps.length);
  const traces: ChartSpec["traces"] = [];
  if (showMembers) traces.push(...ensemble.map((path) => ({
    name: `Scenario ${weights.get(path.scenario_id)?.number}`,
    values: path.values[quantity].slice(0, steps), color: chartColors.blue,
    opacity: .14, width: 1, member: true,
  })));
  traces.push(
    { name: "P05", values: data.quantiles[quantity].slice(0, steps).map((q) => q[0]), color: chartColors.blue, width: 1 },
    { name: "P95", values: data.quantiles[quantity].slice(0, steps).map((q) => q[2]), color: chartColors.blue, width: 1, fill: "#618cdc30" },
    { name: "P50", values: data.quantiles[quantity].slice(0, steps).map((q) => q[1]), color: chartColors.dispatch, width: 2 },
  );
  if (selected) {
    const path = weights.get(selected.scenario_id);
    traces.push({
      name: path ? `Scenario ${path.number} · ${mass(path.weight)}` : "Selected scenario",
      values: selected.values[quantity].slice(0, steps), color: chartColors.amber,
    });
  }

  function inspect(id: string) {
    startTransition(() => {
      const query = new URLSearchParams({ run: data.run_id, scenario: id });
      router.replace(`/forecasting?${query}`, { scroll: false });
    });
  }

  return <>
    <section className="panel study-panel">
      <div className="panel-heading">
        <div className="heading-with-icon"><Layers3 size={18} aria-hidden="true" />
          <div><h2>Weighted forecast envelope</h2><p>{caption} · P05/P50/P95 by forecast lead</p></div></div>
        <label className="control">Visible horizon
          <select value={steps} onChange={(event) => setSteps(Number(event.target.value))}>
            {windows.map((window) => <option key={window} value={window}>{lead(window)}</option>)}
          </select>
        </label>
      </div>
      <div className="chart-toolbar">
        <div className="segmented" role="group" aria-label="Forecast quantity">
          {quantities.map(({ id, description }) => <button key={id}
            aria-pressed={quantity === id} onClick={() => setQuantity(id)}>{description}</button>)}
        </div>
        <label className="check"><input type="checkbox" checked={showMembers} disabled={!ensemble.length}
          onChange={(event) => setShowMembers(event.target.checked)} /> Individual trajectories</label>
      </div>
      {!ensemble.length && <p className="inline-note">Individual trajectories are unavailable. The archived quantiles remain visible.</p>}
      <ChartLegend items={[
        { label: "P05–P95", color: "#456393" }, { label: "P50", color: chartColors.dispatch, line: true },
        ...(selected ? [{ label: "Selected path", color: chartColors.amber, line: true }] : []),
        ...(showMembers && ensemble.length ? [{ label: `${ensemble.length} trajectories`, color: "#3a5074", line: true }] : []),
      ]} />
      <ScientificChart plotlyUrl={plotlyUrl} spec={{
        x: shown, traces, unit, title: `${caption} forecast envelope`, xTitle: "Forecast lead · h",
        tickLabels: shown.map((hours, index) => `${number(hours, 2)} h · ${utc(data.timestamps[index])}`),
      }} />
      {data.quantile_layout === "verified_legacy_rotation" &&
        <p className="inline-note">Archived quantile columns are matched to their physical quantities against the weighted trajectories.</p>}
    </section>
    <div className="study-grid">
      <section className="panel" aria-busy={pending}>
        <div className="panel-heading"><div className="heading-with-icon">
          <Search size={18} aria-hidden="true" /><div><h2>Scenario inspector</h2><p>Archived weights and EV diagnostics</p></div>
        </div></div>
        <div className="chart-toolbar">
          <label className="control">Filter paths<select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All paths</option><option value="invalid">Invalid EV paths</option><option value="missing">Missing EV power</option>
          </select></label>
          <label className="control">Inspect scenario<select value={paths.some((path) => path.id === chosenId) ? chosenId : ""}
            onChange={(event) => { if (event.target.value) inspect(event.target.value); }}>
            <option value="">Select a scenario</option>
            {paths.map((path) => <option key={path.id} value={path.id}>#{path.number} · {mass(path.weight)}{path.invalid_ev ? " · EV invalid" : ""}</option>)}
          </select></label>
          {pending && <span className="quiet" role="status">Reading scenario…</span>}
        </div>
        <div className="table-scroll inset scenario-list">
          <table>
            <thead><tr><th>Path</th><th>Weight</th><th>EV status</th><th>Diagnostics</th></tr></thead>
            <tbody>{paths.map((path) => <tr key={path.id} className={path.id === chosenId ? "selected-row" : undefined}>
              <td><button className="table-button" onClick={() => inspect(path.id)} aria-pressed={path.id === chosenId}>#{path.number}</button></td>
              <td>{mass(path.weight)}</td>
              <td className={path.invalid_ev ? "warning-text" : undefined}>{path.invalid_ev ? "Invalid" : "No invalidity flagged"}{path.missing_ev ? " · gaps" : ""}</td>
              <td>{path.diagnostics.length}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {paths.length === 0 && <p className="inline-note">No paths match this filter.</p>}
      </section>
      <section className="panel">
        <div className="panel-heading"><div className="heading-with-icon">
          <Activity size={18} aria-hidden="true" /><div><h2>Compare horizons</h2><p>{caption} distribution · {unit}</p></div>
        </div></div>
        <div className="chart-toolbar horizon-options">
          {([
            ["Horizon A", horizonA, setHorizonA],
            ["Horizon B", horizonB, setHorizonB],
          ] as const).map(([label, value, set]) => <label key={label} className="control">{label}
            <select value={value} onChange={(event) => set(Number(event.target.value))}>
              {x.map((_, index) => <option key={index} value={index + 1}>{lead(index + 1)} · step {index + 1}</option>)}
            </select>
          </label>)}
        </div>
        <div className="table-scroll inset">
          <table>
            <thead><tr><th>Quantile</th><th>{lead(horizonA)}</th><th>{lead(horizonB)}</th></tr></thead>
            <tbody>{data.quantile_levels.map((level, index) => <tr key={level}>
              <th scope="row">P{String(Math.round(level * 100)).padStart(2, "0")}</th>
              {[horizonA, horizonB].map((step, column) => <td key={column}>{number(data.quantiles[quantity][step - 1]?.[index], 2)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <p className="inline-note">Both columns use the same weighted 4C.2 ensemble and simulated issuance.</p>
      </section>
    </div>
    {detailError && <State title="Selected trajectory unavailable" error>{detailError}</State>}
    {detail && <section className="panel study-panel">
      <div className="panel-heading">
        <div className="heading-with-icon"><CircleAlert size={18} aria-hidden="true" />
          <div><h2>Scenario {weights.get(detail.scenario_id)?.number} · {mass(detail.weight)} weight</h2>
            <p>{detail.invalid_ev ? "Invalid EV path retained" : "No EV invalidity flagged"} · {detail.scenario_id}</p></div></div>
      </div>
      {detail.ev.length > 0 && <EvInspector detail={detail} x={x} plotlyUrl={plotlyUrl} />}
      <div className="panel-heading"><div><h3>Trajectory diagnostics</h3><p>Archive events and validation messages</p></div></div>
      {detail.diagnostics.length ? <div className="inset"><Diagnostics detail={detail} /></div>
        : <p className="inline-note">No diagnostics recorded for this path.</p>}
    </section>}
  </>;
}
