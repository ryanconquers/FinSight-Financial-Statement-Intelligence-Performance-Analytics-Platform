// The shapes of the data that the FinSight API returns.

export type ProjectStatus = {
  project_status: string;
  data_availability: "empty" | "available";
  source_backed_observation_count: number;
  real_financial_data_onboarded: boolean;
};
export type Company = {
  company_id: string;
  company_name: string;
  ticker: string | null;
  reporting_currency: string;
  financial_year_count: number;
  first_financial_year: string;
  last_financial_year: string;
};
export type Metric = {
  metric_id: string;
  metric_name: string;
  company_id: string;
  financial_year: string;
  period_start: string;
  period_end: string;
  statement_basis: string;
  value: string | null;
  unit: string;
  currency: string | null;
  status: "calculated" | "unavailable" | "invalid_input";
  explanation: string;
  formula: string;
  inputs: Array<{ source_id: string; observation_id: number }>;
  warnings: string[];
};
export type Provenance = {
  source_id: string;
  publisher: string;
  source_url: string | null;
  publication_date: string | null;
  retrieved_at: string;
  financial_year: string;
  statement_basis: string;
  statement_type: string;
};
export type ReportedObservation = {
  observation_id: number;
  company_id: string;
  financial_year: string;
  period_start: string;
  period_end: string;
  statement_basis: "standalone" | "consolidated";
  statement_type: string;
  line_item_id: string;
  reported_label: string;
  value: string | null;
  unit: string;
  currency: string;
  source_id: string;
  publisher: string;
  source_url: string | null;
  publication_date: string | null;
  retrieved_at: string;
};
export type RiskAssessment = {
  rule_id: string;
  title: string;
  status: "flagged" | "not_flagged" | "insufficient_data" | "invalid_input";
  financial_year: string;
  configuration_version: string;
  thresholds: Record<string, string | number>;
  periods: string[];
  comparison: string;
  fact: string;
  interpretation: string;
  reason: string | null;
  observed: Array<{ metric_id: string; financial_year: string; value: string | null; unit: string; currency: string | null; status: string }>;
  evidence: Metric[];
};
export type CompanyAnalysis = {
  company_id: string;
  statement_basis: "standalone" | "consolidated";
  configuration_version: string;
  assessments: RiskAssessment[];
};
export type FinancialInsight = {
  insight_id: string;
  category: "observed_trend" | "screening_indicator" | "coincident_indicators" | "contrasting_indicators" | "peer_comparison";
  finding: string;
  periods: string[];
  rule: string;
  limitations: string;
  evidence: Metric[];
};
export type PeerBenchmark = {
  status: "available" | "insufficient_data";
  financial_year: string | null;
  peers_requested: string[];
  metrics: Array<{
    metric_id: string;
    status: "available" | "insufficient_data";
    target_value?: string;
    peer_median?: string | null;
    exclusions?: Record<string, string>;
    unit?: string;
    currency?: string | null;
    peer_count?: number;
    values: Array<{ company_id: string; value: string | null; unit: string; currency: string | null; period_start: string; period_end: string; is_target: boolean; evidence: Metric | null; sources?: Provenance[] }>;
  }>;
};
export type ForecastPeriod = Record<string, unknown> & { financial_year: string; period_type: "actual" | "forecast"; currency: string; unit: string; unavailable?: Array<{ metric: string; reason: string }>; values?: Record<string, unknown> };
export type ForecastRecord = { forecast_id: string; company_id: string; statement_basis: "standalone" | "consolidated"; baseline_year: string; forecast_horizon: number; methodology_version: string; assumptions: Record<string, unknown>; revision: number; input_data_stale?: boolean; result?: { created_from_observation_ids?: number[]; created_from_source_ids?: string[]; source_provenance?: Provenance[]; missing_historical_years?: string[]; scenarios: Record<string, { actual_baseline: ForecastPeriod; actual_history?: ForecastPeriod[]; periods: ForecastPeriod[] }> } };
export type ForecastRevision = { revision: number; assumptions: Record<string, unknown>; input_fingerprint: string; saved_at: string; current?: boolean };

export type LoadState = "loading" | "ready" | "error";
export type Basis = "consolidated" | "standalone";
