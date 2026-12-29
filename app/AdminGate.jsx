"use client";
import {useState,useEffect} from "react";
import {LockKeyhole,Building2} from "lucide-react";
export default function AdminGate({children}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let alive=true;
  async function check(){
   try{const r=await fetch("/api/session",{cache:"no-store"});const j=await r.json();if(alive)setOpen(j.authenticated===true)}
   catch{if(alive)setOpen(false)}
   finally{if(alive)setBusy(false)}
  }
  async function lock(){
   setOpen(false);setBusy(true);
   try{const r=await fetch("/api/session",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"logout":true}'});if(!r.ok)throw Error()}
   catch{setError("Could not end the server session. Clear site cookies before leaving this device.")}
   finally{setBusy(false)}
  }
  check();window.addEventListener("hrms-lock",lock);
  const timer=setInterval(check,60000)
  return ()=>{alive=false;clearInterval(timer);window.removeEventListener("hrms-lock",lock)}
 },[])
 async function unlock(e){
  e.preventDefault();setBusy(true);setError("");
  const pin=new FormData(e.currentTarget).get("pin");e.currentTarget.reset()
  try{
   const r=await fetch("/api/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pin})})
   const j=await r.json()
   if(r.ok&&j.authenticated)setOpen(true)
   else setError(j.error||"Unable to unlock.")
  }catch{setError("Unable to connect. Please retry.")}
  finally{setBusy(false)}
 }
 if(open)return children;
 return <main className="gate"><form onSubmit={unlock}>
  <div className="brand-icon"><Building2 size={24}/></div>
  <h1>School HRMS</h1><p>Enter your admin PIN to access payroll and employee records.</p>
  <label>Admin PIN<input autoComplete="current-password" name="pin" type="password" inputMode="numeric" pattern="[0-9]{12}" maxLength={12} placeholder="12-digit PIN" required/></label>
  {error&&<p role="alert">{error}</p>}
  <button disabled={busy}><LockKeyhole size={16}/>{busy?"Checking…":"Unlock dashboard"}</button>
 </form></main>
}
