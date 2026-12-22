import { formatMetric, words } from "../lib/format";
import type { Company, Metric, PeerBenchmark } from "../lib/types";

type Props = { companies: Company[]; companyId: string; peerIds: string[]; benchmark: PeerBenchmark | null; onChange: (ids: string[]) => void };

export function Peers({ companies, companyId, peerIds, benchmark, onChange }: Props) {
  const others = companies.filter((item) => item.company_id !== companyId);
  const chosen = companies.filter((item) => item.company_id === companyId || peerIds.includes(item.company_id));
  const rows = benchmark?.metrics.filter((item) => item.values.length > 1) ?? [];
  const show = (id: string, value: string | null | undefined, unit: string | undefined) => formatMetric({ metric_id: id, value: value ?? null, unit: unit ?? "ratio" } as Metric);
  return <section className="block">
    <h2>Compare companies</h2>
    <p className="lead">Only numbers with the same year, currency and unit are compared. A middle value needs at least two other companies.</p>
    {others.length === 0 && <p className="empty">Only one company is loaded. Import another company’s filing to compare them here.</p>}
    {others.length > 0 && <fieldset className="choices"><legend>Compare with</legend>{others.map((item) => <label key={item.company_id}>
      <input type="checkbox" checked={peerIds.includes(item.company_id)} disabled={!peerIds.includes(item.company_id) && peerIds.length >= 20} onChange={(event) => onChange(event.target.checked ? [...peerIds, item.company_id] : peerIds.filter((id) => id !== item.company_id))} />{item.company_name}
    </label>)}</fieldset>}
    {others.length > 0 && rows.length === 0 && <p className="empty">The chosen companies have no matching numbers to compare.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <thead><tr><th scope="col">{benchmark?.financial_year}</th>{chosen.map((item) => <th scope="col" key={item.company_id}>{item.company_name}</th>)}<th scope="col">Middle of the others</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.metric_id}><th scope="row">{row.values[0].evidence?.metric_name ?? words(row.metric_id)}</th>
        {chosen.map((item) => { const value = row.values.find((entry) => entry.company_id === item.company_id); return <td key={item.company_id} title={row.exclusions?.[item.company_id]}>{show(row.metric_id, value?.value, value?.unit)}</td>; })}
        <td>{show(row.metric_id, row.peer_median, row.unit ?? row.values[0].unit)}</td></tr>)}</tbody>
    </table></div>}
  </section>;
}
