export const reviewTextKeys = ["reason", "well", "improve", "nextRule", "followup"] as const;
export type ReviewNotes = Record<typeof reviewTextKeys[number], string> & { adherence: "unset" | "yes" | "partial" | "no" };
export type ReviewSnapshot = { pnl: number; fee: number; dividend: number; net: number; matchCount: number; wins: number; averageHold: number | null; lastDate: string | null };
export type ReviewInput = { month: string; version: number; notes: ReviewNotes; snapshot: ReviewSnapshot };
export function validReviewMonth(value: unknown): value is string { return typeof value === "string" && /^(20\d{2})-(0[1-9]|1[0-2])$/.test(value); }
export function previousReviewMonth(month: string) { const [y, m] = month.split("-").map(Number); return m === 1 ? (y - 1) + "-12" : y + "-" + String(m - 1).padStart(2, "0"); }
export function validateReviewInput(value: unknown): ReviewInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid review");
  const d = value as Record<string, unknown>;
  if (Object.keys(d).sort().join() !== "month,notes,snapshot,version" || !validReviewMonth(d.month) || !Number.isInteger(d.version) || Number(d.version) < 0 || Number(d.version) > 1000000) throw new Error("Invalid review");
  const n = d.notes as Record<string, unknown>, s = d.snapshot as Record<string, unknown>;
  if (!n || typeof n !== "object" || Array.isArray(n) || Object.keys(n).sort().join() !== "adherence,followup,improve,nextRule,reason,well") throw new Error("Invalid notes");
  if (!reviewTextKeys.every(k => typeof n[k] === "string" && n[k].length <= 2000) || typeof n.adherence !== "string" || !["unset", "yes", "partial", "no"].includes(n.adherence)) throw new Error("Invalid notes");
  if (!s || typeof s !== "object" || Array.isArray(s) || Object.keys(s).sort().join() !== "averageHold,dividend,fee,lastDate,matchCount,net,pnl,wins") throw new Error("Invalid snapshot");
  for (const k of ["pnl", "fee", "dividend", "net", "matchCount", "wins"]) if (typeof s[k] !== "number" || !Number.isFinite(s[k]) || Math.abs(s[k] as number) > 1e15) throw new Error("Invalid number");
  if (Number(s.fee) < 0 || Number(s.dividend) < 0 || !Number.isInteger(s.matchCount) || Number(s.matchCount) < 0 || Number(s.matchCount) > 1000000 || !Number.isInteger(s.wins) || Number(s.wins) < 0 || Number(s.wins) > Number(s.matchCount)) throw new Error("Invalid counts");
  if (Math.abs(Number(s.net) - (Number(s.pnl) + Number(s.dividend) - Number(s.fee))) > 0.01 || !(s.averageHold === null || typeof s.averageHold === "number" && Number.isFinite(s.averageHold) && s.averageHold >= 0 && s.averageHold <= 365000)) throw new Error("Invalid snapshot");
  if (!(s.lastDate === null || typeof s.lastDate === "string" && /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s.lastDate) && Number.isFinite(Date.parse(s.lastDate)) && new Date(s.lastDate).toISOString().slice(0,10) === s.lastDate)) throw new Error("Invalid date");
  return d as unknown as ReviewInput;
}
