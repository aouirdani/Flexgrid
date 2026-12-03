import "server-only";

export type Series = (number | null)[];

export type Source = { file: string; sha256: string };
export type Provenance = { report_id: string; created_at_utc: string; sources: Source[] };
export type Run = {
  run_id: string;
  kind: "joint_forecast" | "deterministic_ac";
  experiment: string;
  available: boolean;
  unavailable_reason: string | null;
  provenance: Provenance | null;
};
export type Catalog = {
  availability: "available" | "partial" | "unavailable";
  runs: Run[];
  message: string | null;
};

export type Quantity = "demand" | "temperature" | "irradiance";
export type ScenarioDiagnostic = { code: string; asset_id: string; step: number; detail: string };
export type ScenarioIndex = {
  id: string;
  number: number;
  weight: number;
  invalid_ev: boolean;
  missing_ev: boolean;
  diagnostics: ScenarioDiagnostic[];
};

export type Forecast = {
  run_id: string;
  issue_timestamp: string;
  timestamps: string[];
  step_minutes: number;
  ensemble_id: string;
  library_id: string;
  model_id: string;
  method: string;
  policy: string;
  count: number;
  effective_count: number;
  weight_sum: number;
  invalid_ev_count: number;
  invalid_ev_weight: number;
  missing_ev_count: number;
  missing_ev_weight: number;
  quantile_levels: [number, number, number];
  quantile_layout: "canonical" | "verified_legacy_rotation";
  units: Record<Quantity, string>;
  quantiles: Record<Quantity, [number, number, number][]>;
  points: Record<Quantity, Series>;
  paths: ScenarioIndex[];
  trajectories: { scenario_id: string; values: Record<Quantity, Series> }[] | null;
  provenance: Provenance;
};

export type ScenarioDetail = {
  scenario_id: string;
  weight: number;
  invalid_ev: boolean;
  missing_ev: boolean;
  donor_id: string;
  mobility_donor_id: string;
  timestamps: string[];
  ev: {
    asset_id: string;
    connected: boolean[];
    charge_kw: Series;
    energy_kwh: Series;
    sessions: {
      arrival_step: number;
      departure_step: number | null;
      required_kwh: number;
      contractual_kwh: number;
    }[];
  }[];
  diagnostics: ScenarioDiagnostic[];
};

export type Phase = {
  name: string;
  start: number;
  end: number;
  comparable: number;
  baseline_observed: number | null;
  dispatch_observed: number | null;
  new: number | null;
  relieved: number | null;
  residual: number | null;
  baseline_line_max: number | null;
  dispatch_line_max: number | null;
};

export type DispatchRequest = {
    request_id: string;
    horizon_steps: number;
    dt_hours: number;
    activation_start_step: number;
    activation_end_step: number;
    recovery_end_step: number;
    direction: "reduce_net_demand" | "increase_net_demand";
    recovery_policy: Record<string, string>;
};

export type AssetGroup = {
  asset_type: string;
  baseline_kw: Series;
  dispatch_kw: Series | null;
  service_kw: Series | null;
};

export type Asset = AssetGroup & {
  asset_id: string;
  node_id: string;
  display_name: string;
  nominal_power_kw: number;
  enabled: boolean;
  parameters: Record<string, number>;
};

export type Optimization = {
  run_id: string;
  request: DispatchRequest;
  phases: Phase[];
  solver: {
    termination: string; optimality: string; runtime_seconds: number;
    objective_value: number | null; objective_bound: number | null; relative_gap: number | null;
  };
  physical_replay_status: string;
  optimized_kw: number | null;
  physically_verified_kw: number | null;
  baseline_kw: Series;
  dispatch_kw: Series;
  recovery_kwh: number | null;
  asset_count: number;
  asset_counts: Record<string, number>;
  assets: Asset[] | null;
  categories: (AssetGroup & { asset_count: number })[] | null;
  physical_diagnostics: { code: string; message: string; asset_id: string | null; step_index: number | null }[];
  provenance: Provenance;
};

export type Violation = {
  element_id: string; constraint: string; measured_value: number; limit: number;
  magnitude: number; unit: string;
};
export type ViolationComparison = {
  phase: string;
  step: number;
  classification: string;
  element: string;
  constraint: string;
  baseline: Violation | null;
  dispatch: Violation | null;
};

type AcSide = {
  status: string;
  complete: number;
  n: number;
  loss_kwh: number | null;
  line_loading: Series;
  voltage: Series;
};

export type Network = {
  run_id: string;
  request: DispatchRequest;
  target_line: string;
  limits: {
    min_voltage_pu: number | null; max_voltage_pu: number | null;
    max_line_loading_percent: number | null; max_transformer_loading_percent: number | null;
  };
  baseline: AcSide;
  dispatch: AcSide;
  phase_comparisons: Phase[];
  violations: ViolationComparison[];
  topology: Topology | null;
  topology_status: "available" | "unavailable" | "not_requested";
  baseline_snapshots: Snapshot[] | null;
  dispatch_snapshots: Snapshot[] | null;
  provenance: Provenance;
};

export type Topology = {
  identity: { network_id: string; name: string; source: string };
  fingerprint_sha256: string;
  buses: { bus_id: string; nominal_voltage_kv: number; in_service: boolean }[];
  lines: {
    line_id: string; from_bus_id: string; to_bus_id: string;
    rated_current_a: number | null; loading_limit_percent: number | null; in_service: boolean;
  }[];
  transformers: {
    transformer_id: string; hv_bus_id: string; lv_bus_id: string;
    rated_power_kva: number | null; loading_limit_percent: number | null; in_service: boolean;
  }[];
};

export type Snapshot = {
  interval_index: number;
  status: string;
  converged: boolean;
  evaluation_complete: boolean;
  active_losses_kw: number | null;
  buses: { bus_id: string; voltage_pu: number | null; energized: boolean }[];
  lines: { line_id: string; loading_percent: number | null; active_losses_kw: number | null }[];
  transformers: { transformer_id: string; loading_percent: number | null; active_losses_kw: number | null }[];
  violations: Violation[];
};

export type EvidenceValue = string | boolean | number | null;
export type ExperimentEntry = {
  experiment_id: string; title: string; family: "Forecasting" | "Network";
  description: string; available: boolean;
};
export type EvidenceTable = { title: string; columns: string[]; rows: EvidenceValue[][] };
export type ExperimentEvidence = {
  experiment: ExperimentEntry;
  runtime_seconds: number | null;
  peak_rss_bytes: number | null;
  metrics: { label: string; value: EvidenceValue; unit: string | null }[];
  tables: EvidenceTable[];
  sources: Source[];
  recorded_fingerprints: Source[];
  test_evidence: { source: Source; passed: number; coverage_percent: number } | null;
  missing_sources: string[];
  assumptions: string[];
  limitations: string[];
};

export type Validation = {
  run_id: string;
  report_wall_seconds: number;
  report_peak_rss_bytes: number;
  integrity_count: number;
  integrity_unchanged: boolean;
  test_evidence: { source: Source; passed: number; coverage_percent: number } | null;
  provenance: Provenance;
};

export type Result<T> = { data: T; error?: never } | { data?: never; error: string };

export async function readApi<T>(path: string): Promise<Result<T>> {
  const base = process.env.FLEXIGRID_API_URL || "http://127.0.0.1:8000";
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/api/v1${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (response.status === 503) return { error: "The archived experiment is unavailable." };
    if (response.status === 409) return { error: "The archive did not pass its integrity checks." };
    if (!response.ok) return { error: `The research API returned HTTP ${response.status}.` };
    return { data: (await response.json()) as T };
  } catch {
    return { error: "The research API is unreachable. Start the local FastAPI service and retry." };
  }
}

export function read<T>(path = ""): Promise<Result<T>> {
  return readApi<T>(`/runs${path}`);
}

export function endpoint(run: Run, view: string): string {
  return `/${encodeURIComponent(run.run_id)}/${view}`;
}

export { number, utc } from "./format";

export async function runsFor(kind: Run["kind"], preferred: string | string[] | undefined) {
  const catalog = await read<Catalog>();
  const runs = catalog.data?.runs.filter((run) => run.kind === kind) ?? [];
  const run = runs.find((entry) => entry.run_id === preferred) ?? runs.find((entry) => entry.available) ?? runs[0];
  return { runs, run, error: catalog.error ?? catalog.data?.message };
}
