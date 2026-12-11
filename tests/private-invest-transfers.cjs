const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),ts=require('typescript');
const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/privateInvestTransfers.server.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:m,exports:m.exports,require:()=>({})});
const raw=fs.readFileSync('D:/ai-company/토스단타추적기/토스단타추적기.html','utf8'),patched=m.exports.patchTransferOutDocument(raw);
assert.throws(()=>m.exports.patchTransferOutDocument(raw.replace('function computeStats','function changedStats').replace(".concat(sp.map(([d,r])=>({k:'S',d,r})));",'changed;')));
for(const s of patched.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Function(s[1]);
const code=patched.slice(patched.indexOf('function splitList(st)'),patched.indexOf('/* ═════════ sidebar'))+'\n'+patched.slice(patched.indexOf('function analyzeAll(){'),patched.indexOf('const fmtWan='));
function run(events,trades){const st={code:'TEST',name:'Example',cur:'KRW',events,trades};const ctx={S:{ins:[st]},LEV_RE:/^never$/,dayDiff:(a,b)=>b-a,lastPrice:()=>({p:20}),fxLatest:()=>1,fxAt:()=>1};vm.createContext(ctx);vm.runInContext(code+';computeStats(S.ins[0]);var result=analyzeAll();',ctx);return {st,result:ctx.result};}
const buy={d:20261201,s:0,q:10,p:10},out={d:20261207,t:4,q:4,a:0,io:-1},sell={d:20261209,s:1,q:6,p:20};
let r=run([out],[buy]);assert.equal(r.st.stats.pos,6);assert.equal(r.st.stats.pnl,0);assert.equal(r.result.stocks[0].basis,60);assert.equal(r.result.rt,0);
r=run([out],[buy,sell]);assert.equal(r.result.pnl,60);assert.equal(r.result.stocks[0].pos,0);assert.equal(r.result.nTrades,2);assert.equal(r.st.stats.pnl,60);
r=run([{...out,q:20}],[buy]);assert.equal(r.result.stocks[0].pos,0);assert.equal(r.result.pnl,0);assert.equal(r.result.stocks[0].basis,0);
r=run([{d:20261203,t:1,io:-1,q:10},{d:20261203,t:1,io:1,q:20},{...out,q:4}],[buy]);assert.equal(r.result.stocks[0].pos,16);assert.equal(r.result.stocks[0].basis,80);
console.log('PASS: non-cash withdrawal changes positions and remaining basis without creating sales, realized PnL, fees or wins; split compatibility; source guard and script syntax');
