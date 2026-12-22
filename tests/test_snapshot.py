"""The website's saved data must match what the engine works out from the filings."""

from __future__ import annotations

import asyncio
import importlib.util
import json
from pathlib import Path

import httpx

from finsight.api.app import create_app
from finsight.cli import main as finsight_cli

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_snapshot", ROOT / "scripts" / "build_snapshot.py")
build_snapshot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build_snapshot)


def test_saved_snapshot_is_up_to_date():
    answers, _, _ = build_snapshot.build()
    saved = json.loads((ROOT / "web" / "public" / "snapshot.json").read_text(encoding="utf-8"))
    assert json.loads(json.dumps(answers)) == saved, "Run scripts/build_snapshot.py again."


def test_many_requests_at_once_all_succeed(tmp_path):
    database = tmp_path / "finsight.sqlite3"
    assert finsight_cli(["ingest", str(ROOT / "data" / "raw" / "asian_paints.csv"), "--db", str(database)]) == 0

    async def run() -> list[int]:
        transport = httpx.ASGITransport(app=create_app(database), raise_app_exceptions=False)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            pages = ("metrics", "provenance", "observations", "analysis", "insights") * 6
            answers = await asyncio.gather(*(client.get(f"/api/companies/ASIANPAINT/{page}") for page in pages))
        return [answer.status_code for answer in answers]

    assert set(asyncio.run(run())) == {200}
