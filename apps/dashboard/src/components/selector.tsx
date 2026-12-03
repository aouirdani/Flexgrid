"use client";

import { ChevronDown, Layers3 } from "lucide-react";
import { useRouter } from "next/navigation";

export function ExperimentSelector({
  runs,
  value,
  path = "/overview",
  includeAll = true,
}: {
  runs: { run_id: string; label: string }[];
  value: string;
  path?: string;
  includeAll?: boolean;
}) {
  const router = useRouter();
  return (
    <label className="experiment-select">
      <span>Experiment</span>
      <div>
        <Layers3 size={16} aria-hidden="true" />
        <select
          value={value}
          onChange={(event) => {
            const id = event.target.value;
            router.push(id ? `${path}?run=${encodeURIComponent(id)}` : path);
          }}
        >
          {includeAll && <option value="">All experiments</option>}
          {runs.map((run) => <option key={run.run_id} value={run.run_id}>{run.label}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>
    </label>
  );
}
