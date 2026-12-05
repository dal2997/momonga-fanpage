import { validReviewMonth } from "./privateInvestReview";
export function validJournalDate(value: unknown): value is string {
 if (typeof value !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
 const time=Date.parse(value);return Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===value;
}
export type JournalInput = { date: string; version: number; title: string; body: string; next_action: string };
export function validateJournalInput(value: unknown): JournalInput {
 if(!value || typeof value!=="object" || Array.isArray(value))throw new Error("Invalid journal");
 const d=value as Record<string,unknown>;
 if(Object.keys(d).sort().join()!=="body,date,next_action,title,version" || !validJournalDate(d.date) || !Number.isInteger(d.version) || Number(d.version)<0 || Number(d.version)>1000000)throw new Error("Invalid journal");
 for(const [key,limit] of [["title",100],["body",6000],["next_action",1000]] as const)if(typeof d[key]!=="string" || d[key].length>limit)throw new Error("Invalid journal text");
 if(![d.title,d.body,d.next_action].some(v=>typeof v==="string" && v.trim()))throw new Error("Empty journal");
 return d as JournalInput;
}
export function monthBounds(month:string){if(!validReviewMonth(month))throw new Error("Invalid month");const [y,m]=month.split("-").map(Number);return {first:month+"-01",last:month+"-"+new Date(Date.UTC(y,m,0)).getUTCDate()};}

export function buildDailyReviewSeries(month:string,stocks:{trades:{d:number;fe?:number;tx?:number}[];events:{d:number;t:number;a:number}[]}[],trips:{sd:number;pnlK:number}[]){
 const [y,m]=month.split("-").map(Number),length=new Date(Date.UTC(y,m,0)).getUTCDate();
 const rows=Array.from({length},(_,i)=>({date:month+"-"+String(i+1).padStart(2,"0"),pnl:0,fee:0,dividend:0,count:0,matched:0,active:false,net:0}));
 const take=(d:number)=>{const str=String(d);if(str.slice(0,6)!==month.replace("-",""))return null;return rows[Number(str.slice(6))-1]??null;};
 for(const stock of stocks){for(const t of stock.trades){const r=take(t.d);if(r){r.count++;r.fee+=(t.fe??0)+(t.tx??0);r.active=true;}}for(const e of stock.events)if(e.t===0){const r=take(e.d);if(r){r.dividend+=e.a;r.active=true;}}}
 for(const t of trips){const r=take(t.sd);if(r){r.pnl+=t.pnlK;r.matched++;r.active=true;}}for(const r of rows)r.net=r.pnl+r.dividend-r.fee;return rows;
}

/** Search only supplied, saved entries. No network or persistence. */
export function searchJournalEntries<T extends Pick<JournalInput,"date"|"title"|"body"|"next_action">>(entries:T[],query:string,actionOnly=false,oldestFirst=false):T[]{
 const norm=(text:string)=>text.normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/\s+/g," ").trim();
 const terms=norm(query).split(" ").filter(Boolean);
 return entries.filter(row=>{
  if(actionOnly&&!row.next_action.trim())return false;
  const text=norm([row.date,row.title,row.body,row.next_action].join(" "));
  return terms.every(term=>text.includes(term));
 }).sort((a,b)=>oldestFirst?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
}
