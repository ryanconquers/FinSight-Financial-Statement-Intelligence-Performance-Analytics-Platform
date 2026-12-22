import type { Company } from "./types";

// The forecast form keeps everything as text. This file checks the text and turns it into an API request.

export const EMPTY_FORM = {
  baseline: "", currency: "", unit: "", horizon: "5",
  growth: "8", grossMargin: "35", ebitdaMargin: "15", opex: "20", da: "5", tax: "25", capex: "4", interest: "0",
  receivableDays: "", inventoryDays: "", payableDays: "",
  bullGrowth: "10", bullEbitda: "16", bullGross: "36", bullExtra: "{}",
  bearGrowth: "6", bearEbitda: "14", bearGross: "34", bearExtra: "{}",
};
export type ForecastForm = typeof EMPTY_FORM;

function list(raw: string, label: string, horizon: number): number[] {
  const values = raw.split(",").map((part) => (part.trim() ? Number(part) : NaN));
  if (values.some((value) => !Number.isFinite(value)) || (values.length !== 1 && values.length !== horizon)) {
    throw new Error(`${label} needs one number, or ${horizon} numbers separated by commas.`);
  }
  return values.length === 1 ? Array.from({ length: horizon }, () => values[0]) : values;
}

function growth(raw: string, label: string, horizon: number): number[] {
  const values = list(raw, label, horizon).map((value) => value / 100);
  if (values.some((value) => value < -0.99 || value > 5)) throw new Error(`${label} must be from -99% to 500%.`);
  return values;
}

function percent(raw: string, label: string, minimum = 0): number | null {
  if (!raw.trim()) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < minimum || value > 100) throw new Error(`${label} must be from ${minimum}% to 100%.`);
  return value / 100;
}

function extra(raw: string, label: string): Record<string, unknown> {
  let value: unknown;
  try { value = JSON.parse(raw || "{}"); } catch { throw new Error(`${label} must be valid JSON.`); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be a JSON object.`);
  return value as Record<string, unknown>;
}

export function forecastRequest(form: ForecastForm, company: Company) {
  const horizon = Number(form.horizon);
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 10) throw new Error("Choose 1 to 10 years.");
  if (!form.baseline) throw new Error("Choose a starting year.");
  const tax = percent(form.tax, "Tax rate");
  const assumptions: Record<string, unknown> = {
    revenue_growth: growth(form.growth, "Revenue growth", horizon),
    gross_margin: percent(form.grossMargin, "Gross margin", -100),
    ebitda_margin: percent(form.ebitdaMargin, "EBITDA margin", -500),
    opex_percent_revenue: percent(form.opex, "Operating costs"),
    da_percent_revenue: percent(form.da, "Depreciation"),
    tax_rate: tax,
    capex_percent_revenue: percent(form.capex, "Capital spending"),
    interest_expense: form.interest.trim() ? list(form.interest, "Interest", horizon) : null,
  };
  for (const [key, label, raw] of [["receivable_days", "Receivable days", form.receivableDays], ["inventory_days", "Inventory days", form.inventoryDays], ["payable_days", "Payable days", form.payableDays]]) {
    if (!raw.trim()) continue;
    const days = Number(raw);
    if (!Number.isFinite(days) || days < 0 || days > 1000) throw new Error(`${label} must be from 0 to 1000.`);
    assumptions[key] = days;
  }
  // The engine does not copy the tax rate into these two, and without one it cannot work out net profit
  const scenario = (name: "Bull" | "Bear", growthText: string, gross: string, ebitda: string, more: string) => ({
    revenue_growth: growth(growthText, `${name} revenue growth`, horizon),
    gross_margin: percent(gross, `${name} gross margin`, -100),
    ebitda_margin: percent(ebitda, `${name} EBITDA margin`, -500),
    tax_rate: tax,
    ...extra(more, `Extra ${name.toLowerCase()} assumptions`),
  });
  return {
    baseline_year: form.baseline, forecast_horizon: horizon, currency: form.currency || company.reporting_currency, unit: form.unit, assumptions,
    scenarios: {
      bull: scenario("Bull", form.bullGrowth, form.bullGross, form.bullEbitda, form.bullExtra),
      bear: scenario("Bear", form.bearGrowth, form.bearGross, form.bearEbitda, form.bearExtra),
    },
  };
}
