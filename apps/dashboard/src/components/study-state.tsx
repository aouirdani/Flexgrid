"use client";

import { State } from "./ui";

export function StudyLoading({ title }: { title: string }) {
  return <div className="content" aria-busy="true">
    <header className="page-title"><div><h1>{title}</h1><p role="status">Reading archived data…</p></div></header>
    <div className="panel skeleton chart-skeleton" aria-hidden="true" />
  </div>;
}

export function StudyError({ reset }: { reset: () => void }) {
  return <div className="content">
    <State title="Analysis could not render" error>Check the local research API and retry.</State>
    <button className="button" onClick={reset}>Retry</button>
  </div>;
}
