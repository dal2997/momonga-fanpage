import { privateInvestRelease } from "@/lib/privateInvestRelease.server";
import { authorizePrivateInvest, privateDenied, privateHeaders } from "@/lib/privateInvest.server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function GET(request: Request) {
  if (!(await authorizePrivateInvest(request))) return privateDenied();
  return new Response(null, { status: 204, headers: { ...privateHeaders, "X-Invest-App-Release": privateInvestRelease() } });
}
