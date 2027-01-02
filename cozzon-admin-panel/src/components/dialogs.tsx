import {reveal,dismiss} from "../../../cozzon-theme/popup";
import {useLayoutEffect} from "react";
import { createContext,useContext,useState,useEffect,useRef,useCallback,type ReactNode } from "react";
import { X } from "lucide-react";
import { ActionForm,type Field } from "./forms";
import { api,type RecordData } from "../api";
interface DialogSpec {id:string;title:string;subtitle?:string;content:ReactNode;wide?:boolean}
export interface FormSpec{title:string;subtitle?:string;fields:Field[];initial?:RecordData;method?:string;path?:string;submit?:(body:RecordData,key:string)=>Promise<unknown>;idempotent?:boolean;buttonLabel?:string;description?:string;danger?:boolean;wide?:boolean;onDone?:(result:unknown)=>void}
const DialogContext=createContext<{open:(title:string,content:ReactNode,options?:{subtitle?:string;wide?:boolean})=>void;form:(options:FormSpec)=>void;close:()=>void}|null>(null);
export function DialogProvider({children}:{children:ReactNode}){
 const [dialogs,setDialogs]=useState<DialogSpec[]>([]);
 const close=useCallback(()=>{
   const box=document.querySelector<HTMLElement>('.drawer[aria-modal="true"]');
   const id=box?.dataset.dialogId;
   if(id) dismiss(box,()=>setDialogs(list=>list.filter(d=>d.id!==id)));
 },[]);
 const open=useCallback((title:string,content:ReactNode,options?:{subtitle?:string;wide?:boolean})=>setDialogs(v=>[...v,{id:crypto.randomUUID(),title,content,...options}]),[]);
 const form=useCallback((options:FormSpec)=>{
 open(options.title,<ActionForm fields={options.fields} initial={options.initial} description={options.description} buttonLabel={options.buttonLabel} danger={options.danger} submit={options.submit??((body,key)=>api.mutate(options.method??"POST",options.path!,body,options.idempotent?key:undefined))} onDone={result=>{close();options.onDone?.(result);}} onCancel={close}/>,{wide:options.wide,subtitle:options.subtitle});
 },[open,close]);
 return <DialogContext.Provider value={{open,form,close}}>{children}{dialogs.map((d,index)=><Modal key={d.id} dialog={d} active={index===dialogs.length-1} close={close} index={index}/>)}</DialogContext.Provider>;
}
function Modal({dialog,active,close,index}:{dialog:DialogSpec;active:boolean;close:()=>void;index:number}){
 const ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
   if(ref.current) return reveal(ref.current)
 },[]);
 useEffect(()=>{
 if(!active)return;
 const before=document.activeElement as HTMLElement|null;
 const box=ref.current;box?.focus();
 const handle=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();close();}if(e.key==="Tab"&&box){const focusable=[...box.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[href],[tabindex='0']")].filter(el=>el.getClientRects().length>0);const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement===box)){last?.focus();e.preventDefault();}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault();}}};
 document.addEventListener("keydown",handle);
 const previous=document.body.style.overflow;document.body.style.overflow="hidden";
 return()=>{document.removeEventListener("keydown",handle);document.body.style.overflow=previous;before?.focus();};
 },[active,close]);
 return <div className="modal-layer" style={{zIndex:60+index}} aria-hidden={!active} inert={!active}><div className="modal-backdrop"/><section className={"drawer "+(dialog.wide?"wide":"")} ref={ref} data-dialog-id={dialog.id} role="dialog" aria-modal={active} aria-label={dialog.title} tabIndex={-1}><header className="drawer-header"><div><h2>{dialog.title}</h2>{dialog.subtitle&&<p>{dialog.subtitle}</p>}</div><button className="icon-button close-button" onClick={close} aria-label="Close dialog"><X size={22}/></button></header><div className="drawer-content">{dialog.content}</div></section></div>;
}
export function useDialogs(){const value=useContext(DialogContext);if(!value)throw new Error("Dialog provider missing");return value;}
