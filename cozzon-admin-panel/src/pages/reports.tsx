import {useState} from "react";
import {IndianRupee,ShoppingBag,Users,CalendarDays,ArrowUpRight} from "lucide-react";
import {record,rows,text,number,money,localDay,label,query,type RecordData} from "../api";
import {useApp} from "../context";
import {useQuery} from "../hooks";
import {useDialogs} from "../components/dialogs";
import {PageHeading,Card,DataTable,Loading,ErrorState,DownloadButton,EmptyState,col,moneyCol,dateCol,statusCol,nameCell,countOf} from "../components/ui";
import {OrderDetails} from "./commerce";

function usePeriod(){
 const today=new Date();
 const [start,setStart]=useState(localDay(new Date(today.getFullYear(),today.getMonth(),today.getDate()-29)));
 const [end,setEnd]=useState(localDay());
 const first=new Date(start+"T00:00:00"),last=new Date(end+"T00:00:00");
 last.setDate(last.getDate()+1);
 const valid=+last>+first&&+last-+first<=366*86400000;
 const range=valid?{from:first.toISOString(),to:last.toISOString()}:null;
 const controls=<div className="dates"><input type="date" aria-label="Start date" value={start} onChange={e=>setStart(e.target.value)}/> to <input type="date" aria-label="End date" value={end} onChange={e=>setEnd(e.target.value)}/></div>;
 return {range,controls};
}
function SalesChart({days}:{days:RecordData[]}){
 const max=Math.max(1,...days.map(r=>Math.abs(number(r.net))));
 if(!days.length)return <EmptyState title="No sales in this period" text="Choose another date range to see collections."/>;
 return <div className="chart">{days.map(r=><div key={text(r.day)}><span>{text(r.day).slice(5,10)}</span><meter min={0} max={max} value={Math.abs(number(r.net))} className={number(r.net)<0?"negative":""}/><strong>{money(r.net)}</strong></div>)}</div>
}
export function Overview(){
 const {can}=useApp(),dialogs=useDialogs();
 const {range,controls}=usePeriod();
 const summary=useQuery<RecordData>(range?query("/admin/dashboard",range):null);
 const sales=useQuery<RecordData>(range?query("/admin/reports/sales",range):null);
 const recent=useQuery<RecordData[]>(can("orders.view")?"/admin/orders?limit=5":null);
 const data=summary.data??{},rev=record(data.revenue);
 const stats=[
 {title:"Net collections",icon:IndianRupee,value:money(number(rev.paid)-number(rev.refunded))},
 {title:"Orders",icon:ShoppingBag,value:number(data.orders)},
 {title:"New customers",icon:Users,value:number(data.customers)},
 {title:"Bookings",icon:CalendarDays,value:number(data.bookings)}
 ];
 return <><PageHeading title="Dashboard" description="Business activity by creation date" actions={controls}/>
 {!range?<div className="error-banner">Select a valid period of up to 366 days.</div>:summary.loading?<Loading/>:summary.error?<ErrorState message={summary.error} onRetry={summary.reload}/>:<>
 <div className="metrics">{stats.map(({title,icon:Icon,value})=><div className="card metric" key={title}><div><span>{title}</span><Icon size={19}/></div><strong>{value}</strong></div>)}</div>
 <div className="split dashboard"><Card title="Collections by order date" subtitle="Payments received less refunds" actions={<a className="text-button" href="#reports">Reports <ArrowUpRight size={16}/></a>}>{sales.loading?<Loading/>:sales.error?<ErrorState message={sales.error} onRetry={sales.reload}/>:<SalesChart days={rows(sales.data?.days)}/>}</Card>
 <Card title="Order status" subtitle={number(data.orders)+" orders in this period"}>{rows(data.counts).length?<div className="distribution">{rows(data.counts).map(r=><div key={text(r.status)}><span>{label(r.status)}</span><strong>{countOf(r._count)}</strong><progress max={number(data.orders)} value={countOf(r._count)}/></div>)}</div>:<EmptyState title="No orders in this period"/>}</Card></div>
 {can("orders.view")&&<Card title="Latest orders" subtitle="Across all dates" actions={<a href="#orders" className="text-button">View orders <ArrowUpRight size={16}/></a>}>{recent.loading?<Loading/>:recent.error?<ErrorState message={recent.error} onRetry={recent.reload}/>:<DataTable data={rows(recent.data)} columns={[col("Order","number"),col("Customer","billing",r=>nameCell(record(r.billing).name)),dateCol("Placed","createdAt",true),statusCol(),moneyCol("Total","total")]} onRow={r=>dialogs.open(text(r.number),<OrderDetails orderId={text(r.id)}/>,{wide:true})}/>}</Card>}</>}</>
}
export function Reports(){
 const {range,controls}=usePeriod();
 const [page,setPage]=useState(1);
 const report=useQuery<RecordData>(range?query("/admin/reports/sales",range):null);
 const data=report.data??{},customers=rows(data.customers)[0];
 const units=col("Units","units"),counts=col("Count","_count",r=>countOf(r._count));
 return <><PageHeading title="Sales reports" description="Orders and customers grouped by creation date" actions={controls}/>
 {!range?<div className="error-banner">Select a valid period of up to 366 days.</div>:report.loading?<Loading/>:report.error?<ErrorState message={report.error} onRetry={report.reload}/>:<>
 <Card title="Daily sales" subtitle={number(customers?.customers)+" purchasing customers · "+number(customers?.repeatCustomers)+" repeat customers"} actions={<div className="row-actions"><label>CSV page <input type="number" min={1} max={10000} style={{width:72}} value={page} onChange={e=>setPage(Math.min(10000,Math.max(1,Math.floor(+e.target.value))))}/></label><DownloadButton path={query("/admin/reports/orders.csv",{...range,page,limit:100})} filename={"orders-"+page+".csv"} label="Export 100 orders"/></div>}>
 <DataTable data={rows(data.days)} columns={[col("Date","day",r=>text(r.day).slice(0,10)),col("Orders","orders"),moneyCol("Order value","gross"),moneyCol("Net paid","net"),moneyCol("Refunded","refunded")]}/></Card>
 <div className="split"><Card title="Top categories"><DataTable data={rows(data.categories)} columns={[col("Category","name"),units,moneyCol("Taxable","taxable")]}/></Card>
 <Card title="Top variants"><DataTable data={rows(data.variants)} columns={[col("SKU","sku"),units]}/></Card>
 <Card title="Leads by stage"><DataTable data={rows(data.leadStages)} columns={[statusCol("Stage","stage"),col("Staff ID","assigneeId",r=>text(r.assigneeId,"Unassigned")),counts]}/></Card>
 <Card title="Production" subtitle="Current status across all dates"><DataTable data={rows(data.production)} columns={[statusCol(),counts]}/></Card></div></>}</>
}
