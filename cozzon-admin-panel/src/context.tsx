import { createContext,useContext,useState,useEffect,useCallback,type ReactNode } from "react";
import { api,onSessionExpired,type Profile } from "./api";
export interface AppContextValue{
 profile:Profile|null;can:(...permissions:string[])=>boolean;
 revision:number;invalidate:()=>void;
 login:(email:string,password:string,totp:string)=>Promise<void>;
 logout:()=>Promise<void>;
 notify:(message:string,type?:"success"|"error"|"info")=>void;
}
const AppContext=createContext<AppContextValue|null>(null);
export function AppProvider({children}:{children:ReactNode}){
 const [checking,setChecking]=useState(true);
 const [profile,setProfile]=useState<Profile|null>(null),[revision,setRevision]=useState(0);
 const [messages,setMessages]=useState<{id:number;message:string;type:string}[]>([]);
 const notify=useCallback((message:string,type:"success"|"error"|"info"="success")=>{
 const id=Date.now()+Math.random();setMessages(previous=>[...previous,{id,message,type}]);setTimeout(()=>setMessages(previous=>previous.filter(m=>m.id!==id)),5500);
 },[]);
 useEffect(()=>onSessionExpired(()=>{setProfile(null);notify("Session expired. Sign in again.","info");}),[notify]);
 useEffect(()=>{
  api.restore().then(setProfile).catch(()=>notify("Unable to restore your session. Reload to retry.","error")).finally(()=>setChecking(false));
 },[notify]);
 const login=async(email:string,password:string,totp:string)=>{setProfile(await api.login(email,password,totp));setRevision(n=>n+1);};
 const logout=async()=>{try{await api.logout();setProfile(null);location.hash="";}catch{notify("Sign out failed. Check your connection and try again.","error");}};
 const can=(...permissions:string[])=>!!profile&&(profile.permissions.includes("*")||permissions.some(p=>profile.permissions.includes(p)));
 if(checking)return <p role="status">Checking session…</p>;
 return <AppContext.Provider value={{profile,can,revision,invalidate:()=>setRevision(n=>n+1),login,logout,notify}}>{children}<div className="toast-stack" aria-live="polite">{messages.map(m=><div className={"toast "+m.type} key={m.id}><span>{m.type==="success"?"✓":m.type==="error"?"!":"i"}</span>{m.message}<button aria-label="Dismiss notification" onClick={()=>setMessages(v=>v.filter(x=>x.id!==m.id))}>×</button></div>)}</div></AppContext.Provider>;
}
export function useApp(){const value=useContext(AppContext);if(!value)throw new Error("App provider missing");return value;}
