"use client";

import { Clock3, Copy, Database, ListChecks, ScrollText, Search } from "lucide-react";
import { useState } from "react";
import { Metric } from "@/components/ui";
import type { EvidenceTable, EvidenceValue, ExperimentEvidence, Source } from "@/lib/api";
import { number } from "@/lib/format";

function format(value: EvidenceValue): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return number(value, 6);
  return value == null ? "Unavailable" : value.replaceAll("_", " ");
}

function Digest({ source }: { source: Source }) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  return <div className="checksum">
    <code>{source.sha256}</code>
    <button className="table-button" type="button" aria-label={`Copy SHA-256 for ${source.file}`} onClick={async () => {
      try {
        await navigator.clipboard.writeText(source.sha256);
        setCopy("copied");
      } catch {
        setCopy("failed");
      }
    }}><Copy size={14} aria-hidden="true" /></button>
    {copy !== "idle" && <span role="status" className="quiet">{copy === "copied" ? "Copied" : "Clipboard unavailable"}</span>}
  </div>;
}

function EvidenceGrid({ table }: { table: EvidenceTable }) {
  const [filter, setFilter] = useState("");
  const query = filter.toLowerCase().trim();
  const rows = table.rows.filter((row) => row.some((value) => format(value).toLowerCase().includes(query)));
  return <section className="panel study-panel">
    <div className="panel-heading">
      <div className="heading-with-icon"><ListChecks size={17} aria-hidden="true" />
        <div><h2>{table.title}</h2><p>{rows.length} of {table.rows.length} archived rows</p></div></div>
      {table.rows.length > 4 && <label className="control evidence-filter">
        Filter rows <div><Search size={14} aria-hidden="true" />
          <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} />
        </div>
      </label>}
    </div>
    {rows.length ? <div className="table-scroll inset evidence-rows">
      <table>
        <thead><tr>{table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index}>
          {row.map((value, column) => <td key={column} className={value === false ? "warning-text" : undefined}>{format(value)}</td>)}
        </tr>)}</tbody>
      </table>
    </div> : <p className="inline-note">{table.rows.length ? "No rows match the filter." : "No archived rows are available for this table."}</p>}
  </section>;
}

export function EvidenceWorkbench({ data }: { data: ExperimentEvidence }) {
  const { experiment, test_evidence: test } = data;
  return <>
    <section className="panel study-panel">
      <div className="panel-heading"><div className="heading-with-icon">
        <ScrollText size={18} aria-hidden="true" /><div><h2>{experiment.title}</h2><p>{experiment.description}</p></div>
      </div></div>
      <dl className="analysis-metrics">
        <Metric label="Archive runtime" value={number(data.runtime_seconds, 2)} unit="s" detail="Recorded wall time" />
        <Metric label="Peak process RSS" value={number(data.peak_rss_bytes == null ? null : data.peak_rss_bytes / 2 ** 20, 1)}
          unit="MiB" detail="Recorded in the experiment artifact" />
        <Metric label="Passed tests" value={number(test?.passed)} detail="Archive validation log" />
        <Metric label="Test coverage" value={number(test?.coverage_percent, 2)} unit="%"
          detail="Archive validation log" />
      </dl>
    </section>
    {data.metrics.length > 0 && <section className="panel study-panel">
      <div className="panel-heading"><div className="heading-with-icon">
        <Clock3 size={17} aria-hidden="true" /><div><h2>Run and model performance</h2><p>Recorded measures from the selected experiment</p></div>
      </div></div>
      <dl className="constraints-list evidence-metrics">{data.metrics.map(({ label, value, unit }) =>
        <div key={label}><dt>{label}</dt><dd>{format(value)}{value != null && unit ? ` ${unit}` : ""}</dd></div>)}</dl>
    </section>}
    {data.tables.map((table) => <EvidenceGrid key={table.title} table={table} />)}
    <div className="study-grid">
      <section className="panel">
        <div className="panel-heading"><h2>Assumptions</h2></div>
        <ul className="diagnostic-list">{data.assumptions.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Scientific limits</h2></div>
        <ul className="diagnostic-list">{data.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>
    </div>
    <section className="panel study-panel">
      <div className="panel-heading"><div className="heading-with-icon">
        <Database size={17} aria-hidden="true" /><div><h2>Archive provenance</h2><p>SHA-256 of files read by the API</p></div>
      </div></div>
      <dl className="source-list">
        {data.sources.map((source) => <div key={source.file}>
          <dt><code>{source.file}</code></dt><dd><Digest source={source} /></dd>
        </div>)}
      </dl>
      {data.recorded_fingerprints.length > 0 && <>
        <div className="panel-heading"><h3>Fingerprints recorded by the run</h3></div>
        <dl className="source-list">{data.recorded_fingerprints.map((source) => <div key={source.file}>
          <dt><code>{source.file}</code></dt><dd><Digest source={source} /></dd>
        </div>)}</dl>
      </>}
      {data.missing_sources.length > 0 && <>
        <div className="panel-heading"><h3>Unavailable optional artifacts</h3></div>
        <ul className="diagnostic-list">{data.missing_sources.map((source) => <li key={source}><code>{source}</code></li>)}</ul>
      </>}
    </section>
  </>;
}
