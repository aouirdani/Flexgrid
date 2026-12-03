"use client";

import { State } from "@/components/ui";

export default function OverviewError({ reset }: { reset: () => void }) {
  return (
    <div className="content">
      <header className="page-title"><h1>Overview</h1></header>
      <State title="The overview could not render" error>
        Retry after checking the local research API.
      </State>
      <button className="button" onClick={reset}>Retry</button>
    </div>
  );
}
