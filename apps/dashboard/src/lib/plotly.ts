const defaultBundle = "https://cdn.plot.ly/plotly-4.1.1.min.js";

export function plotlySource(): string | undefined {
  const configured = process.env.FLEXIGRID_PLOTLY_URL;
  return configured === "off" ? undefined : configured || defaultBundle;
}
