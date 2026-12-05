import { createClient } from "@supabase/supabase-js";
import { authorizePrivateInvest, privateDenied, privateHeaders } from "@/lib/privateInvest.server";
import { buildReviewBackup } from "@/lib/privateInvestBackup";
export const runtime="nodejs";export const dynamic="force-dynamic";export const revalidate=0;
export async function GET(request:Request){
 if(!(await authorizePrivateInvest(request)))return privateDenied();
 try{
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:request.headers.get("authorization")!}}}),owner=process.env.PRIVATE_INVEST_OWNER_USER_ID!;
  async function all(table:string,fields:string,key:string,limit:number){const rows:Record<string,unknown>[]=[];let bytes=0;for(let start=0;;start+=250){const r=await db.from(table).select(fields).eq("user_id",owner).order(key,{ascending:true}).range(start,start+249);if(r.error||!Array.isArray(r.data))throw new Error("Unavailable");bytes+=Buffer.byteLength(JSON.stringify(r.data));if(bytes>8*1024*1024||rows.length+r.data.length>limit)throw new Error("Too large");rows.push(...(r.data as unknown as Record<string,unknown>[]));if(r.data.length<250)return rows;}}
  const [daily,monthly]=await Promise.all([all("private_invest_daily_journal","date,version,title,body,next_action,updated_at","date",5000),all("private_invest_monthly_reviews","month,version,notes,snapshot,updated_at","month",1200)]);
  return Response.json(buildReviewBackup(daily,monthly,new Date().toISOString()),{headers:privateHeaders});
 }catch{return Response.json({error:"백업을 만들지 못했습니다. 연결 또는 기록 크기를 확인하고 다시 시도해주세요. 일부 기록만 내려받지는 않습니다."},{status:503,headers:privateHeaders});}
}
