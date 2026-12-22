import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { requestData } from "./api-client.mjs";
import { snapshotFetch } from "./snapshot.mjs";

const file = await readFile(new URL("../public/snapshot.json", import.meta.url), "utf8");
const fetchImpl = snapshotFetch("/base", async (url) => {
  assert.equal(url, "/base/snapshot.json");
  return new Response(file);
});
const load = (path) => requestData("https://api.example.test", path, { fetchImpl, retries: 0 });

test("every saved answer passes the same checks as a live answer", async () => {
  for (const path of Object.keys(JSON.parse(file))) await load(path);
});

test("saved revenue matches the filing", async () => {
  const rows = await load("/api/companies/ASIANPAINT/observations?statement_basis=consolidated");
  const revenue = rows.filter((row) => row.line_item_id === "revenue").map((row) => [row.financial_year, Number(row.value)]).sort();
  assert.deepEqual(revenue, [["FY2023", 34488.59], ["FY2024", 35494.73], ["FY2025", 33905.62], ["FY2026", 35583.54]]);
});

test("a path that was not saved gives a clear error", async () => {
  await assert.rejects(load("/api/companies/OTHER/metrics"), /not in the saved data/);
});
