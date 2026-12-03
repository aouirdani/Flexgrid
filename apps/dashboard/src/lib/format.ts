export function number(value: number | null | undefined, digits = 0): string {
  return value == null
    ? "Unavailable"
    : new Intl.NumberFormat("en-GB", { maximumFractionDigits: digits }).format(value);
}

export function utc(value: string): string {
  return `${new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}

export const assetNames: Record<string, string> = {
  electric_vehicle: "Electric vehicles",
  heat_pump: "Heat pumps",
  battery: "Batteries",
  photovoltaic: "Photovoltaic",
};

export const phaseNames: Record<string, string> = {
  "Avant activation": "Before activation", "Activation": "Activation",
  "Récupération": "Recovery", "Après récupération": "After recovery",
};

export const violationNames: Record<string, string> = {
  "Persistante": "Pre-existing · persists",
  "Supplémentaire": "Additional in dispatch",
  "Préexistante levée": "Pre-existing · cleared",
  "Comparaison incomplète": "Comparison incomplete",
};

export const recoveryDefinition = "Sum of dispatch deviations opposite the requested service during recovery, multiplied by interval length. For demand reduction, only increases in net portfolio demand relative to baseline count.";
