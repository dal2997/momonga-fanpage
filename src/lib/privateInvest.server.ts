import { patchTransferOutDocument } from "./privateInvestTransfers.server";
import "server-only";
import { privateJournalScript } from "./privateInvestJournal.server";
import { privateMonthlyReviewScript } from "./privateInvestMonthly.server";
import { privateMetricHelpScript } from "./privateInvestMetricHelp.server";
import { privateHabitsScript } from "./privateInvestHabits.server";
import { privateBriefingScript } from "./privateInvestBriefing.server";
import { fetchPrivateSnapshot, fetchPrivateMarket, injectPrivateSnapshot } from "./privateInvestSnapshot.server";
import { createClient } from "@supabase/supabase-js";

const APP_ORIGIN = "https://my-investment-review-fold7.amplecardinal8.chatgpt.site";
const PREFIX = "/s/invest/";
export const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
export function isPrivateInvestOwner(expected: string | undefined, actual: string | undefined) {
  return !!expected && !!actual && expected === actual;
}
export function privateDenied() {
  return new Response("Not found", { status: 404, headers: privateHeaders });
}
export async function authorizePrivateInvest(request: Request) {
  const owner = process.env.PRIVATE_INVEST_OWNER_USER_ID;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const match = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") ?? "");
  if (!owner || !url || !anon || !match) return false;
  try {
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await auth.auth.getUser(match[1]);
    return !error && isPrivateInvestOwner(owner, data.user?.id);
  } catch { return false; }
}
export async function fetchInvestAsset(asset: string) {
  const allowed = new Set(["/", "/phone.js", "/phone.css", "/market-data.js", "/market.js", "/market.css", "/api/market"]);
  if (!allowed.has(asset)) throw new Error("Unsupported asset");
  const token = process.env.PRIVATE_INVEST_SITE_TOKEN;
  if (!token) throw new Error("Private source unavailable");
  const result = await fetch(new URL(asset, APP_ORIGIN), {
    headers: { "OAI-Sites-Authorization": "Bearer " + token },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
  });
  if (!result.ok) throw new Error("Private source unavailable");
  return result;
}
export async function privateInvestDocument() {
  const names = ["/", "/phone.js", "/phone.css", "/market-data.js", "/market.js", "/market.css"];
  const values = await Promise.all(names.map(async name => (await fetchInvestAsset(name)).text()));
  const assets = new Map(names.map((name, index) => [name, values[index]]));
  let html = assets.get("/")!;
  const [snapshot, initialMarket] = await Promise.all([fetchPrivateSnapshot(), fetchPrivateMarket().catch(() => null)]);
  if (snapshot) { if(snapshot.EVT.some(row=>Array.isArray(row)&&row[2]===4))html=patchTransferOutDocument(html); html = injectPrivateSnapshot(html, snapshot); }
  // All financial data lives only in this authorized response, never in public/ or a client bundle.
  html = html.replace(/<link\b[^>]*rel=["'](?:manifest|icon)["'][^>]*>/gi, "");
  for (const name of ["phone.css", "market.css"]) {
    const tag = new RegExp('<link[^>]*href=["\\\']\\./' + name.replace('.', '\\.') + '["\\\'][^>]*>', 'g');
    html = html.replace(tag, () => "<style>" + assets.get("/" + name)!.replace(/<\/style/gi, "<\\/style") + "</style>");
  }
  for (const name of ["phone.js", "market-data.js", "market.js"]) {
    const tag = new RegExp('<script[^>]*src=["\\\']\\./' + name.replace('.', '\\.') + '["\\\'][^>]*>\\s*</script>', 'g');
    // Retain defer semantics: these two scripts depend on the app state declared in the body.
    const code = assets.get("/" + name)!.replace(/<\/script/gi, "<\\/script");
    const wrapped = name === "market-data.js" ? code : "document.addEventListener('DOMContentLoaded',()=>{" + code + "},{once:true});";
    html = html.replace(tag, () => "<script>" + wrapped + "</script>");
  }
  const initialMarketJSON = JSON.stringify(initialMarket).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const isolation = "(function(){const initialMarket=" + initialMarketJSON + ";" + String.raw`
    const memory=new Map();
    Object.defineProperty(window,'localStorage',{configurable:false,value:{getItem:k=>memory.get(String(k))??null,setItem:(k,v)=>{memory.set(String(k),String(v));},removeItem:k=>{memory.delete(String(k));},clear:()=>memory.clear(),key:i=>[...memory.keys()][i]??null,get length(){return memory.size;}}});
    if(initialMarket?.items){const seed={};for(const q of initialMarket.items)if(q.ok)seed[q.id]=q;memory.set('tt_market_v1',JSON.stringify(seed));}
    const pending=new Map();let counter=0;
    const original=window.fetch.bind(window);
    window.fetch=(input,options)=>{
      if(typeof input==='string'&&(input==='./api/market'||input==='api/market')){
       if(initialMarket?.items?.some(q=>q.ok)&&Date.now()-initialMarket.fetchedAt<120000)return Promise.resolve(new Response(JSON.stringify(initialMarket),{headers:{'Content-Type':'application/json'}}));
       return new Promise((resolve,reject)=>{
        const id=String(++counter),timer=setTimeout(()=>{pending.delete(id);reject(new Error('Market connection unavailable'));},25000);
        pending.set(id,{resolve,reject,timer});parent.postMessage({type:'invest-market-request',id},'*');
      });
      }
      return original(input,options);
    };
    window.addEventListener('message',event=>{if(event.source!==parent||event.data?.type!=='invest-market-response')return;const item=pending.get(event.data.id);if(!item)return;pending.delete(event.data.id);clearTimeout(item.timer);if(!event.data.ok)item.reject(new Error('Market connection unavailable'));else item.resolve(new Response(JSON.stringify(event.data.body),{headers:{'Content-Type':'application/json'}}));});
  })();`;
  html = html.replace("<head>", '<head><base href="' + PREFIX + '"><script>' + isolation + '</script>');
  const healthPanel = String.raw`document.addEventListener('DOMContentLoaded',()=>{
    if(typeof apiSyncPanel!=='function'||typeof EMBED==='undefined'||!EMBED.SYNC)return;
    const originalPanel=apiSyncPanel;
    apiSyncPanel=function(){
      const meta=EMBED.SYNC,failed=meta.collectorStatus==='failed';
      const age=(Date.now()-new Date(meta.syncedAt).getTime())/3600000;
      const stale=age>30;
      const message=failed?'최근 자동 수집에 실패했습니다. 이전 정상 데이터를 표시합니다.':stale?'자동 수집 확인이 늦어지고 있습니다. 마지막 정상 수집 시각을 확인해 주세요.':'서버에서 매일 오전 8시 자동 수집합니다.';
      const section=document.createElement('section');section.className='panel';section.style.margin='14px 0';
      const p=document.createElement('p');p.textContent=message;section.appendChild(p);
      if(failed||stale)section.style.border='1px solid #ef8b35';
      return section.outerHTML+originalPanel();
    };
    if(typeof renderData==='function')renderData();
  },{once:true});`;
  html = html.replace('</body>', '<script>' + healthPanel + '</script><script>' + privateBriefingScript.replace(/<\/script/gi, '<\\/script') + '</script><script>' + privateHabitsScript.replace(/<\/script/gi, '<\\/script') + '</script><script>' + privateMonthlyReviewScript.replace(/<\/script/gi, '<\\/script') + '</script><script>' + privateJournalScript.replace(/<\/script/gi, '<\\/script') + '</script><script>' + privateMetricHelpScript.replace(/<\/script/gi, '<\\/script') + '</script></body>');
  return html;
}
