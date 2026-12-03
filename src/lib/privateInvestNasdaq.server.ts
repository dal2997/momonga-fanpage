import "server-only";
import { monthBounds } from "./privateInvestJournal";
type Point={date:string;close:number;changePct:number|null};
const cache=new Map<string,{until:number;data:{month:string;points:Point[];fetchedAt:number;source:string;basis:string}}>();
export function normalizeNasdaq(value:unknown,month:string,now=Date.now()):Point[]{
 const payload=value as {chart?:{result?:{timestamp?:number[];meta?:{currentTradingPeriod?:{regular?:{end?:number}}};indicators?:{quote?:{close?:unknown[]}[]}}[]}};
 const r=payload?.chart?.result?.[0];if(!r||!Array.isArray(r.timestamp)||!Array.isArray(r.indicators?.quote?.[0]?.close))throw new Error("Invalid history");
 const format=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});const today=format.format(new Date(now)),end=r.meta?.currentTradingPeriod?.regular?.end;
 const values=new Map<string,number>();for(let i=0;i<r.timestamp.length;i++){const stamp=r.timestamp[i],close=r.indicators.quote[0].close![i];if(!Number.isFinite(stamp)||typeof close!=="number"||!Number.isFinite(close)||close<=0)continue;const date=format.format(new Date(stamp*1000));if(date>today||date===today&&(!end||now<end*1000))continue;values.set(date,close);}
 const points:Point[]=[];let previous:number|null=null;for(const [date,close] of [...values.entries()].sort(([a],[b])=>a.localeCompare(b))){if(date.startsWith(month+"-"))points.push({date,close,changePct:previous===null?null:(close/previous-1)*100});previous=close;}return points;
}
export async function fetchNasdaqHistory(month:string){
 const bounds=monthBounds(month),now=Date.now(),hit=cache.get(month);if(hit&&hit.until>now)return hit.data;
 const first=Date.parse(bounds.first+"T00:00:00Z")/1000-10*86400,last=Date.parse(bounds.last+"T00:00:00Z")/1000+2*86400;
 for(const host of ["query1.finance.yahoo.com","query2.finance.yahoo.com"]){try{
 const url="https://"+host+"/v8/finance/chart/%5EIXIC?period1="+first+"&period2="+last+"&interval=1d";
 const response=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0",Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000)});if(!response.ok)throw new Error();
 const reader=response.body?.getReader();if(!reader)throw new Error();const chunks:Uint8Array[]=[];let length=0;while(true){const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>2000000){await reader.cancel();throw new Error();}chunks.push(part.value);}
 const points=normalizeNasdaq(JSON.parse(Buffer.concat(chunks).toString("utf8")),month,now);if(!points.length)throw new Error();
 const data={month,points,fetchedAt:now,source:"Yahoo Finance · Nasdaq Composite",basis:"미국 거래일 종가 · 전 거래일 대비"};if(cache.size>=24)cache.delete(cache.keys().next().value!);cache.set(month,{until:now+300000,data});return data;
 }catch{ /* Try the fixed alternate public-data host. No account data is sent. */ }}
 throw new Error("History unavailable");
}
