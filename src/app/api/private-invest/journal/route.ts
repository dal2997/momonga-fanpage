import { createClient } from "@supabase/supabase-js";
import { authorizePrivateInvest, privateDenied, privateHeaders } from "@/lib/privateInvest.server";
import { validReviewMonth } from "@/lib/privateInvestReview";
import { monthBounds, validateJournalInput } from "@/lib/privateInvestJournal";
export const runtime="nodejs";export const dynamic="force-dynamic";export const revalidate=0;
const table="private_invest_daily_journal";
function db(request:Request){return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:request.headers.get("authorization")!}}});}
const failed=()=>Response.json({error:"일별 기록을 연결하지 못했습니다. 작성 내용은 이 화면에 남아 있습니다."},{status:503,headers:privateHeaders});
export async function GET(request:Request){
 if(!(await authorizePrivateInvest(request)))return privateDenied();
 const month=new URL(request.url).searchParams.get("month");if(!validReviewMonth(month))return Response.json({error:"월을 확인해주세요."},{status:400,headers:privateHeaders});
 try{const bounds=monthBounds(month),owner=process.env.PRIVATE_INVEST_OWNER_USER_ID!,client=db(request);
 const [rows,dates]=await Promise.all([client.from(table).select("date,version,title,body,next_action,updated_at").eq("user_id",owner).gte("date",bounds.first).lte("date",bounds.last).order("date",{ascending:false}),client.from(table).select("date").eq("user_id",owner).order("date",{ascending:false}).limit(4000)]);
 if(rows.error||dates.error)return failed();return Response.json({entries:rows.data,months:[...new Set(dates.data.map(r=>r.date.slice(0,7)))]},{headers:privateHeaders});
 }catch{return failed();}
}
export async function PUT(request:Request){
 if(!(await authorizePrivateInvest(request)))return privateDenied();
 if(!request.headers.get("content-type")?.startsWith("application/json"))return Response.json({error:"잘못된 요청입니다."},{status:415,headers:privateHeaders});
 let input;try{const reader=request.body?.getReader();if(!reader)throw new Error();const chunks:Uint8Array[]=[];let length=0;while(true){const p=await reader.read();if(p.done)break;length+=p.value.byteLength;if(length>40000){await reader.cancel();throw new Error();}chunks.push(p.value);}input=validateJournalInput(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{return Response.json({error:"내용과 글자 수를 확인해주세요."},{status:400,headers:privateHeaders});}
 try{const row={...input,user_id:process.env.PRIVATE_INVEST_OWNER_USER_ID!,version:input.version+1,updated_at:new Date().toISOString()},client=db(request);
 const result=input.version===0?await client.from(table).insert(row).select("date,version,title,body,next_action,updated_at").single():await client.from(table).update(row).eq("user_id",row.user_id).eq("date",input.date).eq("version",input.version).select("date,version,title,body,next_action,updated_at").maybeSingle();
 if(result.error?.code==="23505"||!result.error&&!result.data)return Response.json({error:"다른 창에서 먼저 저장했습니다. 내용을 복사한 뒤 다시 열어주세요."},{status:409,headers:privateHeaders});
 if(result.error)return failed();return Response.json({entry:result.data},{headers:privateHeaders});
 }catch{return failed();}
}
