import { createClient } from "@supabase/supabase-js";
import { authorizePrivateInvest, privateDenied, privateHeaders } from "@/lib/privateInvest.server";
import { previousReviewMonth, validReviewMonth, validateReviewInput } from "@/lib/privateInvestReview";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const table = "private_invest_monthly_reviews";
function database(request: Request) {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: request.headers.get("authorization")! } },
  });
}
const unavailable = () => Response.json({ error: "복기 저장소에 연결하지 못했습니다. 작성 내용은 이 화면에 남아 있습니다." }, { status: 503, headers: privateHeaders });
export async function GET(request: Request) {
  if (!(await authorizePrivateInvest(request))) return privateDenied();
  const month = new URL(request.url).searchParams.get("month");
  if (!validReviewMonth(month)) return Response.json({ error: "월을 확인해주세요." }, { status: 400, headers: privateHeaders });
  try {
    const db = database(request), owner = process.env.PRIVATE_INVEST_OWNER_USER_ID!;
    const [records, archive] = await Promise.all([
      db.from(table).select("month,version,notes,snapshot,updated_at").eq("user_id", owner).in("month", [month, previousReviewMonth(month)]),
      db.from(table).select("month,version,updated_at").eq("user_id", owner).order("month", { ascending: false }).limit(600),
    ]);
    if (records.error || archive.error) return unavailable();
    return Response.json({ current: records.data.find(r => r.month === month) ?? null, previous: records.data.find(r => r.month === previousReviewMonth(month)) ?? null, archive: archive.data }, { headers: privateHeaders });
  } catch { return unavailable(); }
}
export async function PUT(request: Request) {
  if (!(await authorizePrivateInvest(request))) return privateDenied();
  if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "잘못된 요청입니다." }, { status: 415, headers: privateHeaders });
  let input;
  try {
    // A bounded stream also covers requests without Content-Length.
    const reader = request.body?.getReader(); if (!reader) throw new Error();
    const chunks: Uint8Array[] = []; let bytes = 0;
    while (true) { const part = await reader.read(); if (part.done) break; bytes += part.value.byteLength; if (bytes > 60000) { await reader.cancel(); throw new Error(); } chunks.push(part.value); }
    input = validateReviewInput(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch { return Response.json({ error: "내용 길이와 입력값을 확인해주세요." }, { status: 400, headers: privateHeaders }); }
  try {
    const db = database(request), owner = process.env.PRIVATE_INVEST_OWNER_USER_ID!;
    const row = { user_id: owner, month: input.month, version: input.version + 1, notes: input.notes, snapshot: input.snapshot, updated_at: new Date().toISOString() };
    const result = input.version === 0
      ? await db.from(table).insert(row).select("month,version,notes,snapshot,updated_at").single()
      : await db.from(table).update(row).eq("user_id", owner).eq("month", input.month).eq("version", input.version).select("month,version,notes,snapshot,updated_at").maybeSingle();
    if (result.error?.code === "23505" || !result.error && !result.data) return Response.json({ error: "다른 창에서 먼저 저장했습니다. 작성 내용을 복사한 뒤 다시 열어주세요." }, { status: 409, headers: privateHeaders });
    if (result.error) return unavailable();
    return Response.json({ current: result.data }, { headers: privateHeaders });
  } catch { return unavailable(); }
}
