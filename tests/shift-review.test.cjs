const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
// Load the pure clock rules without Firebase or a Next server.
async function rules(){
 function source(name){
  const ts=fs.readFileSync(new URL('../lib/'+name+'.ts',require('node:url').pathToFileURL(__filename)),'utf8');
  const js=stripTypeScriptTypes(ts,{mode:'transform'}).replace(/from ['"]\.\/([\w-]+)['"]/g,(_,dep)=>"from '"+source(dep)+"'");
  return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
 }
 return import(source('firebase-clock'));
}
test('16-hour boundary, decisions, stale reviews, corrections and pay',async()=>{
 const {applyAction,payroll,clockStatus}=await rules();
 const start=Date.parse('2026-12-02T12:00Z'),limit=16*3600000;
 for(const duration of [limit-1,limit,limit+1]){
  const shift={id:'s',employee:'e',start,end:null};
  const state={geofenceEnabled:false,employees:[{id:'e',name:'Test'}],shifts:[shift],audit:[],payRates:[{employee:'e',effective:'2026-12-01',type:'hourly',cents:1000}]};
  const run=p=>applyAction(state,{employee:'e',...p},start+duration);
  const pay=()=>payroll(state,{period:'2026-12-01'}).rows[0].payCents;
  run({action:'out'});
  if(duration<=limit){assert.equal(pay(),16000);continue;}
  assert.equal(shift.review,'pending');
  assert.equal(pay(),0);
  assert.equal(clockStatus(state,true).reviews.length,0);
  const common={shift:'s',originalStart:start,originalEnd:shift.end,reason:'Checked'};
  const approve={...common,action:'review_shift',decision:'approved',reviewToken:shift.reviewToken};
  run(approve);
  assert.equal(pay(),16000);
  assert.throws(()=>run(approve));
  run({...common,action:'save_shift',start,end:shift.end});
  assert.throws(()=>run(approve));
  run({...approve,decision:'denied',reviewToken:shift.reviewToken});
  assert.equal(pay(),0);
  run({...common,action:'save_shift',start,end:start+limit/2});
  assert.equal(pay(),8000);
 }
});
