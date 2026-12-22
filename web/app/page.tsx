"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Checks } from "../components/Checks";
import { Forecast } from "../components/Forecast";
import { Overview } from "../components/Overview";
import { Peers } from "../components/Peers";
import { Sources } from "../components/Sources";
import { Ratios, Statements } from "../components/Tables";
import { requestData } from "../lib/api-client.mjs";
import { snapshotFetch } from "../lib/snapshot.mjs";
import type { Basis, Company, CompanyAnalysis, FinancialInsight, Metric, PeerBenchmark, Provenance, ReportedObservation } from "../lib/types";

const API_BASE = (process.env.NEXT_PUBLIC_FINSIGHT_API_URL || "http://localhost:8000").replace(/\/$/, "");
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const STATIC_ONLY = process.env.NEXT_PUBLIC_FINSIGHT_STATIC_PAGES === "true";
const TABS = [["overview", "Overview"], ["ratios", "Ratios"], ["statements", "Statements"], ["checks", "Checks"], ["peers", "Peers"], ["forecast", "Forecast"], ["sources", "Sources"]];

// "saved" is the copy of the filing data that ships with the website. "live" is the API.
type Source = { kind: "saved" | "live"; companies: Company[] };
type Detail = {
  key: string; error?: string; metrics: Metric[]; provenance: Provenance[]; observations: ReportedObservation[];
  analysis: CompanyAnalysis | null; insights: FinancialInsight[]; benchmark: PeerBenchmark | null;
};
const NOTHING = { metrics: [], provenance: [], observations: [], analysis: null, insights: [], benchmark: null };

const watchHash = (update: () => void) => { window.addEventListener("hashchange", update); return () => window.removeEventListener("hashchange", update); };
const message = (error: unknown) => (error instanceof Error ? error.message : "The data could not be loaded.");

export default function Home() {
  const [source, setSource] = useState<Source | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState("");
  const [basis, setBasis] = useState<Basis>("consolidated");
  const [peers, setPeers] = useState<{ company: string; ids: string[] }>({ company: "", ids: [] });
  const [detail, setDetail] = useState<Detail | null>(null);
  const hash = useSyncExternalStore(watchHash, () => window.location.hash.slice(1), () => "");
  const tab = TABS.some(([id]) => id === hash) ? hash : "overview";
  const kind = source?.kind;

  const load = useCallback(<T,>(path: string, options: { method?: string; body?: unknown } = {}) => (
    kind === "saved" ? requestData<T>("https://saved.invalid", path, { fetchImpl: snapshotFetch(BASE_PATH), retries: 0 }) : requestData<T>(API_BASE, path, options)
  ), [kind]);

  // Show the saved data at once. Switch to the live API if it answers and has companies.
  useEffect(() => {
    let active = true;
    const saved = requestData<Company[]>("https://saved.invalid", "/api/companies", { fetchImpl: snapshotFetch(BASE_PATH), retries: 0 })
      .then((companies) => { if (active) setSource((now) => now ?? { kind: "saved", companies }); });
    const live = STATIC_ONLY ? Promise.reject(new Error("The live API is turned off.")) : requestData<Company[]>(API_BASE, "/api/companies")
      .then((companies) => { if (active && companies.length) setSource({ kind: "live", companies }); });
    Promise.allSettled([saved, live]).then(([first]) => { if (active && first.status === "rejected") setFailed(message(first.reason)); });
    return () => { active = false; };
  }, [attempt]);

  // On a phone the section names scroll sideways, so bring the open one into view
  useEffect(() => { document.querySelector("nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [tab]);

  const companies = useMemo(() => source?.companies ?? [], [source]);
  const company = companies.find((item) => item.company_id === chosen) ?? companies[0];
  const companyId = company?.company_id ?? "";
  const peerIds = useMemo(() => (peers.company === companyId ? peers.ids : companies.filter((item) => item.company_id !== companyId).slice(0, 5).map((item) => item.company_id)), [peers, companies, companyId]);
  const key = [kind, companyId, basis, peerIds.join(), attempt].join("|");

  useEffect(() => {
    if (!companyId) return;
    let active = true;
    const root = `/api/companies/${encodeURIComponent(companyId)}`, query = new URLSearchParams({ statement_basis: basis }), own = query.toString();
    peerIds.forEach((id) => query.append("peer_ids", id));
    Promise.all([
      load<Metric[]>(`${root}/metrics?${own}`),
      load<Provenance[]>(`${root}/provenance?${own}`),
      load<ReportedObservation[]>(`${root}/observations?${own}`),
      load<CompanyAnalysis>(`${root}/analysis?${own}`),
      load<{ insights: FinancialInsight[] }>(`${root}/insights?${query}`),
      peerIds.length ? load<PeerBenchmark>(`${root}/benchmark?${query}`) : null,
    ]).then(([metrics, provenance, observations, analysis, { insights }, benchmark]) => {
      const byYear = (a: { financial_year: string }, b: { financial_year: string }) => a.financial_year.localeCompare(b.financial_year);
      if (active) setDetail({ key, metrics: metrics.toSorted(byYear), provenance, observations: observations.toSorted(byYear), analysis, insights, benchmark });
    }).catch((error) => { if (active) setDetail({ ...NOTHING, key, error: message(error) }); });
    return () => { active = false; };
  }, [basis, companyId, key, load, peerIds]);

  const ready = detail?.key === key ? detail : null;
  const years = useMemo(() => [...new Set(ready?.observations.map((item) => item.financial_year))].sort(), [ready]);
  const latest = years[years.length - 1];
  const unit = ready?.observations[0]?.unit.replace("INR_", "₹ ").replace("_", " ");
  const reports = kind === "saved"
    ? (format: string) => `${BASE_PATH}/asian-paints-report.${format}`
    : (format: string) => `${API_BASE}/api/companies/${encodeURIComponent(companyId)}/report?statement_basis=${basis}&format=${format}`;
  const retry = () => { setFailed(""); setAttempt((count) => count + 1); };

  return <>
    <header className="top">
      <a className="logo" href="#overview"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21V11h4v10zM10 21V3h4v18zM17 21v-7h4v7z" /></svg>FinSight</a>
      <nav aria-label="Sections">{TABS.map(([id, name]) => <a key={id} href={`#${id}`} aria-current={tab === id ? "page" : undefined}>{name}</a>)}</nav>
    </header>
    <main>
      {!source && <section className="block"><h1>FinSight</h1>
        {failed ? <><p className="error" role="alert">{failed}</p><button type="button" className="button" onClick={retry}>Try again</button></> : <p className="empty" role="status">Loading company data…</p>}
      </section>}
      {company && <section className="company">
        <div><h1>{company.company_name}</h1>
          <p>{[company.ticker && company.ticker, `${basis === "consolidated" ? "Consolidated" : "Standalone"} accounts`, unit, years.length > 0 && `${years[0]} to ${latest}`].filter(Boolean).join(", ")}</p></div>
        <div className="controls">
          {companies.length > 1 && <label>Company<select value={companyId} onChange={(event) => setChosen(event.target.value)}>{companies.map((item) => <option key={item.company_id} value={item.company_id}>{item.company_name}</option>)}</select></label>}
          {kind === "live" && <label>Accounts<select value={basis} onChange={(event) => setBasis(event.target.value as Basis)}><option value="consolidated">Consolidated</option><option value="standalone">Standalone</option></select></label>}
          <a className="button plain" href={reports("csv")} download>Report CSV</a>
          <a className="button plain" href={reports("json")} download>Report JSON</a>
        </div>
      </section>}
      {company && !ready && <p className="empty" role="status">Loading {company.company_name}…</p>}
      {ready?.error && <section className="block"><p className="error" role="alert">{ready.error}</p><button type="button" className="button" onClick={retry}>Try again</button></section>}
      {ready && !ready.error && years.length === 0 && <p className="empty">There are no {basis} accounts for this company.</p>}
      {company && ready && !ready.error && latest && <div key={tab} className="tab">
        {tab === "overview" && <Overview metrics={ready.metrics} observations={ready.observations} assessments={ready.analysis?.assessments ?? []} years={years} onOpen={(id) => { window.location.hash = id; }} />}
        {tab === "ratios" && <section className="block"><h2>Ratios</h2><p className="lead">Choose a ratio to see its formula and where its numbers came from. A dash means the filing did not give enough to work it out.</p><Ratios metrics={ready.metrics} years={years} /></section>}
        {tab === "statements" && <section className="block"><h2>Reported numbers</h2><p className="lead">The lines FinSight reads from the filings. Each number links to its source document.</p><Statements observations={ready.observations} years={years} /></section>}
        {tab === "checks" && <Checks assessments={ready.analysis?.assessments ?? []} insights={ready.insights} latest={latest} />}
        {tab === "peers" && <Peers companies={companies} companyId={companyId} peerIds={peerIds} benchmark={ready.benchmark} onChange={(ids) => setPeers({ company: companyId, ids })} />}
        {tab === "forecast" && <Forecast key={key} company={company} basis={basis} observations={ready.observations} load={load} live={kind === "live"} apiBase={API_BASE} />}
        {tab === "sources" && <Sources provenance={ready.provenance} />}
      </div>}
    </main>
    <footer><p>{kind === "saved" ? "Showing saved data from the company’s filings." : kind === "live" ? "Connected to the live API." : ""} FinSight is a student project in development. It is not investment advice.</p></footer>
  </>;
}
