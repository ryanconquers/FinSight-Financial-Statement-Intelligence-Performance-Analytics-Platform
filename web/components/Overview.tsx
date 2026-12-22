import { formatAmount, formatChange, formatMetric, formatPercent } from "../lib/format";
import type { Metric, ReportedObservation, RiskAssessment } from "../lib/types";
import { Chart, Spark } from "./Chart";

export const COLORS = { green: "#00845f", orange: "#c9761d", blue: "#4c63d9" };

type Props = { metrics: Metric[]; observations: ReportedObservation[]; assessments: RiskAssessment[]; years: string[]; onOpen: (tab: string) => void };

export function Overview({ metrics, observations, assessments, years, onOpen }: Props) {
  const find = (id: string, year: string) => metrics.find((item) => item.metric_id === id && item.financial_year === year);
  const reported = (id: string) => years.map((year) => {
    const row = observations.find((item) => item.line_item_id === id && item.financial_year === year);
    return row?.value ? Number(row.value) : null;
  });
  const history = (id: string) => years.map((year) => { const value = find(id, year)?.value; return value ? Number(value) : null; });
  const latest = years[years.length - 1], previous = years[years.length - 2];
  const unit = observations[0]?.unit ?? "";
  const amount = (value: number) => formatAmount(value, unit);
  const percent = (value: number) => formatPercent(value, 0);

  // Reported lines are shown next to metrics, so give them the same shape
  const line = (id: string, year: string) => {
    const row = observations.find((item) => item.line_item_id === id && item.financial_year === year);
    return row && { metric_id: id, value: row.value, unit: row.unit } as Metric;
  };
  const tiles = [
    { name: "Revenue", now: line("revenue", latest), before: line("revenue", previous), values: reported("revenue") },
    { name: "Net profit", now: line("net_income", latest), before: line("net_income", previous), values: reported("net_income") },
    { name: "EBITDA margin", now: find("ebitda_margin", latest), before: find("ebitda_margin", previous), values: history("ebitda_margin") },
    { name: "Free cash flow", now: find("free_cash_flow", latest), before: find("free_cash_flow", previous), values: history("free_cash_flow") },
    { name: "Return on capital", now: find("roce", latest), before: find("roce", previous), values: history("roce") },
  ];
  const flagged = assessments.filter((item) => item.status === "flagged");
  const passed = assessments.filter((item) => item.status === "not_flagged").length;

  return <>
    <section className="tiles" aria-label={`Key figures for ${latest}`}>
      {tiles.map((tile) => {
        const change = formatChange(tile.now, tile.before);
        return <div className="tile" key={tile.name}>
          <h3>{tile.name}</h3>
          <p className="figure">{formatMetric(tile.now)}</p>
          <div><p className={change ? (change.up ? "up" : "down") : ""}>{change ? <>{change.text} <span>vs {previous}</span></> : "No earlier year"}</p><Spark values={tile.values.filter((value): value is number => value !== null)} /></div>
        </div>;
      })}
    </section>
    <section className="chart-grid">
      <Chart title="Revenue" kind="bar" labels={years} format={amount} series={[{ name: "Revenue", color: COLORS.green, values: reported("revenue") }]} />
      <Chart title="Margins" note="Share of revenue" kind="line" labels={years} format={percent} series={[
        { name: "Gross", color: COLORS.green, values: history("gross_margin") },
        { name: "EBITDA", color: COLORS.orange, values: history("ebitda_margin") },
        { name: "Net profit", color: COLORS.blue, values: history("net_profit_margin") },
      ]} />
      <Chart title="Profit and cash" kind="bar" labels={years} format={amount} series={[
        { name: "Net profit", color: COLORS.green, values: reported("net_income") },
        { name: "Operating cash flow", color: COLORS.orange, values: history("operating_cash_flow") },
        { name: "Free cash flow", color: COLORS.blue, values: history("free_cash_flow") },
      ]} />
      <Chart title="Debt" kind="bar" labels={years} format={amount} series={[
        { name: "Total debt", color: COLORS.green, values: history("total_debt") },
        { name: "Net debt", color: COLORS.orange, values: history("net_debt") },
      ]} />
    </section>
    <section className="strip">
      <div><h3>{flagged.length ? `${flagged.length} of ${assessments.length} checks need a look` : `${passed} of ${assessments.length} checks passed`}</h3>
        <p>{flagged.length ? flagged.map((item) => item.title).join(", ") : "The checks look at falling margins, weak cash flow, rising debt and slower collections. Passing them does not rule out risk."}</p></div>
      <button type="button" className="button" onClick={() => onOpen("checks")}>See the checks</button>
    </section>
  </>;
}
