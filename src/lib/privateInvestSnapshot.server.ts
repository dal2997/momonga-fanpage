import "server-only";
import { request } from "node:https";

const HOST = "161.33.213.216";
const LIMIT = 12_000_000;
type Snapshot = { INS: unknown[][]; TR: unknown[][]; EVT: unknown[][]; SYNC: Record<string, unknown> };
export function validatePrivateSnapshot(value: unknown): Snapshot {
  if (!value || typeof value !== "object") throw new Error("Invalid snapshot");
  const d = value as Record<string, unknown>;
  if (Object.keys(d).sort().join() !== "EVT,INS,SYNC,TR") throw new Error("Invalid snapshot");
  const { INS, TR, EVT, SYNC } = d;
  if (!Array.isArray(INS) || !Array.isArray(TR) || !Array.isArray(EVT) || !TR.length || !INS.length || INS.length > 10000 || TR.length > 200000 || EVT.length > 100000) throw new Error("Invalid snapshot");
  for (const r of INS) if (!Array.isArray(r) || r.length !== 3 || typeof r[0] !== "string" || typeof r[1] !== "string" || r[0].length > 100 || r[1].length > 500 || !["KRW", "USD"].includes(r[2])) throw new Error("Invalid instrument");
  for (const [rows, width] of [[TR, 8], [EVT, 7]] as const) {
    for (const r of rows) {
      if (!Array.isArray(r) || r.length !== width || r.some(v => v !== null && (typeof v !== "number" || !Number.isFinite(v)))) throw new Error("Invalid rows");
      const index = r[width === 8 ? 2 : 1];
      if (!Number.isInteger(index) || index < 0 || index >= INS.length) throw new Error("Invalid instrument reference");
    }
  }
  if (!SYNC || typeof SYNC !== "object" || Array.isArray(SYNC)) throw new Error("Invalid sync metadata");
  const sync = SYNC as Record<string, unknown>;
  if (sync.source !== "toss-api-settled" || typeof sync.checkedDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(sync.checkedDate) || typeof sync.contentHash !== "string" || !/^[a-f0-9]{64}$/.test(sync.contentHash)) throw new Error("Invalid sync metadata");
  return { INS, TR, EVT, SYNC: sync };
}
export async function fetchPrivateCollector(path: "/v1/snapshot" | "/v1/market" | "/v1/holdings"): Promise<unknown> {
  if (!["/v1/snapshot", "/v1/market", "/v1/holdings"].includes(path)) throw new Error("Unsupported collector path");
  const token = process.env.PRIVATE_INVEST_COLLECTOR_TOKEN;
  const encodedCA = process.env.PRIVATE_INVEST_COLLECTOR_CA;
  if (!token && !encodedCA) return null;
  if (!token || token.length < 40 || !encodedCA) throw new Error("Private snapshot unavailable");
  const ca = Buffer.from(encodedCA, "base64").toString("utf8");
  if (!ca.includes("-----BEGIN CERTIFICATE-----")) throw new Error("Private snapshot unavailable");
  const raw = await new Promise<Buffer>((resolve, reject) => {
    let done = false;
    const finish = (error?: Error, result?: Buffer) => {
      if (done) return;
      done = true; clearTimeout(deadline);
      if (error) reject(new Error("Private snapshot unavailable")); else resolve(result!);
    };
    const req = request({ hostname: HOST, port: 443, path, method: "GET", ca, rejectUnauthorized: true, minVersion: "TLSv1.2", agent: false, headers: { Authorization: "Bearer " + token, Accept: "application/json", "Cache-Control": "no-store" } }, response => {
      if (response.statusCode !== 200 || !response.headers["content-type"]?.startsWith("application/json")) { response.destroy(); finish(new Error()); return; }
      const chunks: Buffer[] = []; let bytes = 0;
      response.on("data", (chunk: Buffer) => { bytes += chunk.length; if (bytes > LIMIT) { response.destroy(); finish(new Error()); } else chunks.push(chunk); });
      response.on("end", () => finish(undefined, Buffer.concat(chunks)));
      response.on("error", () => finish(new Error()));
      response.on("aborted", () => finish(new Error()));
    });
    const deadline = setTimeout(() => { req.destroy(); finish(new Error()); }, 20000);
    req.on("error", () => finish(new Error()));
    req.end();
  });
  return JSON.parse(raw.toString("utf8"));
}
export async function fetchPrivateSnapshot(): Promise<Snapshot | null> {
  const result = await fetchPrivateCollector("/v1/snapshot");
  return result === null ? null : validatePrivateSnapshot(result);
}
export async function fetchPrivateMarket() {
  const result = await fetchPrivateCollector("/v1/market");
  if (!result || typeof result !== "object" || !("items" in result) || !Array.isArray(result.items)) throw new Error("Market unavailable");
  const ids = new Set(["kospi", "kosdaq", "sp500", "nasdaq", "vix", "usdkrw", "us10y", "dxy"]);
  if (result.items.length !== ids.size) throw new Error("Invalid market response");
  for (const item of result.items) {
    if (!item || typeof item !== "object" || !ids.delete(item.id) || typeof item.ok !== "boolean") throw new Error("Invalid market response");
    if (item.ok && (!Number.isFinite(item.value) || item.value <= 0 || !Number.isFinite(item.asOf) || !Number.isFinite(item.fetchedAt) || !Array.isArray(item.points))) throw new Error("Invalid market response");
  }
  return result;
}
export function injectPrivateSnapshot(html: string, snapshot: Snapshot) {
  const pattern = /^const EMBED = .*?;?$/gm;
  if ([...html.matchAll(pattern)].length !== 1) throw new Error("Private data placeholder unavailable");
  const json = JSON.stringify(snapshot).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return html.replace(pattern, () => "const EMBED = " + json + ";");
}
