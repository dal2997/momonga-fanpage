import "server-only";
import { fetchPrivateCollector } from "./privateInvestSnapshot.server";
import { validJournalDate } from "./privateInvestJournal";
const amountKeys=["purchaseAmount","marketValue","marketValueAfterCost","dailyUnrealizedAmount"] as const;
const rateKeys=["unrealizedRate","unrealizedRateAfterCost","dailyUnrealizedRate"] as const;
type Amount={krw:string|null;usd:string|null};
export type HoldingObservation={date:string;observedAt:string;positionCount:number;purchaseAmount:Amount;marketValue:Amount;marketValueAfterCost:Amount;dailyUnrealizedAmount:Amount;unrealizedRate:string|null;unrealizedRateAfterCost:string|null;dailyUnrealizedRate:string|null};
export function validateHoldingsHistory(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid holdings");const d=value as Record<string,unknown>;
 if(Object.keys(d).sort().join()!=="lastAttemptAt,points,scope,source,status,version"||d.version!==1||d.source!=="toss-holdings"||d.scope!=="kr-us-stocks-only"||!["ok","failed"].includes(String(d.status))||typeof d.lastAttemptAt!=="string"||!Number.isFinite(Date.parse(d.lastAttemptAt))||!Array.isArray(d.points)||d.points.length>3650)throw new Error("Invalid holdings");
 function scalar(v:unknown,negative:boolean){if(v===null)return;if(typeof v!=="string"||v.length>64||!/^[-+]?\d+(?:\.\d+)?$/.test(v)||!Number.isFinite(Number(v))||Math.abs(Number(v))>1e18||!negative&&Number(v)<0)throw new Error("Invalid holdings number");}
 let previous="";for(const value of d.points){if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid holdings point");const p=value as Record<string,unknown>;
 if(Object.keys(p).sort().join()!==["date","observedAt","positionCount",...amountKeys,...rateKeys].sort().join()||!validJournalDate(p.date)||p.date<=previous||typeof p.observedAt!=="string"||!Number.isFinite(Date.parse(p.observedAt))||new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(p.observedAt))!==p.date||!Number.isInteger(p.positionCount)||Number(p.positionCount)<0||Number(p.positionCount)>10000)throw new Error("Invalid holdings point");previous=p.date;
 for(const key of amountKeys){const a=p[key] as Record<string,unknown>;if(!a||typeof a!=="object"||Array.isArray(a)||Object.keys(a).sort().join()!=="krw,usd")throw new Error("Invalid holdings amount");scalar(a.krw,key==="dailyUnrealizedAmount");scalar(a.usd,key==="dailyUnrealizedAmount");}for(const key of rateKeys)scalar(p[key],true);
 }return d as unknown as {version:1;source:string;scope:string;status:"ok"|"failed";lastAttemptAt:string;points:HoldingObservation[]};
}
export async function fetchHoldingsMonth(month:string){const data=validateHoldingsHistory(await fetchPrivateCollector("/v1/holdings"));return {scope:data.scope,status:data.status,lastAttemptAt:data.lastAttemptAt,firstObservedDate:data.points[0]?.date??null,points:data.points.filter(p=>p.date.startsWith(month+"-"))};}
