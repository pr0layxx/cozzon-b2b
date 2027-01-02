export type RecordData=Record<string,unknown>;
export interface Envelope<T>{success:true;data:T;message:string;meta?:{page:number;limit:number;total?:number}}
export interface Profile{id:string;name:string;email:string;roles:string[];permissions:string[]}
const configured=import.meta.env.VITE_API_BASE?.replace(/\/$/,"")||"";
const base=configured?(configured.endsWith("/api/v1")?configured:configured+"/api/v1"):"/api/v1";
let generation=0;
let accessToken:string|null=null,refreshing:Promise<boolean>|null=null;
const listeners=new Set<()=>void>();
export class ApiError extends Error {
 constructor(readonly status:number,readonly code:string,message:string,readonly details?:unknown,readonly requestId?:string){super(message);}
}
export function onSessionExpired(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}
export function clearSession(){generation++;accessToken=null;refreshing=null;}
function expire(){clearSession();listeners.forEach(listener=>listener());}
async function errorFrom(response:Response){
 const value=await response.json().catch(()=>null);
 const info=value?.error;
 return new ApiError(response.status,info?.code??"REQUEST_FAILED",info?.message??("Request failed ("+response.status+")"),info?.details,value?.requestId);
}
async function send(path:string,init:RequestInit={},authenticated=true){
 const headers=new Headers(init.headers);
 if(authenticated&&accessToken)headers.set("Authorization","Bearer "+accessToken);
 if(init.body&&!(init.body instanceof FormData)&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
 try{return await fetch(base+path,{...init,headers,credentials:"include"});}
 catch(error){if(error instanceof DOMException&&error.name==="AbortError")throw error;throw new ApiError(0,"BACKEND_OFFLINE","Cannot reach the CozzoN backend. Check that the API and database are running.");}
}
async function renew(){
 const body=JSON.stringify({portal:"admin"});
 const started=generation;
 if(!refreshing)refreshing=(async()=>{
 const response=await send("/auth/refresh",{method:"POST",body},false);
 if(started!==generation)return false;
 if(!response.ok)throw await errorFrom(response);
 const {data}=await response.json() as Envelope<{accessToken:string}|null>;
 if(started!==generation)return false;
 accessToken=data?.accessToken??null;
 return !!accessToken;
 })().finally(()=>{if(started===generation)refreshing=null;});
 return refreshing;
}
// Fetch does not expose upload progress. Use the same authenticated retry path for XHR.
function transfer(path:string,form:FormData,onProgress:(percent:number)=>void,signal?:AbortSignal) {
 return new Promise<Response>((resolve,reject)=>{
   const xhr=new XMLHttpRequest()
   const abort=()=>xhr.abort()
   xhr.open("POST",base+path)
   xhr.withCredentials=true
   if(accessToken)xhr.setRequestHeader("Authorization","Bearer "+accessToken)
   xhr.upload.onprogress=event=>{
     if(event.lengthComputable)onProgress(Math.round(event.loaded/event.total*100))
   }
   xhr.onload=()=>resolve(new Response(xhr.responseText,{status:xhr.status}))
   xhr.onerror=()=>reject(new Error("Upload interrupted. Check your connection."))
   xhr.onabort=()=>reject(new DOMException("Upload cancelled","AbortError"))
   xhr.onloadend=()=>signal?.removeEventListener("abort",abort)
   if(signal?.aborted)return reject(new DOMException("Upload cancelled","AbortError"))
   signal?.addEventListener("abort",abort,{once:true})
   xhr.send(form)
 })
}
async function authenticatedResponse(path:string,init:RequestInit={},progress?:(percent:number)=>void){
 const request=()=>progress && init.body instanceof FormData ? transfer(path,init.body,progress,init.signal??undefined) : send(path,init);
 const session=generation,tokenBefore=accessToken;
 let response=await request();
 if(response.status===401&&session===generation&&tokenBefore){
 // Concurrent callers share a session check and retry with the current access token.
 if((accessToken!==tokenBefore&&accessToken)||await renew())response=await request();
 }
 if(session!==generation)throw new DOMException("Session changed","AbortError");
 if(response.status===401){
 const problem=await errorFrom(response);
 if(session===generation&&problem.code!=="INVALID_PASSWORD")expire();
 throw problem;
 }
 if(!response.ok)throw await errorFrom(response);
 return response;
}
export const api={
 async restore(){
 if(!await renew())return null;
 return (await this.get<Profile>("/admin/me")).data;
 },
 async login(email:string,password:string,totp:string):Promise<Profile>{
 clearSession();
 const response=await send("/auth/login",{method:"POST",body:JSON.stringify({email,password,totp,portal:"admin"})},false);
 if(!response.ok)throw await errorFrom(response);
 const {data}=await response.json() as Envelope<{accessToken:string}>;
 accessToken=data.accessToken;
 try{return (await this.get<Profile>("/admin/me")).data;}
 catch(error){await this.logout();throw error;}
 },
 async logout(){
 const response=await send("/auth/logout",{method:"POST",body:JSON.stringify({portal:"admin"})},false);
 if(!response.ok)throw await errorFrom(response);
 clearSession();
 },
 async get<T=RecordData>(path:string,signal?:AbortSignal):Promise<Envelope<T>>{return (await authenticatedResponse(path,{signal})).json();},
 async mutate<T=RecordData>(method:string,path:string,body?:unknown,idempotencyKey?:string):Promise<Envelope<T>>{
 const headers:Record<string,string>={};
 if(idempotencyKey)headers["Idempotency-Key"]=idempotencyKey;
 return (await authenticatedResponse(path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)})).json();
 },
 async upload(file:File,progress?:(percent:number)=>void,signal?:AbortSignal){const data=new FormData();data.append("file",file);return (await authenticatedResponse("/media",{method:"POST",body:data,signal},progress)).json() as Promise<Envelope<RecordData>>;},
 async blob(path:string,signal?:AbortSignal){return (await authenticatedResponse(path,{signal})).blob();},
 async download(path:string,filename:string){const blob=await this.blob(path);const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},
 async health(){try{const url=configured?configured.replace(/\/api\/v1$/,"")+"/health/ready":"/health/ready";const response=await fetch(url,{signal:AbortSignal.timeout(4000)});return response.ok;}catch{return false;}},
};
export function errorMessage(error:unknown){
 if(error instanceof ApiError&&Array.isArray(error.details)){
 const issues=error.details.map((item:unknown)=>{const issue=record(item);return [Array.isArray(issue.path)?issue.path.join("."):"",text(issue.message)].filter(Boolean).join(": ");}).filter(Boolean);
 if(issues.length)return error.message+" — "+issues.join("; ");
 }
 return error instanceof Error?error.message:"Something went wrong. Please try again.";
}
export function record(value:unknown):RecordData{return value!==null&&typeof value==="object"&&!Array.isArray(value)?value as RecordData:{};}
export function rows(value:unknown):RecordData[]{return Array.isArray(value)?value.filter(x=>x!==null&&typeof x==="object"&&!Array.isArray(x)) as RecordData[]:[];}
export function text(value:unknown,fallback=""){return typeof value==="string"?value:typeof value==="number"?String(value):fallback;}
export function number(value:unknown,fallback=0){return typeof value==="number"&&Number.isFinite(value)?value:typeof value==="string"&&value.trim()!==""&&Number.isFinite(Number(value))?Number(value):fallback;}
export function bool(value:unknown){return value===true;}
export function strings(value:unknown):string[]{return Array.isArray(value)?value.filter((v):v is string=>typeof v==="string"):[];}
export function query(path:string,params:Record<string,string|number|boolean|undefined|null>={}){const values=new URLSearchParams();for(const [key,value] of Object.entries(params))if(value!==undefined&&value!==null&&value!=="")values.set(key,String(value));return path+(values.size?"?"+values.toString():"");}
export function label(value:unknown){return text(value,"—").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bGst\b/g,"GST");}
export function money(value:unknown){return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(number(value)/100);}
export function date(value:unknown,time=false){if(!value)return "—";const d=new Date(text(value));if(!Number.isFinite(+d))return "—";return new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric",...(time?{hour:"2-digit",minute:"2-digit"}:{})}).format(d);}
export function shortId(value:unknown){const s=text(value);return s?s.length>14?s.slice(0,8)+"…"+s.slice(-4):s:"—";}
export function localDateTime(value:unknown){if(!value)return "";const d=new Date(text(value));return Number.isFinite(+d)?new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16):"";}
export function localDay(d=new Date()){return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}

