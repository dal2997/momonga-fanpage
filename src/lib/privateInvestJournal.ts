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

export function buildMonthlyReviewComparison(month:string,stocks:Parameters<typeof buildDailyReviewSeries>[1],trips:Parameters<typeof buildDailyReviewSeries>[2],today:string,buildDays=buildDailyReviewSeries){
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||!/^20\d{2}-\d{2}-\d{2}$/.test(today))throw new Error("Invalid comparison date");
 const [year,number]=month.split("-").map(Number);
 const dates=[...stocks.flatMap(s=>[...s.trades.map(t=>t.d),...s.events.filter(e=>e.t===0).map(e=>e.d)]),...trips.map(t=>t.sd)].filter(d=>Number.isInteger(d)&&String(d).length===8);
 const first=dates.length?String(dates.reduce((a,b)=>Math.min(a,b))):null;
 return Array.from({length:6},(_,index)=>{
  const date=new Date(Date.UTC(year,number-1-index,1)),key=date.toISOString().slice(0,7);
  const days=buildDays(key,stocks,trips).filter(d=>d.active&&d.date<=today),sum=(field:"pnl"|"fee"|"dividend"|"count")=>days.reduce((n,d)=>n+d[field],0);
  return {month:key,activeDays:days.length,tradeCount:sum("count"),pnl:sum("pnl"),fee:sum("fee"),dividend:sum("dividend"),net:days.length?days.reduce((n,d)=>n+d.net,0):null,partial:key===today.slice(0,7),future:key>today.slice(0,7),firstInputDate:first&&first.slice(0,6)===key.replace("-","")?first.slice(0,4)+"-"+first.slice(4,6)+"-"+first.slice(6):null};
 });
}

export function buildJournalCalendar(month:string,days:{date:string;active:boolean;net:number}[],savedDates:string[],today:string){
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw new Error("Invalid calendar month");
 const [year,number]=month.split("-").map(Number),offset=new Date(Date.UTC(year,number-1,1)).getUTCDay(),length=new Date(Date.UTC(year,number,0)).getUTCDate();
 const lookup=new Map(days.map(d=>[d.date,d])),saved=new Set(savedDates);
 const cells:Array<null|{date:string;day:number;net:number|null;recorded:boolean;future:boolean}>=Array(offset).fill(null);
 for(let i=1;i<=length;i++){const date=month+"-"+String(i).padStart(2,"0"),row=lookup.get(date),future=date>today;cells.push({date,day:i,net:row?.active&&!future?row.net:null,recorded:saved.has(date),future});}
 while(cells.length%7)cells.push(null);return cells;
}

/** A template can only fill an empty body after an explicit user click. */
export function journalTemplateBody(currentBody:string,kind:string):string|null{
 if(currentBody.trim())return null;
 switch(kind){
  case "basic":return "관찰한 상황\n\n내 판단과 이유\n\n잘한 점과 바꿀 점\n\n";
  case "loss":return "당시 세운 계획\n\n계획과 달라진 행동\n\n다르게 할 수 있었던 선택\n\n";
  case "wait":return "기다린 이유\n\n관찰한 조건\n\n다음에 확인할 것\n\n";
  default:return null;
 }
}

export function dailyJournalStocks(date:string,stocks:{code:string;name:string;trades:{d:number;s:number}[]}[],trips:{code:string;sd:number;pnlK:number}[],today:string){
 if(!/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)||date>today)return [];
 const target=Number(date.replaceAll("-","")),matched=new Map<string,{count:number;pnl:number}>();
 for(const trip of trips)if(trip.sd===target){const row=matched.get(trip.code)??{count:0,pnl:0};row.count++;row.pnl+=trip.pnlK;matched.set(trip.code,row);}
 return stocks.filter(s=>typeof s.code==="string"&&s.code.length>0).map(stock=>{
  const trades=stock.trades.filter(t=>t.d===target),matches=matched.get(stock.code);
  return {code:stock.code,name:stock.name,buyCount:trades.filter(t=>t.s===0).length,sellCount:trades.filter(t=>t.s===1).length,matchCount:matches?.count??0,pnl:matches?matches.pnl:null};
 }).filter(row=>row.buyCount+row.sellCount>0||row.matchCount>0).sort((a,b)=>(b.buyCount+b.sellCount)-(a.buyCount+a.sellCount)||a.name.localeCompare(b.name));
}

export function buildLossDayAnalysis(month:string,stocks:(Parameters<typeof buildDailyReviewSeries>[1][number]&Parameters<typeof dailyJournalStocks>[1][number])[],trips:Parameters<typeof dailyJournalStocks>[2],today:string,buildDays=buildDailyReviewSeries,buildStocks=dailyJournalStocks){
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw new Error("Invalid loss month");
 const counts=new Map<number,number>();for(const stock of stocks)for(const trade of stock.trades){if(String(trade.d)<=today.replaceAll("-",""))counts.set(trade.d,(counts.get(trade.d)??0)+1);}
 const days=buildDays(month,stocks,trips).filter(d=>d.active&&d.date<=today&&d.net<0).sort((a,b)=>a.net-b.net||a.date.localeCompare(b.date));
 return days.slice(0,3).map(day=>{
  const target=Number(day.date.replaceAll("-","")),baseline=[...counts.entries()].filter(([date])=>date<target).sort(([a],[b])=>b-a).slice(0,20),average=baseline.length?baseline.reduce((n,[,count])=>n+count,0)/baseline.length:null;
  const losses=buildStocks(day.date,stocks,trips,today).filter(r=>r.pnl!==null&&r.pnl<0).sort((a,b)=>a.pnl!-b.pnl!),lossTotal=losses.reduce((n,r)=>n-r.pnl!,0);
  return {...day,baselineDays:baseline.length,baselineAverage:average,frequencyRatio:average===null?null:day.count/average,lossTotal,lossStocks:losses.slice(0,3).map(row=>({...row,share:lossTotal?Math.abs(row.pnl!)/lossTotal*100:null}))};
 });
}
