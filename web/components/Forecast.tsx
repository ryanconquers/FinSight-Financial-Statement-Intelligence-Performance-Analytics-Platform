"use client";

import { useEffect, useState } from "react";
import { formatAmount, formatPercent } from "../lib/format";
import { EMPTY_FORM, forecastRequest, type ForecastForm } from "../lib/forecast-form";
import type { Basis, Company, ForecastPeriod, ForecastRecord, ForecastRevision, ReportedObservation } from "../lib/types";
import { Chart } from "./Chart";
import { COLORS } from "./Overview";

type Load = <T>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;
type Props = { company: Company; basis: Basis; observations: ReportedObservation[]; load: Load; live: boolean; apiBase: string };
type SensitivityCell = { revenue_growth?: unknown; ebitda_margin?: unknown; base?: unknown };

const SCENARIOS = [["base", "Base"], ["bull", "Bull"], ["bear", "Bear"]] as const;
const MEASURES = [["revenue", "Revenue"], ["ebitda", "EBITDA"], ["net_income", "Net profit"], ["unlevered_free_cash_flow", "Free cash flow before debt"]];
const LINES: Array<[string, string, boolean?]> = [
  ["revenue", "Revenue"], ["revenue_growth", "Growth", true], ["cost_of_goods_sold", "Cost of goods sold"], ["gross_profit", "Gross profit"], ["gross_margin", "Gross margin", true],
  ["operating_expenses", "Operating expenses"], ["ebitda", "EBITDA"], ["ebitda_margin", "EBITDA margin", true], ["depreciation_amortization", "Depreciation"], ["ebit", "EBIT"],
  ["interest_expense", "Interest"], ["earnings_before_tax", "Profit before tax"], ["tax_expense", "Tax"], ["net_income", "Net profit"],
  ["accounts_receivable", "Receivables"], ["inventory", "Inventory"], ["accounts_payable", "Payables"], ["net_operating_working_capital", "Working capital"], ["change_in_working_capital", "Change in working capital"],
  ["operating_cash_flow", "Operating cash flow"], ["capital_expenditure", "Capital spending"], ["unlevered_free_cash_flow", "Free cash flow before debt"],
];
const ASSUMPTIONS: Array<[string, string, "percent" | "days" | "amount"]> = [
  ["revenue_growth", "Revenue growth", "percent"], ["gross_margin", "Gross margin", "percent"], ["ebitda_margin", "EBITDA margin", "percent"], ["da_percent_revenue", "Depreciation, share of revenue", "percent"],
  ["capex_percent_revenue", "Capital spending, share of revenue", "percent"], ["tax_rate", "Tax rate", "percent"], ["interest_expense", "Interest per year", "amount"],
  ["receivable_days", "Receivable days", "days"], ["inventory_days", "Inventory days", "days"], ["payable_days", "Payable days", "days"],
];
const FIELDS: Array<{ title: string; fields: Array<[keyof ForecastForm, string]> }> = [
  { title: "Base", fields: [["growth", "Revenue growth %"], ["grossMargin", "Gross margin %"], ["ebitdaMargin", "EBITDA margin %"], ["opex", "Operating costs, % of revenue"], ["da", "Depreciation, % of revenue"], ["tax", "Tax rate %"], ["capex", "Capital spending, % of revenue"], ["interest", "Interest per year"], ["receivableDays", "Receivable days (optional)"], ["inventoryDays", "Inventory days (optional)"], ["payableDays", "Payable days (optional)"]] },
  { title: "Bull", fields: [["bullGrowth", "Revenue growth %"], ["bullGross", "Gross margin %"], ["bullEbitda", "EBITDA margin %"], ["bullExtra", "Extra assumptions (JSON)"]] },
  { title: "Bear", fields: [["bearGrowth", "Revenue growth %"], ["bearGross", "Gross margin %"], ["bearEbitda", "EBITDA margin %"], ["bearExtra", "Extra assumptions (JSON)"]] },
];

// Reported years keep their numbers one level deeper than forecast years
const read = (period: ForecastPeriod, key: string) => {
  const value = (period.values ?? period)[key];
  return value === null || value === undefined || value === "" ? null : Number(value);
};
const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

export function Forecast({ company, basis, observations, load, live, apiBase }: Props) {
  const root = `/api/companies/${encodeURIComponent(company.company_id)}/forecasts`;
  const [records, setRecords] = useState<ForecastRecord[]>([]);
  const [revisions, setRevisions] = useState<ForecastRevision[]>([]);
  const [forecast, setForecast] = useState<ForecastRecord | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [measure, setMeasure] = useState("revenue");
  const [scenario, setScenario] = useState<"base" | "bull" | "bear">("base");
  const [sensitivity, setSensitivity] = useState<SensitivityCell[]>([]);
  const options = (key: "financial_year" | "currency" | "unit") => [...new Set(observations.map((item) => item[key]))];
  const years = options("financial_year").sort().reverse();
  const [form, setForm] = useState<ForecastForm>(() => ({ ...EMPTY_FORM, baseline: years[0] ?? "", currency: options("currency")[0] ?? "", unit: options("unit")[0] ?? "" }));

  useEffect(() => {
    let active = true;
    load<ForecastRecord[]>(root).then(async (items) => {
      const matching = items.filter((item) => item.statement_basis === basis);
      const first = matching[0] ? await load<ForecastRecord>(`${root}/${encodeURIComponent(matching[0].forecast_id)}`) : null;
      if (active) { setRecords(matching); setForecast(first); }
    }).catch((reason) => { if (active) setError(message(reason, "Saved forecasts could not be loaded.")); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [basis, load, root]);

  const forecastId = forecast?.forecast_id, revision = forecast?.revision;
  useEffect(() => {
    if (!live || !forecastId) return;
    let active = true;
    load<ForecastRevision[]>(`${root}/${encodeURIComponent(forecastId)}/revisions`).then((items) => { if (active) setRevisions(items); }).catch(() => { if (active) setRevisions([]); });
    return () => { active = false; };
  }, [forecastId, revision, live, load, root]);

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true); setError("");
    try { await action(); } catch (reason) { setError(message(reason, fallback)); }
    setBusy(false);
  };
  const open = (path: string) => run(async () => { setForecast(await load<ForecastRecord>(`${root}/${path}`)); setSensitivity([]); }, "That forecast could not be loaded.");
  const save = (update: boolean) => run(async () => {
    const path = update && forecast ? `${root}/${encodeURIComponent(forecast.forecast_id)}` : `${root}?statement_basis=${basis}`;
    setForecast(await load<ForecastRecord>(path, { method: update ? "PUT" : "POST", body: forecastRequest(form, company) }));
    setSensitivity([]);
    setRecords((await load<ForecastRecord[]>(root)).filter((item) => item.statement_basis === basis));
  }, "The forecast could not be made.");
  const testRange = () => run(async () => {
    const around = (raw: string) => { const center = Number(raw.split(",")[0]) / 100; return [center - 0.02, center, center + 0.02]; };
    const answer = await load<{ sensitivity: SensitivityCell[] }>(`${root}/${encodeURIComponent(forecast?.forecast_id ?? "")}/sensitivity`, { method: "POST", body: { revenue_growth_values: around(form.growth), ebitda_margin_values: around(form.ebitdaMargin) } });
    setSensitivity(answer.sensitivity);
  }, "The range test failed.");

  const result = forecast?.result;
  const periodsOf = (name: string) => { const item = result?.scenarios[name]; return item ? [...(item.actual_history ?? [item.actual_baseline]), ...item.periods] : []; };
  const base = periodsOf("base"), shown = periodsOf(scenario), future = base.filter((period) => period.period_type === "forecast").length;
  const unit = base[0]?.unit ?? "";
  const lastActual = base.length - future - 1;
  const line = (name: string) => periodsOf(name).map((period, index) => (name !== "base" && index < lastActual ? null : read(period, measure)));
  const used = (result as { assumptions?: Record<string, Record<string, unknown>> } | undefined)?.assumptions;
  const showAssumption = (raw: unknown, kind: string) => {
    const values = Array.isArray(raw) ? [...new Set(raw)] : [raw];
    return values.map((value) => (value === null || value === undefined ? "—" : kind === "percent" ? formatPercent(String(value)) : kind === "days" ? `${Number(value).toFixed(0)}` : formatAmount(String(value), unit))).join(", ");
  };
  const measureName = MEASURES.find(([id]) => id === measure)?.[1] ?? "";
  const exportLink = (format: string) => `${apiBase}${root}/${encodeURIComponent(forecast?.forecast_id ?? "")}/export?format=${format}`;

  return <>
    <section className="block">
      <h2>Forecast</h2>
      <p className="lead">What the accounts would look like if a set of assumptions came true. This is arithmetic, not a prediction or advice.</p>
      {busy && !forecast && <p className="empty">Loading the forecast…</p>}
      {!busy && !forecast && !error && <p className="empty">{live ? "No forecast is saved for these accounts. Fill in the form below to make one." : "No forecast is saved for these accounts."}</p>}
      {forecast && base.length > 0 && <>
        {forecast.input_data_stale && <p className="error" role="status">The company’s data has changed since this forecast was made. Make a new one to include it.</p>}
        <div className="switch" role="group" aria-label="What the chart shows">{MEASURES.map(([id, name]) => <button type="button" key={id} aria-pressed={measure === id} onClick={() => setMeasure(id)}>{name}</button>)}</div>
        <Chart title={measureName} note={`Reported to ${forecast.baseline_year}, then forecast in the shaded area`} kind="line" height={320} forecast={future} labels={base.map((period) => period.financial_year)} format={(value) => formatAmount(value, unit)} series={[
          { name: "Bull", color: COLORS.blue, values: line("bull") },
          { name: "Bear", color: COLORS.orange, values: line("bear") },
          { name: "Base", color: COLORS.green, values: line("base") },
        ]} />
      </>}
    </section>
    {used && <section className="block">
      <h2>Assumptions</h2>
      <p className="lead">Anything not chosen by hand stays at its {forecast?.baseline_year} level.</p>
      <div className="table-wrap"><table><thead><tr><th scope="col">Assumption</th>{SCENARIOS.map(([id, name]) => <th scope="col" key={id}>{name}</th>)}</tr></thead>
        <tbody>{ASSUMPTIONS.map(([id, name, kind]) => <tr key={id}><th scope="row">{name}</th>{SCENARIOS.map(([key]) => <td key={key}>{showAssumption(used[key]?.[id], kind)}</td>)}</tr>)}</tbody></table></div>
    </section>}
    {shown.length > 0 && <section className="block">
      <div className="heading"><h2>Year by year</h2><div className="switch" role="group" aria-label="Scenario">{SCENARIOS.map(([id, name]) => <button type="button" key={id} aria-pressed={scenario === id} onClick={() => setScenario(id)}>{name}</button>)}</div></div>
      <div className="table-wrap"><table><thead><tr><th scope="col">Line</th>{shown.map((period) => <th scope="col" key={period.financial_year} className={period.period_type === "forecast" ? "future" : ""}>{period.financial_year}<small>{period.period_type === "forecast" ? "Forecast" : "Reported"}</small></th>)}</tr></thead>
        <tbody>{LINES.map(([id, name, ratio]) => <tr key={id}><th scope="row">{name}</th>{shown.map((period) => {
          const value = read(period, id), reason = period.unavailable?.find((item) => item.metric === id)?.reason;
          // Filings show capital spending as money out, the engine shows it as a cost
          const number = id === "capital_expenditure" && value !== null ? Math.abs(value) : value;
          return <td key={period.financial_year} className={period.period_type === "forecast" ? "future" : ""} title={reason}>{number === null ? "—" : ratio ? formatPercent(number) : formatAmount(number, period.unit)}</td>;
        })}</tr>)}</tbody></table></div>
    </section>}
    {error && <p className="error" role="alert">{error}</p>}
    {live ? <section className="block">
      <h2>Make a forecast</h2>
      <form className="form" onSubmit={(event) => { event.preventDefault(); void save(false); }}>
        <fieldset><legend>Setup</legend>
          <label>Starting year<select value={form.baseline} onChange={(event) => setForm({ ...form, baseline: event.target.value })}>{years.map((year) => <option key={year}>{year}</option>)}</select></label>
          <label>Years ahead<input type="number" min="1" max="10" value={form.horizon} onChange={(event) => setForm({ ...form, horizon: event.target.value })} /></label>
          <label>Currency<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>{options("currency").map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Unit<select value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })}>{options("unit").map((item) => <option key={item}>{item}</option>)}</select></label>
        </fieldset>
        {FIELDS.map((group) => <fieldset key={group.title}><legend>{group.title}</legend>{group.fields.map(([key, name]) => <label key={key}>{name}<input type="text" value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}</fieldset>)}
        <p className="lead">Growth and interest take one number, or one for each year separated by commas.</p>
        <div className="actions">
          <button type="submit" className="button" disabled={busy}>{busy ? "Working…" : "Make forecast"}</button>
          {forecast && <><button type="button" className="button plain" disabled={busy} onClick={() => void save(true)}>Save as a new version</button>
            <button type="button" className="button plain" disabled={busy} onClick={() => void testRange()}>Test a range</button>
            <a className="button plain" href={exportLink("json")}>Download JSON</a><a className="button plain" href={exportLink("csv")}>Download CSV</a></>}
        </div>
      </form>
      {records.length > 0 && <div className="form"><fieldset><legend>Saved forecasts</legend>
        <label>Forecast<select value={forecast?.forecast_id ?? ""} onChange={(event) => void open(encodeURIComponent(event.target.value))}>{records.map((item) => <option key={item.forecast_id} value={item.forecast_id}>{item.baseline_year}, version {item.revision}, {item.forecast_id.slice(0, 8)}</option>)}</select></label>
        {revisions.length > 0 && forecast && <label>Version<select value={forecast.revision} onChange={(event) => void open(`${encodeURIComponent(forecast.forecast_id)}/revisions/${event.target.value}`)}>{revisions.map((item) => <option key={item.revision} value={item.revision}>{item.revision}, {item.saved_at.slice(0, 16).replace("T", " ")}</option>)}</select></label>}
      </fieldset></div>}
      {sensitivity.length > 0 && <div className="table-wrap"><table><thead><tr><th scope="col">Growth, EBITDA margin</th><th scope="col">Last year’s revenue</th><th scope="col">Last year’s EBITDA</th><th scope="col">Last year’s net profit</th></tr></thead>
        <tbody>{sensitivity.map((cell, index) => {
          const periods = (Array.isArray(cell.base) ? cell.base : (cell.base as { periods?: unknown[] } | undefined)?.periods ?? []) as ForecastPeriod[], last = periods[periods.length - 1];
          const name = `${showAssumption(cell.revenue_growth, "percent")}, ${showAssumption(cell.ebitda_margin, "percent")}`;
          return <tr key={index}><th scope="row">{name}</th>{["revenue", "ebitda", "net_income"].map((id) => <td key={id}>{last ? formatAmount(read(last, id), unit) : "—"}</td>)}</tr>;
        })}</tbody></table></div>}
    </section> : <p className="lead">This page shows a saved example. To enter your own assumptions, run the FinSight API with a company loaded.</p>}
  </>;
}
