"""Build the saved copy of the API that the website shows when the live API is asleep or empty.

Usage, from the repository root:

    PYTHONPATH=src python scripts/build_snapshot.py

It imports the filings in data/raw into a temporary database, asks the real API for every
page's data, and writes the answers to web/public. No number is typed in by hand here.
"""

from __future__ import annotations

import asyncio
import json
import tempfile
from pathlib import Path

import httpx

from finsight.api.app import create_app
from finsight.cli import main as finsight_cli

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "web" / "public"
COMPANY = "/api/companies/ASIANPAINT"
BASIS = "statement_basis=consolidated"

# Growth is an assumption. Margins, capex and working-capital days are not listed, so the
# engine keeps them at the latest reported year.
FORECAST = {
    "baseline_year": "FY2026",
    "forecast_horizon": 5,
    "assumptions": {"revenue_growth": [0.05] * 5, "tax_rate": 0.25},
}


async def collect(database: Path) -> tuple[dict[str, object], str, str]:
    """Return every API answer the website needs, plus the two downloadable reports."""
    transport = httpx.ASGITransport(app=create_app(database))
    async with httpx.AsyncClient(transport=transport, base_url="http://snapshot") as api:
        async def data(path: str) -> object:
            response = await api.get(path)
            response.raise_for_status()
            return response.json()["data"]

        answers = {"/api/status": await data("/api/status"), "/api/companies": await data("/api/companies")}
        for page in ("metrics", "provenance", "observations", "analysis", "insights"):
            answers[f"{COMPANY}/{page}"] = await data(f"{COMPANY}/{page}?{BASIS}")

        async def forecast_with(request: dict[str, object]) -> dict[str, object]:
            response = await api.post(f"{COMPANY}/forecasts?{BASIS}", json=request)
            response.raise_for_status()
            return response.json()["data"]

        # The engine makes its own bull and bear growth and margins, but does not give them a tax
        # rate. So ask once to see what it chose, then ask again with the tax rate added.
        chosen = (await forecast_with(FORECAST))["result"]["assumptions"]
        drivers = ("revenue_growth", "gross_margin", "ebitda_margin")
        scenarios = {
            name: {**{key: chosen[name][key] for key in drivers}, "tax_rate": FORECAST["assumptions"]["tax_rate"]}
            for name in ("bull", "bear")
        }
        forecast = await forecast_with({**FORECAST, "scenarios": scenarios})
        # The real ID is random. A fixed one keeps the file the same on every run.
        forecast = {key: value for key, value in forecast.items() if key not in ("created_at", "updated_at")}
        forecast["forecast_id"] = "saved-example"
        answers[f"{COMPANY}/forecasts"] = [forecast]
        answers[f"{COMPANY}/forecasts/saved-example"] = forecast

        report_json = (await api.get(f"{COMPANY}/report?{BASIS}&format=json")).text
        report_csv = (await api.get(f"{COMPANY}/report?{BASIS}&format=csv")).text
    return answers, report_json, report_csv


def build() -> tuple[dict[str, object], str, str]:
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        database = Path(folder) / "snapshot.sqlite3"
        for filing in sorted((ROOT / "data" / "raw").glob("*.csv")):
            if finsight_cli(["ingest", str(filing), "--db", str(database)]) != 0:
                raise SystemExit(f"{filing.name} was rejected.")
        return asyncio.run(collect(database))


if __name__ == "__main__":
    answers, report_json, report_csv = build()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "snapshot.json").write_text(json.dumps(answers, separators=(",", ":")), encoding="utf-8")
    (OUTPUT / "asian-paints-report.json").write_text(report_json, encoding="utf-8")
    (OUTPUT / "asian-paints-report.csv").write_text(report_csv, encoding="utf-8")
    print("Saved the website snapshot.")
