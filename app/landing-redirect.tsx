'use client';
import {useEffect} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {firebaseAuth} from '../lib/firebase-client';

export default function LandingRedirect(){
 useEffect(()=>{
  const installed=window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & {standalone?:boolean}).standalone===true;
  if(installed){window.location.replace('/login');return;}
  return onAuthStateChanged(firebaseAuth(),user=>{if(user)window.location.replace('/login');});
 },[]);
 return null;
}
