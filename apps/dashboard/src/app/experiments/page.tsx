import { ClipboardList } from "lucide-react";
import Link from "next/link";
import { State } from "@/components/ui";
import { readApi, type ExperimentEntry, type ExperimentEvidence } from "@/lib/api";
import { EvidenceWorkbench } from "./workbench";

export const dynamic = "force-dynamic";

export default async function Experiments({ searchParams }: {
  searchParams: Promise<{ experiment?: string | string[] }>;
}) {
  const params = await searchParams;
  const catalog = await readApi<ExperimentEntry[]>("/experiments");
  const entries = catalog.data ?? [];
  const selected = entries.find((entry) => entry.experiment_id === params.experiment)
    ?? entries.find((entry) => entry.available) ?? entries[0];
  const response = selected?.available
    ? await readApi<ExperimentEvidence>(`/experiments/${encodeURIComponent(selected.experiment_id)}`)
    : undefined;

  return <div className="content">
    <header className="page-title">
      <div>
        <div className="page-context"><ClipboardList size={14} aria-hidden="true" /> RESEARCH EVIDENCE</div>
        <h1>Experiments &amp; Validation</h1>
        <p>Browse archived forecast evaluations, optimization outcomes and independent network benchmarks.</p>
      </div>
    </header>
    {catalog.error ? <State title="Experiment catalog unavailable" error>{catalog.error}</State> : <>
      <nav className="experiment-catalog panel" aria-label="Archived experiments">
        {(["Forecasting", "Network"] as const).map((family) => (
          <section key={family} aria-label={family}>
            <h2>{family}</h2>
            <div className="experiment-catalog-entries">
              {entries.filter((entry) => entry.family === family).map((entry) => <Link
                key={entry.experiment_id} href={`/experiments?experiment=${entry.experiment_id}`}
                aria-current={entry.experiment_id === selected?.experiment_id ? "page" : undefined}
                scroll={false} title={entry.description}>
                {entry.title}
                {!entry.available && <span className="quiet">Unavailable</span>}
              </Link>)}
            </div>
          </section>
        ))}
      </nav>
      {response?.data
        ? <EvidenceWorkbench key={response.data.experiment.experiment_id} data={response.data} />
        : <State title={selected?.title ?? "No archived experiments available"} error={Boolean(response?.error)}>
          {response?.error ?? (selected ? "The primary report for this experiment is missing." : "Load the local research archive to browse experiments.")}
        </State>}
    </>}
  </div>;
}
