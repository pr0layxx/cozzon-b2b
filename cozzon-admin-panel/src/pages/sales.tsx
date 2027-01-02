import { useState,useRef,useEffect } from "react";
import { Plus,CalendarDays,ArrowRight,Phone,MessageSquare,Calculator,Download } from "lucide-react";
import { api,record,rows,text,number,money,date,shortId,localDay,query,errorMessage,type RecordData } from "../api";
import { useApp } from "../context";
import { useQuery } from "../hooks";
import { useDialogs } from "../components/dialogs";
import { field,choices,FormFields,formInitial,serializeFields,type Field } from "../components/forms";
import { ManualOrder,customisationFields } from "./commerce";
import { PageHeading,ResourceList,DataTable,RowButton,Details,Section,Badge,Loading,ErrorState,DownloadButton,EmptyState,col,statusCol,moneyCol,dateCol,nameCell,Card } from "../components/ui";
const bookingContactFields:Field[]=[field("name","Contact name",{required:true}),field("email","Email",{type:"email",required:true}),field("business","Business name",{required:true}),field("phone","Phone",{required:true}),field("quantity","Expected quantity",{type:"number",optional:true,min:1}),field("reason","Consultation purpose",{type:"textarea",required:true})];
function BookingEditor({row}:{row?:RecordData}){
 const [day,setDay]=useState(localDay()),[selected,setSelected]=useState(""),[state,setState]=useState(()=>formInitial(row?[field("reason","Rescheduling reason",{type:"textarea",required:true})]:bookingContactFields)),[busy,setBusy]=useState(false),[error,setError]=useState("");const {notify,invalidate}=useApp(),{close}=useDialogs();
 const slots=useQuery<RecordData>(query("/bookings/slots",{date:day})),times=Array.isArray(slots.data?.slots)?slots.data.slots.filter((x):x is string=>typeof x==="string"):[];
 const displayTime=(v:string)=>{try{return new Intl.DateTimeFormat("en-IN",{hour:"2-digit",minute:"2-digit",timeZone:text(slots.data?.timeZone,"Asia/Kolkata")}).format(new Date(v));}catch{return date(v,true);}};
 const fields=row?[field("reason","Rescheduling reason",{required:true,type:"textarea"})]:bookingContactFields;
 return <form className="action-form" onSubmit={async e=>{e.preventDefault();setError("");setBusy(true);try{if(!selected)throw new Error("Select an available time slot.");const b=serializeFields(fields,state);await api.mutate("POST",row?"/admin/bookings/"+text(row.id)+"/reschedule":"/admin/bookings",{...b,start:selected});notify(row?"Booking rescheduled":"Booking created");invalidate();close();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}}><FormFields fields={fields} value={state} onChange={setState}/><Section title="Choose appointment time"><div className="field"><label htmlFor="booking-date">Appointment date</label><input id="booking-date" type="date" min={localDay()} value={day} onChange={e=>{setDay(e.target.value);setSelected("");}} required/></div>{slots.loading?<Loading/>:slots.error?<ErrorState message={slots.error} onRetry={slots.reload}/>:<><p className="muted">Time zone: {text(slots.data?.timeZone,"Business time zone")}</p><div className="slot-grid">{times.map(v=><button type="button" key={v} className={"slot-button "+(v===selected?"selected":"")} onClick={()=>setSelected(v)}>{displayTime(v)}</button>)}</div>{!times.length&&<EmptyState title="No available appointments" text="Choose another date."/>}</>}</Section>{error&&<div className="error-banner" role="alert">{error}</div>}<div className="form-footer"><button className="button secondary" type="button" onClick={close}>Cancel</button><button className="button primary" disabled={busy||!selected}>{row?"Reschedule booking":"Book appointment"}</button></div></form>;
}
function BookingDetail({row}:{row:RecordData}){
 const dialogs=useDialogs();
 return <><Details items={[{label:"Contact",value:text(row.name)},{label:"Business",value:text(row.business)},{label:"Email",value:text(row.email)},{label:"Phone",value:text(row.phone)},{label:"Appointment",value:date(row.start,true)},{label:"Status",value:<Badge value={row.status}/>},{label:"Expected quantity",value:text(row.quantity,"—")},{label:"Purpose",value:text(row.reason)}]}/>{row.status==="CONFIRMED"&&<div className="detail-toolbar"><button className="button secondary" onClick={()=>dialogs.open("Reschedule appointment",<BookingEditor row={row}/>,{wide:true})}><CalendarDays size={17}/> Reschedule</button><button className="button primary" onClick={()=>dialogs.form({title:"Update appointment",fields:[field("status","Status",{type:"select",options:choices("COMPLETED","NO_SHOW","CANCELLED"),required:true}),field("reason","Reason",{type:"textarea",required:true})],method:"PATCH",path:"/admin/bookings/"+text(row.id)})}>Update status</button></div>}</>;
}
export function BookingsPage(){
 const dialogs=useDialogs();
 return <><PageHeading title="Consultation bookings" description="Schedule consultations, manage booking capacity and record appointment outcomes." actions={<button className="button primary" onClick={()=>dialogs.open("New consultation booking",<BookingEditor/>,{wide:true})}><Plus size={18}/> Book appointment</button>}/><ResourceList path="/admin/bookings" title="Appointments" search="Search contact, business or email" filters={[{key:"status",label:"All statuses",options:choices("CONFIRMED","CANCELLED","COMPLETED","NO_SHOW")}]} columns={[col("Contact","name",r=>nameCell(r.name,r.email)),col("Business","business"),dateCol("Appointment","start",true),col("Quantity","quantity"),statusCol(),col("Phone","phone")]} actions={r=><RowButton onClick={()=>dialogs.open("Consultation — "+text(r.name),<BookingDetail row={r}/>)}>View</RowButton>}/></>;
}
const leadFields:Field[]=[field("name","Contact name",{required:true}),field("email","Email",{type:"email",required:true}),field("business","Business name",{optional:true}),field("phone","Phone",{optional:true}),field("notes","Enquiry notes",{type:"textarea",optional:true})];
const stageOptions=choices("NEW","CONTACTED","QUALIFIED","PROPOSED","NEGOTIATION","WON","LOST");
export function LeadsPage(){
 const dialogs=useDialogs();
 const open=(row:RecordData)=>dialogs.open("Lead — "+text(row.name),<LeadDetails id={text(row.id)}/>,{wide:true,subtitle:text(row.business)});
 return <><PageHeading title="Leads & CRM" description="Track enquiries, sales stages, activity and customer conversions." actions={<button className="button primary" onClick={()=>dialogs.form({title:"Create lead",fields:leadFields,path:"/admin/leads"})}><Plus size={18}/> New lead</button>}/><ResourceList path="/admin/leads" title="Sales pipeline" search="Search name or email" filters={[{key:"stage",label:"All stages",options:stageOptions}]} columns={[col("Lead","name",r=>nameCell(r.name,r.email)),col("Business","business"),statusCol("Stage","stage"),col("Source","source"),moneyCol("Estimated value","estimatedValue"),dateCol("Follow-up","followUp",true),dateCol("Created","createdAt")]} onRow={open} actions={r=><RowButton onClick={()=>open(r)}>Manage</RowButton>}/></>;
}
function LeadDetails({id}:{id:string}){
 const result=useQuery<RecordData>("/admin/leads/"+id),dialogs=useDialogs(),{can}=useApp();
 if(result.loading)return <Loading/>;if(result.error)return <ErrorState message={result.error} onRetry={result.reload}/>;const row=result.data??{};
 const editFields=[field("stage","Sales stage",{type:"select",options:stageOptions,required:true}),field("assignedTo","Sales owner",{type:"lookup",lookup:"staff",nullable:true}),field("estimatedValue","Estimated value",{type:"money",nullable:true,min:0}),field("followUp","Follow-up date",{type:"datetime",nullable:true}),field("tags","Tags",{type:"tags",full:true}),field("lostReason","Lost reason",{nullable:true}),field("notes","Lead notes",{type:"textarea",optional:true})];
 return <><div className="detail-toolbar"><Badge value={row.stage}/><button className="button secondary small" onClick={()=>dialogs.form({title:"Update lead",fields:editFields,initial:{...row,assignedTo:row.assigneeId},submit:body=>{const {assignedTo,...data}=body;return api.mutate("PATCH","/admin/leads/"+id,{...data,assigneeId:assignedTo});}})}>Edit lead</button>{!row.convertedUserId&&<button className="button primary small" onClick={()=>dialogs.form({title:"Convert lead to customer",description:"Create or link a customer account using this lead's email. The lead will be marked won.",fields:[],path:"/admin/leads/"+id+"/convert",buttonLabel:"Convert lead"})}>Convert to customer</button>}</div><Details items={[{label:"Name",value:text(row.name)},{label:"Email",value:text(row.email)},{label:"Business",value:text(row.business,"—")},{label:"Phone",value:text(row.phone,"—")},{label:"Estimated value",value:money(row.estimatedValue)},{label:"Follow-up",value:date(row.followUp,true)},{label:"Source",value:text(row.source)},{label:"Converted customer",value:shortId(row.convertedUserId)},{label:"Notes",value:text(row.notes,"—")}]}/><Section title="Activities" action={<button className="button secondary small" onClick={()=>dialogs.form({title:"Log lead activity",fields:[field("type","Activity type",{type:"select",options:choices("CALL","EMAIL","MESSAGE","NOTE","MEETING"),required:true}),field("notes","Activity notes",{type:"textarea",required:true})],path:"/admin/leads/"+id+"/activities"})}><Plus size={15}/> Log activity</button>}><ResourceList path={"/admin/leads/"+id+"/activities"} title="Communication history" columns={[col("Activity","type"),col("Notes","notes",r=>{const notes=text(r.notes),mid=notes.match(/Artwork ID: ([a-f0-9-]{36})$/i)?.[1];return <>{notes}{mid&&can("media.manage")&&<button className="button secondary small" onClick={()=>dialogs.open("Customer artwork",<PrivateArtwork id={mid}/>)}>View artwork</button>}</>}),dateCol("When","createdAt",true)]}/></Section>{row.convertedUserId&&can("orders.create")&&<button className="button primary" onClick={()=>dialogs.open("Create phone order",<ManualOrder customerId={text(row.convertedUserId)}/>,{wide:true,subtitle:text(row.name)+" · "+text(row.email)})}>Create phone order</button>}{row.convertedUserId&&can("customers.view")&&<a className="button secondary" href="#customers" onClick={dialogs.close}>Open customers <ArrowRight size={14}/></a>}</>;
}
function PrivateArtwork({id}:{id:string}){
 const [url,setUrl]=useState("")
 useEffect(()=>{
 let live=true,local=""
 api.blob("/media/"+id).then(blob=>{if(live){local=URL.createObjectURL(blob);setUrl(local)}}).catch(()=>{if(live)setUrl("error")})
 return()=>{live=false;if(local)URL.revokeObjectURL(local)}
 },[id])
 if(!url)return <Loading/>
 return url==="error"?<p>Artwork unavailable.</p>:<img alt="Private artwork" src={url} style={{maxWidth:"100%"}}/>
}

export function CallbacksPage() {
  const dialogs = useDialogs()
  const stages = choices("NEW","CONTACTED","CLOSED")
  const manage = (row: RecordData) => dialogs.form({
    title: "Call " + text(row.name),
    subtitle: [row.phone, row.section, row.product].filter(Boolean).join(" · "),
    initial: {status: row.status, notes: row.notes || ""},
    fields: [
      field("status","Call status",{type:"select",options:stages,required:true}),
      field("notes","Follow-up notes",{type:"textarea",full:true})
    ],
    method:"PATCH", path:"/admin/callback-requests/"+text(row.id)
  })
  return <>
    <PageHeading title="Call requests" description="Review where each buyer requested a call and record the outcome." />
    <ResourceList path="/admin/callback-requests" title="Buyer callbacks" search="Search name, phone, section or product"
      filters={[{key:"status",label:"All statuses",options:stages}]}
      columns={[
        col("Name","name"),
        col("Phone","phone",row=><a href={"tel:"+text(row.phone)} onClick={event=>event.stopPropagation()}>{text(row.phone)}</a>),
        col("Section","section"),col("Product","product"),statusCol(),dateCol("Received","createdAt",true)
      ]}
      onRow={manage} actions={row=><RowButton onClick={()=>manage(row)}>Update</RowButton>} />
  </>
}
