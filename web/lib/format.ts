import type { Metric } from "./types";

// Turns raw numbers from the API into text that people can read.

const PERCENT = new Set([
  "revenue_growth", "revenue_cagr", "gross_margin", "ebitda_margin", "ebit_margin",
  "net_profit_margin", "roa", "roe", "roce",
]);
export const isPercent = (metricId: string) => PERCENT.has(metricId);

const MINUS = "−";
const signed = (text: string, value: number) => (value < 0 ? MINUS + text : text);

/** 35583.54, "INR_crore" becomes "₹35,584 cr" */
export function formatAmount(raw: string | number | null | undefined, unit: string, digits = 0): string {
  if (raw === null || raw === undefined || raw === "" || !Number.isFinite(Number(raw))) return "—";
  const value = Number(raw);
  const [currency, scale] = unit.split("_");
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const number = Math.abs(value).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const symbol = { INR: "₹", USD: "$", EUR: "€", GBP: "£" }[currency] ?? "";
  const suffix = { crore: " cr", lakh: " lakh", million: " m", billion: " bn", thousand: "k" }[scale] ?? (symbol ? "" : ` ${unit}`);
  return signed(`${symbol}${number}${suffix}`, value);
}

export function formatPercent(raw: string | number, digits = 1): string {
  const value = Number(raw) * 100;
  return signed(`${Math.abs(value).toFixed(digits)}%`, Number(value.toFixed(digits)));
}

export function formatMetric(metric: Metric | undefined): string {
  if (!metric || metric.value === null || !Number.isFinite(Number(metric.value))) return "—";
  const value = Number(metric.value);
  if (isPercent(metric.metric_id)) return formatPercent(value);
  if (metric.unit === "days") return `${value.toFixed(0)} days`;
  if (metric.unit === "ratio") return signed(`${Math.abs(value).toFixed(2)}×`, value);
  return formatAmount(value, metric.unit);
}

/** Describes the change between two years: points for percentages, percent for amounts. */
export function formatChange(now: Metric | undefined, before: Metric | undefined): { text: string; up: boolean } | null {
  if (!now?.value || !before?.value) return null;
  const a = Number(before.value), b = Number(now.value), up = b >= a, sign = up ? "+" : MINUS;
  if (isPercent(now.metric_id)) return { text: `${sign}${Math.abs((b - a) * 100).toFixed(1)} pts`, up };
  if (now.unit === "days") return { text: `${sign}${Math.abs(b - a).toFixed(0)} days`, up };
  if (now.unit === "ratio") return { text: `${sign}${Math.abs(b - a).toFixed(2)}×`, up };
  return a > 0 ? { text: `${sign}${Math.abs((b / a - 1) * 100).toFixed(1)}%`, up } : null;
}

export const words = (id: string) => { const text = id.replaceAll("_", " "); return text[0].toUpperCase() + text.slice(1); };

/** The API writes long decimals inside sentences. This shortens them. */
export const shorten = (sentence: string) => sentence
  .replace(/(-?\d+(?:\.\d+)?) INR_crore INR/g, (_, number) => formatAmount(number, "INR_crore"))
  .replace(/-?\d+\.\d{3,}/g, (number) => String(Number(Number(number).toFixed(2))))
  .replace(/^[a-z_]+_[a-z_]+/, words)
  .replace(/\bebit(da)?\b/gi, (name) => name.toUpperCase());
