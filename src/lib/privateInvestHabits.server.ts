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
export const privateHabitsScript = "const analyzeTradingHabits=" + analyzeTradingHabits.toString() + ";\n" + String.raw`
document.addEventListener('DOMContentLoaded',()=>{
 if(typeof renderReport!=='function'||typeof getA!=='function')return;
 const original=renderReport;
 const node=(tag,value)=>{const el=document.createElement(tag);el.textContent=String(value);return el;};
 const won=n=>(n>0?'+':n<0?'-':'')+Math.round(Math.abs(n)).toLocaleString('ko-KR')+'원';
 function paint(){
  const host=document.getElementById('reportBody');if(!host)return;document.getElementById('privateHabits')?.remove();
  const result=analyzeTradingHabits(S.ins,getA().trips),section=node('section','');section.id='privateHabits';section.className='panel';section.style.margin='0 0 24px';
  section.append(node('h2','내 매매 습관 분석'),node('p','불러온 전체 결제 내역 기준 · 숫자가 함께 움직이는 관계를 비교하며, 매매 이유나 원인을 단정하지 않습니다.'));
  const table=(title,columns,rows)=>{section.append(node('h3',title));const wrap=node('div','');wrap.style.overflowX='auto';const t=node('table','');const head=node('tr','');for(const c of columns)head.append(node('th',c));t.append(head);for(const values of rows){const tr=node('tr','');for(const v of values)tr.append(node('td',v));t.append(tr);}wrap.append(t);section.append(wrap);};
  table('거래가 잦은 날의 성과',['결제일 체결내역 건수','일수','하루 평균 손익'],result.frequency.map(g=>[g.label,g.days+'일',g.days?won(g.net/g.days):'표본 없음']));
  section.append(node('p','건수는 주문 수가 아닌 체결내역 행 수입니다. 손익은 해당 결제일 FIFO 손익에서 그날의 매수·매도 비용을 차감한 값이며 배당은 제외합니다. 투자금 차이를 보정한 수익률은 아닙니다.'));
  table('추가매수 후 청산 결과',['청산 완료 구간','구간 수','수익 구간 비율','평균 순매매 차액'],result.episodes.map(g=>[g.label,g.count+'개',g.count?(100*g.wins/g.count).toFixed(1)+'%':'—',g.count?won(g.net/g.count):'표본 없음']));
  section.append(node('p','구간은 매수 시작부터 수량이 0이 될 때까지입니다. 같은 결제일 매수만 여러 번이면 합산하며, 서로 다른 결제일의 추가매수를 비교합니다. 평균단가 아래 추가매수는 보유 평균매수가보다 낮게 추가한 경우이며, 보유 중 추가매수 그룹에도 포함됩니다. 매수·매도 당시 환율로 환산해 비용을 뺀 차액으로, 기존 FIFO 손익과 다를 수 있습니다. 배당은 제외합니다.'));
  section.append(node('p','같은 결제일에 매수·매도가 섞여 순서를 알 수 없는 '+result.ambiguousEpisodes+'구간은 제외합니다. 계산 제외 '+result.excludedStocks+'종목: 분할·입출고 등 비매매 수량 변동 또는 기록 누락·환율 부족. 아직 보유 중인 '+result.openEpisodes+'구간은 결과 비교에서 제외합니다. 5개 미만 표본은 결과 해석이 제한됩니다.'));
  table('작은 이익과 큰 손실의 관계',['항목','결과'],[['이익 FIFO 분할 매칭',result.wins+'개 · 평균 '+(result.averageWin===null?'—':won(result.averageWin))],['손실 FIFO 분할 매칭',result.losses+'개 · 평균 '+(result.averageLoss===null?'—':won(-result.averageLoss))],['총이익 / 총손실',result.profitFactor===null?'손실 표본 없음':result.profitFactor.toFixed(2)+'배'],['가장 큰 손실 매칭 / 전체 이익 합계',result.worstAsProfitPct===null?'이익 표본 없음':result.worstAsProfitPct.toFixed(1)+'%']]);
  section.append(node('p','FIFO 분할 매칭은 매수 물량과 매도 물량을 나눈 계산 단위입니다. 한 번의 주문이나 매매 횟수와 다르며, 이 비교의 손익은 거래 비용 차감 전입니다.'));
  table('보유 기간별 결과',['보유 기간','FIFO 매칭 수','매칭당 평균 손익'],result.holding.map(g=>[g.label,g.count+'개',g.count?won(g.pnl/g.count):'표본 없음']));
  section.append(node('p','보유 기간은 달력 기준 일수입니다. 이 분석은 관찰된 내역의 비교이며 다음 거래의 수익을 예측하지 않습니다.'));
  host.prepend(section);
 }
 renderReport=function(){original();paint();};
 const style=node('style','#privateHabits h3{margin:24px 0 12px}#privateHabits p{font-size:14px;line-height:1.7;margin:12px 0;color:#58687b}#privateHabits table{width:100%;min-width:380px;border-collapse:collapse;font-size:14px}#privateHabits th,#privateHabits td{text-align:left;padding:12px 8px;border-bottom:1px solid #e5eaf0;white-space:nowrap}');document.head.append(style);paint();
},{once:true});`;
