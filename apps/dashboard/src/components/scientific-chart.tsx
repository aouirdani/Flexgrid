"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Series } from "@/lib/api";
import { number } from "@/lib/format";

type Plotly = {
  react: (element: HTMLElement, data: unknown[], layout: object, config: object) => Promise<void>;
  purge: (element: HTMLElement) => void;
};

type Trace = {
  name: string;
  values: Series;
  color: string;
  width?: number;
  opacity?: number;
  dash?: boolean;
  step?: boolean;
  member?: boolean;
  fill?: string;
};

type Zone = { start: number; end: number; color: string; label: string };

export type ChartSpec = {
  title: string;
  x: number[];
  xEnd?: number;
  xTitle: string;
  unit: string;
  traces: Trace[];
  zones?: Zone[];
  tickLabels?: string[];
};

type PlotlyWindow = Window & { Plotly?: Plotly };
const bundles = new Map<string, Promise<Plotly>>();
const panel = "#0c1624";
const grid = "#27384e";
const axis = "#a4b5cb";
export const chartColors = { baseline: "#a7b9d1", dispatch: "#51d9c2", amber: "#f0bf74", blue: "#82aaff" };

function loadPlotly(url: string): Promise<Plotly> {
  const scope = window as PlotlyWindow;
  if (scope.Plotly) return Promise.resolve(scope.Plotly);
  const loaded = bundles.get(url);
  if (loaded) return loaded;
  const promise = new Promise<Plotly>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.onload = () => scope.Plotly ? resolve(scope.Plotly) : reject(new Error("Plotly missing"));
    script.onerror = () => reject(new Error("Plotly bundle unavailable"));
    document.head.append(script);
  });
  bundles.set(url, promise);
  return promise;
}

function renderPlotly(chart: Plotly, host: HTMLElement, spec: ChartSpec) {
  const end = spec.xEnd;
  return chart.react(host, spec.traces.map((trace) => {
    const extend = trace.step && end !== undefined && end > (spec.x.at(-1) ?? end);
    return {
    type: "scatter",
    mode: "lines",
    x: extend ? [...spec.x, end] : spec.x,
    y: extend ? [...trace.values, trace.values.at(-1) ?? null] : trace.values,
    name: trace.name,
    connectgaps: false,
    opacity: trace.opacity ?? 1,
    fill: trace.fill ? "tonexty" : "none",
    fillcolor: trace.fill,
    line: {
      color: trace.color, dash: trace.dash ? "dash" : "solid",
      width: trace.width ?? 2, shape: trace.step ? "hv" : "linear",
    },
    hoverinfo: trace.member ? "skip" : undefined,
    hovertemplate: trace.member ? undefined : `%{y:.3g} ${spec.unit}<extra>%{fullData.name}</extra>`,
    };
  }), {
    paper_bgcolor: panel,
    plot_bgcolor: panel,
    font: { color: axis, size: 12, family: "system-ui, sans-serif" },
    showlegend: false,
    hovermode: "x unified",
    margin: { t: 17, r: 16, b: 45, l: 56 },
    xaxis: {
      title: { text: spec.xTitle },
      gridcolor: grid,
      range: end === undefined ? undefined : [spec.x[0], end],
      fixedrange: false,
    },
    yaxis: { title: { text: spec.unit }, gridcolor: grid, zerolinecolor: grid, automargin: true },
    shapes: spec.zones?.map((zone) => ({
      type: "rect", xref: "x", yref: "paper",
      x0: zone.start, x1: zone.end, y0: 0, y1: 1,
      fillcolor: zone.color, line: { width: 0 }, layer: "below",
    })),
  }, { responsive: true, displaylogo: false, displayModeBar: false });
}

const padding = { left: 52, right: 18, top: 24, bottom: 40 };

function xExtent(spec: ChartSpec) {
  const first = spec.x[0] ?? 0;
  const last = Math.max(spec.x.at(-1) ?? first, spec.xEnd ?? first, spec.zones?.at(-1)?.end ?? first);
  return [first, last === first ? first + 1 : last];
}

function paint(canvas: HTMLCanvasElement, spec: ChartSpec, selected: number | null) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);

  const first = padding.top;
  const last = height - padding.bottom;
  const chartWidth = Math.max(1, width - padding.left - padding.right);
  const [x0, x1] = xExtent(spec);
  const x = (n: number) => padding.left + (n - x0) * chartWidth / (x1 - x0);
  const observations = spec.traces.flatMap((trace) => trace.values).filter((value) => value !== null);
  const min = Math.min(...observations);
  const max = Math.max(...observations);
  const range = (max - min) || Math.max(1, Math.abs(min) * .2);
  const y = (n: number) => last - (n - min + range * .08) * (last - first) / (range * 1.16);

  for (const zone of spec.zones ?? []) {
    ctx.fillStyle = zone.color;
    ctx.fillRect(x(zone.start), first, x(zone.end) - x(zone.start), last - first);
  }
  ctx.font = "11px system-ui";
  ctx.textBaseline = "middle";
  for (let tick = 0; tick <= 4; tick++) {
    const value = min + tick * range / 4;
    if (value > max && max === min) break;
    ctx.beginPath();
    ctx.strokeStyle = grid;
    ctx.moveTo(padding.left, y(value));
    ctx.lineTo(width - padding.right, y(value));
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillStyle = axis;
    ctx.fillText(number(value, 2), padding.left - 8, y(value));
  }

  ctx.fillStyle = axis;
  ctx.textAlign = "left";
  ctx.fillText(spec.unit, padding.left, 13);
  ctx.textAlign = "center";
  const ticks = width > 530 ? 6 : 3;
  for (let tick = 0; tick <= ticks; tick++) {
    const value = x0 + tick * (x1 - x0) / ticks;
    ctx.fillText(number(value, 1), x(value), height - 23);
  }
  ctx.fillText(spec.xTitle, padding.left + chartWidth / 2, height - 7);

  for (const [index, trace] of spec.traces.entries()) {
    if (trace.fill && index > 0) {
      const lower = spec.traces[index - 1].values;
      ctx.fillStyle = trace.fill;
      for (let k = 1; k < spec.x.length; k++) {
        const [prevTop, top, prevBottom, bottom] = [trace.values[k - 1], trace.values[k], lower[k - 1], lower[k]];
        if (prevTop == null || top == null || prevBottom == null || bottom == null) continue;
        ctx.beginPath();
        ctx.moveTo(x(spec.x[k - 1]), y(prevTop));
        ctx.lineTo(x(spec.x[k]), y(top));
        ctx.lineTo(x(spec.x[k]), y(bottom));
        ctx.lineTo(x(spec.x[k - 1]), y(prevBottom));
        ctx.fill();
      }
    }
    ctx.beginPath();
    ctx.strokeStyle = trace.color;
    ctx.globalAlpha = trace.opacity ?? 1;
    ctx.lineWidth = trace.width ?? 2;
    ctx.setLineDash(trace.dash ? [5, 5] : []);
    let previous: number | null = null;
    for (const [k, value] of trace.values.entries()) {
      if (value === null) {
        if (trace.step && previous !== null) ctx.lineTo(x(spec.x[k]), y(previous));
        previous = null;
        continue;
      }
      if (previous === null) ctx.moveTo(x(spec.x[k]), y(value));
      else {
        if (trace.step) ctx.lineTo(x(spec.x[k]), y(previous));
        ctx.lineTo(x(spec.x[k]), y(value));
      }
      previous = value;
    }
    if (trace.step && previous !== null) ctx.lineTo(x(x1), y(previous));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  if (selected !== null) {
    ctx.beginPath();
    ctx.strokeStyle = "#b9c9dd88";
    ctx.moveTo(x(spec.x[selected]), first);
    ctx.lineTo(x(spec.x[selected]), last);
    ctx.stroke();
  }
}

export function ChartLegend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return <div className="legend" aria-label="Chart legend">
    {items.map(({ label, color, line }) => <span key={label}>
      <i className={line ? "chart-swatch line" : "chart-swatch"} style={{ backgroundColor: color }} />{label}
    </span>)}
  </div>;
}

export function ScientificChart({ spec, plotlyUrl }: { spec: ChartSpec; plotlyUrl?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const renderQueue = useRef(Promise.resolve());
  const library = useRef<Plotly | null>(null);
  const request = useMemo(() => ({ spec, plotlyUrl }), [spec, plotlyUrl]);
  const [rendered, setRendered] = useState<typeof request | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const display = spec.traces.some((trace) => trace.values.some((value) => value !== null));
  const interactive = rendered === request;
  const position = selected !== null && selected < spec.x.length ? selected : null;

  useEffect(() => {
    const element = host.current;
    if (!plotlyUrl || !element || !display) return;
    return () => {
      // Plotly owns this DOM until its pending render has settled.
      renderQueue.current = renderQueue.current.then(() => {
        const chart = library.current;
        library.current = null;
        chart?.purge(element);
      }).catch(() => {
        // The retiring host may already have been detached by React.
      });
    };
  }, [display, plotlyUrl]);

  useEffect(() => {
    const element = host.current;
    if (!request.plotlyUrl || !element || !display) return;
    let active = true;
    loadPlotly(request.plotlyUrl).then((plotly) => {
      if (!active) return;
      renderQueue.current = renderQueue.current.then(async () => {
        if (!active) return;
        library.current = plotly;
        await renderPlotly(plotly, element, request.spec);
        if (active) setRendered(request);
      }).catch(() => {
        if (active) setRendered(null);
      });
    }).catch(() => {
      if (active) setRendered(null);
    });
    return () => { active = false; };
  }, [display, request]);

  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element || interactive || !display) return;
    const repaint = () => paint(element, spec, position);
    const observer = new ResizeObserver(repaint);
    observer.observe(element);
    repaint();
    return () => observer.disconnect();
  }, [display, interactive, position, spec]);

  if (!display) return <p className="chart-empty" role="status">No recorded values for this series.</p>;

  return (
    <div className="scientific-chart" aria-label={spec.title} data-renderer={interactive ? "plotly" : "canvas"}>
      <div className="chart-frame">
        {plotlyUrl && <div key={plotlyUrl} className={`chart-interactive${interactive ? " visible" : ""}`}
          aria-hidden={!interactive} inert={!interactive}>
          <div ref={host} className="chart-plotly-host" />
        </div>}
        <canvas ref={canvas} tabIndex={interactive ? -1 : 0} aria-hidden={interactive}
          aria-label={`${spec.title}. Arrow keys inspect points.`}
          onKeyDown={(event) => {
            if (event.key === "Escape") setSelected(null);
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const forward = event.key === "ArrowRight";
            setSelected(Math.min(spec.x.length - 1, Math.max(0,
              (position ?? (forward ? -1 : spec.x.length)) + (forward ? 1 : -1))));
          }}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const [start, end] = xExtent(spec);
            const target = start + (event.clientX - rect.left - padding.left) /
              (rect.width - padding.left - padding.right) * (end - start);
            const nearest = spec.x.reduce((closest, value, index) =>
              Math.abs(value - target) < Math.abs(spec.x[closest] - target) ? index : closest, 0);
            setSelected(nearest);
          }}
          onPointerLeave={() => setSelected(null)} />
      </div>
      <p className="chart-reading" aria-live="polite" aria-hidden={interactive}>
          {position === null ? spec.xTitle : [
            spec.tickLabels?.[position] ?? number(spec.x[position], 3),
            ...spec.traces.filter((trace) => !trace.member).map((trace) => {
              const value = trace.values[position];
              return `${trace.name} ${number(value, 2)}${value == null ? "" : ` ${spec.unit}`}`;
            }),
          ].join(" · ")}
      </p>
    </div>
  );
}
