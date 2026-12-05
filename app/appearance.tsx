'use client';
import {ThemeProvider,useTheme} from 'next-themes';
import {useEffect} from 'react';

function Switch(){
 const {theme,setTheme}=useTheme();
 useEffect(()=>{
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='light'?'#f1f5f9':'#0F172A');
 },[theme]);
 return <div className="appearance"><button type="button" onClick={()=>setTheme(theme==='light'?'dark':'light')}>
  <span className="to-light">☀ Light mode</span><span className="to-dark">☾ Dark mode</span>
 </button></div>;
}

export default function Appearance({children}:{children:React.ReactNode}){
 return <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="clock-theme">
  <Switch/>{children}
 </ThemeProvider>;
}
