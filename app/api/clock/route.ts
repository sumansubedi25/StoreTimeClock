import {boundedJson,IMPORT_BODY_LIMIT} from '../../../lib/request-body';
import {storePreflight,authorizeClockAction} from '../../../lib/store-preflight';
import {employeeBinding,checkOtherStores} from '../../../lib/employee-access';
import {firestore,adminAuth,authenticatedUser,managerUid} from '../../../lib/firebase-admin';
import {readState,snapshot,persist,root,createBackup,listBackups,deleteBackup,getBackup,restorePayload} from '../../../lib/firebase-store';
import type {State} from '../../../lib/firebase-store';
import {ClockError,applyAction,clockStatus,fail,verifyPin} from '../../../lib/firebase-clock';
import {validStoreId,storeMeta,storeRole,allowedAction,sameOrigin} from '../../../lib/store-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const known=new Set(['setup','report','payroll','get_kiosk','set_kiosk','get_store','set_store','add','set_pay','edit_employee','save_shift','review_shift','delete_shift','in','out','backup_list','backup_delete','backup_create','backup_download','backup_restore','backup_import']);
const readOnly=new Set(['report','payroll','get_kiosk','get_store','backup_list','backup_delete','backup_create','backup_download','backup_restore','backup_import']);
const json=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function role(user:{uid:string},state:State){return storeRole(user.uid,state,managerUid());}
function selectedStore(req:Request){const id=req.headers.get('x-store-id');if(!validStoreId(id))fail('Choose a valid store.',400);return id;}
function errorResponse(e:unknown){if(e instanceof ClockError)return json({error:e.message},e.status);console.error('Clock request failed',e instanceof Error?e.message:'Unknown error');return json({error:'Could not complete the request. Refresh to check the current status before retrying.'},503);}
export async function GET(req:Request){try{const user=await authenticatedUser(req);if(!user)return json({error:'Sign in to continue.'},401);const storeId=selectedStore(req),meta=await root(storeId).get();if(!meta.exists&&storeId!=='main')fail('Store not found.',404);if(!storeRole(user.uid,storeMeta(storeId,meta.data()??{},managerUid()),managerUid()))fail('This account is not authorized for this store.',403);const state=await snapshot(storeId),access=role(user,state);if(!access)return json({error:'This account is not authorized for this store.'},403);return json(clockStatus(state,access==='kiosk'));}catch(e){return errorResponse(e);}}
export async function POST(req:Request){try{
 if(!sameOrigin(req))return json({error:'Request not allowed.'},403);
 const user=await authenticatedUser(req);if(!user)return json({error:'Sign in to continue.'},401);
 const storeId=selectedStore(req);
 const gate=await storePreflight(user.uid,storeId);
 const importUpload=new URL(req.url).searchParams.get('action')==='backup_import';
 if(importUpload&&gate.access!=='manager')fail('Manager access required.',403);
 const p=await boundedJson(req,importUpload?IMPORT_BODY_LIMIT:undefined);
 if(importUpload&&p.action!=='backup_import')fail('Import endpoint only accepts backup_import.');
 if(!p||typeof p!=='object'||!known.has(p.action))return json({error:'Unknown action.'},400);
 authorizeClockAction(gate,p.action);
 // The designated manager can enable only an existing Firebase Auth account.
 if(p.action==='set_kiosk'){
  const meta=await root(storeId).get();
  if(!meta.exists&&storeId!=='main')fail('Store not found.',404);
  const info=storeMeta(storeId,meta.data()??{},managerUid());
  if(storeRole(user.uid,info,managerUid())!=='manager')return json({error:'Manager access required.'},403);
  const email=String(p.email??'').trim().toLowerCase();p.kioskUid='';
  if(email){let account;try{account=await adminAuth().getUserByEmail(email);}catch{return json({error:'Create this store account in Firebase Authentication first.'},400);}if(account.uid===managerUid())return json({error:'Use a separate store account.'},400);if(account.disabled)return json({error:'This store account is disabled.'},400);if(!account.emailVerified)return json({error:'This account must sign in and verify its email before tablet access can be assigned.'},400);p.kioskUid=account.uid;}
 }
 const result=await firestore().runTransaction(async tx=>{
  const freshGate=await storePreflight(user.uid,storeId,false,tx);authorizeClockAction(freshGate,p.action);
  const before=await readState(tx,storeId),access=role(user,before);
  const personal=access?null:await employeeBinding(tx,user.uid,storeId,before);
  if(!access&&!personal)fail('This account is not authorized for this store.',403);
  if(personal){if(!['in','out'].includes(p.action))fail('Employee access only allows personal punches.',403);if(p.employee&&p.employee!==personal)fail('You can only clock yourself in or out.',403);p.employee=personal;}
  if(!personal&&!allowedAction(access,p.action))fail('This store account can only clock employees in and out.',403);
  // Tablet identities cannot be managers or assigned to another store.
  let tabletClaim:null|ReturnType<ReturnType<typeof firestore>['doc']>=null;
  let previousClaim:null|ReturnType<ReturnType<typeof firestore>['doc']>=null;
  if(p.action==='set_kiosk'&&before.kioskUid&&before.kioskUid!==p.kioskUid){
   const ref=firestore().doc('storeAccounts/'+before.kioskUid),claim=await tx.get(ref);
   if(claim.data()?.role==='kiosk'&&claim.data()?.storeId===storeId)previousClaim=ref;
  }
  if(p.action==='set_kiosk'&&p.kioskUid){
   const managers=await tx.get(firestore().collection('stores').where('managerUid','==',p.kioskUid));
   const tablets=await tx.get(firestore().collection('stores').where('kioskUid','==',p.kioskUid));
   const ref=firestore().doc('storeAccounts/'+p.kioskUid),claim=await tx.get(ref);
   if(p.kioskUid===before.managerUid||!managers.empty||tablets.docs.some(d=>d.id!==storeId)||['manager','employee'].includes(claim.data()?.role)||(claim.exists&&claim.data()?.storeId!==storeId))fail('Use a separate tablet account that is not assigned to another store or manager.');
   tabletClaim=ref;
  }
  const employee=before.employees.find(e=>e.id===p.employee);
  const isPunch=['in','out'].includes(p.action);
  const managerView=access==='manager'&&['report','payroll','get_kiosk','get_store','backup_list'].includes(p.action);
  const requiresPin=!personal&&!managerView&&p.action!=='setup'&&!(p.action==='backup_import'&&!before.hash);
  // Separate lockout counters stop one employee from locking out the manager.
  const gateRef=root(storeId).collection('attempts').doc(isPunch&&employee?'employee-'+employee.id:'manager');
  const gateDoc=requiresPin?await tx.get(gateRef):null;const gate=gateDoc?.data();const now=Date.now();
  if(requiresPin){
   if(access==='manager'&&!p.pin)fail('Enter your manager PIN to authorize this change.',403);
   if(!before.hash)fail('Set a manager PIN or import your existing backup first.');
   if(isPunch&&!employee)fail('Choose an employee.');
   if(gate&&gate.count>=5&&gate.until>now)return {error:'Too many incorrect PINs. Try again in 5 minutes.',status:429};
   if(!verifyPin(p.pin,isPunch?employee!.hash:before.hash)){tx.set(gateRef,{count:gate&&gate.until>now?gate.count+1:1,until:now+300000});return {error:'Incorrect PIN.',status:403};}
  }
  if(p.action==='in')await checkOtherStores(tx,before,p.employee,'in',now,null);
  if(p.action==='save_shift')await checkOtherStores(tx,before,p.employee,'save_shift',p.start,p.end);
  const punchLink=isPunch&&employee?await tx.get(root(storeId).collection('employeeAccess').doc(employee.id)):null;
  if(p.action==='review_shift'){
   if(access!=='manager')fail('Manager access required.',403);
   p.reviewer=user.uid;
  }
  const after=structuredClone(before);
  let data:any={ok:true};
  if(!p.action.startsWith('backup_'))try{data=applyAction(after,p,now);}catch(e){if(e instanceof ClockError)throw e;fail(e instanceof Error?e.message:'Invalid request.');}
  if(requiresPin&&gateDoc?.exists)tx.delete(gateRef);
  if(previousClaim)tx.delete(previousClaim);
  if(tabletClaim)tx.set(tabletClaim,{role:'kiosk',storeId});
  const changed=!readOnly.has(p.action);if(changed)persist(tx,before,after);
  // Commit the notification with the successful punch; never send SMTP inside a transaction.
  if(isPunch&&employee){
   const shift=p.action==='in'?after.shifts.find(s=>s.employee===employee.id&&s.end===null):after.shifts.find(s=>s.employee===employee.id&&s.end===now);
   if(!shift)throw Error('Punch shift missing.');
   const eventId=before.generation+'-'+shift.id+'-'+p.action;
   tx.set(root(storeId).collection('punchEmails').doc(eventId),{
    version:1,storeId,storeName:after.name,employeeId:employee.id,employeeName:employee.name,
    employeeUid:punchLink?.data()?.uid??null,managerUid:before.managerUid||(storeId==='main'?managerUid():null),
    needsReview:shift.review==="pending",action:p.action,at:now,shiftId:shift.id,start:shift.start,end:shift.end,createdAt:now,processedAt:null,
   });
  }
  return {data,state:changed?{...after,revision:before.revision+1}:before,changed};
 });
 if('error' in result)return json({error:result.error},result.status);
 const state=result.state!;
 if(p.action==='backup_list')return json({backups:await listBackups(storeId)});
 if(p.action==='backup_delete'){await deleteBackup(storeId,String(p.key??''));return json({ok:true});}
 if(p.action==='backup_create')return json({ok:true,backup:await createBackup(state)});
 if(p.action==='backup_download'){const payload=await getBackup(storeId,String(p.key??''));return new Response(JSON.stringify(payload),{headers:{'Content-Type':'application/json','Cache-Control':'no-store','Content-Disposition':`attachment; filename="time-clock-${storeId}-backup.json"`}});}
 if(p.action==='backup_restore'||p.action==='backup_import'){
  const payload=p.action==='backup_import'?p.payload:await getBackup(storeId,String(p.key??''));
  let restored;
  try{await createBackup(state,'before-restore');restored=await restorePayload(payload,state);}catch(e){return json({error:e instanceof Error?e.message:'Restore failed.'},400);}
  try{await createBackup(await snapshot(storeId),'after-restore');return json({ok:true,restored});}catch{return json({ok:true,restored,backupWarning:'Restore completed, but the new backup failed. Create a manager backup.'});}
 }
 return json(result.data);
 }catch(e){return errorResponse(e);}}
