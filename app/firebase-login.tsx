"use client";
import {useEffect,useState,useCallback} from 'react';
import {onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,signOut,type User} from 'firebase/auth';
import {firebaseAuth,apiFetch} from '../lib/firebase-client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import Clock from './clock';
import UserGreeting from './user-greeting';
import {RequestEmployeeAccess} from './access-requests';
import EmployeeDashboard from './employee-dashboard';
import {StoreProvider} from './store-context';
import StoreAdmin,{type StoreChoice} from './store-admin';
const IDLE_TIMEOUT_MS=2*60*1000;
const activityKey=(uid:string)=>'timeclock:last-activity:'+uid;
const authErrorCode=(error:unknown)=>typeof error==='object'&&error!==null&&'code' in error&&typeof error.code==='string'?error.code:'unknown error';
export default function FirebaseLogin({managerPage='overview',requestedStoreId='',initialRegister=false}:{managerPage?:string;requestedStoreId?:string;initialRegister?:boolean}){
 const [user,setUser]=useState<User|null>(null),[ready,setReady]=useState(false),[stores,setStores]=useState<StoreChoice[]>([]),[storeId,setStoreId]=useState(''),[owner,setOwner]=useState(false),[manage,setManage]=useState(false),[checked,setChecked]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [verificationMessage,setVerificationMessage]=useState(''),[verificationError,setVerificationError]=useState('');
 const [idleMessage,setIdleMessage]=useState(''),[register,setRegister]=useState(initialRegister),[requestAccess,setRequestAccess]=useState(false);
 const refresh=useCallback(async()=>{
  const expected=firebaseAuth().currentUser?.uid;
  const r=await apiFetch('/api/stores'),d:any=await r.json();
  if(!r.ok)throw Error(d.error);
  if(expected!==firebaseAuth().currentUser?.uid)return;
  setStores(d.stores);setOwner(d.owner);setChecked(true);
  setStoreId(current=>d.stores.some((s:StoreChoice)=>s.id===current)?current:(d.stores.some((s:StoreChoice)=>s.id===requestedStoreId)?requestedStoreId:(d.stores[0]?.id??'')));
 },[requestedStoreId]);
 useEffect(()=>onAuthStateChanged(firebaseAuth(),u=>{
  setUser(u);setReady(true);setStores([]);setStoreId('');setOwner(false);setManage(false);setRequestAccess(false);setChecked(false);setError('');
  if(u)refresh().catch(e=>{if(firebaseAuth().currentUser?.uid===u.uid){setError(e.message);setChecked(true);}});
 }),[refresh]);
 const current=stores.find(s=>s.id===storeId);
 useEffect(()=>{
  if(!user||current?.role==='kiosk')return;
  const key=activityKey(user.uid);
  let lastActivity=Date.now(),expired=false;
  try{const saved=Number(localStorage.getItem(key));if(saved>0&&saved<=lastActivity)lastActivity=saved;else localStorage.setItem(key,String(lastActivity));}catch{}
  function expire(){
   if(expired)return;expired=true;
   setIdleMessage('Signed out after 2 minutes of inactivity. Sign in to continue.');
   setPassword('');setManage(false);setUser(null);
   void signOut(firebaseAuth()).catch(()=>setError('Please sign in again to continue.'));
  }
  function check(){if(Date.now()-lastActivity>=IDLE_TIMEOUT_MS)expire();}
  function activity(event:Event){
   if(!event.isTrusted||document.visibilityState!=='visible'||expired)return;
   check();if(expired)return;
   lastActivity=Date.now();
   try{localStorage.setItem(key,String(lastActivity));}catch{}
  }
  function resume(){if(document.visibilityState==='visible')check();}
  const events=['pointerdown','pointermove','keydown','scroll','touchstart'];
  events.forEach(name=>window.addEventListener(name,activity,{passive:true,capture:true}));
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',check);
  const timer=setInterval(check,1000);check();
  return()=>{clearInterval(timer);events.forEach(name=>window.removeEventListener(name,activity,true));document.removeEventListener('visibilitychange',resume);window.removeEventListener('pageshow',check);};
 },[user?.uid,current?.role]);
 const kingMarket=current?.name.trim().replace(/\s+/g,' ').toLowerCase()==='king market #2 food store';
 async function login(){setBusy(true);setError('');setVerificationMessage('');setVerificationError('');try{const result=register?await createUserWithEmailAndPassword(firebaseAuth(),email.trim(),password):await signInWithEmailAndPassword(firebaseAuth(),email.trim(),password);if(register){try{await sendEmailVerification(result.user);setVerificationMessage('Verification email requested for '+result.user.email+'. Check your inbox and spam folder, then open the link and return here.');}catch(e){setVerificationError('Account created, but Firebase could not send the verification email ('+authErrorCode(e)+'). Select Resend verification email to try again.');}}try{localStorage.setItem(activityKey(result.user.uid),String(Date.now()));}catch{}setIdleMessage('');setPassword('');}catch(e){setError(register?authErrorCode(e)==='auth/email-already-in-use'?'This email already has an account. Sign in and select Resend verification email.':'Unable to create an account ('+authErrorCode(e)+'). Use a valid email and a password of at least 8 characters.':'Unable to sign in. Check your app email and password.');}finally{setBusy(false);}}
 async function verifyEmail(){setBusy(true);setVerificationMessage('');setVerificationError('');try{const currentUser=firebaseAuth().currentUser;if(!currentUser)return;await sendEmailVerification(currentUser);setVerificationMessage('Verification email requested for '+currentUser.email+'. Check your inbox and spam folder, then open the link and select Refresh access.');}catch(e){setVerificationError('Firebase could not send the verification email ('+authErrorCode(e)+'). Wait a moment and try again.');}finally{setBusy(false);}}
 if(!ready)return <main><section className="panel">Loading…</section></main>;
 return <>{user && !manage && (current?.id === 'main' || kingMarket) && <div className={kingMarket?'store-watermark king-market-watermark':'store-watermark'} aria-hidden="true"/>}{user?<>{(current?.role!=='employee'||requestAccess)&&<div className="session-greeting"><UserGreeting name={user.displayName} email={user.email}/></div>}<div className="session-bar"><span>{owner?'Owner':current?.role==='kiosk'?'Store tablet':current?.role==='employee'?'Employee':'Manager'} · {user.email}</span>{stores.length>1&&<><label htmlFor="active-store">Store</label><select id="active-store" value={storeId} onChange={e=>{setStoreId(e.target.value);setManage(false);}}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></>}{!user.emailVerified&&<Button variant="outline" disabled={busy} onClick={verifyEmail}>Resend verification email</Button>}{current&&<><b>{current.name}</b>{current.accessCode&&<span className="store-access-code">Store code: <b>{current.accessCode}</b></span>}</>}{owner&&<Button variant="outline" onClick={()=>setManage(!manage)}>{manage?'Back to clock':'Manage stores'}</Button>}{current?.role==='employee'&&<Button variant="outline" onClick={()=>setRequestAccess(!requestAccess)}>{requestAccess?'Back to clock':'Request another store'}</Button>}<Button variant="outline" onClick={()=>signOut(firebaseAuth())}>Sign out</Button></div>{verificationMessage&&<main><p className="notice" role="status">{verificationMessage}</p></main>}{verificationError&&<main><p className="notice error" role="alert">{verificationError}</p></main>}{error&&<main><p className="notice error" role="alert">{error}</p><Button onClick={()=>{setError('');refresh().catch(e=>setError(e.message));}}>Retry access</Button></main>}{requestAccess?<main><RequestEmployeeAccess onRefresh={refresh}/></main>:manage&&owner?<StoreAdmin stores={stores} onSaved={refresh}/>:current?<StoreProvider key={user.uid+':'+current.id} id={current.id}>{current.role==='employee'?<EmployeeDashboard storeId={current.id}/>:<Clock kiosk={current.role==='kiosk'} page={managerPage} storeId={current.id}/>} </StoreProvider>:<main><section className="panel"><p>{checked?'No store is assigned to this login. Employees can request access below. Managers should contact the owner.':'Checking store access…'}</p>{checked&&<RequestEmployeeAccess onRefresh={refresh}/>}</section></main>}</>:<main className="login-page"><header className="login-brand"><img src="/pwa-icon-192.png" alt="" width={64} height={64}/><h1>Store Time Clock</h1></header><div className="login-card-wrap"><section className="panel setup login-card" aria-labelledby="sign-in-title"><h2 id="sign-in-title">{register?'Create employee login':'Sign in'}</h2><p>{register?'Create your login, verify your email, then request store access.':'Access your employee or manager account.'}</p>{idleMessage&&<p className="notice" role="status">{idleMessage}</p>}{error&&<p className="notice error" role="alert">{error}</p>}<form onSubmit={e=>{e.preventDefault();login();}}><label htmlFor="login-email">Email</label><Input id="login-email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/><label htmlFor="login-password">App password</label><Input id="login-password" type="password" autoComplete={register?"new-password":"current-password"} minLength={register?8:undefined} value={password} onChange={e=>setPassword(e.target.value)} required/><Button type="submit" disabled={busy}>{busy?'Please wait…':register?'Create employee login':'Sign in'}</Button></form><Button variant="outline" disabled={busy} onClick={()=>{setRegister(!register);setError('');setPassword('');}}>{register?'Already have a login? Sign in':'New employee? Request access'}</Button></section></div></main>}</>;
}
