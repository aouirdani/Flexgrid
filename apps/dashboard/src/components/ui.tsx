import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, CircleDashed, CircleX } from "lucide-react";

type Tone = "good" | "warning" | "neutral" | "error";
const statusLabels: Record<string, [string, Tone]> = {
  optimal: ["Optimal", "good"],
  optimal_with_configured_gap: ["Optimal at configured gap", "neutral"],
  feasible_not_proven_optimal: ["Feasible, optimum unproven", "neutral"],
  infeasible: ["Infeasible", "error"],
  unbounded: ["Unbounded", "error"],
  infeasible_or_unbounded: ["Infeasible or unbounded", "error"],
  time_limit: ["Time limit reached", "warning"],
  solver_unavailable: ["Solver unavailable", "neutral"],
  solver_error: ["Solver error", "error"],
  deterministic_replay_verified: ["Physical replay accepted", "good"],
  deterministic_replay_rejected: ["Physical replay rejected", "error"],
  within_limits: ["AC within limits", "good"],
  violations: ["AC violations observed", "warning"],
  incomplete: ["AC evaluation incomplete", "warning"],
  ac_unavailable: ["AC result unavailable", "neutral"],
  not_run: ["Not evaluated", "neutral"],
  not_evaluated: ["Not evaluated", "neutral"],
};
const icons = { good: CircleCheck, warning: CircleAlert, neutral: CircleDashed, error: CircleX };

export function Status({ code }: { code: string }) {
  const [label, tone] = statusLabels[code] ?? ["Status unavailable", "neutral"];
  const Icon = icons[tone];
  return <span className={`status ${tone}`}><Icon size={14} aria-hidden="true" />{label}</span>;
}

export function Metric({ label, value, unit, detail, tone }: {
  label: string;
  value: string;
  unit?: string;
  detail: string;
  tone?: "teal" | "amber";
}) {
  return (
    <div className={`metric ${tone ?? ""}`}>
      <dt>{label}</dt>
      <dd className={value === "Unavailable" ? "missing" : undefined}>
        {value}{unit && value !== "Unavailable" && <span>{unit}</span>}
      </dd>
      <dd className="metric-detail">{detail}</dd>
    </div>
  );
}

export function State({ title, children, error }: {
  title: string; children: ReactNode; error?: boolean;
}) {
  return (
    <section className="panel state" role={error ? "alert" : "status"}>
      <CircleAlert size={20} aria-hidden="true" />
      <div><h2>{title}</h2><p>{children}</p></div>
    </section>
  );
}
