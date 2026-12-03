import { privateInvestRelease } from "@/lib/privateInvestRelease.server";
import { authorizePrivateInvest, privateDenied, privateHeaders, privateInvestDocument } from "@/lib/privateInvest.server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function GET(request: Request) {
  if (!(await authorizePrivateInvest(request))) return privateDenied();
  try {
    return Response.json({ html: await privateInvestDocument(), release: privateInvestRelease() }, { headers: privateHeaders });
  } catch {
    return Response.json({ error: "비공개 앱을 불러오지 못했습니다." }, { status: 503, headers: privateHeaders });
  }
}
