import { useEffect,useState } from "react";
import { api,errorMessage,type Envelope } from "./api";
import { useApp } from "./context";
export function useQuery<T>(path:string|null){
 const {revision}=useApp();
 const [result,setResult]=useState<Envelope<T>|null>(null),[loading,setLoading]=useState(!!path),[error,setError]=useState<string|null>(null),[reload,setReload]=useState(0);
 useEffect(()=>{
 if(!path){setResult(null);setLoading(false);setError(null);return;}
 const controller=new AbortController();setLoading(true);setError(null);setResult(null);
 api.get<T>(path,controller.signal).then(value=>{if(!controller.signal.aborted)setResult(value);}).catch(e=>{if(!controller.signal.aborted)setError(errorMessage(e));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
 return ()=>controller.abort();
 },[path,revision,reload]);
 return {data:result?.data,meta:result?.meta,loading,error,reload:()=>setReload(n=>n+1)};
}
