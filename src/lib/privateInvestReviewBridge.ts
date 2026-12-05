import { validateJournalInput } from "./privateInvestJournal";
import { validReviewMonth, validateReviewInput } from "./privateInvestReview";
type Context = { frame: () => Window | null | undefined; token: () => string; generation: () => number; active: () => boolean };
export function createReviewMessageHandler(context: Context) {
  let outstanding = 0;
  return async function reviewMessage(event: MessageEvent) {
    const source = context.frame();
    const d: unknown = event.data;
    if (!source || event.source !== source || !context.token() || !d || typeof d !== "object" || !("type" in d) || d.type !== "invest-review-request" || !("id" in d) || typeof d.id !== "string" || !/^\d{1,8}$/.test(d.id)) return;
    const target = context.frame(), id = d.id, run = context.generation();
    const reply = (body: unknown, ok: boolean) => { if (context.active() && run === context.generation() && target === context.frame()) target?.postMessage({ type: "invest-review-response", bridgeVersion: 1, id, ok, body }, "*"); };
    if (outstanding >= 2) { reply({ error: "잠시 후 다시 시도해주세요." }, false); return; }
    let path: string, options: RequestInit;
    try {
      if (!("method" in d) || !("month" in d) || !validReviewMonth(d.month)) throw new Error();
      const resource = "resource" in d ? d.resource : "reviews";
      if (typeof resource !== "string" || !["reviews", "journal", "nasdaq", "holdings", "backup"].includes(resource)) throw new Error();
      path = "/api/private-invest/" + resource + (resource === "backup" ? "" : "?month=" + d.month);
      options = { method: "GET", headers: { Authorization: "Bearer " + context.token() }, cache: "no-store", signal: AbortSignal.timeout(20000) };
      if (d.method === "PUT" && "body" in d) {
        if(resource === "nasdaq" || resource === "holdings" || resource === "backup")throw new Error();
        const body = resource === "journal" ? validateJournalInput(d.body) : validateReviewInput(d.body);
        if(("date" in body ? body.date.slice(0,7) : body.month) !== d.month) throw new Error();
        options = { ...options, method: "PUT", headers: { ...options.headers, "Content-Type": "application/json" }, body: JSON.stringify(body) };
      } else if (d.method !== "GET") throw new Error();
    } catch { reply({ error: "내용을 확인해주세요." }, false); return; }
    outstanding++;
    try { const response = await fetch(path, options); const body: unknown = await response.json(); reply(body, response.ok); }
    catch { reply({ error: "연결을 확인해주세요. 저장 여부가 불확실하면 내용을 복사한 뒤 다시 열어주세요." }, false); }
    finally { outstanding--; }
  };
}
