import { PrintQuotesPage } from "./pages/PrintQuotes";
import {useState,useEffect,type FormEvent,type ComponentType} from "react";
import {LayoutDashboard,ChartColumn,ShoppingBag,Users,Wallet,FileText,Package,Layers,Tags,Warehouse,Paintbrush,Factory,Files,CalendarDays,Contact,ClipboardList,Images,MessagesSquare,PanelsTopLeft,Settings,Shield,History,ListChecks,Activity,Mail,UserCircle,Menu,X,LogOut,PanelLeft,RefreshCw,Eye,EyeOff,ArrowRight,LockKeyhole,ChevronRight,type LucideIcon} from "lucide-react";
import {useApp} from "./context";
import {DialogProvider} from "./components/dialogs";
import {errorMessage} from "./api";
import {ProductsPage,CategoriesPage,AttributesPage,InventoryPage} from "./pages/catalog";
import {OrdersPage,PaymentsPage,InvoicesPage,CustomersPage} from "./pages/commerce";
import {CustomisationsPage,ProductionPage,ArtworkPage} from "./pages/production";
import {BookingsPage,LeadsPage,CallbacksPage} from "./pages/sales";
import {ContentPage,FeedbackPage,MediaPage} from "./pages/content";
import {SettingsPage} from "./pages/settings";
import {Overview,Reports} from "./pages/reports";
import {Account,Staff,Audit,Jobs,Notifications,System} from "./pages/admin";

type Route=[string,string,LucideIcon,ComponentType,...string[]];
const groups:[string,Route[]][]=[
 ["Overview",[
 ["dashboard","Dashboard",LayoutDashboard,Overview,"reports.view"],
 ["reports","Sales reports",ChartColumn,Reports,"reports.view"]]],
 ["Commerce",[
 ["orders","Orders",ShoppingBag,OrdersPage,"orders.view"],
 ["customers","Customers",Users,CustomersPage,"customers.view"],
 ["payments","Payments",Wallet,PaymentsPage,"payments.record"],
 ["invoices","Invoices",FileText,InvoicesPage,"invoices.view"]]],
 ["Catalogue",[
 ["products","Products",Package,ProductsPage,"products.update","products.create"],
 ["categories","Categories",Layers,CategoriesPage,"products.update"],
 ["attributes","Attributes",Tags,AttributesPage,"products.update"],
 ["inventory","Inventory",Warehouse,InventoryPage,"inventory.adjust"]]],
 ["Workshop",[
 ["customisations","Customisations",Paintbrush,CustomisationsPage,"customisations.manage"],
 ["artwork","Artwork approvals",Files,ArtworkPage,"customisations.manage"],
 ["production","Production",Factory,ProductionPage,"production.manage","customisations.manage"]]],
 ["Sales",[
 ["print-quotes","Custom print quotes",Paintbrush,PrintQuotesPage,"crm.manage"],
 ["callbacks","Call requests",Contact,CallbacksPage,"crm.manage"],
 ["leads","Leads",Contact,LeadsPage,"crm.manage"],
 ["bookings","Bookings",CalendarDays,BookingsPage,"bookings.manage"]]],
 ["Website",[
 ["content","Content",PanelsTopLeft,ContentPage,"content.manage"],
 ["feedback","Feedback",MessagesSquare,FeedbackPage,"content.manage"],
 ["media","Media library",Images,MediaPage,"media.manage"]]],
 ["Administration",[
 ["settings","Business settings",Settings,SettingsPage,"settings.update"],
 ["staff","Staff & roles",Shield,Staff,"*"],
 ["audit","Audit log",History,Audit,"audit.view"],
 ["jobs","Background jobs",ListChecks,Jobs,"jobs.manage"],
 ["notifications","Email delivery",Mail,Notifications,"jobs.manage"],
 ["system","System health",Activity,System,"system.view"],
 ["account","My account",UserCircle,Account]]]
];
function Brand(){return <div className="brand"><img src="/favicon.svg" alt="" width="36"/>CozzoN</div>}
function Login(){
 const {login}=useApp();
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[show,setShow]=useState(false);
 async function signIn(e:FormEvent<HTMLFormElement>){
 e.preventDefault();
 const values=new FormData(e.currentTarget);
 setBusy(true);setError("");
 try{await login(String(values.get("email")).trim(),String(values.get("password")),String(values.get("totp")).trim())}
 catch(err){setError(errorMessage(err))}finally{setBusy(false)}
 }
 return <main className="login"><aside><Brand/><div className="login-copy"><h1>Business<br/>control panel</h1><p>Manage wholesale orders, inventory and production.</p></div><div className="packaging" aria-hidden="true">{[1,2,3].map(i=><div key={i}><img src="/favicon.svg" alt=""/></div>)}</div></aside>
 <section><form onSubmit={signIn}><div className="mobile-brand"><Brand/></div><LockKeyhole size={26}/><h1>Sign in</h1><p>Use your staff account to access CozzoN.</p>
 <label className="field">Email address<input type="email" name="email" required autoComplete="username" placeholder="name@company.com"/></label>
 <label className="field">Password<span className="password"><input type={show?"text":"password"} name="password" required autoComplete="current-password"/><button type="button" className="icon-button" aria-label={show?"Hide password":"Show password"} onClick={()=>setShow(!show)}>{show?<EyeOff/>:<Eye/>}</button></span></label>
 <label className="field">Authenticator code<input name="totp" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" placeholder="6-digit code" maxLength={6} required/></label>
 {error&&<div role="alert" className="error-banner">{error}</div>}<button className="button primary" disabled={busy}>{busy?"Signing in…":"Sign in"} <ArrowRight size={18}/></button></form></section></main>
}
function Workspace(){
 const {profile,can,logout,invalidate}=useApp();
 const [route,setRoute]=useState(location.hash.slice(1)),[mobile,setMobile]=useState(false),[compact,setCompact]=useState(false);
 const menu=groups.map(([name,links])=>({name,links:links.filter(([, , , ,...permissions])=>!permissions.length||can(...permissions))})).filter(g=>g.links.length);
 const links=menu.flatMap(g=>g.links);
 const [id,title,,Screen]=links.find(([key])=>key===route)??links[0]!;
 const group=menu.find(g=>g.links.some(([key])=>key===id))!;
 useEffect(()=>{
 function navigate(){setRoute(location.hash.slice(1));setMobile(false);window.scrollTo(0,0)}
 function keydown(e:KeyboardEvent){if(e.key==="Escape")setMobile(false)}
 window.addEventListener("hashchange",navigate);window.addEventListener("keydown",keydown);
 return ()=>{window.removeEventListener("hashchange",navigate);window.removeEventListener("keydown",keydown)};
 },[]);
 useEffect(()=>{document.title=title+" · CozzoN";document.querySelector("nav a.active")?.scrollIntoView({block:"nearest"})},[title]);
 return <div className={"workspace "+(compact?"compact ":"")+(mobile?"mobile-open":"")}>
 {mobile&&<button className="scrim" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
 <aside className="rail"><header><Brand/><button className="icon-button mobile-only" onClick={()=>setMobile(false)} aria-label="Close menu"><X/></button></header>
 <nav aria-label="Administration">{menu.map(g=><div key={g.name}><h3>{g.name}</h3>{g.links.map(([key,name,Icon])=><a title={name} key={key} className={key===id?"active":""} aria-current={key===id?"page":undefined} href={"#"+key} onClick={()=>setMobile(false)}><Icon size={18}/><span>{name}</span></a>)}</div>)}</nav>
 <footer><a href="#account" onClick={()=>setMobile(false)} title="My account"><b className="avatar">{profile!.name[0]}</b><span>{profile!.name}<small>{profile!.roles.join(", ")}</small></span></a><button className="icon-button" title="Sign out" aria-label="Sign out" onClick={()=>void logout()}><LogOut size={18}/></button></footer></aside>
 <div className="shell"><div className="topbar"><button className="icon-button desktop-only" aria-label="Toggle sidebar" onClick={()=>setCompact(!compact)}><PanelLeft size={18}/></button><button className="icon-button mobile-only" aria-label="Open menu" onClick={()=>setMobile(true)}><Menu/></button><span>{group.name}</span><ChevronRight size={14}/><strong>{title}</strong><div className="spacer"/><button className="icon-button" title="Refresh page" aria-label="Refresh page" onClick={invalidate}><RefreshCw size={17}/></button><a href="#account" className="avatar" title="My account">{profile!.name[0]}</a></div>
 <main key={id}><Screen/></main></div></div>
}
export default function App(){return useApp().profile?<DialogProvider><Workspace/></DialogProvider>:<Login/>}

