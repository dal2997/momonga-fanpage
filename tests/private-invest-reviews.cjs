const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function compile(file,load=()=>({}),extra={}){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:load,process,Buffer,Request,Response,URL,AbortSignal,...extra});return m.exports;}
const schema=compile('src/lib/privateInvestReview.ts');
const input={month:'2026-12',version:0,notes:{reason:'synthetic',well:'',improve:'',nextRule:'one rule',followup:'',adherence:'unset'},snapshot:{pnl:100,fee:10,dividend:0,net:90,matchCount:2,wins:1,averageHold:2,lastDate:'2026-12-03'}};
assert.equal(schema.previousReviewMonth('2026-01'),'2025-12');assert.equal(schema.validateReviewInput(input).snapshot.net,90);
for(const x of [{...input,month:'2026-13'},{...input,version:-1},{...input,notes:{...input.notes,reason:'x'.repeat(2001)}},{...input,snapshot:{...input.snapshot,net:999}},{...input,snapshot:{...input.snapshot,lastDate:'2026-02-31'}},{...input,user_id:'other'},{...input,snapshot:{...input.snapshot,wins:3}}])assert.throws(()=>schema.validateReviewInput(x));
let allowed=false,dbCalls=0,broken=false;const records=new Map();process.env.PRIVATE_INVEST_OWNER_USER_ID='fixture-owner';
function builder(){let operation='select',value,filters={};const q={select(){return q},eq(k,v){filters[k]=v;return q},in(k,v){filters[k]=v;return q},order(){return q},limit(){return q},insert(v){operation='insert';value=v;return q},update(v){operation='update';value=v;return q},single(){return execute()},maybeSingle(){return execute()},then(resolve,reject){return execute().then(resolve,reject)}};
async function execute(){dbCalls++;if(broken)return{error:{code:'missing'},data:null};if(operation==='insert'){if(records.has(value.month))return{error:{code:'23505'},data:null};records.set(value.month,value);return{error:null,data:value};}if(operation==='update'){const old=records.get(filters.month);if(!old||old.version!==filters.version)return{error:null,data:null};records.set(value.month,value);return{error:null,data:value};}return{error:null,data:[...records.values()].filter(r=>r.user_id===filters.user_id&&(!filters.month||filters.month.includes(r.month)))};}
return q;}
const route=compile('src/app/api/private-invest/reviews/route.ts',name=>{
if(name==='@/lib/privateInvestReview')return schema;
if(name==='@/lib/privateInvest.server')return{authorizePrivateInvest:async()=>allowed,privateDenied:()=>new Response('Not found',{status:404}),privateHeaders:{'Cache-Control':'private, no-store'}};
if(name==='@supabase/supabase-js')return{createClient:()=>({from:()=>builder()})};throw Error(name);});
const req=(body=input)=>new Request('https://example.test/api/private-invest/reviews',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer fixture'},body:JSON.stringify(body)});
(async()=>{
assert.equal((await route.PUT(req())).status,404);assert.equal((await route.GET(new Request('https://example.test/?month=2026-12'))).status,404);assert.equal(dbCalls,0);allowed=true;
assert.equal((await route.PUT(req())).status,200);assert.equal((await route.PUT(req())).status,409);
const saved=await(await route.GET(new Request('https://example.test/?month=2026-12'))).json();assert.equal(saved.current.version,1);assert.equal(saved.current.notes.nextRule,'one rule');assert.equal(saved.archive.length,1);
const next={...input,version:1,notes:{...input.notes,well:'changed'}};assert.equal((await route.PUT(req(next))).status,200);assert.equal((await route.PUT(req(next))).status,409);assert.equal(records.get('2026-12').notes.well,'changed');
assert.equal((await route.PUT(req({...input,notes:{...input.notes,reason:'x'.repeat(60001)}}))).status,400);broken=true;assert.equal((await route.GET(new Request('https://example.test/?month=2026-12'))).status,503);
let frame={},token='fixture',generation=1,posts=[],fetches=0,resolveFetch;
frame.postMessage=x=>posts.push(x);const bridge=compile('src/lib/privateInvestReviewBridge.ts',()=>schema,{fetch:async()=>{fetches++;return await new Promise(resolve=>{resolveFetch=resolve})}}).createReviewMessageHandler({frame:()=>frame,token:()=>token,generation:()=>generation,active:()=>true});
const message={type:'invest-review-request',id:'1',method:'GET',month:'2026-12'};await bridge({source:{},data:message});assert.equal(fetches,0);const pending=bridge({source:frame,data:message});generation++;token='';resolveFetch(Response.json({current:{notes:'never forward'}}));await pending;assert.equal(posts.length,0);
const script=compile('src/lib/privateInvestMonthly.server.ts').privateMonthlyReviewScript;new vm.Script(script);assert(!script.includes('localStorage'));assert(!script.includes('innerHTML'));
console.log('PASS: validation, owner gate before DB, save/readback, stale-write conflict, limits, missing storage, frame/source isolation, logout race, generated script syntax');
})().catch(e=>{console.error(e.message);process.exitCode=1});
