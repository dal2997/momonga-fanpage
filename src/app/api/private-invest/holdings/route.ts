import { authorizePrivateInvest,privateDenied,privateHeaders } from "@/lib/privateInvest.server";
import { validReviewMonth } from "@/lib/privateInvestReview";
import { fetchHoldingsMonth } from "@/lib/privateInvestHoldings.server";
export const runtime="nodejs";export const dynamic="force-dynamic";export const revalidate=0;
export async function GET(request:Request){if(!(await authorizePrivateInvest(request)))return privateDenied();const month=new URL(request.url).searchParams.get("month");if(!validReviewMonth(month))return Response.json({error:"월을 확인해주세요."},{status:400,headers:privateHeaders});try{return Response.json(await fetchHoldingsMonth(month),{headers:privateHeaders});}catch{return Response.json({error:"보유 주식 평가 관측값을 연결하지 못했습니다."},{status:503,headers:privateHeaders});}}
