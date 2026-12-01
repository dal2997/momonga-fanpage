import { authorizePrivateInvest, privateDenied, privateHeaders } from "@/lib/privateInvest.server";
import { fetchPrivateMarket } from "@/lib/privateInvestSnapshot.server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function GET(request: Request) {
  if (!(await authorizePrivateInvest(request))) return privateDenied();
  try {
    const body: unknown = await fetchPrivateMarket();
    return Response.json(body, { headers: privateHeaders });
  } catch {
    return Response.json({ error: "시장을 조회하지 못했습니다." }, { status: 503, headers: privateHeaders });
  }
}
