"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { formatAmount, formatMetric } from "../lib/format";
import type { Metric, ReportedObservation } from "../lib/types";

const GROUPS = [
  { title: "Growth and profitability", ids: ["revenue_growth", "revenue_cagr", "gross_profit", "gross_margin", "ebitda_margin", "ebit_margin", "net_profit_margin", "roa", "roe", "roce"] },
  { title: "Cash flow", ids: ["operating_cash_flow", "free_cash_flow", "ocf_net_income", "ocf_net_income_divergence", "ocf_yoy_change"] },
  { title: "Working capital", ids: ["receivable_days", "inventory_days", "payable_days", "cash_conversion_cycle"] },
  { title: "Debt", ids: ["total_debt", "net_debt", "debt_to_equity", "interest_coverage", "net_debt_to_ebitda"] },
];

/** A table with one column per year. On a narrow screen it starts at the newest year. */
function YearTable({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ left: box.current.scrollWidth }); }, []);
  return <div className="table-wrap" ref={box}><table>{children}</table></div>;
}

/** All ratios, one row each. Opening a row shows how the number was worked out. */
export function Ratios({ metrics, years }: { metrics: Metric[]; years: string[] }) {
  const [open, setOpen] = useState("");
  return <YearTable>
    <thead><tr><th scope="col">Ratio</th>{years.map((year) => <th scope="col" key={year}>{year}</th>)}</tr></thead>
    {GROUPS.map((group) => {
      const rows = group.ids.map((id) => metrics.filter((item) => item.metric_id === id)).filter((row) => row.length);
      return <tbody key={group.title}>
        <tr className="group"><th scope="rowgroup" colSpan={years.length + 1}><span>{group.title}</span></th></tr>
        {rows.map((row) => {
          const { metric_id: id, metric_name: name, formula } = row[0], isOpen = open === id;
          const latest = row[row.length - 1], missing = row.filter((item) => item.status !== "calculated");
          const sources = [...new Set(row.flatMap((item) => item.inputs.map((input) => input.source_id)))];
          return <Fragment key={id}>
            <tr className={isOpen ? "open" : ""}>
              <th scope="row"><button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : id)}>{name}</button></th>
              {years.map((year) => { const item = row.find((entry) => entry.financial_year === year); return <td key={year} className={item?.value ? "" : "blank"} title={item && item.status !== "calculated" ? item.explanation : undefined}>{formatMetric(item)}</td>; })}
            </tr>
            {isOpen && <tr className="detail"><td colSpan={years.length + 1}>
              <p><b>Formula</b> {formula}</p>
              {missing.map((item) => <p key={item.financial_year}><b>{item.financial_year}</b> {item.explanation.replace(/\.+$/, ".")}</p>)}
              {[...new Set(row.flatMap((item) => item.warnings))].map((warning) => <p key={warning}><b>Note</b> {warning}</p>)}
              <p><b>Built from</b> {latest.inputs.length} reported {latest.inputs.length === 1 ? "number" : "numbers"} in {latest.financial_year}. Source {sources.join(", ") || "not available"}.</p>
            </td></tr>}
          </Fragment>;
        })}
      </tbody>;
    })}
  </YearTable>;
}

const STATEMENTS = [["income_statement", "Income statement"], ["balance_sheet", "Balance sheet"], ["cash_flow_statement", "Cash flow"]];
const SHORT: Record<string, string> = {
  revenue: "Revenue", cost_of_goods_sold: "Cost of goods sold", ebitda: "EBITDA", ebit: "EBIT", finance_costs: "Finance costs", net_income: "Net profit",
  total_assets: "Total assets", current_liabilities: "Current liabilities", total_equity: "Total equity", long_term_borrowings: "Long-term borrowings",
  short_term_borrowings: "Short-term borrowings", cash_and_cash_equivalents: "Cash and equivalents", trade_receivables: "Trade receivables", inventory: "Inventory",
  trade_payables: "Trade payables", operating_cash_flow: "Operating cash flow", capital_expenditure: "Capital expenditure", purchases: "Purchases",
};

/** The numbers as the company reported them, before FinSight calculates anything. */
export function Statements({ observations, years }: { observations: ReportedObservation[]; years: string[] }) {
  return <YearTable>
    <thead><tr><th scope="col">Reported line</th>{years.map((year) => <th scope="col" key={year}>{year}</th>)}</tr></thead>
    {STATEMENTS.map(([type, title]) => {
      const rows = observations.filter((item) => item.statement_type === type), order = Object.keys(SHORT);
      const ids = [...new Set(rows.map((item) => item.line_item_id))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
      return ids.length > 0 && <tbody key={type}>
        <tr className="group"><th scope="rowgroup" colSpan={years.length + 1}><span>{title}</span></th></tr>
        {ids.map((id) => {
          const row = rows.filter((item) => item.line_item_id === id), label = row[row.length - 1].reported_label, name = SHORT[id] ?? label;
          return <tr key={id}><th scope="row">{name}{label !== name && <small>{label}</small>}</th>
            {years.map((year) => { const item = row.find((entry) => entry.financial_year === year); return <td key={year}>{item?.source_url ? <a href={item.source_url} target="_blank" rel="noreferrer" title={`Open the ${year} source filing`}>{formatAmount(item.value, item.unit)}</a> : formatAmount(item?.value, item?.unit ?? "")}</td>; })}
          </tr>;
        })}
      </tbody>;
    })}
  </YearTable>;
}
