import { formatChange, formatMetric, shorten } from "../lib/format";
import type { FinancialInsight, RiskAssessment } from "../lib/types";

const STATUS: Record<RiskAssessment["status"], string> = { flagged: "Needs a look", not_flagged: "Passed", insufficient_data: "Not enough data", invalid_input: "Check the input" };
const ORDER = ["flagged", "invalid_input", "insufficient_data", "not_flagged"];

export function Checks({ assessments, insights, latest }: { assessments: RiskAssessment[]; insights: FinancialInsight[]; latest: string }) {
  const sorted = [...assessments].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const recent = insights.filter((item) => item.category === "observed_trend" && item.periods.includes(latest) && item.evidence.length >= 2);
  const other = insights.filter((item) => item.category !== "observed_trend");
  return <>
    <section className="block">
      <h2>Checks</h2>
      <p className="lead">Fixed rules that look for warning signs. A flag is a reason to read further, not proof of a problem or investment advice.</p>
      {sorted.length === 0 && <p className="empty">No check could run on this data.</p>}
      <ul className="checks">{sorted.map((item) => <li key={item.rule_id} className={item.status}>
        <details><summary><span className="status">{STATUS[item.status]}</span><strong>{item.title}</strong><span>{shorten(item.fact)}</span></summary>
          <p>{item.interpretation}</p>
          {item.reason && item.status !== "not_flagged" && <p>{item.reason}</p>}
          <p><b>Rule</b> {item.comparison}. Years used: {item.periods.join(", ") || "none"}.</p>
        </details>
      </li>)}</ul>
    </section>
    <section className="block">
      <h2>What changed in {latest}</h2>
      {recent.length === 0 ? <p className="empty">There is no earlier year to compare with.</p> : <div className="table-wrap"><table className="changes">
        <thead><tr><th scope="col">Measure</th><th scope="col">{recent[0].periods[0]}</th><th scope="col">{latest}</th><th scope="col">Change</th></tr></thead>
        <tbody>{recent.map((item) => {
          const [before, now] = [item.evidence[0], item.evidence[item.evidence.length - 1]].sort((a, b) => a.financial_year.localeCompare(b.financial_year));
          return <tr key={item.insight_id}><th scope="row">{now.metric_name}</th><td>{formatMetric(before)}</td><td>{formatMetric(now)}</td><td>{formatChange(now, before)?.text ?? "—"}</td></tr>;
        })}</tbody>
      </table></div>}
      {other.map((item) => <p className="lead" key={item.insight_id}>{shorten(item.finding)} {item.limitations}</p>)}
    </section>
  </>;
}
