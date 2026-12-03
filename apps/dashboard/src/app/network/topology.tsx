"use client";

import { useEffect, useRef, useState } from "react";
import { Focus, Minus, Plus } from "lucide-react";
import type { Topology } from "@/lib/api";

export type GridElement = {
  id: string;
  kind: "Bus" | "Line" | "Transformer";
  from?: string;
  to?: string;
  inService: boolean;
  rating: string;
  loadingLimit?: number | null;
};

type Element = {
  data: { id: string; label: string; source?: string; target?: string };
  classes: string;
};
type Cytoscape = {
  fit: (elements?: unknown, padding?: number) => void;
  zoom: { (): number; (value: { level: number; renderedPosition: { x: number; y: number } }): void };
  destroy: () => void;
  resize: () => void;
  elements: () => { removeClass: (classes: string) => void };
  getElementById: (id: string) => { addClass: (classes: string) => void };
  on: (event: "tap", selector: string, handler: (event: { target: { id(): string } }) => void) => void;
};
type GraphFactory = (options: Record<string, unknown>) => Cytoscape;
let pending: Promise<GraphFactory> | undefined;

function loadGraph(url: string): Promise<GraphFactory> {
  const scope = window as Window & { cytoscape?: GraphFactory };
  if (scope.cytoscape) return Promise.resolve(scope.cytoscape);
  pending ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.onload = () => scope.cytoscape ? resolve(scope.cytoscape) : reject(new Error("Cytoscape missing"));
    script.onerror = () => reject(new Error("Cytoscape could not load"));
    document.head.append(script);
  });
  return pending;
}

const styles = [
  { selector: "node", style: {
    width: 40, height: 40, shape: "round-rectangle",
    "background-color": "#163f42", "border-color": "#51d9c2", "border-width": 2,
    label: "data(label)", color: "#e5f1ff", "font-size": 13, "font-family": "system-ui",
    "text-valign": "bottom", "text-margin-y": 9,
  } },
  { selector: "edge", style: {
    width: 3, "line-color": "#758ca8", "curve-style": "bezier",
    label: "data(label)", color: "#b5c5d8", "font-size": 12,
    "text-background-color": "#0c1624", "text-background-opacity": 1, "text-background-padding": 3,
  } },
  { selector: "edge.transformer", style: { "line-style": "dashed", "line-color": "#82aaff" } },
  { selector: ".out-of-service", style: { opacity: 0.4 } },
  { selector: "node.violation", style: { "border-color": "#f0bf74", "background-color": "#473423" } },
  { selector: "edge.violation", style: { "line-color": "#f0bf74", width: 5 } },
  { selector: "node.focused", style: { "underlay-color": "#82aaff", "underlay-opacity": 0.32, "underlay-padding": 8 } },
  { selector: "edge.focused", style: { "underlay-color": "#82aaff", "underlay-opacity": 0.32, "underlay-padding": 7 } },
];

export function TopologyGraph({ topology, elements, selected, violations, onSelect, graphUrl }: {
  topology: Topology;
  elements: GridElement[];
  selected: string;
  violations: Set<string>;
  onSelect: (id: string) => void;
  graphUrl?: string;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const instance = useRef<Cytoscape | null>(null);
  const [mode, setMode] = useState<"loading" | "ready" | "unavailable">(graphUrl ? "loading" : "unavailable");

  useEffect(() => {
    const element = viewport.current;
    if (!element || !graphUrl) return;
    let active = true;
    let observer: ResizeObserver | undefined;
    loadGraph(graphUrl).then((cytoscape) => {
      if (!active) return;
      const rows: Element[] = elements.map((row) => ({
        data: { id: row.id, label: row.id, ...(row.from && row.to ? { source: row.from, target: row.to } : {}) },
        classes: [row.kind.toLowerCase(), row.inService ? "" : "out-of-service"].join(" "),
      }));
      const graph = cytoscape({
        container: element, elements: rows, style: styles,
        layout: {
          name: "breadthfirst", directed: false, fit: true, padding: 48, animate: false,
        },
        minZoom: 0.3, maxZoom: 2.4, autoungrabify: true, boxSelectionEnabled: false,
      });
      instance.current = graph;
      graph.on("tap", "node, edge", ({ target }) => onSelect(target.id()));
      observer = new ResizeObserver(() => graph.resize());
      observer.observe(element);
      setMode("ready");
    }).catch(() => { if (active) setMode("unavailable"); });
    return () => {
      active = false;
      observer?.disconnect();
      instance.current?.destroy();
      instance.current = null;
    };
  }, [elements, onSelect, graphUrl]);

  useEffect(() => {
    const graph = instance.current;
    if (!graph || mode !== "ready") return;
    graph.elements().removeClass("violation focused");
    for (const id of violations) graph.getElementById(id).addClass("violation");
    graph.getElementById(selected).addClass("focused");
  }, [selected, violations, mode]);

  function zoom(factor: number) {
    const graph = instance.current;
    const element = viewport.current;
    if (!graph || !element) return;
    graph.zoom({
      level: Math.min(2.4, Math.max(0.3, graph.zoom() * factor)),
      renderedPosition: { x: element.clientWidth / 2, y: element.clientHeight / 2 },
    });
  }

  return <>
    <div className={`grid-chart-layout ${mode}`}>
      <div ref={viewport} className={`cytoscape-viewport ${mode === "ready" ? "rendered" : ""}`}
        aria-label={`Schematic topology · ${topology.identity.network_id}`} data-renderer={mode} />
      {mode === "ready" && <div className="graph-tools" aria-label="Topology view controls">
        <button type="button" className="button" aria-label="Zoom in" onClick={() => zoom(1.2)}><Plus size={16} /></button>
        <button type="button" className="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}><Minus size={16} /></button>
        <button type="button" className="button" aria-label="Fit topology" onClick={() => instance.current?.fit(undefined, 48)}><Focus size={16} /></button>
      </div>}
      {mode !== "ready" && <p className="inline-note" role="status">{mode === "loading"
        ? "Loading topology renderer…"
        : "Cytoscape is unavailable. Select archived equipment in the list below."}</p>}
    </div>
    <p className="inline-note">Schematic layout from archived connectivity. Diagram positions carry no geographic meaning.</p>
    <div className="grid-element-list" aria-label="Archived equipment">
      {elements.map((row) => <button key={row.id} type="button" className="table-button" aria-pressed={row.id === selected}
        onClick={() => onSelect(row.id)} title={row.from ? `${row.kind} · ${row.from} → ${row.to}` : row.kind}>
        {row.id}{violations.has(row.id) && <span className="warning-text"> · violation</span>}
      </button>)}
    </div>
  </>;
}
