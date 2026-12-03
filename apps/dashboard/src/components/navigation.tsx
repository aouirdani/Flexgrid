"use client";

import {
  Activity, ArrowLeftRight, Cable, ChevronRight, ClipboardList, LayoutGrid, Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const sections = [
  { href: "/overview", label: "Overview", icon: LayoutGrid },
  { href: "/forecasting", label: "AI Forecasting", icon: Activity },
  { href: "/optimization", label: "Flexibility Optimization", icon: ArrowLeftRight },
  { href: "/network", label: "Grid Digital Twin", icon: Cable },
  { href: "/experiments", label: "Experiments & Validation", icon: ClipboardList },
];

export function Navigation() {
  const path = usePathname();
  const current = sections.find((item) => item.href === path);
  return (
    <>
      <aside className="sidebar">
        <Link className="brand" href="/overview" aria-label="FlexiGrid-FR overview">
          <span className="brand-mark"><Zap size={19} aria-hidden="true" /></span>
          <span className="brand-text">FlexiGrid<span>-FR</span><small>Research Preview</small></span>
        </Link>
        <nav className="nav" aria-label="Research workspace">
          <div className="nav-heading">WORKSPACE</div>
          {sections.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} title={label} aria-label={label}
              aria-current={path === href ? "page" : undefined}>
              <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="archive-dot" aria-hidden="true" />
          <span>Archived simulations</span>
        </div>
      </aside>
      <header className="topbar">
        <div className="breadcrumb">
          <span>Research workspace</span>
          <ChevronRight size={14} aria-hidden="true" />
          <strong>{current?.label ?? "Overview"}</strong>
        </div>
        <span className="mode"><span className="archive-dot" aria-hidden="true" /> Read only</span>
      </header>
    </>
  );
}
