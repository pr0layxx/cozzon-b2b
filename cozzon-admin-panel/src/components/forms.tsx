import {reveal,dismiss} from "../../../cozzon-theme/popup";
import {useLayoutEffect} from "react";
import { MediaThumb } from "./MediaThumb";
import { useState,useEffect,useId,useRef,type FormEvent,type ReactNode } from "react";
import { Plus,Trash2,Search,X,ChevronDown,LoaderCircle,AlertCircle } from "lucide-react";
import { api,record,rows,text,number,strings,localDateTime,errorMessage,query,type RecordData } from "../api";
import { useApp } from "../context";
export type Lookup="customers"|"products"|"variants"|"orders"|"media"|"staff"|"services"|"categories";
export interface Choice{value:string;label:string;description?:string}
export interface Field{
 name:string;label:string;type?:"text"|"email"|"password"|"textarea"|"number"|"money"|"percent"|"checkbox"|"select"|"lookup"|"multiLookup"|"multi"|"tags"|"date"|"datetime"|"record"|"list"|"json"|"hidden";
 required?:boolean;nullable?:boolean;optional?:boolean;hint?:string;placeholder?:string;options?:Choice[];lookup?:Lookup;fields?:Field[];default?:unknown;full?:boolean;min?:number;max?:number;step?:number;show?:(value:RecordData)=>boolean;recordType?:"boolean"|"string"|"mixed";
}
export const choices=(...items:string[]):Choice[]=>items.map(value=>({value,label:value.replaceAll("_"," ").toLowerCase().replace(/(^|\s)\w/g,c=>c.toUpperCase())}));
export const field=(name:string,label:string,options:Partial<Field>={}):Field=>({name,label,...options});
const amount=(v:unknown)=>v===undefined||v===null||v===""?"":(number(v)/100).toFixed(2);
function initialField(f:Field,v:unknown):unknown{
 const value=v===undefined?f.default:v;
 switch(f.type){
 case "money":case "percent":return amount(value);
 case "checkbox":return value===true;
 case "number":return value===undefined||value===null?"":String(value);
 case "date":return text(value).slice(0,10);
 case "datetime":return localDateTime(value);
 case "list":return rows(value).map(row=>formInitial(f.fields??[],row));
 case "multi":case "multiLookup":return strings(value);
 case "tags":return Array.isArray(value)?value.map(String).join(", "):text(value);
 case "json":return value===undefined?"":JSON.stringify(value,null,2);
 case "record":return Object.entries(record(value)).map(([key,val])=>({key,kind:Array.isArray(val)?"array":typeof val==="boolean"?"boolean":typeof val==="number"?"number":"string",value:Array.isArray(val)?val.map(String).join(", "):typeof val==="boolean"?val:String(val)}));
 default:return value===undefined||value===null?"":String(value);
 }
}
export function formInitial(fields:Field[],data:RecordData={}):RecordData{return Object.fromEntries(fields.map(f=>[f.name,initialField(f,data[f.name])]));}
const comma=(v:unknown)=>text(v).split(",").map(x=>x.trim()).filter(Boolean);
function decimalMinor(input:unknown,label:string){
 const s=text(input).trim();
 if(!/^-?\d+(?:\.\d{1,2})?$/.test(s))throw new Error(label+" must have at most two decimal places.");
 const negative=s.startsWith("-"),[whole,fraction=""]=s.replace(/^-/,"").split(".");
 const value=Number(whole)*100+Number(fraction.padEnd(2,"0"));
 if(!Number.isSafeInteger(value))throw new Error(label+" is too large.");
 return negative?-value:value;
}
export function serializeFields(fields:Field[],value:RecordData):RecordData{
 const result:RecordData={};
 for(const f of fields){
 if(f.show&&!f.show(value))continue;
 const v=value[f.name],empty=v===undefined||v===null||v==="";
 if(empty&&f.required)throw new Error(f.label+" is required.");
 if(empty&&f.nullable){result[f.name]=null;continue;}
 if(empty&&f.optional)continue;
 if(empty&&(f.type==="money"||f.type==="percent"||f.type==="number"||f.type==="datetime"||f.type==="date"))continue;
 switch(f.type){
 case "money":case "percent":result[f.name]=decimalMinor(v,f.label);break;
 case "number":{const n=Number(v);if(!Number.isSafeInteger(n))throw new Error(f.label+" must be a whole number.");result[f.name]=n;break;}
 case "datetime":{const d=new Date(text(v));if(!Number.isFinite(+d))throw new Error("Invalid "+f.label+".");result[f.name]=d.toISOString();break;}
 case "checkbox":result[f.name]=v===true;break;
 case "tags":result[f.name]=comma(v);break;
 case "multi":case "multiLookup":result[f.name]=strings(v);break;
 case "list":{const r=rows(v);if(f.required&&!r.length)throw new Error("Add at least one "+f.label.toLowerCase()+".");result[f.name]=r.map(x=>serializeFields(f.fields??[],x));break;}
 case "record":{
 const entries=rows(v),data:RecordData={};
 for(const item of entries){const key=text(item.key).trim();if(!key)throw new Error("Every "+f.label+" entry needs a key.");if(Object.hasOwn(data,key))throw new Error("Duplicate key: "+key);if(["__proto__","constructor","prototype"].includes(key))throw new Error("Invalid key.");const kind=text(item.kind);const raw=item.value;const val=kind==="boolean"?raw===true:kind==="number"?Number(raw):kind==="array"?comma(raw):text(raw);if(kind==="number"&&!Number.isFinite(val))throw new Error("Invalid number for "+key);data[key]=val;}
 result[f.name]=data;break;
 }
 case "json":try{result[f.name]=JSON.parse(text(v)||"{}");}catch{throw new Error(f.label+" must contain valid JSON.");}break;
 default:result[f.name]=text(v);break;
 }
 }
 return result;
}
export function RemotePicker({kind,value,onChange,multiple=false,placeholder}:{kind:Lookup;value:unknown;onChange:(v:unknown)=>void;multiple?:boolean;placeholder?:string}){
 const [search,setSearch]=useState(""),[open,setOpen]=useState(false),[options,setOptions]=useState<RecordData[]>([]),[known,setKnown]=useState<Record<string,string>>({}),[loading,setLoading]=useState(false),[error,setError]=useState("");
 const [pickPage,pick]=useState(1),[lastPage,pages]=useState(1)
 const [assets,cacheAssets]=useState<Record<string,RecordData>>({})
 const ref=useRef<HTMLDivElement>(null);
 const listBox=useRef<HTMLDivElement>(null);
 const hideOptions=()=>dismiss(listBox.current,()=>setOpen(false),true);
 useLayoutEffect(()=>{
   if(open&&listBox.current) return reveal(listBox.current,true);
 },[open]);
 const selected=multiple?strings(value):text(value)?[text(value)]:[];
 const key=selected.join(",");
 useEffect(()=>{
 const ids=key.split(",").filter(Boolean);
 const missing=ids.filter(x=>!known[x]);if(!missing.length)return;
 const c=new AbortController();Promise.all(missing.slice(0,30).map(async item=>{try{const response=await api.get<RecordData[]>(query("/admin/lookups/"+kind,{selected:item,limit:1}),c.signal);const asset=response.data[0];if(kind==="media"&&asset&&!c.signal.aborted)cacheAssets(v=>({...v,[item]:asset}));return [item,text(response.data[0]?.label,item)] as const;}catch{return [item,item] as const;}})).then(pairs=>{if(!c.signal.aborted)setKnown(v=>({...v,...Object.fromEntries(pairs)}));});
 return ()=>c.abort();
 // A selected value may be prefilled by an editor; labels are cached until the picker changes.
 },[key,kind]);
 useEffect(()=>{
 if(!open)return;
 const controller=new AbortController();setLoading(true);setError("");
 const timer=setTimeout(()=>{const isId=/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(search);api.get<RecordData[]>(query("/admin/lookups/"+kind,{q:isId?undefined:search,selected:isId?search:undefined,limit:20,page:kind==="media"?pickPage:1}),controller.signal).then(r=>{if(controller.signal.aborted)return;setOptions(r.data);if(kind==="media"){pages(Math.max(1,Math.ceil((r.meta?.total??r.data.length)/20)));cacheAssets(v=>({...v,...Object.fromEntries(r.data.map(item=>[text(item.id),item]))}));}setKnown(v=>({...v,...Object.fromEntries(r.data.map(x=>[text(x.id),text(x.label)]))}));}).catch(e=>{if(!controller.signal.aborted)setError(errorMessage(e));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});},160);
 return()=>{clearTimeout(timer);controller.abort();};
 },[kind,search,open,pickPage]);
 useEffect(()=>{const close=(event:PointerEvent)=>{if(!ref.current?.contains(event.target as Node))hideOptions();};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[]);
 return <div className="picker" ref={ref} onKeyDown={e=>{if(open&&e.key==="Escape"){e.preventDefault();e.stopPropagation();hideOptions();}}}>
 {selected.length>0&&<div className="selected-values">{selected.map(item=><span className="selection-chip" key={item}>{kind==="media"&&assets[item]&&<MediaThumb item={assets[item]}/>}<span>{known[item]??item.slice(0,8)}</span><button type="button" aria-label={"Remove "+(known[item]??item)} onClick={()=>onChange(multiple?selected.filter(x=>x!==item):"")}><X size={13}/></button></span>)}</div>}
 <div className="picker-control"><Search size={15}/><input value={search} onChange={e=>{pick(1);setSearch(e.target.value);setOpen(true);}} onFocus={()=>setOpen(true)} placeholder={placeholder??(kind==="media"?"Search name or extension…":"Search "+kind+"…")} aria-label={"Search "+kind} /><button type="button" className="icon-button" aria-label="Show options" aria-expanded={open} onClick={()=>open?hideOptions():setOpen(true)}><ChevronDown size={16}/></button></div>
 {open&&<div ref={listBox} className={"picker-options"+(kind==="media"?" libraryPicker":"")} role={kind==="media"?"group":"listbox"}>
   {loading?<div className="picker-message">Searching…</div>:error?<div className="picker-message error-text">{error}</div>:
    options.length===0?<div className="picker-message">No matching records</div>:options.map(item=>{
      const choose=()=>{const id=text(item.id);onChange(multiple?[...new Set([...selected,id])]:id);hideOptions();setSearch("");pick(1);}
      const chosen=selected.includes(text(item.id))
      return kind==="media"
        ? <div className="pickAsset" key={text(item.id)}>
            <MediaThumb item={item}/>
            <button type="button" aria-pressed={chosen} onClick={choose}>
              <strong>{text(item.label)}</strong>
              <small>{text(item.description)} · {text(item.status)} · {text(item.id).slice(0,8)}</small>
            </button>
          </div>
        : <button type="button" role="option" aria-selected={chosen} key={text(item.id)} onClick={choose}><strong>{text(item.label)}</strong><small>{text(item.description)} {text(item.status)}</small></button>
    })}
   {kind==="media"&&lastPage>1&&<div className="libraryPages">
     <button type="button" disabled={pickPage<=1||loading} onClick={()=>pick(p=>p-1)}>Previous</button>
     <span>{pickPage} / {lastPage}</span>
     <button type="button" disabled={pickPage>=lastPage||loading} onClick={()=>pick(p=>p+1)}>Next</button>
   </div>}
 </div>}
 </div>;
}
export function FieldControl({field:f,value,onChange,allValues}:{field:Field;value:unknown;onChange:(value:unknown)=>void;allValues:RecordData}){
 const inputId=useId(),type=f.type??"text";
 if(type==="hidden"||f.show&&!f.show(allValues))return null;
 const inputProps={id:inputId,required:f.required,min:f.min,max:f.max,placeholder:f.placeholder,autoComplete:"off"};
 let control:ReactNode;
 if(type==="lookup"||type==="multiLookup")control=<RemotePicker kind={f.lookup!} value={value} multiple={type==="multiLookup"} onChange={onChange} placeholder={f.placeholder}/>;
 else if(type==="checkbox")return <div className={"field toggle-field "+(f.full?"span-2":"")}><label htmlFor={inputId}><span>{f.label}{f.hint&&<small>{f.hint}</small>}</span><input id={inputId} type="checkbox" checked={value===true} onChange={e=>onChange(e.target.checked)}/><span className="switch"/></label></div>;
 else if(type==="textarea"||type==="json")control=<textarea {...inputProps} rows={type==="json"?5:3} value={text(value)} onChange={e=>onChange(e.target.value)} className={type==="json"?"mono":""}/>;
 else if(type==="select")control=<select {...inputProps} value={text(value)} onChange={e=>onChange(e.target.value)}><option value="">Select…</option>{(f.options??[]).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>;
 else if(type==="multi")control=<div className="check-grid">{(f.options??[]).map(o=><label key={o.value}><input type="checkbox" checked={strings(value).includes(o.value)} onChange={e=>onChange(e.target.checked?[...strings(value),o.value]:strings(value).filter(x=>x!==o.value))}/>{o.label}</label>)}</div>;
 else if(type==="list"){
 const list=rows(value);
 control=<div className="repeater">{list.map((row,index)=><div className="repeat-row" key={index}><div className="repeat-head"><span>{f.label} {index+1}</span><button type="button" aria-label={"Remove "+f.label+" "+(index+1)} className="icon-button danger-text" onClick={()=>onChange(list.filter((_,i)=>i!==index))}><Trash2 size={16}/></button></div><FormFields fields={f.fields??[]} value={row} onChange={next=>onChange(list.map((item,i)=>i===index?next:item))}/></div>)}<button type="button" className="button secondary small" onClick={()=>onChange([...list,formInitial(f.fields??[])])}><Plus size={15}/> Add {f.label.toLowerCase()}</button></div>;
 }else if(type==="record"){
 const list=rows(value),kind=f.recordType==="boolean"?"boolean":"string";
 control=<div className="record-editor">{list.map((item,i)=><div className="record-row" key={i}><input aria-label={f.label+" key "+(i+1)} placeholder="Key" value={text(item.key)} onChange={e=>onChange(list.map((r,n)=>n===i?{...r,key:e.target.value}:r))}/>{f.recordType==="mixed"||!f.recordType?<select aria-label="Value type" value={text(item.kind,"string")} onChange={e=>onChange(list.map((r,n)=>n===i?{...r,kind:e.target.value,value:e.target.value==="boolean"?false:""}:r))}><option value="string">Text</option><option value="number">Number</option><option value="boolean">Yes / no</option><option value="array">List</option></select>:null}{item.kind==="boolean"?<label className="check-label"><input type="checkbox" checked={item.value===true} onChange={e=>onChange(list.map((r,n)=>n===i?{...r,value:e.target.checked}:r))}/> Enabled</label>:<input aria-label={f.label+" value "+(i+1)} placeholder={item.kind==="array"?"Comma-separated":"Value"} value={text(item.value)} onChange={e=>onChange(list.map((r,n)=>n===i?{...r,value:e.target.value}:r))}/>}<button type="button" className="icon-button danger-text" aria-label="Remove entry" onClick={()=>onChange(list.filter((_,n)=>n!==i))}><Trash2 size={15}/></button></div>)}<button type="button" className="button secondary small" onClick={()=>onChange([...list,{key:"",kind,value:kind==="boolean"?false:""}])}><Plus size={15}/> Add entry</button></div>;
 }else control=<div className={type==="money"||type==="percent"?"number-input":""}>{type==="money"&&<span>₹</span>}<input {...inputProps} type={type==="datetime"?"datetime-local":type==="money"||type==="percent"?"number":type==="tags"?"text":type} step={type==="money"||type==="percent"?0.01:f.step??(type==="number"?1:undefined)} value={text(value)} onChange={e=>onChange(e.target.value)}/>{type==="percent"&&<span>%</span>}</div>;
 return <div className={"field "+((f.full||["textarea","list","record","json","multi","multiLookup"].includes(type))?"span-2":"")}><label htmlFor={inputId}>{f.label}{f.required&&<span className="required"> *</span>}</label>{control}{f.hint&&<small className="field-hint">{f.hint}</small>}</div>;
}
export function FormFields({fields,value,onChange}:{fields:Field[];value:RecordData;onChange:(v:RecordData)=>void}){
 return <div className="form-grid">{fields.map(f=><FieldControl key={f.name} field={f} value={value[f.name]} allValues={value} onChange={next=>onChange({...value,[f.name]:next})}/>)}</div>;
}
export function ActionForm({fields,initial={},submit,onDone,onCancel,buttonLabel="Save changes",description,danger=false}:{fields:Field[];initial?:RecordData;submit:(body:RecordData,key:string)=>Promise<unknown>;onDone:(data:unknown)=>void;onCancel:()=>void;buttonLabel?:string;description?:string;danger?:boolean}){
 const [value,setValue]=useState(()=>formInitial(fields,initial)),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const key=useRef(crypto.randomUUID()),{notify,invalidate}=useApp();
 async function handle(event:FormEvent){event.preventDefault();setError("");setBusy(true);try{const body=serializeFields(fields,value);if(fields.some(f=>f.name==="mixedExtra")){body.attributes={...record(body.attributes),...(body.gsm!==undefined?{gsm:body.gsm}:{}),samplePrice:body.samplePrice??0,minPerColour:body.minPerColour??0,mixedExtra:body.mixedExtra??0};for(const key of ["fabric","sizeChart"]){
 const value=text(body[key]).trim();
 if(value.length>1000)throw Error("Fabric and size guide fields allow up to 1000 characters each.");
 if(value)record(body.attributes)[key]=value;
 delete body[key];
 }
 delete body.gsm;delete body.samplePrice;delete body.minPerColour;delete body.mixedExtra;}
 const result=await submit(body,key.current);invalidate();notify("Changes saved");onDone(result);}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 return <form onSubmit={handle} className="action-form">{description&&<p className="form-notice">{description}</p>}<FormFields fields={fields} value={value} onChange={setValue}/>{error&&<div className="error-banner" role="alert"><AlertCircle size={18}/><span>{error}</span></div>}<div className="form-footer"><button type="button" className="button secondary" onClick={onCancel} disabled={busy}>Cancel</button><button type="submit" className={"button "+(danger?"danger":"primary")} disabled={busy}>{busy&&<LoaderCircle size={17} className="spin"/>}{busy?"Saving…":buttonLabel}</button></div></form>;
}
