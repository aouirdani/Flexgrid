"use client";

import type { DispatchRequest, Series } from "@/lib/api";
import { number } from "@/lib/format";
import { ChartLegend, chartColors, ScientificChart } from "./scientific-chart";

const activation = "#2ab7a325";
const recovery = "#dfab5b21";

export function Timeline({
  baseline, dispatch, request, plotlyUrl, title = "Net portfolio power by elapsed hour", showTable = false,
}: {
  baseline: Series;
  dispatch: Series | null;
  request: DispatchRequest;
  plotlyUrl?: string;
  title?: string;
  showTable?: boolean;
}) {
  const x = baseline.map((_, step) => step * request.dt_hours);
  const traces = [
    { name: "Baseline", values: baseline, color: chartColors.baseline, dash: true, step: true },
    { name: "Dispatch", values: dispatch ?? x.map(() => null), color: chartColors.dispatch, step: true },
  ];
  const zones = [
    { start: request.activation_start_step * request.dt_hours, end: request.activation_end_step * request.dt_hours, color: activation, label: "Activation" },
    { start: request.activation_end_step * request.dt_hours, end: request.recovery_end_step * request.dt_hours, color: recovery, label: "Recovery" },
  ];
  return <>
    <ChartLegend items={[
      { label: "Baseline · dashed", color: chartColors.baseline, line: true },
      { label: "Dispatch", color: chartColors.dispatch, line: true },
      { label: "Activation", color: "#2b6b61" },
      { label: "Recovery", color: "#8d6940" },
    ]} />
    <ScientificChart plotlyUrl={plotlyUrl} spec={{
      x, traces, zones, title, xEnd: request.horizon_steps * request.dt_hours,
      xTitle: "Elapsed simulation time · h", unit: "kW",
    }} />
    {showTable && <details className="data-table">
      <summary>View power data</summary>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Step</th><th>Baseline · kW</th><th>Dispatch · kW</th></tr></thead>
          <tbody>{baseline.map((value, step) => (
            <tr key={step}><td>{step}</td><td>{number(value, 2)}</td><td>{number(dispatch?.[step], 2)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </details>}
  </>;
}
