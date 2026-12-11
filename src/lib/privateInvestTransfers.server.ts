import "server-only";
/** Non-cash withdrawals are not sales. Keep their quantity separate from trade rows. */
export function patchTransferOutDocument(html:string){
 const replace=(from:string,to:string,count=1)=>{if(html.split(from).length!==count+1)throw new Error('Transfer accounting source changed');html=html.split(from).join(to);};
 replace("const EVT_NAMES=['배당','분할·병합','이벤트 입고','단주대금'];","const EVT_NAMES=['배당','분할·병합','이벤트 입고','단주대금','주식 출고'];");
 replace("const EVT_COLORS=['#22a06b','#f5a623','#9b6ef3','#8b95a1'];","const EVT_COLORS=['#22a06b','#f5a623','#9b6ef3','#8b95a1','#8b95a1'];");
 const extra=".concat(st.events.filter(e=>e.t===4&&e.io===-1).map(e=>({k:'O',d:e.d,q:e.q})))";
 replace(".concat(sp.map(([d,r])=>({k:'S',d,r})));",".concat(sp.map(([d,r])=>({k:'S',d,r})))"+extra+";",2);
 replace(".concat(splits.map(([d,r])=>({k:'S',d,r})));",".concat(splits.map(([d,r])=>({k:'S',d,r})))"+extra+";");
 replace("if(ev.k==='S'){pos*=ev.r;if(ev.r)avg/=ev.r;continue;}","if(ev.k==='S'){pos*=ev.r;if(ev.r)avg/=ev.r;continue;}if(ev.k==='O'){pos=Math.max(0,pos-ev.q);if(!pos)avg=0;continue;}",2);
 replace("if(ev.k==='S'){for(const b of buyq){b[0]*=ev.r;b[1]/=ev.r;}pos*=ev.r;continue;}","if(ev.k==='S'){for(const b of buyq){b[0]*=ev.r;b[1]/=ev.r;}pos*=ev.r;continue;}if(ev.k==='O'){let q=ev.q;while(q>1e-12&&buyq.length){const b=buyq[0],take=Math.min(q,b[0]);b[0]-=take;q-=take;if(b[0]<=1e-12)buyq.shift();}pos=Math.max(0,pos-ev.q);continue;}");
 replace("if(e.t===2)return `<div class=\"row\"><span>${EVT_NAMES[2]}</span><b>+${fmtN(e.q)}주</b></div>`;","if(e.t===4)return `<div class=\"row\"><span>주식 출고 · 매매손익 제외</span><b>−${fmtN(e.q)}주</b></div>`;if(e.t===2)return `<div class=\"row\"><span>${EVT_NAMES[2]}</span><b>+${fmtN(e.q)}주</b></div>`;");
 replace(".concat(sp2.map(([d,r])=>({k:'S',d,r})));",".concat(sp2.map(([d,r])=>({k:'S',d,r})))"+extra+";");
 replace("if(ev.k==='S'){for(const b of bq)b.rq*=ev.r;continue;}","if(ev.k==='S'){for(const b of bq)b.rq*=ev.r;continue;}if(ev.k==='O'){const total=bq.reduce((n,b)=>n+b.rq,0),ratio=total?Math.min(ev.q,total)/total:0;for(const b of bq)b.rq*=1-ratio;continue;}");
 return html;
}
