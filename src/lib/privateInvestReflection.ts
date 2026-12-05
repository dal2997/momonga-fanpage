type Entry={date:string;title:string;body:string;next_action:string};
type Day={date:string;active:boolean;net:number};
export function buildJournalReflection(entries:Entry[],days:Day[],today:string){
 const sorted=[...entries].sort((a,b)=>b.date.localeCompare(a.date)),recordDates=new Set(sorted.map(e=>e.date));
 const active=days.filter(d=>d.active&&d.date<=today),covered=active.filter(d=>recordDates.has(d.date));
 const specs=[{id:"plan",title:"계획·근거",words:["계획","근거","시나리오","매수 이유","매도 이유","진입 이유"]},{id:"entry",title:"진입·추격",words:["진입","추격","돌파","fomo"]},{id:"exit",title:"청산·손절",words:["청산","손절","익절","매도"]},{id:"add",title:"추가매수",words:["추가매수","추가 매수","추매","물타기"]},{id:"size",title:"비중·분산",words:["비중","분산","몰빵","포지션","투자금"]},{id:"emotion",title:"감정·속도",words:["조급","충동","불안","급하게","무서","기다","인내"]}];
 const topics=specs.map(spec=>{const matches=sorted.filter(e=>{const text=(e.title+" "+e.body+" "+e.next_action).normalize("NFKC").toLowerCase();return spec.words.some(word=>text.includes(word));});return {id:spec.id,title:spec.title,count:matches.length,dates:matches.map(e=>e.date),example:matches[0]?{date:matches[0].date,text:([matches[0].body,matches[0].title,matches[0].next_action].find(text=>spec.words.some(word=>text.normalize("NFKC").toLowerCase().includes(word)))||"").slice(0,120)}:null};}).filter(t=>t.count>0).sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id));
 const groups=new Map<string,{text:string;dates:string[]}>();for(const e of sorted){const text=e.next_action.trim();if(!text)continue;const key=text.normalize("NFKC").replace(/\s+/g," ").toLowerCase(),group=groups.get(key)??{text,dates:[]};group.dates.push(e.date);groups.set(key,group);}
 const actions=[...groups.values()].sort((a,b)=>b.dates.length-a.dates.length||b.dates[0].localeCompare(a.dates[0]));
 const missed=active.filter(d=>!recordDates.has(d.date)).map(d=>d.date).sort().reverse();
 return {recorded:recordDates.size,activeDays:active.length,coveredDays:covered.length,positiveDays:covered.filter(d=>d.net>0).length,negativeDays:covered.filter(d=>d.net<0).length,actionDays:sorted.filter(e=>e.next_action.trim()).length,topics,actions,missed};
}
