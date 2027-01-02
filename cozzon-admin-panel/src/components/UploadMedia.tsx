import { useEffect, useRef, useState } from "react";
import { CheckCircle, Image, Upload, X, ChevronUp, ChevronDown } from "lucide-react";
import { api, text, errorMessage } from "../api";
import { useApp } from "../context";
import { useDialogs } from "./dialogs";
import { fileSize } from "./MediaThumb";

type Upload = {
  key:string;
  file:File;
  description:string;
  progress:number;
  status:"Queued"|"Uploading"|"Processing"|"Publishing"|"Published"|"Uploaded"|"Draft saved"|"Failed";
  savedId?:string;
  problem?:string;
};

function QueuedPreview({file}:{file:File}){
  const [url,setUrl]=useState("");
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const src=URL.createObjectURL(file);
    setUrl(src);
    return ()=>URL.revokeObjectURL(src);
  },[file]);
  if(!url || failed)return <span className="queuePhoto"><Image aria-hidden="true"/></span>;
  return file.type.startsWith("video/")
    ? <video className="queuePhoto" muted playsInline preload="metadata" controls src={url} onError={()=>setFailed(true)} aria-label={"Preview "+file.name}/>
    : <img className="queuePhoto" src={url} alt={file.name} onError={()=>setFailed(true)}/>;
}

export function UploadMedia({gallery=false}:{gallery?:boolean}) {
  const [queue,setQueue]=useState<Upload[]>([]);
  const [publish,setPublish]=useState(false);
  const [busy,setBusy]=useState(false);
  const {invalidate}=useApp();
  const {close}=useDialogs();
  const removed=useRef(new Set<string>());
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);

  const [featured,setFeatured]=useState(true);
  const [batchError,setBatchError]=useState("");
  const [finished,setFinished]=useState(false);
  const waiting=queue.filter(item=>item.status==="Queued"||item.status==="Failed");
  const ready=queue.length>0 && !finished && queue.length<=10 && queue.every(item=>item.description.trim());
  const count=gallery?queue.length:waiting.length;
  const unit=gallery?(publish?"photo":"draft"):"file";
  const action=gallery?(publish?"Publish":"Save"):"Upload";
  const hasErrors=!!batchError||waiting.some(item=>item.status==="Failed");
  const label=hasErrors?"Retry remaining":action+" "+count+" "+unit+(count===1?"":"s");

  function addFiles(files:FileList|null) {
    if(!files?.length || busy || finished)return;
    if(gallery && queue.length+files.length>10){
      setBatchError("Choose up to 10 photos at a time. You can add "+(10-queue.length)+" more.");
      return;
    }
    const added=Array.from(files,file=>({file,description:gallery?describe(file):"",key:crypto.randomUUID(),progress:0,status:"Queued" as const}));
    setBatchError("");
    setQueue(previous=>previous.concat(added));
  }
  function describe(file:File) {
    return file.name.replace(/\.[^.]+$/,"").replace(/[<>_-]+/g," ").replace(/\s+/g," ").trim().slice(0,200);
  }
  function move(index:number,offset:number){
    setQueue(entries=>{
      const next=entries.slice();
      const [current]=next.splice(index,1);
      if(current)next.splice(index+offset,0,current);
      return next;
    });
  }
  function update(key:string,patch:Partial<Upload>){
    setQueue(items=>items.map(item=>item.key===key?{...item,...patch}:item));
  }
  async function start(){
    if(active.current || (gallery&&!ready))return;
    setBusy(true);
    const controller=new AbortController();
    active.current=controller;
    const saved=new Map(queue.map(item=>[item.key,item.savedId]));
    setBatchError("");
    try {
      for(const entry of waiting){
        if(controller.signal.aborted)break;
        const {file,key}=entry;
        if(removed.current.has(key))continue;
        try {
          let id=entry.savedId;
          if(!id){
            const video=["video/mp4","video/webm"].includes(file.type);
            if((gallery||!video)&&!["image/jpeg","image/webp","image/png"].includes(file.type))
              throw Error(gallery?"Choose a JPEG, PNG or WebP photo.":"Select a JPEG, PNG, WebP, MP4 or WebM file.");
            if(!file.size||file.size>(video?25:8)*1024*1024)
              throw Error(file.size?"Exceeds "+(video?25:8)+" MB.":"Empty file.");
            update(key,{status:"Uploading",progress:0,problem:undefined});
            const result=await api.upload(file,progress=>{
              update(key,{progress,status:progress===100?"Processing":"Uploading"});
            },controller.signal);
            id=text(result.data.id);
            if(!id)throw Error("The server did not return an upload ID.");
            saved.set(key,id);
            update(key,{savedId:id,progress:100});
          }
          if(!gallery&&publish&&!controller.signal.aborted){
            update(key,{status:"Publishing",problem:undefined});
            await api.mutate("PATCH","/admin/media/"+id,{public:true});
          }
          update(key,{status:!gallery&&publish?"Published":"Uploaded",problem:undefined});
        } catch(error){
          if(controller.signal.aborted)break;
          update(key,{status:"Failed",problem:errorMessage(error)});
        }
      }
      if(gallery && !controller.signal.aborted){
        const photos=queue.filter(item=>!removed.current.has(item.key));
        if(!photos.length)return;
        if(photos.some(item=>!saved.get(item.key))){
          setBatchError("Retry or remove failed photos to finish this batch. Successful uploads are saved privately.");
          return;
        }
        try {
          await api.mutate("POST","/admin/gallery/photos",{
            publish,featured,
            photos:photos.map(photo=>({mediaId:saved.get(photo.key),title:photo.description.trim()}))
          });
          setFinished(true);
          setQueue(previous=>previous.map(item=>({...item,status:publish?"Published":"Draft saved"})));
        } catch(error) {
          setBatchError(errorMessage(error));
        }
      }
    } finally {
      removed.current.clear();
      active.current=null;
      setBusy(false);
      invalidate();
    }
  }
  return <div className="action-form mediaQueue" data-gallery={gallery}>
    {!finished&&<label className="file-drop"
      onDragOver={event=>{event.preventDefault();event.dataTransfer.dropEffect=busy?"none":"copy";}}
      onDrop={event=>{event.preventDefault();addFiles(event.dataTransfer.files);}}>
      <Upload size={26}/><strong>{gallery?(queue.length?"Add more photos":"Choose gallery photos"):"Choose files"}</strong>
      <span>{gallery?"Drop up to 10 photos here or click to browse. JPEG, PNG or WebP · 8 MB each.":"JPEG, PNG or WebP up to 8 MB each. MP4 or WebM up to 25 MB each."}</span>
      <input type="file" multiple disabled={busy} accept={gallery?"image/jpeg,image/png,image/webp":"image/jpeg,image/png,image/webp,video/mp4,video/webm"}
        onChange={event=>{
          addFiles(event.target.files);
          event.target.value="";
        }}/>
    </label>}
    {gallery&&queue.length>0&&!finished&&<small>
      {queue.length} of 10 selected. Edit each description for screen readers and use the arrows to set the order.
    </small>}
    {queue.length>0&&<ul className="mediaQueueList">{queue.map((entry,index)=>{
      const {file,key,progress,status,problem,savedId}=entry;
      return <li key={key}>
        <QueuedPreview file={file}/>
        <div className="queueInfo">
          <strong>{file.name}</strong>
          {gallery&&!finished&&<input type="text" aria-label={"Description for "+file.name}
            maxLength={200} disabled={busy} value={entry.description} placeholder="Describe this photo" aria-invalid={!entry.description.trim()} required
            onChange={event=>update(key,{description:event.target.value})}/>}

          <small>{fileSize(file.size)} · <span role="status">{status==="Uploading"?progress+"% uploaded":status}</span></small>
          {["Uploading","Processing","Publishing"].includes(status)&&
            <progress max={100} value={progress} aria-label={"Upload progress for "+file.name}/>}
          {problem&&<small className="error-text" role="alert">{savedId?"Saved privately. Publishing failed. ":""}{problem}</small>}
        </div>
        {gallery&&!finished&&<div className="galleryReorder">
          <button className="icon-button" type="button" disabled={busy||index===0} aria-label={"Move up "+file.name} onClick={()=>move(index,-1)}><ChevronUp size={16}/></button>
          <button className="icon-button" type="button" disabled={busy||index===queue.length-1} aria-label={"Move down "+file.name} onClick={()=>move(index,1)}><ChevronDown size={16}/></button>
        </div>}
        {finished||(!gallery&&["Uploaded","Published"].includes(status))?<CheckCircle className="uploadOk" aria-label="Success" size={20}/>:
          <button className="icon-button" disabled={busy&&(gallery||status!=="Queued")} type="button"
            aria-label={"Remove "+file.name} onClick={()=>{if(active.current)removed.current.add(key);setBatchError("");setQueue(list=>list.filter(item=>item.key!==key));}}><X size={18}/></button>}
      </li>;
    })}</ul>}
    {gallery && finished ? <p role="status" className="gallerySaved">{queue.length} {queue.length===1?"photo":"photos"} {publish?"published in the gallery.":"saved as gallery drafts."}</p> : gallery ? <>
      <label className="check-label"><input type="checkbox" checked={publish} disabled={busy||finished}
        onChange={event=>setPublish(event.target.checked)}/> Publish these photos now</label>
      <label className="check-label"><input type="checkbox" checked={featured} disabled={busy||finished}
        onChange={event=>setFeatured(event.target.checked)}/> Show on homepage when published</label>
      <small>{publish?"Publishing makes these files public. Photos appear in the order shown above.":"Draft photos stay private. Publish their files in Media before publishing the entries."}</small>
      {batchError&&<div className="error-banner" role="alert">{batchError}</div>}
    </> : <>
    <label className="check-label"><input type="checkbox" checked={publish} disabled={busy}
      onChange={event=>setPublish(event.target.checked)}/> Publish catalogue files after upload</label>
    <small>Keep customer artwork and proofs private. You can upload 10 files per minute.</small>
    </>}
    <div className="form-footer">
      <button className="button secondary" disabled={busy} onClick={close}>{gallery?(finished?"Done":"Cancel"):(waiting.length?"Cancel":"Done")}</button>
      {!finished&&<button className="button primary" disabled={busy||(gallery?!ready:!waiting.length)} onClick={start}>
        {busy?"Uploading…":label}
      </button>}
    </div>
  </div>;
}

