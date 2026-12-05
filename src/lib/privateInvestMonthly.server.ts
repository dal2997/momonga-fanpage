import "server-only";
export const privateMonthlyReviewScript = String.raw`
document.addEventListener('DOMContentLoaded',()=>{
 if(typeof renderMonthly!=='function'||typeof getA!=='function')return;
 const drafts=new Map(),pending=new Map();let counter=0,paintRun=0;
 const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;};
 window.addEventListener('invest-backup-check',e=>{if([...drafts.values()].some(d=>d.dirty||d.saving))e.preventDefault();});
 const empty=()=>({reason:'',well:'',improve:'',nextRule:'',followup:'',adherence:'unset'});
 const currentMonth=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date());
 function request(method,month,body){return new Promise((resolve,reject)=>{const id=String(++counter),timer=setTimeout(()=>{pending.delete(id);reject(new Error('연결 시간이 초과됐습니다. 작성 내용은 이 화면에 남아 있습니다.'));},25000);pending.set(id,{resolve,reject,timer});parent.postMessage({type:'invest-review-request',id,method,month,body},'*');});}
 window.addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='invest-review-response')return;const p=pending.get(e.data.id);if(!p)return;pending.delete(e.data.id);clearTimeout(p.timer);if(e.data.ok)p.resolve(e.data.body);else p.reject(new Error(e.data.body?.error||'저장소 연결에 실패했습니다.'));});
 function snapshot(month){const a=getA(),key=month.replace('-','.'),trips=a.trips.filter(t=>String(t.sd).slice(0,6)===month.replace('-',''));
  const pnl=a.mon[key]||0,fee=a.monFee[key]||0,dividend=a.monDiv[key]||0;
  const dates=typeof S!=='undefined'?S.ins.flatMap(s=>s.trades.map(t=>t.d)):[];const last=dates.length?String(dates.reduce((m,d)=>Math.max(m,d),0)):'';
  return {pnl,fee,dividend,net:pnl+dividend-fee,matchCount:trips.length,wins:trips.filter(t=>t.pnlK>0).length,averageHold:trips.length?trips.reduce((s,t)=>s+t.hold,0)/trips.length:null,lastDate:last.length===8?last.slice(0,4)+'-'+last.slice(4,6)+'-'+last.slice(6):null};
 }
 const original=renderMonthly;
 function paint(){
  const host=document.getElementById('monthlyBody');if(!host)return;
  const run=++paintRun,select=host.querySelector('#monSel');if(!select)return;
  const month=select.value.replace('.','-');if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))return;
  document.getElementById('privateMonthlyReview')?.remove();
  // The old report assumed fixed trading rules that the owner never configured.
  for(const p of host.querySelectorAll('.panel p'))if(p.textContent.includes('건 청산, 승률'))p.parentElement.remove();
  for(const h of host.querySelectorAll('h2')){if(h.textContent.includes('최악 거래'))h.textContent='손실이 큰 FIFO 매칭';else if(h.textContent.includes('최고 거래'))h.textContent='이익이 큰 FIFO 매칭';}
  const subtitle=host.querySelector('.dsub');if(subtitle)subtitle.textContent='선택한 달 결제 기준 · FIFO 분할 매칭 집계';
  for(const h of host.querySelectorAll('h2')){const loss=h.textContent==='손실이 큰 FIFO 매칭',win=h.textContent==='이익이 큰 FIFO 매칭';if(!loss&&!win)continue;let next=h.nextElementSibling,kept=0;while(next&&next.tagName!=='H2'){const following=next.nextElementSibling;if(next.classList.contains('rcard')){if(!next.querySelector(loss?'.rcpnl.neg':'.rcpnl.pos'))next.remove();else kept++;}next=following;}if(!kept){const note=node('p',loss?'이 달에는 손실 매칭이 없습니다.':'이 달에는 이익 매칭이 없습니다.');h.after(note);}}
  let state=drafts.get(month);if(!state){state={notes:empty(),version:0,loaded:false,dirty:false,revision:0,saved:null,previous:null,saving:false};drafts.set(month,state);}
  const section=node('section');section.id='privateMonthlyReview';section.className='panel';
  section.append(node('h2',month.replace('-','년 ')+'월 복기'));
  const caption=node('p',month>=currentMonth()?'진행 중인 달입니다. 현재까지의 내용으로 저장합니다.':'그 달의 판단과 다음 달에 지킬 규칙을 남겨보세요.');caption.className='review-caption';section.append(caption);
  const current=snapshot(month);if(current.matchCount===0)section.append(node('p','이 달에는 청산 매칭이 없습니다. 배당·비용 또는 메모만 저장할 수 있습니다.'));
  if(current.pnl+current.dividend>0&&current.net<0)section.append(node('p','거래 비용을 반영하면서 순성과가 손실로 바뀌었습니다.'));
  const prior=node('div');prior.className='review-prior';section.append(prior);
  const status=node('p','저장한 기록을 확인하는 중…');status.className='review-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const form=node('form');const inputs={};
  for(const [key,title,hint] of [['reason','이번 달 매수 이유','무엇을 기대하고 매수했나요?'],['well','잘한 점','다음에도 유지할 행동'],['improve','아쉬운 점','결과보다 판단과 행동을 적어보세요.'],['nextRule','다음 달 규칙','지켰는지 확인할 수 있는 규칙 한 가지']]){
   const label=node('label',title),input=node('textarea');input.id='review-'+key;label.htmlFor=input.id;input.rows=2;input.maxLength=2000;input.placeholder=hint;input.value=state.notes[key];inputs[key]=input;form.append(label,input);
   input.addEventListener('input',()=>{state.notes[key]=input.value;state.dirty=true;state.revision++;status.textContent='저장하지 않은 변경이 있습니다.';});
  }
  const follow=node('div');form.append(follow);
  function priorView(){prior.replaceChildren();follow.replaceChildren();const rule=state.previous?.notes?.nextRule;
   if(!rule){prior.hidden=true;return;}prior.hidden=false;prior.append(node('strong','지난달에 정한 규칙'),node('p',rule));
   const label=node('label','이번 달에는 지켰나요?'),adherence=node('select');label.htmlFor='review-adherence';adherence.id='review-adherence';
   for(const [value,text] of [['unset','아직 평가하지 않음'],['yes','지켰음'],['partial','일부 지켰음'],['no','지키지 못했음']]){const option=node('option',text);option.value=value;adherence.append(option);}adherence.value=state.notes.adherence;
   const noteLabel=node('label','규칙을 돌아보며'),note=node('textarea');noteLabel.htmlFor='review-followup';note.id='review-followup';note.rows=2;note.maxLength=2000;note.value=state.notes.followup;
   adherence.onchange=()=>{state.notes.adherence=adherence.value;state.dirty=true;state.revision++;status.textContent='저장하지 않은 변경이 있습니다.';};note.oninput=()=>{state.notes.followup=note.value;state.dirty=true;state.revision++;status.textContent='저장하지 않은 변경이 있습니다.';};follow.append(label,adherence,noteLabel,note);
  }
  const actions=node('div');actions.className='review-actions';const save=node('button','복기 저장');save.type='submit';save.disabled=!state.loaded||state.saving;actions.append(save);
  const retry=node('button','기록 다시 읽기');retry.type='button';retry.hidden=true;actions.append(retry);form.append(actions);section.append(form,status);
  const savedBox=node('details');savedBox.className='review-saved';section.append(savedBox);
  function savedView(){savedBox.replaceChildren();if(!state.saved){savedBox.hidden=true;return;}savedBox.hidden=false;const s=state.saved.snapshot;const time=new Date(state.saved.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});savedBox.append(node('summary','저장 당시 집계 · '+time));savedBox.append(node('p','순성과 '+dispK(s.net)+' · 청산 매칭 '+s.matchCount+'개 · 마지막 거래 '+(s.lastDate||'없음')));savedBox.append(node('p','각 저장 시점의 앱 집계입니다. 이후 데이터가 보정되면 현재 숫자와 다를 수 있습니다.'));}
  const archive=node('div');archive.className='review-archive';section.append(archive);
  function archiveView(items){archive.replaceChildren();if(!items?.length)return;archive.append(node('span','저장한 달 '));for(const item of items){if(item.month===month)continue;const b=node('button',item.month);b.type='button';b.onclick=()=>{selMon=item.month.replace('-','.');renderMonthly();};archive.append(b);}}
  const grid=host.querySelector('.sgrid');if(grid)grid.after(section);else select.after(section);
  async function load(){retry.hidden=true;save.disabled=true;status.textContent='저장한 기록을 확인하는 중…';
   try {const body=await request('GET',month);if(run!==paintRun)return;state.previous=body.previous;
    if(!state.dirty){state.notes=body.current?{...body.current.notes}:empty();for(const k of Object.keys(inputs))inputs[k].value=state.notes[k];state.version=body.current?.version||0;state.saved=body.current;}
    else if(!state.loaded){state.version=body.current?.version||0;state.saved=body.current;}
    state.loaded=true;priorView();savedView();archiveView(body.archive);status.textContent=state.dirty?'저장하지 않은 변경이 있습니다.':state.saved?'저장한 복기를 불러왔습니다.':'아직 저장한 복기가 없습니다.';save.disabled=state.saving;
   } catch(e){if(run!==paintRun)return;status.textContent=e.message;retry.hidden=false;save.disabled=!state.loaded;}
  }
  retry.onclick=()=>{void load();};
  form.onsubmit=async e=>{e.preventDefault();if(!state.loaded||state.saving)return;state.saving=true;save.disabled=true;const revision=state.revision;status.textContent='저장 중…';
   try{const body=await request('PUT',month,{month,version:state.version,notes:{...state.notes},snapshot:snapshot(month)});state.saved=body.current;state.version=body.current.version;state.dirty=state.revision!==revision;
    if(run===paintRun){savedView();status.textContent=state.dirty?'저장했습니다. 이후 수정한 내용은 한 번 더 저장해주세요.':'저장했습니다. 다음에 앱을 열어도 다시 볼 수 있습니다.';}
   }catch(error){if(run===paintRun)status.textContent=error.message;}finally{state.saving=false;if(run===paintRun)save.disabled=false;}
  };
  priorView();savedView();if(state.loaded){status.textContent=state.dirty?'저장하지 않은 변경이 있습니다.':'저장한 복기';save.disabled=state.saving;}if(!state.saving)void load();
 }
 renderMonthly=function(){original();paint();};
 window.addEventListener('beforeunload',e=>{if([...drafts.values()].some(s=>s.dirty)){e.preventDefault();e.returnValue='';}});
 const style=node('style','#privateMonthlyReview{margin:16px 0 24px}#privateMonthlyReview h2{margin:0 0 8px}#privateMonthlyReview p{line-height:1.6;overflow-wrap:anywhere}#privateMonthlyReview .review-caption{font-size:14px;color:#65758a;margin:0 0 18px}#privateMonthlyReview label{display:block;font-size:14px;font-weight:600;margin:16px 0 7px}#privateMonthlyReview textarea,#privateMonthlyReview select{box-sizing:border-box;width:100%;font-family:inherit;font-size:16px;line-height:1.6;padding:11px 12px;border:1px solid #cbd5e1;border-radius:9px;color:#191f28;background:#fff;resize:vertical}#privateMonthlyReview textarea:focus{outline:2px solid #3182f6;outline-offset:1px}#privateMonthlyReview .review-prior{background:#f3f6fa;border-radius:10px;padding:14px}#privateMonthlyReview .review-prior p{white-space:pre-wrap;margin:8px 0 0}.review-actions{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 8px}.review-actions button{font:inherit;border:0;border-radius:9px;padding:12px 18px;cursor:pointer}.review-actions button[type=submit]{background:#3182f6;color:white}.review-actions button:disabled{opacity:.5;cursor:default}.review-status{font-size:14px;color:#526479}.review-saved{font-size:13px;margin-top:16px}.review-saved summary{cursor:pointer}.review-archive{font-size:13px;margin-top:16px}.review-archive button{font:inherit;background:none;border:1px solid #d5dde8;border-radius:6px;padding:5px 8px;margin:3px;cursor:pointer}');document.head.append(style);
 if(document.getElementById('monSel'))paint();
},{once:true});`;
