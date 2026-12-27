import {useState} from "react";
import {Plus,KeyRound,LogOut,UserPlus} from "lucide-react";
import {api,record,rows,strings,text,number,date,shortId,type RecordData} from "../api";
import {useApp} from "../context";
import {useDialogs} from "../components/dialogs";
import {field,choices} from "../components/forms";
import {useQuery} from "../hooks";
import {PageHeading,Loading,ErrorState,ResourceList,DataTable,Card,Details,JsonView,Section,RowButton,col,dateCol,statusCol,nameCell,countOf} from "../components/ui";

export function Account(){
 const {profile,logout}=useApp(),d=useDialogs();
 const sessions=useQuery<RecordData[]>("/auth/sessions");
 const end=()=>void logout();
 return <><PageHeading title="My account" description={profile!.email} actions={<><button className="button secondary" onClick={()=>d.form({title:"Change password",description:"Changing your password ends all sessions.",fields:[field("current","Current password",{type:"password",required:true}),field("password","New password",{type:"password",required:true,hint:"Use at least 16 characters for staff accounts."})],path:"/auth/change-password",onDone:end})}><KeyRound size={16}/> Change password</button><button className="button danger" onClick={()=>d.form({title:"Sign out on all devices",fields:[],danger:true,path:"/auth/logout-all",buttonLabel:"Sign out everywhere",onDone:end})}><LogOut size={16}/> Sign out everywhere</button></>}/>
 <Card title={profile!.name} subtitle={profile!.roles.join(", ")}><div className="tag-list padded">{profile!.permissions.map(p=><span className="tag" key={p}>{p==="*"?"All permissions":p}</span>)}</div></Card>
 <Card title="Sign-in history" subtitle="Up to 100 most recent sessions">{sessions.loading?<Loading/>:sessions.error?<ErrorState message={sessions.error} onRetry={sessions.reload}/>:<DataTable data={rows(sessions.data)} columns={[dateCol("Signed in","createdAt",true),dateCol("Expires","expiresAt",true),dateCol("Revoked","revokedAt",true)]} actions={r=>!r.revokedAt&&Date.parse(text(r.expiresAt))>Date.now()?<RowButton onClick={()=>d.form({title:"End session",description:"Ending this session may sign you out of this device.",fields:[],method:"DELETE",path:"/auth/sessions/"+text(r.id),buttonLabel:"Revoke access",danger:true})}>Revoke</RowButton>:null}/>}</Card></>
}
function setupKey(){
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
 return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>alphabet[b%32]).join("");
}
function permissions(r:RecordData){return rows(r.permissions).map(p=>text(p.permissionKey))}
export function Staff(){
 const d=useDialogs(),[rolesTab,setRolesTab]=useState(false);
 const response=useQuery<RecordData>("/admin/roles?limit=100");
 const roles=rows(response.data?.roles),available=strings(response.data?.availablePermissions);
 const editable=roles.filter(r=>!["Customer","Super Admin"].includes(text(r.name))&&!permissions(r).includes("*"));
 const roleField=field("roleId","Staff role",{type:"select",required:true,options:editable.map(r=>({value:text(r.id),label:text(r.name)}))});
 function editRole(r?:RecordData){
 const requirements:Record<string,string>={
 "orders.create":"orders.view","orders.cancel":"orders.view","orders.fulfil":"orders.view",
 "customers.manage":"customers.view","payments.refund":"payments.record"
 };
 function checkRole(body:RecordData){
 const selected=strings(body.permissions);
 if(!selected.length)throw new Error("Choose at least one permission.");
 for(const key of selected){
 const needed=requirements[key];
 if(needed&&!selected.includes(needed))throw new Error("Select "+needed+" to use "+key+" in the panel.");
 }
 return api.mutate(r?"PUT":"POST",r?"/admin/roles/"+text(r.id):"/admin/roles",body);
 }
 d.form({title:r?"Edit role":"Create role",fields:[field("name","Role name",{required:true,full:true}),field("permissions","Permissions",{type:"multi",options:available.map(value=>({value,label:value})),required:true})],initial:r?{name:r.name,permissions:permissions(r)}:{},submit:checkRole,wide:true})
 }
 function add(){
 if(!editable.length){editRole();return}
 d.form({title:"Add staff member",description:"Enter the setup key in the employee’s authenticator app before saving. Use a time-based code with six digits and a 30-second period.",fields:[field("name","Full name",{required:true}),field("email","Work email",{type:"email",required:true}),roleField,field("password","Initial password",{type:"password",required:true,hint:"16 to 128 characters"}),field("totpSecret","Authenticator setup key",{required:true,default:setupKey(),full:true,hint:"Keep this key private. It is shown only during setup."})],path:"/admin/staff"})
 }
 return <><PageHeading title="Staff & roles" description="Manage employee access and permissions." actions={<><button className="button secondary" disabled={!response.data} onClick={()=>editRole()}><Plus size={16}/> Create role</button><button className="button primary" disabled={!editable.length} onClick={add}><UserPlus size={16}/> Add staff</button></>}/>
 <div className="tabs"><button className={!rolesTab?"active":""} onClick={()=>setRolesTab(false)}>Staff</button><button className={rolesTab?"active":""} onClick={()=>setRolesTab(true)}>Roles</button></div>
 {response.loading?<Loading/>:response.error?<ErrorState message={response.error} onRetry={response.reload}/>:rolesTab?<Card title="Access roles"><DataTable data={roles} columns={[col("Name","name"),col("Permissions","permissions",r=><div className="tag-list">{permissions(r).map(p=><span key={p} className="tag">{p}</span>)}</div>)]} actions={r=>editable.includes(r)?<RowButton onClick={()=>editRole(r)}>Edit role</RowButton>:null}/></Card>:<>
 {!editable.length&&<p className="inline-notice">Create a role to add a staff member.</p>}
 <ResourceList path="/admin/staff" title="Staff directory" columns={[col("Name","name",r=>nameCell(r.name,r.email)),col("Roles","roles",r=>rows(r.roles).map(v=>text(record(v.role).name)).join(", ")),statusCol()]} actions={r=>{
 const current=record(rows(r.roles)[0]?.role);
 return editable.some(v=>v.id===current.id)?<RowButton onClick={()=>d.form({title:"Edit staff access",subtitle:text(r.email),fields:[roleField,field("status","Account status",{type:"select",required:true,options:choices("ACTIVE","BLOCKED","INACTIVE")})],initial:{roleId:current.id,status:r.status},path:"/admin/staff/"+text(r.id),method:"PATCH"})}>Edit access</RowButton>:null
 }}/></>}</>
}
export function Audit(){
 const d=useDialogs();
 const open=(r:RecordData)=>d.open("Audit event",<><Details items={["actorId","requestId","action","entity","entityId","reason","createdAt"].map(key=>({label:key,value:text(r[key],"—")}))}/><Section title="Before"><JsonView value={r.before??null}/></Section><Section title="After"><JsonView value={r.after??null}/></Section></>,{wide:true});
 return <><PageHeading title="Audit log" description="Select an event to inspect recorded changes."/><ResourceList path="/admin/audit" title="Activity" columns={[dateCol("Recorded","createdAt",true),col("Action","action"),col("Entity","entity",r=>nameCell(r.entity,shortId(r.entityId))),col("Actor","actorId",r=>shortId(r.actorId)),col("Reason","reason")]} onRow={open} actions={r=><RowButton onClick={()=>open(r)}>Details</RowButton>}/></>
}
export function Jobs(){
 const d=useDialogs();
 return <><PageHeading title="Background jobs" description="Monitor queued tasks and retry failed work."/><ResourceList title="Job queue" path="/admin/jobs" columns={[col("Task","type"),statusCol(),col("Attempts","attempts"),dateCol("Scheduled","runAt",true),dateCol("Completed","completedAt",true),col("Error","error")]} actions={r=>r.status==="FAILED"?<RowButton onClick={()=>d.form({title:"Retry job",description:text(r.type)+" will be returned to the queue.",fields:[],path:"/admin/jobs/"+text(r.id)+"/retry",buttonLabel:"Retry job"})}>Retry</RowButton>:null}/></>
}
export function Notifications(){
 return <><PageHeading title="Email delivery" description="Review message delivery attempts and provider errors."/><ResourceList path="/admin/notifications" title="Delivery history" filters={[{key:"status",label:"All statuses",options:choices("SENDING","SENT","FAILED")}]} columns={[dateCol("Created","createdAt",true),col("Recipient","recipient"),col("Template","template"),statusCol(),col("Error","error")]}/></>
}
export function System(){
 const result=useQuery<RecordData>("/admin/system");
 const data=result.data??{},worker=record(data.worker),disk=record(data.disk);
 const size=(v:unknown)=>number(v)?(number(v)/1048576).toLocaleString("en-IN",{maximumFractionDigits:1})+" MB":"—";
 return <><PageHeading title="System health" description="Refresh to check backend resources and worker status."/>
 {result.loading?<Loading/>:result.error?<ErrorState message={result.error} onRetry={result.reload}/>:<>
 <Card title={"Backend v"+text(data.version)}><Details items={[{label:"Database",value:text(data.database)},{label:"Process uptime",value:Math.floor(number(data.uptime)/60)+" min"},{label:"Worker",value:worker.healthy?"Healthy":"Heartbeat overdue"},{label:"Last completed task",value:date(worker.lastCompletedAt,true)},{label:"Memory in use",value:size(record(data.memory).rss)},{label:"Free storage",value:size(disk.freeBytes)}]}/></Card>
 <Card title="Job queue"><DataTable data={rows(data.jobs)} columns={[statusCol(),col("Jobs","_count",r=>countOf(r._count))]}/></Card></>}</>
}

