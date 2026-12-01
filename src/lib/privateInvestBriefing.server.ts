import "server-only";

export function buildInvestmentBriefing(data: { INS: unknown[][]; TR: number[][] }, analysis: { mon: Record<string, number>; monFee: Record<string, number>; monDiv: Record<string, number> }, now = Date.now()) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
  const month = today.slice(0, 7).replace("-", ".");
  const maxDay = Number(today.replaceAll("-", ""));
  const rows = data.TR.filter(r => r[0] <= maxDay);
  const lastDay = rows.reduce((max, row) => Math.max(max, row[0]), 0);
  const recent = rows.filter(r => r[0] === lastDay);
  let buy = 0, sell = 0;
  const movement = new Map<number, { name: string; quantity: number; amount: number }>();
  for (const row of recent) {
    const amount = row[3] * row[4] * (row[5] ?? 1);
    if (row[1] === 0) buy += amount; else sell += amount;
    const item = movement.get(row[2]) ?? { name: String(data.INS[row[2]]?.[1] ?? "종목"), quantity: 0, amount: 0 };
    item.quantity += (row[1] === 0 ? 1 : -1) * row[3]; item.amount += amount; movement.set(row[2], item);
  }
  const pnl = analysis.mon[month] ?? 0, fee = analysis.monFee[month] ?? 0, dividend = analysis.monDiv[month] ?? 0;
  return { today, month, lastDay, count: recent.length, buy, sell, pnl, fee, dividend, net: pnl + dividend - fee, movement: [...movement.values()].filter(x => Math.abs(x.quantity) > 0.0000001).sort((a, b) => b.amount - a.amount).slice(0, 4) };
}

export const privateBriefingScript = "const buildInvestmentBriefing=" + buildInvestmentBriefing.toString() + ";\n" + String.raw`
document.addEventListener('DOMContentLoaded',()=>{
 if(typeof getA!=='function'||typeof renderDash!=='function'||typeof EMBED==='undefined')return;
 let quotes=[],loading=false,failed=false,requested=false;
 const text=(tag,value)=>{const el=document.createElement(tag);el.textContent=String(value);return el;};
 const date=value=>{const s=String(value);return s.slice(0,4)+'.'+s.slice(4,6)+'.'+s.slice(6);};
 const money=value=>(value<0?'-':value>0?'+':'')+Math.round(Math.abs(value)).toLocaleString('ko-KR')+'원';
 const original=renderDash;
 function paint(){
  const host=document.getElementById('dashBody');if(!host)return;
  document.getElementById('privateBriefing')?.remove();
  const section=document.createElement('section');section.id='privateBriefing';section.className='panel';section.style.margin='0 0 24px';
  const data=S.manualData?{INS:S.ins.map(s=>[s.code,s.name,s.cur]),TR:S.ins.flatMap((s,i)=>s.trades.map(t=>[t.d,t.s,i,t.q,t.p,t.fx,t.fe,t.tx]))}:EMBED;
  const b=buildInvestmentBriefing(data,getA());
  section.append(text('h2','오늘의 투자 브리핑'),text('p',b.today+' · 거래는 결제 완료 내역 기준'));
  const grid=document.createElement('div');grid.className='briefing-grid';
  const card=(label,value,note)=>{const c=document.createElement('div');c.className='briefing-card';c.append(text('small',label),text('strong',value),text('p',note));grid.append(c);};
  card('이번 달 순 실현 성과',money(b.net),b.month+' · 실현손익 + 세전 배당 - 수수료·세금. 평가손익 제외');
  card('최근 결제일 거래',b.count.toLocaleString('ko-KR')+'건',b.lastDay?date(b.lastDay)+' · 오늘 체결 내역과 다를 수 있습니다.':'결제 거래 없음');
  card('최근 결제일 매수 금액',money(b.buy).replace(/^\+/,''),'체결 금액 · 원화 환산 · 비용 제외');
  card('최근 결제일 매도 금액',money(b.sell).replace(/^\+/,''),'체결 금액 · 원화 환산 · 비용 제외');
  section.append(grid);
  const detail=text('p','이번 달 실현손익 '+money(b.pnl)+' · 배당 '+money(b.dividend)+' · 비용 '+money(-b.fee));section.append(detail);
  section.append(text('h3','최근 매매에 따른 수량 변화'));
  if(!b.movement.length)section.append(text('p','해당 결제일의 순 매매 수량 변화가 없습니다.'));
  for(const item of b.movement)section.append(text('p',item.name+' · '+(item.quantity>0?'+':'')+item.quantity.toLocaleString('ko-KR',{maximumFractionDigits:6})+'주'));
  section.append(text('small','거래금액이 큰 종목 최대 4개 · 입출고·분할·증여를 제외한 매매 수량 변화입니다.'));
  section.append(text('h3','현재 시장 지표'));
  const market=document.createElement('div');market.className='briefing-grid';
  for(const id of ['kospi','sp500','nasdaq','vix','usdkrw','us10y']){
   const def=MarketData.indicators.find(x=>x.id===id),q=quotes.find(x=>x.id===id&&x.ok&&Number.isFinite(x.value)&&Number.isFinite(x.asOf));
   const c=document.createElement('div');c.className='briefing-card';c.append(text('small',def.name));
   c.append(text('strong',q?q.value.toLocaleString('ko-KR',{maximumFractionDigits:def.digits})+' '+def.unit:'—'));
   if(q){
    const delta=def.unit==='%'?q.change:q.changePct;
    c.append(text('p',Number.isFinite(delta)?'전 거래일 대비 '+(delta>0?'+':'')+delta.toFixed(2)+(def.unit==='%'?'%p':'%'):'전 거래일 비교 없음'));
    const stamp=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(q.asOf));
    c.append(text('small',(failed||q.failed||q.cached?'새 조회 실패 · 저장값 · ':Date.now()-q.asOf>18*3600000?'최근 거래 기준 · ':'제공 시각 · ')+stamp+' KST'));
   }else c.append(text('p',loading?'조회 중…':'조회 불가'));
   market.append(c);
  }
  section.append(market,text('p','시장 지표는 현재 제공값이며, 위 결제일 당시의 시장 상황을 뜻하지 않습니다. 출처: Yahoo Finance. 지연·휴장 값이 포함될 수 있습니다.'));
  const refresh=text('button',loading?'조회 중…':'시장 새로고침');refresh.className='btn';refresh.disabled=loading;refresh.onclick=load;
  const more=text('button','시장 자세히 보기');more.className='btn';more.onclick=()=>switchTab('market');section.append(refresh,more);
  const meta=EMBED.SYNC;
  if(meta)section.append(text('small','거래 수집: '+new Date(meta.syncedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 미결제 '+Number(meta.pendingCount||0)+'건 제외'+(meta.collectorStatus==='failed'?' · 최근 자동 수집 실패, 이전 정상 데이터 표시':'')));
  host.prepend(section);
 }
 async function load(){
  if(loading)return;loading=true;failed=false;paint();const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),25000);
  try{const r=await fetch('./api/market',{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error();const body=await r.json();if(!Array.isArray(body.items))throw Error();quotes=body.items;failed=quotes.some(q=>!q.ok);}catch{failed=true;}finally{clearTimeout(timer);loading=false;paint();}
 }
 const css=text('style','.briefing-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin:16px 0}.briefing-card{background:#f6f8fa;border-radius:14px;padding:14px;min-width:0}.briefing-card strong{display:block;font-size:18px;margin:8px 0;overflow-wrap:anywhere}.briefing-card small{color:#65758a}.briefing-card p{font-size:12px;line-height:1.5;margin:6px 0}#privateBriefing>small{display:block;color:#65758a;line-height:1.6;margin-top:10px}#privateBriefing>p{line-height:1.65;font-size:13px}#privateBriefing .btn{margin:8px 8px 0 0}');document.head.append(css);
 renderDash=function(){original();paint();};
 paint();if(!requested){requested=true;load();}
},{once:true});`;
