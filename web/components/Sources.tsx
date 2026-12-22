import { words } from "../lib/format";
import type { Provenance } from "../lib/types";

export function Sources({ provenance }: { provenance: Provenance[] }) {
  const documents = [...new Set(provenance.map((item) => item.source_id))].map((id) => {
    const rows = provenance.filter((item) => item.source_id === id);
    const list = (key: "financial_year" | "statement_type") => [...new Set(rows.map((item) => item[key]))].map((text) => (key === "financial_year" ? text : words(text))).join(", ");
    return { ...rows[0], years: list("financial_year"), statements: list("statement_type") };
  });
  return <section className="block">
    <h2>Sources</h2>
    <p className="lead">Every number in FinSight comes from one of these documents. Nothing is estimated to fill a gap.</p>
    {documents.length === 0 ? <p className="empty">No source documents are recorded for this company.</p> : <div className="table-wrap"><table className="sources">
      <thead><tr><th scope="col">Document</th><th scope="col">Years used</th><th scope="col">Statements</th><th scope="col">Published</th><th scope="col">Collected</th></tr></thead>
      <tbody>{documents.map((item) => <tr key={item.source_id}>
        <th scope="row">{item.source_url ? <a href={item.source_url} target="_blank" rel="noreferrer">{item.publisher}</a> : item.publisher}<small>{item.source_id}</small></th>
        <td>{item.years}</td><td>{item.statements}</td><td>{item.publication_date ?? "—"}</td><td>{item.retrieved_at.slice(0, 10)}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
