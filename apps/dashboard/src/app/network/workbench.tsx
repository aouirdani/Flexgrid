"use client";

import { Activity, CircleAlert, GitBranch, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { ChartLegend, chartColors, ScientificChart, type ChartSpec } from "@/components/scientific-chart";
import { Metric, State, Status } from "@/components/ui";
import type { Network, Snapshot, Topology, Violation } from "@/lib/api";
import { number, phaseNames, violationNames } from "@/lib/format";
import { TopologyGraph, type GridElement } from "./topology";

function measurement(value: number | null | undefined, unit: string, digits = 2): string {
  return value == null ? "Unavailable" : `${number(value, digits)} ${unit}`;
}

function elementsOf(topology: Topology | null): GridElement[] {
  return topology ? [
    ...topology.buses.map((bus): GridElement => ({
      id: bus.bus_id, kind: "Bus", inService: bus.in_service,
      rating: measurement(bus.nominal_voltage_kv, "kV", 3),
    })),
    ...topology.lines.map((line): GridElement => ({
      id: line.line_id, kind: "Line", from: line.from_bus_id, to: line.to_bus_id,
      inService: line.in_service, rating: measurement(line.rated_current_a, "A"),
      loadingLimit: line.loading_limit_percent,
    })),
    ...topology.transformers.map((unit): GridElement => ({
      id: unit.transformer_id, kind: "Transformer", from: unit.hv_bus_id, to: unit.lv_bus_id,
      inService: unit.in_service, rating: measurement(unit.rated_power_kva, "kVA"),
      loadingLimit: unit.loading_limit_percent,
    })),
  ] : [];
}

function equipmentReading(snapshot: Snapshot | undefined, equipment: GridElement | undefined) {
  if (!snapshot || !equipment || !snapshot.converged) return null;
  switch (equipment.kind) {
    case "Bus": {
      const row = snapshot.buses.find((bus) => bus.bus_id === equipment.id);
      return row?.energized ? row.voltage_pu : null;
    }
    case "Line":
      return snapshot.lines.find((line) => line.line_id === equipment.id)?.loading_percent ?? null;
    case "Transformer":
      return snapshot.transformers.find((unit) => unit.transformer_id === equipment.id)?.loading_percent ?? null;
  }
}

function equipmentLoss(snapshot: Snapshot | undefined, equipment: GridElement) {
  if (!snapshot?.converged) return null;
  if (equipment.kind === "Line") {
    return snapshot.lines.find((line) => line.line_id === equipment.id)?.active_losses_kw ?? null;
  }
  return snapshot.transformers.find((unit) => unit.transformer_id === equipment.id)?.active_losses_kw ?? null;
}

function measured(row: Violation | null, comparable: boolean): string {
  return row ? measurement(row.measured_value, row.unit, 3) : comparable ? "No recorded violation" : "Unavailable";
}

function Profile({ title, detail, name, spec, plotlyUrl }: {
  title: string; detail: string; name: string; spec: ChartSpec; plotlyUrl?: string;
}) {
  return <section className="panel study-panel">
    <div className="panel-heading"><div className="heading-with-icon">
      <Activity size={17} aria-hidden="true" /><div><h2>{title}</h2><p>{detail}</p></div>
    </div></div>
    <ChartLegend items={spec.traces.map((trace) => ({
      label: trace.dash ? `${trace.name} · dashed` : trace.name,
      color: trace.color, line: true,
    }))} />
    <ScientificChart plotlyUrl={plotlyUrl} spec={{ ...spec, title: name }} />
  </section>;
}

export function GridWorkbench({ data, plotlyUrl, graphUrl }: {
  data: Network; plotlyUrl?: string; graphUrl?: string;
}) {
  const elements = useMemo(() => elementsOf(data.topology), [data.topology]);
  const [selected, setSelected] = useState(elements.find(({ id }) => id === data.target_line)?.id ?? elements[0]?.id ?? "");
  const [phase, setPhase] = useState("all");
  const [side, setSide] = useState<"baseline" | "dispatch">("dispatch");
  const [step, setStep] = useState(data.request.activation_end_step);
  const [onlySelected, setOnlySelected] = useState(false);
  const equipment = elements.find(({ id }) => id === selected);

  const window = data.phase_comparisons.find((item) => item.name === phase) ??
    { start: 0, end: data.request.horizon_steps };
  const last = Math.max(window.start, window.end - 1);
  const time = Math.min(last, Math.max(window.start, step));
  const baseline = data.baseline_snapshots?.find((row) => row.interval_index === time);
  const dispatch = data.dispatch_snapshots?.find((row) => row.interval_index === time);
  const events = data.violations.filter((row) => row.step === time);
  const violations = new Set(events.filter((row) => row[side] !== null).map((row) => row.element));
  const visibleEvents = events.filter((row) => !onlySelected || row.element === selected);
  const dt = data.request.dt_hours;
  const x = Array.from({ length: window.end - window.start }, (_, index) => (index + window.start) * dt);

  function profile(
    title: string, unit: string,
    base: Network["baseline"]["voltage"], optimized: Network["dispatch"]["voltage"],
    limits: { label: string; value: number | null | undefined }[] = [],
  ): ChartSpec {
    const traces: ChartSpec["traces"] = [
      { name: "Baseline", values: base.slice(window.start, window.end), color: chartColors.baseline, dash: true, step: true },
      { name: "Dispatch", values: optimized.slice(window.start, window.end), color: chartColors.dispatch, step: true },
    ];
    if (traces.some((trace) => trace.values.some((value) => value !== null))) {
      for (const limit of limits) {
        const value = limit.value;
        if (value != null) traces.push({
          name: limit.label, values: x.map(() => value), color: chartColors.amber, dash: true, width: 1, step: true,
        });
      }
    }
    return {
      x, traces, title, unit, xEnd: window.end * dt, xTitle: "Elapsed simulation time · h",
      zones: [{ start: time * dt, end: (time + 1) * dt, color: "#6193b929", label: "Selected step" }],
    };
  }

  const bus = equipment?.kind === "Bus" ? equipment : undefined;
  const branch = equipment?.kind !== "Bus" ? equipment : undefined;
  const voltageName = bus?.id ?? "Minimum network voltage";
  const loadingName = branch?.id ?? data.target_line;
  const loadingLimit = branch?.kind === "Transformer"
    ? data.limits.max_transformer_loading_percent ?? branch.loadingLimit
    : data.limits.max_line_loading_percent ?? branch?.loadingLimit;

  function readings(
    snapshots: Snapshot[] | null,
    read: (snapshot: Snapshot | undefined) => number | null,
  ) {
    const lookup = new Map((snapshots ?? []).map((row) => [row.interval_index, row]));
    return Array.from({ length: data.request.horizon_steps }, (_, index) => read(lookup.get(index)));
  }

  return <>
    <dl className="panel analysis-metrics">
      <Metric label="Baseline losses" value={number(data.baseline.loss_kwh, 2)} unit="kWh" detail="Across the archived horizon" />
      <Metric label="Dispatch losses" value={number(data.dispatch.loss_kwh, 2)} unit="kWh" detail="Across the archived horizon" />
      <Metric label="Buses" value={number(data.topology?.buses.length)} detail="Archived topology" />
      <Metric label="Lines" value={number(data.topology?.lines.length)} detail="Archived topology" />
    </dl>
    <div className="evidence-status network-evidence">
      <div><span>Baseline</span><Status code={data.baseline.status} /><small>{data.baseline.complete}/{data.baseline.n} evaluated</small></div>
      <div><span>Dispatch</span><Status code={data.dispatch.status} /><small>{data.dispatch.complete}/{data.dispatch.n} evaluated</small></div>
    </div>
    <section className="panel study-panel grid-filters" aria-label="Grid time and case filters">
      <div className="chart-toolbar">
        <label className="control">Time window
          <select value={phase} onChange={(event) => {
            const name = event.target.value;
            setPhase(name);
            const next = data.phase_comparisons.find((item) => item.name === name);
            if (next) setStep(next.start);
          }}>
            <option value="all">Full horizon</option>
            {data.phase_comparisons.filter((row) => row.end > row.start).map((row) =>
              <option key={row.name} value={row.name}>{phaseNames[row.name] ?? row.name}</option>)}
          </select>
        </label>
        <label className="control">Topology overlay
          <select value={side} onChange={(event) => setSide(event.target.value === "baseline" ? "baseline" : "dispatch")}>
            <option value="baseline">Baseline</option><option value="dispatch">Dispatch</option>
          </select>
        </label>
        <label className="range-control"><span>Simulation step <b>{time}</b> · {number(time * dt, 2)} h</span>
          <input type="range" min={window.start} max={last} value={time} onChange={(event) => setStep(Number(event.target.value))} />
        </label>
      </div>
    </section>
    <div className="study-grid">
      <section className="panel study-panel">
        <div className="panel-heading"><div className="heading-with-icon">
          <GitBranch size={18} aria-hidden="true" /><div><h2>Electrical topology</h2><p>{data.topology?.identity.name ?? "No attested topology"}</p></div>
        </div></div>
        {data.topology && elements.length ? <TopologyGraph topology={data.topology} elements={elements}
          selected={selected} violations={violations} onSelect={setSelected} graphUrl={graphUrl} />
          : <p className="inline-note" role="status">No archived topology is available for this run.</p>}
      </section>
      <section className="panel study-panel">
        <div className="panel-heading"><div className="heading-with-icon">
          <Zap size={18} aria-hidden="true" /><div><h2>Equipment inspector</h2><p>{equipment ? `${equipment.kind} · ${equipment.id}` : "Select archived equipment"}</p></div>
        </div></div>
        {equipment && <>
          <dl className="constraints-list">
            {equipment.from && <div><dt>Archived endpoints</dt><dd>{equipment.from} → {equipment.to}</dd></div>}
            <div><dt>Nominal rating</dt><dd>{equipment.rating}</dd></div>
            <div><dt>In service</dt><dd>{equipment.inService ? "Yes" : "No"}</dd></div>
            {equipment.kind !== "Bus" && <div><dt>Applied loading limit</dt><dd>{measurement(loadingLimit, "%")}</dd></div>}
          </dl>
          <div className="table-scroll inset">
            <table>
              <thead><tr><th>At step {time}</th><th>Baseline</th><th>Dispatch</th></tr></thead>
              <tbody>
                <tr><th scope="row">{equipment.kind === "Bus" ? "Voltage" : "Loading"}</th>
                  {[baseline, dispatch].map((snapshot, index) => <td key={index}>{measurement(
                    equipmentReading(snapshot, equipment), equipment.kind === "Bus" ? "p.u." : "%", 4,
                  )}</td>)}</tr>
                {equipment.kind !== "Bus" && <tr><th scope="row">Element losses</th>
                  {[baseline, dispatch].map((snapshot, index) => <td key={index}>{measurement(equipmentLoss(snapshot, equipment), "kW", 3)}</td>)}</tr>}
                <tr><th scope="row">Snapshot AC</th>
                  {[baseline, dispatch].map((snapshot, index) => <td key={index}>{snapshot
                    ? snapshot.evaluation_complete ? "Complete" : "Incomplete" : "Unavailable"}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </>}
      </section>
    </div>
    <Profile title="Voltage profile" detail={voltageName} name="Baseline and dispatch voltage" plotlyUrl={plotlyUrl}
      spec={profile(voltageName, "p.u.",
        bus ? readings(data.baseline_snapshots, (snapshot) => equipmentReading(snapshot, bus)) : data.baseline.voltage,
        bus ? readings(data.dispatch_snapshots, (snapshot) => equipmentReading(snapshot, bus)) : data.dispatch.voltage,
        [{ label: "Minimum limit", value: data.limits.min_voltage_pu }, { label: "Maximum limit", value: data.limits.max_voltage_pu }],
      )} />
    <Profile title={branch?.kind === "Transformer" ? "Transformer loading" : "Line loading"}
      detail={loadingName} name="Baseline and dispatch loading" plotlyUrl={plotlyUrl}
      spec={profile(loadingName, "%",
        branch ? readings(data.baseline_snapshots, (snapshot) => equipmentReading(snapshot, branch)) : data.baseline.line_loading,
        branch ? readings(data.dispatch_snapshots, (snapshot) => equipmentReading(snapshot, branch)) : data.dispatch.line_loading,
        [{ label: "Loading limit", value: loadingLimit }],
      )} />
    <Profile title="Active power losses" detail="System AC losses at each evaluated step" name="Baseline and dispatch active losses" plotlyUrl={plotlyUrl}
      spec={profile("System AC losses", "kW",
        readings(data.baseline_snapshots, (row) => row?.converged ? row.active_losses_kw : null),
        readings(data.dispatch_snapshots, (row) => row?.converged ? row.active_losses_kw : null),
      )} />
    <section className="panel study-panel">
      <div className="panel-heading">
        <div className="heading-with-icon"><CircleAlert size={18} aria-hidden="true" />
          <div><h2>Violations at selected step</h2><p>Step {time} · {visibleEvents.length} archived occurrences</p></div>
        </div>
        {equipment && <label className="check"><input type="checkbox" checked={onlySelected}
          onChange={(event) => setOnlySelected(event.target.checked)} /> Selected equipment only</label>}
      </div>
      {visibleEvents.length ? <div className="table-scroll inset">
        <table>
          <thead><tr><th>Equipment</th><th>Rule</th><th>Classification</th><th>Baseline</th><th>Dispatch</th><th>Limit</th></tr></thead>
          <tbody>{visibleEvents.map((row, index) => {
            const comparable = row.classification !== "Comparaison incomplète";
            const limit = row.dispatch ?? row.baseline;
            return <tr key={index}><td><button className="table-button" type="button" onClick={() => setSelected(row.element)}>{row.element}</button></td>
              <td>{row.constraint.replaceAll("_", " ")}</td><td>{violationNames[row.classification] ?? row.classification}</td>
              <td>{measured(row.baseline, comparable)}</td><td>{measured(row.dispatch, comparable)}</td>
              <td>{limit ? measurement(limit.limit, limit.unit, 3) : "Unavailable"}</td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <p className="inline-note">No archived occurrences match the selected step and equipment filter.</p>}
    </section>
  </>;
}
