"use client";

import { Layers3, Zap } from "lucide-react";
import { useState } from "react";
import { Timeline } from "@/components/timeline";
import { State } from "@/components/ui";
import type { Asset, Optimization } from "@/lib/api";
import { assetNames, number } from "@/lib/format";

const constraints: Record<string, [string, string]> = {
  capacity_kwh: ["Energy capacity", "kWh"],
  min_energy_kwh: ["Minimum energy", "kWh"],
  max_energy_kwh: ["Maximum energy", "kWh"],
  initial_energy_kwh: ["Initial energy", "kWh"],
  max_charge_power_kw: ["Maximum charging power", "kW"],
  max_discharge_power_kw: ["Maximum discharge power", "kW"],
  charge_efficiency: ["Charge efficiency", "ratio"],
  discharge_efficiency: ["Discharge efficiency", "ratio"],
  required_departure_energy_kwh: ["Required departure energy", "kWh"],
  arrival_step: ["Arrival", "step"],
  departure_step: ["Departure", "step"],
  max_electric_power_kw: ["Maximum electric power", "kW"],
  min_comfort_temp_c: ["Minimum comfort temperature", "°C"],
  max_comfort_temp_c: ["Maximum comfort temperature", "°C"],
  initial_indoor_temp_c: ["Initial indoor temperature", "°C"],
  thermal_resistance_k_per_kw: ["Thermal resistance", "K/kW"],
  thermal_capacitance_kwh_per_k: ["Thermal capacitance", "kWh/K"],
  dc_rated_power_kw: ["DC capacity", "kW"],
  inverter_ac_rated_power_kw: ["Inverter AC limit", "kW"],
  inverter_efficiency: ["Inverter efficiency", "ratio"],
  temperature_coefficient_per_c: ["Temperature coefficient", "1/°C"],
  system_loss_fraction: ["System loss fraction", "ratio"],
  reference_irradiance_w_m2: ["Reference irradiance", "W/m²"],
  reference_cell_temperature_c: ["Reference cell temperature", "°C"],
};

function AssetConstraints({ asset }: { asset: Asset }) {
  const parameters = Object.entries(asset.parameters ?? {});
  return <>
    <dl className="constraints-list">
      <div><dt>Nominal power</dt><dd>{number(asset.nominal_power_kw, 2)} kW</dd></div>
      <div><dt>Participation</dt><dd>{asset.enabled ? "Enabled" : "Disabled"}</dd></div>
      {parameters.map(([key, value]) => {
        const [label, unit] = constraints[key] ?? [key.replaceAll("_", " "), ""];
        return <div key={key}><dt>{label}</dt><dd>{number(value, 4)} {unit}</dd></div>;
      })}
    </dl>
    {parameters.length === 0 && <p className="inline-note">Physical parameters are unavailable for this asset.</p>}
  </>;
}

export function PortfolioWorkbench({ data, plotlyUrl }: { data: Optimization; plotlyUrl?: string }) {
  const [type, setType] = useState(data.categories?.[0]?.asset_type ?? "");
  const [assetFilter, setAssetFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [step, setStep] = useState(data.request.activation_start_step);
  const [assetId, setAssetId] = useState(data.assets?.[0]?.asset_id);
  const category = data.categories?.find((item) => item.asset_type === type);
  const asset = data.assets?.find((item) => item.asset_id === assetId);
  const rows = data.assets?.filter((item) =>
    (assetFilter === "all" || item.asset_type === assetFilter) &&
    `${item.display_name} ${item.asset_id} ${item.node_id}`.toLowerCase().includes(search.trim().toLowerCase()),
  ) ?? [];

  return <>
    <section className="panel study-panel">
      <div className="panel-heading">
        <div className="heading-with-icon"><Layers3 size={18} aria-hidden="true" />
          <div><h2>Power by asset category</h2><p>Archived profiles aggregated by the API</p></div></div>
        {category && <label className="control">Category
          <select
            aria-label="Category"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            {data.categories?.map((row) => <option key={row.asset_type} value={row.asset_type}>
              {assetNames[row.asset_type] ?? row.asset_type} · {row.asset_count}
            </option>)}
          </select></label>}
      </div>
      {category ? <Timeline baseline={category.baseline_kw} dispatch={category.dispatch_kw}
        request={data.request} plotlyUrl={plotlyUrl} title={`${assetNames[type] ?? type} net power`} />
        : <p className="inline-note">Category profiles are unavailable in this archive.</p>}
    </section>
    {!data.assets ? <State title="Per-asset profiles unavailable">This archive has no attested per-asset input.</State> : <>
      <div className="study-grid">
        <section className="panel">
          <div className="panel-heading"><div className="heading-with-icon"><Zap size={18} aria-hidden="true" />
            <div><h2>Asset contributions</h2><p>{rows.length} of {data.asset_count} assets · kW at step {step}</p></div></div></div>
          <div className="chart-toolbar">
            <label className="control">Asset category<select value={assetFilter} onChange={(event) => setAssetFilter(event.target.value)}>
              <option value="all">All categories</option>
              {Object.keys(data.asset_counts).map((kind) => <option key={kind} value={kind}>{assetNames[kind] ?? kind}</option>)}
            </select></label>
            <label className="control">Find asset<input type="search" value={search} placeholder="Asset ID or node" onChange={(event) => setSearch(event.target.value)} /></label>
          </div>
          <label className="range-control"><span>Simulation step <b>{step}</b></span>
            <input type="range" min={0} max={data.request.horizon_steps - 1} value={step} onChange={(event) => setStep(Number(event.target.value))} />
          </label>
          <div className="table-scroll inset asset-list">
            <table>
              <thead><tr><th>Asset / node</th><th>Baseline</th><th>Dispatch</th><th>Service</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.asset_id} className={row.asset_id === assetId ? "selected-row" : undefined}>
                <td><button className="table-button" aria-pressed={row.asset_id === assetId}
                  onClick={() => setAssetId(row.asset_id)}>{row.display_name}</button><small>{row.node_id}</small></td>
                <td>{number(row.baseline_kw[step], 2)}</td><td>{number(row.dispatch_kw?.[step], 2)}</td>
                <td>{number(row.service_kw?.[step], 2)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {rows.length === 0 && <p className="inline-note">No assets match this filter.</p>}
          <p className="inline-note">Service is signed in the requested direction. Negative values oppose the service.</p>
        </section>
        <section className="panel">
          <div className="panel-heading"><div className="heading-with-icon"><Zap size={18} aria-hidden="true" />
            <div><h2>Physical constraints</h2><p>{asset ? `${asset.display_name} · ${asset.node_id}` : "Select an asset"}</p></div></div></div>
          {asset && <AssetConstraints asset={asset} />}
        </section>
      </div>
      {asset && <section className="panel study-panel">
        <div className="panel-heading"><div><h2>{asset.display_name} · power profile</h2><p>{asset.node_id} · {assetNames[asset.asset_type] ?? asset.asset_type}</p></div></div>
        <Timeline baseline={asset.baseline_kw} dispatch={asset.dispatch_kw} request={data.request} plotlyUrl={plotlyUrl}
          title={`${asset.display_name} baseline and dispatch`} />
      </section>}
    </>}
  </>;
}
