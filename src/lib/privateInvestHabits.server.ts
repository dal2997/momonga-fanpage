import "server-only";
type Trade = { d: number; s: number; q: number; p: number; fx: number | null; fe?: number; tx?: number };
type Stock = { cur: string; trades: Trade[]; events: { t: number }[] };
type Trip = { sd: number; pnlK: number; hold: number };
export function analyzeTradingHabits(stocks: Stock[], trips: Trip[]) {
  const days = new Map<number, { count: number; gross: number; fee: number }>();
  for (const stock of stocks) for (const t of stock.trades) {
    const d = days.get(t.d) ?? { count: 0, gross: 0, fee: 0 }; d.count++; d.fee += (t.fe ?? 0) + (t.tx ?? 0); days.set(t.d, d);
  }
  for (const t of trips) { const d = days.get(t.sd); if (d) d.gross += t.pnlK; }
  const frequency = [{ label: "하루 1~5건", days: 0, net: 0 }, { label: "하루 6~20건", days: 0, net: 0 }, { label: "하루 21건 이상", days: 0, net: 0 }];
  for (const d of days.values()) { const group = frequency[d.count <= 5 ? 0 : d.count <= 20 ? 1 : 2]; group.days++; group.net += d.gross - d.fee; }
  const episodes = [{ label: "추가매수 없음", count: 0, wins: 0, net: 0 }, { label: "보유 중 추가매수", count: 0, wins: 0, net: 0 }, { label: "평균단가 아래 추가매수", count: 0, wins: 0, net: 0 }];
  let excludedStocks = 0, openEpisodes = 0, ambiguousEpisodes = 0;
  for (const stock of stocks) {
    if (stock.events.some(e => e.t !== 0)) { excludedStocks++; continue; }
    const daily = new Map<number, { buyQ: number; sellQ: number; buyNative: number; buyKRW: number; sellKRW: number; fees: number }>();
    let invalid = false;
    for (const t of stock.trades) {
      if (!(t.q > 0 && t.p > 0) || (t.s !== 0 && t.s !== 1) || (stock.cur === "USD" && !(t.fx && t.fx > 0))) { invalid = true; break; }
      const day = daily.get(t.d) ?? { buyQ: 0, sellQ: 0, buyNative: 0, buyKRW: 0, sellKRW: 0, fees: 0 };
      const amount = t.q * t.p * (stock.cur === "USD" ? t.fx! : 1);
      if (t.s === 0) { day.buyQ += t.q; day.buyNative += t.q * t.p; day.buyKRW += amount; } else { day.sellQ += t.q; day.sellKRW += amount; }
      day.fees += (t.fe ?? 0) + (t.tx ?? 0); daily.set(t.d, day);
    }
    const ordered = [...daily.entries()].sort((a, b) => a[0] - b[0]);
    let check = 0;
    for (const [, day] of ordered) { check += day.buyQ - day.sellQ; if (check < -1e-7) invalid = true; }
    if (invalid) { excludedStocks++; continue; }
    let pos = 0, basis = 0, net = 0, added = false, lower = false, ambiguous = false;
    for (const [, day] of ordered) {
      net += day.sellKRW - day.buyKRW - day.fees;
      if (day.buyQ > 0 && day.sellQ > 0) ambiguous = true;
      if (!ambiguous) {
        if (day.buyQ > 0) {
          if (pos > 1e-7) { added = true; if (day.buyNative / day.buyQ < basis / pos) lower = true; }
          basis += day.buyNative;
        } else if (day.sellQ > 0) basis -= basis / pos * day.sellQ;
      }
      pos += day.buyQ - day.sellQ;
      if (pos <= 1e-7) {
        if (ambiguous) ambiguousEpisodes++;
        else {
          const group = episodes[added ? 1 : 0]; group.count++; group.wins += Number(net > 0); group.net += net;
          if (lower) { const g = episodes[2]; g.count++; g.wins += Number(net > 0); g.net += net; }
        }
        pos = 0; basis = 0; net = 0; added = false; lower = false; ambiguous = false;
      }
    }
    if (pos > 1e-7) openEpisodes++;
  }
  const wins = trips.filter(t => t.pnlK > 0), losses = trips.filter(t => t.pnlK < 0);
  const profit = wins.reduce((s, t) => s + t.pnlK, 0), loss = -losses.reduce((s, t) => s + t.pnlK, 0);
  const worst = losses.reduce((m, t) => Math.max(m, -t.pnlK), 0);
  const holding = [{ label: "당일", count: 0, pnl: 0 }, { label: "1~7일", count: 0, pnl: 0 }, { label: "8일 이상", count: 0, pnl: 0 }];
  for (const t of trips) { const g = holding[t.hold === 0 ? 0 : t.hold <= 7 ? 1 : 2]; g.count++; g.pnl += t.pnlK; }
  return { frequency, episodes, excludedStocks, openEpisodes, ambiguousEpisodes, holding, profit, loss, worst, wins: wins.length, losses: losses.length, averageWin: wins.length ? profit / wins.length : null, averageLoss: losses.length ? loss / losses.length : null, profitFactor: loss ? profit / loss : null, worstAsProfitPct: profit ? 100 * worst / profit : null };
}
export function buildFrequencyReview(stocks:{trades:{d:number;fe?:number;tx?:number}[]}[],trips:{sd:number;pnlK:number}[],today:string){
 const cutoff=Number(today.replaceAll("-","")),days=new Map<number,{day:number;count:number;gross:number;fee:number;net:number}>();
 for(const stock of stocks)for(const trade of stock.trades){if(trade.d>cutoff)continue;const row=days.get(trade.d)??{day:trade.d,count:0,gross:0,fee:0,net:0};row.count++;row.fee+=(trade.fe??0)+(trade.tx??0);days.set(trade.d,row);}
 for(const trip of trips){const row=days.get(trip.sd);if(row)row.gross+=trip.pnlK;}
 const groups=["하루 1~5건","하루 6~20건","하루 21건 이상"].map(label=>({label,rows:[] as {date:string;count:number;gross:number;fee:number;net:number}[],days:0,net:0,fee:0,averageNet:null as number|null,averageFee:null as number|null}));
 for(const row of days.values()){const d=String(row.day);const group=groups[row.count<=5?0:row.count<=20?1:2],net=row.gross-row.fee;group.rows.push({date:d.slice(0,4)+"-"+d.slice(4,6)+"-"+d.slice(6),count:row.count,gross:row.gross,fee:row.fee,net});group.days++;group.net+=net;group.fee+=row.fee;}
 for(const group of groups){group.rows.sort((a,b)=>b.date.localeCompare(a.date));if(group.days){group.averageNet=group.net/group.days;group.averageFee=group.fee/group.days;}}
 return groups;
}
export const privateHabitsScript = "const buildFrequencyReview="+buildFrequencyReview.toString()+";\n"+"const analyzeTradingHabits=" + analyzeTradingHabits.toString() + ";\n" + String.raw`
document.addEventListener('DOMContentLoaded',()=>{
 if(typeof renderReport!=='function'||typeof getA!=='function')return;
 const original=renderReport;
 const node=(tag,value)=>{const el=document.createElement(tag);el.textContent=String(value);return el;};
 const won=n=>(n>0?'+':n<0?'-':'')+Math.round(Math.abs(n)).toLocaleString('ko-KR')+'원';
 function paint(){
  const host=document.getElementById('reportBody');if(!host)return;document.getElementById('privateHabits')?.remove();
  const result=analyzeTradingHabits(S.ins,getA().trips),section=node('section','');section.id='privateHabits';section.className='panel';section.style.margin='0 0 24px';
  section.append(node('h2','내 매매 습관 분석'),node('p','전체 결제 내역 기준 · ⓘ를 누르면 설명을 볼 수 있습니다.'));
  const table=(title,columns,rows)=>{section.append(node('h3',title));const wrap=node('div','');wrap.style.overflowX='auto';const t=node('table','');const head=node('tr','');for(const c of columns)head.append(node('th',c));t.append(head);for(const values of rows){const tr=node('tr','');for(const v of values)tr.append(node('td',v));t.append(tr);}wrap.append(t);section.append(wrap);};
  const cutoff=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),frequency=buildFrequencyReview(S.ins,getA().trips,cutoff);
  table('거래가 잦은 날의 성과',['결제일 체결내역 건수','일수','하루 평균 손익','하루 평균 비용'],frequency.map(g=>[g.label,g.days+'일',g.averageNet===null?'표본 없음':won(g.averageNet),g.averageFee===null?'표본 없음':won(-g.averageFee)]));
  const note=node('p','하루 평균 손익 = FIFO 실현손익 − 수수료·세금. 배당·평가손익 제외. 비용은 손익에 이미 반영됐으며, 별도로 한 번 더 빼지 않습니다.');note.className='frequency-caption';section.append(note);
  const dates=node('details','');dates.className='frequency-dates';dates.append(node('summary','거래 빈도별 날짜와 복기 보기'));
  for(const group of frequency){const box=node('section',''),heading=node('h4',group.label+' · '+group.days+'일');box.append(heading);if(!group.days){box.append(node('p','이 구간에 해당하는 날짜가 없습니다.'));dates.append(box);continue;}const list=node('div',''),more=node('button','날짜 더 보기');more.type='button';more.className='frequency-more';let visible=0;function show(){const next=Math.min(visible+20,group.rows.length);for(const day of group.rows.slice(visible,next)){const b=node('button','');b.type='button';b.className='frequency-date';b.setAttribute('aria-label',day.date+' 복기 열기');b.append(node('strong',day.date),node('span',day.count+'건 · 손익 '+won(day.net)),node('small','비용 '+won(-day.fee)+' · 복기 열기'));b.onclick=()=>window.dispatchEvent(new CustomEvent('invest-open-journal',{detail:{date:day.date}}));list.append(b);}visible=next;more.hidden=visible>=group.rows.length;more.textContent='날짜 더 보기 · 남은 '+(group.rows.length-visible)+'일';}more.onclick=show;show();box.append(list,more);dates.append(box);}
  dates.append(node('p','결제일은 실제 매매일과 다를 수 있고, 체결 내역 건수는 주문 횟수와 다를 수 있습니다. 구간별 투자금과 시장 상황이 달라 거래 빈도가 성과의 원인이라고 단정할 수 없습니다.'));section.append(dates);

  table('추가매수 후 청산 결과',['청산 완료 구간','구간 수','수익 구간 비율','평균 순매매 차액'],result.episodes.map(g=>[g.label,g.count+'개',g.count?(100*g.wins/g.count).toFixed(1)+'%':'—',g.count?won(g.net/g.count):'표본 없음']));
  table('작은 이익과 큰 손실의 관계',['항목','결과'],[['이익 FIFO 분할 매칭',result.wins+'개 · 평균 '+(result.averageWin===null?'—':won(result.averageWin))],['손실 FIFO 분할 매칭',result.losses+'개 · 평균 '+(result.averageLoss===null?'—':won(-result.averageLoss))],['총이익 / 총손실',result.profitFactor===null?'손실 표본 없음':result.profitFactor.toFixed(2)+'배'],['가장 큰 손실 매칭 / 전체 이익 합계',result.worstAsProfitPct===null?'이익 표본 없음':result.worstAsProfitPct.toFixed(1)+'%']]);
  table('보유 기간별 결과',['보유 기간','FIFO 매칭 수','매칭당 평균 손익'],result.holding.map(g=>[g.label,g.count+'개',g.count?won(g.pnl/g.count):'표본 없음']));
  section.append(node('p','비교 제외: '+result.excludedStocks+'종목 · 순서 불명 '+result.ambiguousEpisodes+'구간 · 미청산 '+result.openEpisodes+'구간'));
  host.prepend(section);
 }
 renderReport=function(){original();paint();};
 const style=node('style','#privateHabits .frequency-dates{border:1px solid #e3eaf3;border-radius:9px;padding:12px;margin:14px 0 20px}#privateHabits .frequency-dates summary{font-size:14px;color:#526985;cursor:pointer}#privateHabits .frequency-dates h4{font-size:14px;margin:18px 0 8px}#privateHabits .frequency-date{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;width:100%;box-sizing:border-box;text-align:left;padding:12px 0;background:none;border:0;border-bottom:1px solid #e4ebf4;font:inherit;font-size:13px;color:#263c5a;cursor:pointer}#privateHabits .frequency-date small{color:#738197}#privateHabits .frequency-date:focus-visible{outline:2px solid #3182f6}#privateHabits .frequency-more{font:inherit;font-size:13px;padding:8px 10px;margin-top:10px;border:1px solid #dce3ec;border-radius:7px;background:white;color:#526985;cursor:pointer}#privateHabits .frequency-more[hidden]{display:none}#privateHabits h3{margin:24px 0 12px}#privateHabits p{font-size:14px;line-height:1.7;margin:12px 0;color:#58687b}#privateHabits table{width:100%;min-width:380px;border-collapse:collapse;font-size:14px}#privateHabits th,#privateHabits td{text-align:left;padding:12px 8px;border-bottom:1px solid #e5eaf0;white-space:nowrap}');document.head.append(style);paint();
},{once:true});`;
