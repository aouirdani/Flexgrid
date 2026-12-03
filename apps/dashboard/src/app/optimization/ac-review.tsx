"use client";

import { Cable, CircleAlert } from "lucide-react";
import { useState } from "react";
import { ChartLegend, chartColors, ScientificChart } from "@/components/scientific-chart";
import { Status } from "@/components/ui";
import type { DispatchRequest, Network, Violation } from "@/lib/api";
import { number, phaseNames, violationNames } from "@/lib/format";

const measured = (value: Violation | null) =>
  value === null ? "No recorded violation" : `${number(value.measured_value, 3)} ${value.unit}`;

export function AcReview({ data, request, plotlyUrl }: { data: Network; request: DispatchRequest; plotlyUrl?: string }) {
  const [phase, setPhase] = useState("all");
  const [classification, setClassification] = useState("all");
  const rows = data.violations.filter((row) => (phase === "all" || row.phase === phase) &&
    (classification === "all" || row.classification === classification));
  const recovery = data.phase_comparisons[2];
  const limit = data.limits.max_line_loading_percent;
  const x = data.dispatch.line_loading.map((_, step) => step * request.dt_hours);
  const options = Object.keys(violationNames).filter((value) => data.violations.some((row) => row.classification === value));

  return <>
    <section className="panel study-panel">
      <div className="panel-heading"><div className="heading-with-icon"><Cable size={18} aria-hidden="true" />
        <div><h2>Independent AC assessment</h2><p>{data.target_line} · branch loading</p></div></div></div>
      <div className="evidence-status">
        {([["Baseline", data.baseline], ["Dispatch", data.dispatch]] as const).map(([label, side]) =>
          <div key={label}><span>{label}</span><Status code={side.status} />
            <small>{side.complete}/{side.n} evaluated · {number(side.loss_kwh, 2)}{side.loss_kwh != null && " kWh losses"}</small></div>)}
      </div>
      {recovery?.dispatch_line_max != null && <div className="notice warning-text">
        <CircleAlert size={17} aria-hidden="true" />
        <p><b>Recovery peak {number(recovery.dispatch_line_max, 2)}%</b>
          {" · "}Baseline {number(recovery.baseline_line_max, 2)}{recovery.baseline_line_max != null && "%"}
          {" · "}{number(recovery.new)} additional violations</p>
      </div>}
      <ChartLegend items={[
        { label: "Baseline · dashed", color: chartColors.baseline, line: true },
        { label: "Dispatch", color: chartColors.dispatch, line: true },
        ...(limit == null ? [] : [{ label: "Loading limit", color: chartColors.amber, line: true }]),
      ]} />
      <ScientificChart plotlyUrl={plotlyUrl} spec={{
        x, title: `AC loading of ${data.target_line}`, unit: "%", xTitle: "Elapsed simulation time · h",
        xEnd: request.horizon_steps * request.dt_hours,
        traces: [
          { name: "Baseline", values: data.baseline.line_loading, color: chartColors.baseline, dash: true, step: true },
          { name: "Dispatch", values: data.dispatch.line_loading, color: chartColors.dispatch, step: true },
          ...(limit == null ? [] : [{ name: "Limit", values: x.map(() => limit), color: chartColors.amber, dash: true }]),
        ],
        zones: [
          { label: "Activation", color: "#2ab7a325", start: request.activation_start_step * request.dt_hours, end: request.activation_end_step * request.dt_hours },
          { label: "Recovery", color: "#dfab5b21", start: request.activation_end_step * request.dt_hours, end: request.recovery_end_step * request.dt_hours },
        ],
      }} />
      <div className="table-scroll inset">
        <table>
          <thead><tr><th>Phase</th><th>Comparable steps</th><th>Baseline</th><th>Dispatch</th><th>Persisting</th><th>Cleared</th><th>Additional</th></tr></thead>
          <tbody>{data.phase_comparisons.map((row) => <tr key={row.name}>
            <th>{phaseNames[row.name] ?? row.name}</th>
            <td>{row.comparable} / {row.end - row.start}</td><td>{number(row.baseline_observed)}</td><td>{number(row.dispatch_observed)}</td>
            <td>{number(row.residual)}</td><td>{number(row.relieved)}</td>
            <td className={row.new ? "warning-text" : undefined}>{number(row.new)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="inline-note">Counts represent element–constraint occurrences per step. Baseline and dispatch are compared only at jointly evaluated steps.</p>
    </section>
    <section className="panel study-panel">
      <div className="panel-heading"><div><h2>AC violation register</h2><p>{rows.length} of {data.violations.length} archived occurrences</p></div></div>

      <div className="chart-toolbar">
        <label className="control">Phase
          <select
            aria-label="Phase"
            value={phase}
            onChange={(event) => setPhase(event.target.value)}
          >
            <option value="all">All phases</option>
            {data.phase_comparisons.map((row) => (
              <option key={row.name} value={row.name}>
                {phaseNames[row.name] ?? row.name}
              </option>
            ))}
          </select>
        </label>

        <label className="control">Classification
          <select
            aria-label="Classification"
            value={classification}
            onChange={(event) => setClassification(event.target.value)}
          >
            <option value="all">All classifications</option>
            {options.map((key) => (
              <option key={key} value={key}>
                {violationNames[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows.length ? <div className="table-scroll inset violation-list">
        <table>
          <thead><tr><th>Step / phase</th><th>Element / rule</th><th>Classification</th><th>Baseline</th><th>Dispatch</th><th>Limit</th></tr></thead>
          <tbody>{rows.map((row, index) => {
            const limit = row.dispatch ?? row.baseline;
            const comparable = row.classification !== "Comparaison incomplète";
            return <tr key={index}>
              <td>{row.step}<small>{phaseNames[row.phase] ?? row.phase}</small></td>
              <td><code>{row.element}</code><small>{row.constraint.replaceAll("_", " ")}</small></td>
              <td className={row.classification === "Supplémentaire" ? "warning-text" : undefined}>{violationNames[row.classification] ?? row.classification}</td>
              <td>{comparable || row.baseline ? measured(row.baseline) : "Unavailable"}</td>
              <td>{comparable || row.dispatch ? measured(row.dispatch) : "Unavailable"}</td>
              <td>{limit ? `${number(limit.limit, 3)} ${limit.unit}` : "Unavailable"}</td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <p className="inline-note">No archived occurrences match the selected filters.</p>}
    </section>
  </>;
}
