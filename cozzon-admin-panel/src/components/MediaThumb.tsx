import { useEffect, useRef, useState } from "react";
import { FileImage, Play } from "lucide-react";
import { api, text, type RecordData } from "../api";
import { useDialogs } from "./dialogs";
import { MediaPreview } from "./ui";
import "./media.css";

export function fileSize(bytes:number) {
  if(bytes<1024)return bytes+" B";
  if(bytes<1048576)return Math.ceil(bytes/1024)+" KB";
  return (bytes/1048576).toFixed(1)+" MB";
}

export function previewTitle(item:RecordData) {
  return text(item.filename)||text(item.label)||text(item.id);
}

export function MediaThumb({item}:{item:RecordData}) {
  const dialogs=useDialogs();
  const box=useRef<HTMLButtonElement>(null);
  const [src,setSrc]=useState("");
  const id=text(item.id);
  const video=text(item.mime).startsWith("video/");
  const available=!!item.thumbnailUrl;
  const name=previewTitle(item);
  useEffect(()=>{
    setSrc("");
    if(!available||!box.current)return;
    const controller=new AbortController();
    let url="";
    const fetchPreview=()=>{
      api.blob("/media/"+encodeURIComponent(id)+"/thumbnail",controller.signal).then(blob=>{
        if(controller.signal.aborted || blob.type!=="image/webp")return;
        url=URL.createObjectURL(blob);
        setSrc(url);
      }).catch(()=>{ /* Keep the file icon on unavailable or restricted media. */ });
    };
    const observer=window.IntersectionObserver?new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){
        observer?.disconnect();
        fetchPreview();
      }
    },{rootMargin:"90px"}):null;
    if(observer)observer.observe(box.current);
    else fetchPreview();
    return ()=>{
      controller.abort();
      observer?.disconnect();
      if(url)URL.revokeObjectURL(url);
    };
  },[id,available]);

  return <button type="button" ref={box} className="libraryThumb" title={"Preview "+name}
    aria-label={"Preview "+name} onClick={event=>{
      event.stopPropagation();
      dialogs.open(name,<div className="libraryPreview"><MediaPreview id={id} mime={text(item.mime)}/></div>,{wide:true});
    }}>
    {src?<img loading="lazy" src={src} alt="" onError={()=>setSrc("")}/>:<FileImage size={23}/>}
    {video && <Play className="libraryPlay" aria-hidden="true" fill="currentColor" size={19}/>}
  </button>;
}
