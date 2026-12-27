import { useState,useEffect,type ReactNode } from "react";
import { ChevronLeft,ChevronRight,RefreshCw,Search,PackageOpen,AlertCircle,MoreHorizontal,LoaderCircle,Download,ExternalLink } from "lucide-react";
import { api,record,rows,text,label,number,date,money,query,errorMessage,shortId,type RecordData } from "../api";
import { useQuery } from "../hooks";
import { useApp } from "../context";
export function Badge({value}:{value:unknown}){
 const s=text(value).toUpperCase(),tone=["ACTIVE","PAID","COMPLETED","CONFIRMED","PUBLISHED","APPROVED","CAPTURED","SENT","DONE","DELIVERED","PROOF_READY","PUBLIC","SUCCESS","WON","TRUE"].includes(s)?"green":["FAILED","BLOCKED","CANCELLED","REJECTED","RECONCILIATION","LOST","INACTIVE","NO_SHOW","ARCHIVED","REVIEW"].includes(s)?"red":["PENDING","PENDING_PAYMENT","PARTIAL","UNPAID","REQUESTED","CREATING","PENDING_REVIEW","AWAITING_ARTWORK","READY","DRAFT","LOW","UNCERTAIN"].includes(s)?"amber":"neutral";
 return <span className={"badge "+tone}><span/>{label(value)}</span>;
}
export function PageHeading({title,description,actions}:{title:string;description?:string;actions?:ReactNode}){return <div className="page-heading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{actions&&<div className="heading-actions">{actions}</div>}</div>;}
export function Card({title,subtitle,actions,children,className=""}:{title?:string;subtitle?:string;actions?:ReactNode;children:ReactNode;className?:string}){return <section className={"card "+className}>{(title||actions)&&<header className="card-header"><div>{title&&<h2>{title}</h2>}{subtitle&&<p>{subtitle}</p>}</div>{actions&&<div className="card-actions">{actions}</div>}</header>}{children}</section>;}
export function EmptyState({title="No records yet",text:message="Records will appear here when they are available.",action}:{title?:string;text?:string;action?:ReactNode}){return <div className="empty-state"><div className="empty-icon"><PackageOpen size={25}/></div><strong>{title}</strong><p>{message}</p>{action}</div>;}
export function Loading(){return <div className="loading-state"><LoaderCircle size={22} className="spin"/> Loading from backend…</div>;}
export function ErrorState({message,onRetry}:{message:string;onRetry?:()=>void}){return <div className="error-state"><AlertCircle size={22}/><div><strong>Unable to load data</strong><p>{message}</p>{onRetry&&<button className="button secondary small" onClick={onRetry}><RefreshCw size={14}/> Retry</button>}</div></div>;}
export interface Column{label:string;key?:string;render?:(row:RecordData)=>ReactNode;align?:"left"|"right";width?:string}
export const col=(label:string,key:string,render?:(row:RecordData)=>ReactNode):Column=>({label,key,render});
export const statusCol=(labelText="Status",key="status"):Column=>col(labelText,key,row=><Badge value={row[key]}/>);
export const moneyCol=(labelText:string,key:string):Column=>({...col(labelText,key,row=>money(row[key])),align:"right"});
export const dateCol=(labelText:string,key:string,time=false):Column=>col(labelText,key,row=>date(row[key],time));
export const nameCell=(primary:unknown,secondary?:unknown)=> <div className="name-cell"><strong>{text(primary,"—")}</strong>{secondary!==undefined&&secondary!==null&&text(secondary)&&<small>{text(secondary)}</small>}</div>;
export function DataTable({data,columns,onRow,actions,emptyText}:{data:RecordData[];columns:Column[];onRow?:(row:RecordData)=>void;actions?:(row:RecordData)=>ReactNode;emptyText?:string}){
 if(!data.length)return <EmptyState text={emptyText}/>;
 return <div className="table-scroll"><table className="data-table"><thead><tr>{columns.map((c,i)=><th key={i} className={c.align==="right"?"align-right":""} style={{width:c.width}}>{c.label}</th>)}{actions&&<th className="align-right" aria-label="Actions">Actions</th>}</tr></thead><tbody>{data.map((row,index)=><tr key={text(row.id)||text(row.userId)||index} className={onRow?"clickable-row":""} onClick={onRow?()=>onRow(row):undefined}>{columns.map((c,i)=><td key={i} className={c.align==="right"?"align-right":""}>{c.render?c.render(row):text(c.key?row[c.key]:undefined,"—")}</td>)}{actions&&<td className="row-actions" onClick={e=>e.stopPropagation()}>{actions(row)}</td>}</tr>)}</tbody></table></div>;
}
export function RowButton({children,onClick,label:ariaLabel}:{children?:ReactNode;onClick:()=>void;label?:string}){return <button type="button" aria-label={ariaLabel??"Open details"} className={children?"button small secondary":"icon-button row-menu"} onClick={e=>{e.stopPropagation();onClick();}}>{children??<MoreHorizontal size={19}/>}</button>;}
export interface Filter{key:string;label:string;options:{value:string;label:string}[]}
export function ResourceList({path,columns,actions,onRow,search,filters=[],parameters={},title="All records",extra,emptyText,limit=20}:{path:string;columns:Column[];actions?:(r:RecordData)=>ReactNode;onRow?:(r:RecordData)=>void;search?:string;filters?:Filter[];parameters?:Record<string,string|number|boolean|undefined>;title?:string;extra?:ReactNode;emptyText?:string;limit?:number}){
 const [input,setInput]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1),[filterValues,setFilterValues]=useState<Record<string,string>>({});
 useEffect(()=>{const timer=setTimeout(()=>{setQ(input);setPage(1);},280);return()=>clearTimeout(timer);},[input]);
 const paramKey=JSON.stringify(parameters);
 useEffect(()=>setPage(1),[path,paramKey]);
 const dataPath=query(path,{...parameters,...filterValues,...(search?{q}:{}),page,limit}),result=useQuery<RecordData[]>(dataPath);
 const data=rows(result.data),hasNext=result.meta?.total!==undefined?page*limit<result.meta.total:data.length>=limit;
 return <Card className="resource-card"><div className="table-toolbar"><div className="table-toolbar-title"><h2>{title}</h2>{result.meta?.total!==undefined&&<span className="count-pill">{result.meta.total}</span>}</div><div className="table-controls">{search&&<label className="search-input"><Search size={17}/><input aria-label={search} placeholder={search} value={input} onChange={e=>setInput(e.target.value)}/></label>}{filters.map(f=><select key={f.key} aria-label={f.label} value={filterValues[f.key]??""} onChange={e=>{setFilterValues(v=>({...v,[f.key]:e.target.value}));setPage(1);}}><option value="">{f.label}</option>{f.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>)}{extra}<button className="icon-button framed" aria-label="Refresh list" title="Refresh" onClick={result.reload}><RefreshCw size={16} className={result.loading?"spin":""}/></button></div></div>
 {result.loading?<Loading/>:result.error?<ErrorState message={result.error} onRetry={result.reload}/>:<DataTable data={data} columns={columns} actions={actions} onRow={onRow} emptyText={emptyText}/>}
 <footer className="pagination"><span>{result.meta?.total!==undefined?result.meta.total+" total records":data.length+" records on this page"} · Page {page}</span><div><button className="button secondary small" disabled={page===1||result.loading} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/> Previous</button><button className="button secondary small" disabled={!hasNext||result.loading} onClick={()=>setPage(p=>p+1)}>Next <ChevronRight size={16}/></button></div></footer></Card>;
}
export function Details({items}:{items:{label:string;value:ReactNode}[]}){return <dl className="detail-grid">{items.map((item,i)=><div key={i}><dt>{item.label}</dt><dd>{item.value??"—"}</dd></div>)}</dl>;}
export function Section({title,action,children}:{title:string;action?:ReactNode;children:ReactNode}){return <section className="detail-section"><div className="section-heading"><h3>{title}</h3>{action}</div>{children}</section>;}
export function JsonView({value}:{value:unknown}){return <pre className="json-view">{JSON.stringify(value,null,2)}</pre>;}
export function DownloadButton({path,filename,label:labelText="Download",small=false}:{path:string;filename:string;label?:string;small?:boolean}){
 const {notify}=useApp();const [busy,setBusy]=useState(false);return <button className={"button secondary "+(small?"small":"")} disabled={busy} onClick={async e=>{e.stopPropagation();setBusy(true);try{await api.download(path,filename);}catch(error){notify(errorMessage(error),"error");}finally{setBusy(false);}}}>{busy?<LoaderCircle size={16} className="spin"/>:<Download size={16}/>} {labelText}</button>;
}
export function MediaPreview({id,mime="image/webp"}:{id:string;mime?:string}){
 const [url,setUrl]=useState(""),[failed,setFailed]=useState(false);
 useEffect(()=>{if(!id)return;const controller=new AbortController();let objectUrl="";setFailed(false);setUrl("");api.blob("/media/"+id,controller.signal).then(blob=>{if(!controller.signal.aborted){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(()=>{if(!controller.signal.aborted)setFailed(true);});return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[id]);
 if(failed)return <div className="media-placeholder">Preview unavailable · {shortId(id)}</div>;
 if(!url)return <div className="media-placeholder"><LoaderCircle size={16} className="spin"/></div>;
 return mime.startsWith("video")?<video className="media-preview" src={url} controls preload="metadata"/>:<img className="media-preview" src={url} alt="Uploaded media"/>;
}
export function LinkButton({to,children}:{to:string;children:ReactNode}){return <a className="button secondary small" href={"#"+to}>{children}<ExternalLink size={14}/></a>;}
export function countOf(value:unknown){return typeof value==="object"?number(record(value)._all):number(value);}
