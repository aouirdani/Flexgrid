export default function Loading() {
  return (
    <div className="content" aria-busy="true" aria-live="polite">
      <header className="page-title"><h1>Overview</h1><p>Reading archived experiments…</p></header>
      <div className="kpi-grid" aria-hidden="true">
        <div className="panel skeleton" /><div className="panel skeleton" />
      </div>
      <div className="panel skeleton chart-skeleton" aria-hidden="true" />
    </div>
  );
}
