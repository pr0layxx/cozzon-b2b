import { socialPlatforms, publicProfile, profileUrl, platformFor } from "../../../cozzon-theme/social";
import { useState,useMemo } from "react";
import { ExternalLink,Settings2,Building2,Globe,ShoppingBag,Truck,CalendarDays,Mail,Save } from "lucide-react";
import { api,record,rows,text,number,errorMessage,type RecordData } from "../api";
import { useApp } from "../context";
import { useQuery } from "../hooks";
import { field,choices,FormFields,formInitial,serializeFields,type Field } from "../components/forms";
import { PageHeading,Card,Loading,ErrorState } from "../components/ui";
const days= ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map((label,i)=>({value:String(i),label}));
const tax=(name:string,label:string)=>field(name,label,{type:"percent",required:true,min:0,max:100});
const profileFields = socialPlatforms.map(({name,example}) =>
 field(name,name,{
   placeholder:example,
   optional:true,
   hint:name==="Instagram"?"Profile URL or @username":name==="WhatsApp"?"Chat link or phone number with country code":undefined
 })
)

function ProfilePreview({value}:{value:RecordData}){
 const entries=socialPlatforms.flatMap(({name})=>{
  const href=publicProfile(name,text(value[name]))
  return href?[{name,href}]:[]
 })
 if(!entries.length)return null
 return <div className="tag-list">
  {entries.map(({name,href})=><a className="button secondary small" key={name} href={href} target="_blank" rel="noopener noreferrer">
   Open {name} <ExternalLink size={14}/>
  </a>)}
 </div>
}

function prepareProfiles(value:RecordData){
 const links=record(value.socialLinks)
 const profiles:RecordData={}
 const other:RecordData={}
 for(const [label,link] of Object.entries(links)){
  const url=profileUrl(link)
  const site=url && platformFor(url.hostname)
  if(site && !profiles[site.name])profiles[site.name]=link
  else other[label]=link
 }
 return {...profiles,socialLinks:other}
}

function saveProfiles(value:RecordData){
 const links:Record<string,string>={}
 for(const {name} of socialPlatforms){
  const input=text(value[name]).trim()
  if(!input)continue
  const url=publicProfile(name,input)
  if(!url)throw Error("Check the "+name+" profile. Use your business profile link, e.g. "+socialPlatforms.find(p=>p.name===name)?.example)
  links[name]=url
 }
 for(const [label,link] of Object.entries(record(value.socialLinks))){
  const url=profileUrl(link)
  if(!url)throw Error("Enter a full website URL for "+label+".")
  if(Object.hasOwn(links,label))throw Error("Duplicate social link label: "+label)
  links[label]=url.href
 }
 return {socialLinks:links}
}
const sections:{id:string;title:string;description:string;icon:typeof Settings2;fields:Field[]}[]=[
 {id:"company",title:"Company & invoicing",description:"Registered business identity, GST and invoice numbering.",icon:Building2,fields:[field("brand","Brand name",{required:true}),field("platformName","Platform name",{required:true}),field("registeredName","Registered business name",{hint:"Displayed with your registered address and GSTIN in the store footer."}),field("gstin","Registered GSTIN"),field("stateCode","Seller state code",{required:true,hint:"Two-digit GST state code"}),field("companyAddress","Registered business address",{type:"textarea"}),field("companyInformation","Company information",{type:"textarea"}),field("contactPhone","Contact telephone"),field("supportEmail","Support email",{type:"email",required:true}),field("currency","Currency",{type:"select",options:[{value:"INR",label:"INR — Indian rupee"}],required:true}),field("invoiceBankDetails","Invoice bank details",{type:"textarea",full:true,hint:"Enter the account holder, number, IFSC and bank on separate lines. Up to 200 characters."}),field("invoiceUpi","Invoice UPI ID",{hint:"Used for the QR code on outstanding balances. Leave blank to hide."}),field("invoicePrefix","Invoice number prefix",{required:true}),field("logoMediaId","Brand logo",{type:"lookup",lookup:"media",nullable:true}),field("faviconMediaId","Favicon",{type:"lookup",lookup:"media",nullable:true})]},
 {id:"buyer",title:"Buyer homepage",description:"Publish brand messages and photography on the buyer website. Choose public images from Media. Leave an image empty to use the included photograph.",icon:Globe,fields:[
 field("storeNotice","Announcement",{full:true}),field("previewWhenEmpty","Show a labelled sample collection when the catalogue is empty",{type:"checkbox",full:true}),field("headline","Headline"),field("headlineAccent","Second line"),field("heroText","Introduction",{full:true}),field("heroPhoto","Main banner",{type:"lookup",lookup:"media",nullable:true}),
 field("contactPhone","Order phone number",{hint:"Include the country code, e.g. +91. This is also the company contact number."}),field("printTypes","Print types",{type:"textarea",full:true,hint:"One method per line, e.g. DTF or screen printing."}),field("customServices","Additional custom services",{type:"textarea",full:true,hint:"One service per line, in the order buyers should see. Up to 30 services, 80 characters each. These appear under Other services in the print selector."}),field("planningPhoto","Custom planning photograph",{type:"lookup",lookup:"media",nullable:true}),field("secondPhoto","Custom orders banner",{type:"lookup",lookup:"media",nullable:true}),field("secondHeadline","Custom headline"),field("secondAccent","Custom second line"),field("secondCopy","Custom order introduction",{full:true}),field("catalogueTitle","Catalogue heading")]},
 {id:"buying",title:"Bulk order details",icon:Truck,description:"Homepage highlights, delivery estimates and order support. Set each product’s minimum, pricing rules and lead time in Products.",fields:[
 field("minimumCaption","Homepage strip · Sample",{hint:"Keep this short, for example Low MOQ Sample."}),
 field("mixCaption","Homepage strip · Sizes and colours",{hint:"Shown in the middle of the strip."}),
 field("dispatchWindow","Ready-stock dispatch time",{hint:"For example 4–5 days. Clear to hide this timeframe."}),
 field("dispatchTerms","When dispatch starts",{hint:"For example Ready stock after payment."}),
 field("coverageLabel","Homepage strip · Delivery",{hint:"Use a delivery window you can fulfil, including transit. This label is separate from checkout estimates."}),
 field("transitDays","Estimated days in transit",{type:"number",min:0,max:90,required:true,hint:"Calendar days after dispatch. Set 0 to hide arrival estimates."}),
 field("issuePolicy","Damaged, missing or incorrectly printed items",{type:"textarea",full:true,hint:"Include your reporting window, evidence and resolution options. Shown at checkout and in the FAQ."})
 ]},
 {id:"google",title:"Google reviews",description:"Show up to five relevant reviews after the homepage gallery. Check the business name and address before saving. Each check and live load uses a Google Places request.",icon:Globe,fields:[
 field("googlePlaceId","Google Place ID",{full:true,hint:"Paste the ID from Google's Place ID finder. To switch businesses, replace the ID and save."}),
 field("googleReviewsEnabled","Show Google reviews on the homepage",{type:"checkbox",full:true})
 ]},
 {id:"social",title:"Footer social links",description:"Enter your business profiles. Open a link to check it before saving. Clear a field and save to hide its icon.",icon:Globe,fields:[
 ...profileFields,
 field("socialLinks","Other social links",{type:"record",recordType:"string",hint:"Use the platform name as the key and the full profile URL as the value."})
 ]},
 {id:"storefront",title:"Storefront & policies",description:"Manage customer-facing visibility, registration and website policies.",icon:Globe,fields:[field("showPrices","Show wholesale prices",{type:"checkbox"}),field("registrationEnabled","Allow customer registration",{type:"checkbox"}),field("testimonialsVisible","Show customer testimonials",{type:"checkbox"}),field("portfolioVisible","Show portfolio",{type:"checkbox"}),field("cancellationPolicy","Cancellation policy",{type:"textarea"}),field("returnPolicy","Return policy",{type:"textarea"}),field("featureFlags","Feature flags",{type:"record",recordType:"boolean"})]},
 {id:"commerce",title:"Checkout & payments",description:"Customer eligibility, stock reservations and payment options.",icon:ShoppingBag,fields:[field("requireApproval","Require business approval",{type:"checkbox"}),field("requireVerification","Require email verification",{type:"checkbox"}),field("requireGstin","Require GSTIN",{type:"checkbox"}),field("guestCart","Enable guest carts",{type:"checkbox"}),field("reservationMinutes","Stock reservation (minutes)",{type:"number",required:true,min:5,max:120}),field("advanceBps","Advance payment percentage",{type:"percent",required:true,min:0.01,max:100}),field("paymentMethods","Payment methods",{type:"multi",options:choices("ONLINE","BANK_TRANSFER")})]},
 {id:"shipping",title:"Shipping rules",description:"Configure flat, quantity, weight and destination-dependent service pricing.",icon:Truck,fields:[field("shippingMinor","Default shipping fee",{type:"money",required:true,min:0}),tax("shippingTaxBps","Default shipping GST"),field("freeShippingMinor","Free shipping threshold",{type:"money",nullable:true,min:0.01}),field("shippingRules","Shipping rule",{type:"list",fields:[field("name","Rule name",{required:true}),field("priority","Priority (lower first)",{type:"number",required:true,min:0,max:999}),field("states","State codes",{type:"tags",hint:"Comma-separated. Blank applies to all."}),field("postalPrefixes","PIN prefixes",{type:"tags",hint:"Comma-separated. Blank applies to all."}),field("method","Method",{type:"select",options:choices("FLAT","WEIGHT","QUANTITY","PICKUP","BLOCK"),required:true}),field("baseMinor","Base fee",{type:"money",default:0,min:0,required:true}),field("unitMinor","Per kg / item charge",{type:"money",default:0,min:0,required:true}),field("freeAbove","Free above",{type:"money",nullable:true,min:0.01}),field("taxBps","GST rate",{type:"percent",default:0,required:true,min:0,max:100})]})]},
 {id:"booking",title:"Booking & availability",description:"Manage consultation times, custom windows, breaks and reminder intervals.",icon:CalendarDays,fields:[field("bookingTimeZone","Business time zone",{required:true}),field("guestBooking","Allow guest booking",{type:"checkbox"}),field("bookingDays","Default working days",{type:"multi",options:days}),field("startHour","Default opening hour (24h)",{type:"number",required:true,min:0,max:23}),field("endHour","Default closing hour (24h)",{type:"number",required:true,min:1,max:24}),field("slotMinutes","Slot length (minutes)",{type:"number",required:true,min:15,max:120}),field("bookingCapacity","Default slot capacity",{type:"number",required:true,min:1,max:20}),field("bookingLeadMinutes","Minimum lead time (minutes)",{type:"number",required:true,min:0,max:1440}),field("bookingDaysAhead","Advance booking days",{type:"number",required:true,min:1,max:90}),field("bookingCancellationMinutes","Cancellation deadline (minutes)",{type:"number",required:true,min:0,max:10080}),field("bookingClosedDates","Closed dates",{type:"tags",full:true,hint:"Comma-separated YYYY-MM-DD dates."}),field("bookingReminderMinutes","Reminder intervals (minutes)",{type:"tags",full:true,hint:"Comma-separated, e.g. 1440, 60."}),field("bookingWindows","Custom working window",{type:"list",hint:"Overrides default hours when configured. Minutes after midnight: 540 = 09:00, 1080 = 18:00.",fields:[field("day","Weekday",{type:"select",options:days,required:true}),field("startMinute","Start minute",{type:"number",required:true,min:0,max:1439}),field("endMinute","End minute",{type:"number",required:true,min:1,max:1440}),field("capacity","Capacity",{type:"number",required:true,min:1,max:20})]}),field("bookingBreaks","Break",{type:"list",fields:[field("day","Weekday",{type:"select",options:days,required:true}),field("startMinute","Start minute",{type:"number",required:true,min:0,max:1439}),field("endMinute","End minute",{type:"number",required:true,min:1,max:1440})]})]},
 {id:"communications",title:"Email & communications",description:"Sales notifications and configurable message templates.",icon:Mail,fields:[field("salesEmails","Sales notification recipients",{type:"tags",full:true,hint:"Comma-separated email addresses for sales notifications, including callback requests. Callbacks use the support email if this list is empty."}),field("templates","Email template overrides",{type:"record",recordType:"string",hint:"Template key and body. Use backend-defined variables such as {{name}}, {{email}}, {{order}} or {{start}}."})]}
];
function prepare(sectionId:string,value:RecordData){
 if(sectionId==="social")return prepareProfiles(value);
 if(sectionId==="buyer")return {...value,printTypes:Array.isArray(value.printTypes)?value.printTypes.join("\n"):"",customServices:Array.isArray(value.customServices)?value.customServices.join("\n"):""};
 if(sectionId!=="booking")return value;
 return {...value,bookingDays:Array.isArray(value.bookingDays)?value.bookingDays.map(String):[],bookingWindows:rows(value.bookingWindows).map(r=>({...r,day:text(r.day)})),bookingBreaks:rows(value.bookingBreaks).map(r=>({...r,day:text(r.day)}))};
}
function serialize(sectionId:string,value:RecordData){
 if(sectionId==="google"){
   const googlePlaceId=text(value.googlePlaceId).trim();
   if((value.googleReviewsEnabled||googlePlaceId)&&!/^[A-Za-z0-9_-]{8,512}$/.test(googlePlaceId))throw Error("Enter a valid Google Place ID.");
   return {googlePlaceId,googleReviewsEnabled:value.googleReviewsEnabled===true};
 }
 if(sectionId==="social")return saveProfiles(value);
 if(sectionId==="buyer"){
 const customServices=text(value.customServices).split(/\r?\n/).map(name=>name.trim()).filter(Boolean);
 if(customServices.length>30||customServices.some(name=>name.length>80))throw Error("Use up to 30 services, each up to 80 characters.");
 if(new Set(customServices.map(name=>name.toLowerCase())).size!==customServices.length)throw Error("Each custom service must have a unique name.");
 const printTypes=text(value.printTypes).split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
 if(!printTypes.length||printTypes.length>30||printTypes.some(t=>t.length>80))throw Error("Enter 1 to 30 print types of up to 80 characters.");
 if(new Set(printTypes.map(name=>name.toLowerCase())).size!==printTypes.length)throw Error("Each print type must have a unique name.");
 return {...value,customServices,printTypes};
 }
 if(sectionId!=="booking")return value;
 return {...value,bookingDays:(value.bookingDays as string[]).map(Number),bookingReminderMinutes:(value.bookingReminderMinutes as string[]).map(Number),bookingWindows:rows(value.bookingWindows).map(r=>({...r,day:number(r.day)})),bookingBreaks:rows(value.bookingBreaks).map(r=>({...r,day:number(r.day)}))};
}
function CheckListing({id}:{id:string}){
 const [result,setResult]=useState(""),[pending,setPending]=useState(false);
 async function check(){
   setPending(true);
   try{
     const {data}=await api.mutate("POST","/admin/google-reviews/check",{id});
     setResult([data.name,data.address,data.count+" reviews returned"].filter(Boolean).join(" · "));
   }catch(e){setResult(errorMessage(e));}
   finally{setPending(false);}
 }
 return <div className="form-notice">
   <a href="https://developers.google.com/maps/documentation/places/web-service/place-id#find-id" target="_blank" rel="noopener noreferrer">Find your Place ID <ExternalLink size={14}/></a>
   <p><button type="button" className="button secondary small" disabled={pending||!id} onClick={()=>void check()}>{pending?"Checking…":"Check listing"}</button></p>
   <p role="status">{result}</p>
 </div>;
}
function SettingsEditor({section,initial}:{section:typeof sections[number];initial:RecordData}){
 const {notify,invalidate}=useApp(),[state,setState]=useState(()=>formInitial(section.fields,prepare(section.id,initial))),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function save(){setBusy(true);setError("");try{const changes=serialize(section.id,serializeFields(section.fields,state));const latest=(await api.get<RecordData>("/admin/settings")).data;await api.mutate("PUT","/admin/settings",{...latest,...changes});notify("Business settings saved");invalidate();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 return <Card title={section.title} subtitle={section.description} className="settings-card"><form className="action-form" onSubmit={e=>{e.preventDefault();void save();}}><FormFields fields={section.fields} value={state} onChange={setState}/>{section.id==="google"&&<CheckListing key={text(state.googlePlaceId)} id={text(state.googlePlaceId).trim()}/>}{section.id==="social"&&<ProfilePreview value={state}/>}{error&&<div role="alert" className="error-banner">{error}</div>}<div className="form-footer"><button className="button secondary" type="button" disabled={busy} onClick={()=>{setState(formInitial(section.fields,prepare(section.id,initial)));setError("");}}>Reset form</button><button className="button primary" disabled={busy}><Save size={17}/> {busy?"Saving…":"Save settings"}</button></div></form></Card>;
}
export function SettingsPage({initialSection="company"}:{initialSection?:string}){
 const [active,setActive]=useState(initialSection),result=useQuery<RecordData>("/admin/settings"),section=sections.find(s=>s.id===active)??sections[0]!;
 return <><PageHeading title="Business settings" description="Configure business behaviour, branding, checkout, shipping and operations."/><div className="settings-layout"><Card className="settings-nav">{sections.map(s=><button className={s.id===active?"active":""} key={s.id} onClick={()=>setActive(s.id)}><s.icon size={19}/><span>{s.title}</span></button>)}</Card>{result.loading?<Card><Loading/></Card>:result.error?<Card><ErrorState message={result.error} onRetry={result.reload}/></Card>:<SettingsEditor key={section.id+JSON.stringify(result.data)} section={section} initial={result.data??{}}/>}</div></>;
}
