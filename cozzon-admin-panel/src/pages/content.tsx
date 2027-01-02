import { DeleteButton, DeleteContent } from "../components/DeleteButton";
import { useApp } from "../context";
import { UploadMedia } from "../components/UploadMedia";
import { Plus,Upload,FileText } from "lucide-react";
import { api,record,text,number,date,shortId,type RecordData } from "../api";
import { useDialogs } from "../components/dialogs";
import { field,choices,type Field } from "../components/forms";
import { PageHeading,ResourceList,RowButton,Details,Section,Badge,col,statusCol,dateCol,nameCell } from "../components/ui";
const contentFields:Field[]=[field("kind","Content type",{type:"select",options:choices("CMS","PORTFOLIO","TESTIMONIAL"),required:true,default:"CMS"}),field("status","Publication status",{type:"select",options:choices("DRAFT","PUBLISHED","ARCHIVED"),required:true,default:"DRAFT"}),field("title","Title",{required:true,full:true}),field("slug","Slug",{required:true,hint:"Lowercase letters, numbers and hyphens."}),field("displayOrder","Display order",{type:"number",default:0,required:true}),field("publishAt","Scheduled publication",{type:"datetime",nullable:true}),field("body","Content fields",{type:"record",recordType:"mixed",hint:"Store text, image/media IDs, numbers or lists. Text is safely escaped by the storefront."})];
export function ContentPage(){
 const dialogs=useDialogs();
 const {can}=useApp();
 const edit=(r?:RecordData,kind=text(r?.kind)||"CMS")=>{
 const client=kind==="PORTFOLIO",review=kind==="TESTIMONIAL"
 const payload=record(r?.body)
 const path=r?"/admin/content/"+text(r.id):"/admin/content"
 const method=r?"PUT":"POST"
 if(kind==="GALLERY"){
   const fields=contentFields.filter(f=>f.name!=="kind"&&f.name!=="body").map(f=>
     f.name==="title"?{...f,label:"Accessible description",hint:"Describe the scene for screen readers. Hidden in the grid."}:f)
   fields.push(
     field("mediaId","Photo or video",{type:"lookup",lookup:"media",required:true,full:true,hint:"For multiple photos, use Upload gallery photos on the Content page. For videos, upload and publish the file in Media first."}),
     field("thumbnailId","Thumbnail / video poster",{type:"lookup",lookup:"media",full:true,hint:"Select a public photo for videos. Leave blank for automatic image thumbnails."}),
     field("featured","Show on homepage",{type:"checkbox",default:true,full:true}),
     field("focalX","Horizontal focus (%)",{type:"number",min:0,max:100,required:true,default:50,hint:"0 left, 100 right"}),
     field("focalY","Vertical focus (%)",{type:"number",min:0,max:100,required:true,default:50,hint:"0 top, 100 bottom"})
   )
   dialogs.form({title:r?"Edit gallery item":"Add gallery item",fields,initial:{...r,...payload},method,path,wide:true,
     submit:async({mediaId,thumbnailId,featured,focalX,focalY,...base})=>
       api.mutate(method,path,{...base,kind,body:{mediaId,thumbnailId:thumbnailId||"",featured,focalX,focalY}})
   })
   return
 }
 if(!client&&!review){dialogs.form({title:r?"Edit content":"Add website content",fields:contentFields,initial:r??{},path,method,wide:true});return}
 const fields=contentFields.filter(x=>x.name!=="body"&&x.name!=="kind").map(x=>x.name==="title"?{...x,label:client?"Company or organisation name":"Reviewer name"}:x)
 const image=(label:string)=>field("imageId",label,{type:"lookup",lookup:"media",hint:"Choose a published public image.",full:true})
 fields.push(...(client?[{...image("Company logo (PNG)"),required:true,hint:"Choose a public PNG logo with a transparent background."},field("website","Company website (optional)",{full:true,hint:"Use the full https:// address or leave blank for a logo without a link."})]:[image("Review screenshot"),field("quote","Buyer review",{type:"textarea",full:true})]))
 dialogs.form({title:client?"Client organisation":"Buyer review",fields,initial:{...r,imageId:payload.imageId||payload.logoId||payload.screenshotId,website:payload.website||payload.url,quote:payload.quote||payload.text,description:payload.description},method,path,wide:true,
 submit:async({imageId,website,quote,description,...base})=>{
 const {logoId,screenshotId,url,text:oldText,...other}=payload
 const body={...other,imageId:imageId||"",...(client?{website:website||"",description:description||oldText||""}:{quote:quote||""})}
 if(client&&!imageId)throw Error("Select a company logo.")
 if(client&&website&&!/^https?:\/\/[^\s]+$/i.test(String(website)))throw Error("Enter the full company URL, including https://")
 if(!client&&!imageId&&!quote)throw Error("Add a review screenshot or review text")
 return api.mutate(method,path,{...base,kind,body})
 }})
 }
  return <><PageHeading title="Website content" description="Manage gallery photos, videos, website pages, clients and reviews." actions={<>{can("media.manage")&&<button className="button primary" onClick={()=>dialogs.open("Upload gallery photos",<UploadMedia gallery/>,{wide:true,subtitle:"Arrange your photos and edit the descriptions before saving."})}><Upload size={17}/> Upload gallery photos</button>}<button className="button" onClick={()=>edit(undefined,"GALLERY")}>Add gallery item</button><button className="button" onClick={()=>edit(undefined,"PORTFOLIO")}>Add client</button><button className="button" onClick={()=>edit(undefined,"TESTIMONIAL")}>Add buyer review</button><button className="button primary" onClick={()=>edit()}><Plus size={18}/> Add content</button></>}/><ResourceList path="/admin/content" title="Content library" filters={[{key:"kind",label:"All content types",options:choices("GALLERY","CMS","PORTFOLIO","TESTIMONIAL")}]} columns={[col("Title","title",r=>nameCell(r.title,r.slug)),col("Type","kind",r=><Badge value={r.kind}/>),statusCol(),col("Order","displayOrder"),dateCol("Publish date","publishAt",true),dateCol("Created","createdAt")]} actions={r=><><RowButton onClick={()=>dialogs.open(text(r.title),<><Details items={[{label:"Type",value:text(r.kind)},{label:"Status",value:<Badge value={r.status}/>},{label:"Slug",value:text(r.slug)},{label:"Scheduled",value:date(r.publishAt,true)}]}/><Section title="Content fields"><Details items={Object.entries(record(r.body)).map(([k,v])=>({label:k,value:Array.isArray(v)?v.join(", "):String(v)}))}/></Section><button className="button primary" onClick={()=>edit(r)}><FileText size={16}/> Edit content</button></>)}>Preview</RowButton><RowButton onClick={()=>edit(r)}>Edit</RowButton><DeleteContent kind={text(r.kind)} title={text(r.title)} id={text(r.id)}/></>}/></>;
}
export function FeedbackPage(){
 const dialogs=useDialogs();
 const moderate=(r:RecordData)=>dialogs.form({title:"Moderate feedback",subtitle:text(r.displayName)+" · "+number(r.rating)+"/5",fields:[field("status","Moderation decision",{type:"select",options:choices("PUBLISHED","REJECTED","ARCHIVED"),required:true}),field("featured","Feature review",{type:"checkbox"}),field("displayOrder","Display order",{type:"number",default:0}),field("reason","Moderation reason",{type:"textarea",required:true})],initial:{...r,status:r.status==="PENDING"?"PUBLISHED":r.status},path:"/admin/feedback/"+text(r.id),method:"PATCH",description:"The original customer rating and review remain immutable.",buttonLabel:"Save moderation"});
 return <><PageHeading title="Customer feedback" description="Review customer submissions and control which testimonials appear on the storefront."/><ResourceList path="/admin/feedback" title="Customer reviews" filters={[{key:"status",label:"All statuses",options:choices("PENDING","PUBLISHED","REJECTED","ARCHIVED")}]} columns={[col("Customer","displayName"),col("Rating","rating",r=><span className="rating">{"★".repeat(Math.max(0,Math.min(5,number(r.rating))))}<span className="muted"> {number(r.rating)}/5</span></span>),col("Review","comment",r=><span className="clamp-two">{text(r.comment)}</span>),statusCol(),dateCol("Submitted","createdAt")]} actions={r=><><RowButton onClick={()=>dialogs.open("Review by "+text(r.displayName),<><Details items={[{label:"Rating",value:number(r.rating)+"/5"},{label:"Order",value:shortId(r.orderId)},{label:"Status",value:<Badge value={r.status}/>},{label:"Review",value:text(r.comment)}]}/><button className="button primary" onClick={()=>moderate(r)}>Moderate review</button></>)}>Moderate</RowButton><DeleteButton type="review" name={text(r.displayName)} path={"/admin/feedback/"+text(r.id)} message="Delete this customer review from moderation and the website? The purchase record stays intact."/></>}/></>;
}
export { MediaPage } from "./MediaPage";
