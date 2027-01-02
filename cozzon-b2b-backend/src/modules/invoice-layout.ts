import QRCode from 'qrcode'
import { createRequire } from 'node:module'
import type { InvoiceData } from './invoices.js'

const resolve = createRequire(import.meta.url).resolve
const forest = '#193C34', green = '#42675B', sand = '#D8C5A5', ivory = '#F6F4ED'
const ink = '#252A28', white = '#FFFFFF'
const money = new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
const rupees = (n:number) => '₹' + money.format(n/100)
const date = (d:Date) => d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})
const states:Record<string,string> = {
  '01':'Jammu and Kashmir','02':'Himachal Pradesh','03':'Punjab','04':'Chandigarh','05':'Uttarakhand',
  '06':'Haryana','07':'Delhi','08':'Rajasthan','09':'Uttar Pradesh','10':'Bihar','11':'Sikkim',
  '12':'Arunachal Pradesh','13':'Nagaland','14':'Manipur','15':'Mizoram','16':'Tripura','17':'Meghalaya',
  '18':'Assam','19':'West Bengal','20':'Jharkhand','21':'Odisha','22':'Chhattisgarh','23':'Madhya Pradesh',
  '24':'Gujarat','26':'Dadra and Nagar Haveli and Daman and Diu','27':'Maharashtra','29':'Karnataka',
  '30':'Goa','31':'Lakshadweep','32':'Kerala','33':'Tamil Nadu','34':'Puducherry','35':'Andaman and Nicobar Islands',
  '36':'Telangana','37':'Andhra Pradesh','38':'Ladakh'
}
const state = (code:string) => states[code] ? states[code]+' ('+code+')' : 'State code '+code
function taxId(id?:string|null) {
  if (!id) return ''
  return 'GSTIN: '+id+(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(id)?'\nPAN: '+id.slice(2,12):'')
}
export async function drawBill(doc:PDFKit.PDFDocument,row:{number:string;type:string;createdAt:Date},data:InvoiceData){
  doc.registerFont('regular',resolve('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'))
  doc.registerFont('bold',resolve('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'))
  const font=(size:number,bold=false)=>doc.font(bold?'bold':'regular').fontSize(size)
  const width=doc.page.width-54, bottom=doc.page.height-62
  const box=(x:number,y:number,w:number,h:number,fill:string)=>doc.rect(x,y,w,h).fill(fill)
  const rule=(x:number,y:number,w:number)=>box(x,y,w,0.7,sand)
  function put(str:string,x:number,y:number,w:number,sz=9,strong=false,color=ink,align:'left'|'right'|'center'='left'){
    font(sz,strong).fillColor(color).text(str,x,y,{width:w,align,lineGap:1})
  }
  const height=(str:string,w:number,sz=9,strong=false)=>font(sz,strong).heightOfString(str,{width:w,lineGap:1})
  const adjustment=['CREDIT_NOTE','DEBIT_NOTE'].includes(row.type)
  const paid = data.paid >= data.total
  const title = row.type==='TAX_INVOICE'?'Tax Invoice':row.type.replaceAll('_',' ').toLowerCase().replace(/\b\w/g,x=>x.toUpperCase())
  const status=adjustment?'Adjustment':paid?'Paid':data.paid?'Part paid':'Unpaid'
  const company=data.seller.company
  let page=0, y=0
  function start(){
    if(page)doc.addPage()
    page++
    const heading=(company.length<=19?company+' ':'')+title
    const sz=Math.min(21,358/font(21,true).widthOfString(heading)*21)
    put(heading,27,26,375,sz,true,forest)
    const badge=27+font(sz,true).widthOfString(heading)+10
    box(badge,29,67,19,forest)
    put(status,badge+1,33,65,8,true,white,'center')
    if(data.logo){
      box(doc.page.width-106,23,78,78,data.brandLogo?ivory:forest)
      doc.image(Buffer.from(data.logo,'base64'),doc.page.width-99,30,{fit:[64,64],align:'center',valign:'center'})
    }
    else put(company,doc.page.width-123,24,96,10,true,forest,'right')
    y=61
    for(const [key,value] of [[row.type.endsWith('INVOICE')?'Invoice no.':'Document no.',row.number],['Issue date',date(row.createdAt)],['Order no.',data.order],['Due date',data.dueDate],['Original invoice',data.reference && data.reference+' · '+data.referenceDate]] as const){
      if(!value)continue
      put(key,27,y,82,9,false,green)
      put(value,111,y,350,9,true)
      y+=Math.max(16,height(value,350,9,true)+3)
    }
    if(data.reason){put(data.reason,27,y,width,9);y+=height(data.reason,width)+5}
    y+=10
  }
  function footer(){
    rule(27,bottom+11,width)
    const contact=[data.supportEmail,data.phone].filter(Boolean).join('   •   ')
    put(contact||company,27,bottom+19,width-68,8,true,green)
    put('Page '+page,doc.page.width-89,bottom+19,62,8,false,green,'right')
    put('Electronically generated document  •  '+company,27,bottom+33,width,7,false,green)
  }
  start()
  const a=data.billing, ship=data.shipping
  const address=(v:typeof a)=>[v.line1,v.line2,v.city,state(v.stateCode),v.postalCode].filter(Boolean).join(', ')
  const cards=[
    ['Billed By',company,[data.seller.address,state(data.seller.companyState),taxId(data.seller.gstin)].filter(Boolean).join('\n')],
    ['Billed To',a.name,[address(a),taxId(a.gstin),data.recipient].filter(Boolean).join('\n')]
  ] as const
  const card=(width-8)/2
  const h=Math.max(104,...cards.map(([,name,body])=>46+height(name,card-22,10,true)+height(body,card-22)))
  cards.forEach(([label,name,body],i)=>{
    const x=27+i*(card+8)
    box(x,y,card,h,ivory)
    put(label,x+11,y+9,card-22,13,true,green)
    put(name,x+11,y+31,card-22,10,true)
    put(body,x+11,y+34+height(name,card-22,10,true),card-22)
  })
  y+=h+15
  put('Country of supply: India',27,y,208,9,true,forest)
  put('Place of supply: '+state(ship.stateCode),235,y,width-208,9,true,forest,'right')
  y+=21
  if(address(a)!==address(ship)||ship.name!==a.name){
    const destination='Ship to: '+ship.name+', '+address(ship)
    put(destination,27,y,width)
    y+=height(destination,width)+7
  }

  const local=data.lines.some(l=>l.cgst||l.sgst)
  const interstate=data.lines.some(l=>l.igst)
  const taxes = local || !interstate ? ['cgst','sgst'] as const : ['igst'] as const
  const cols=['Item','GST','Qty','Rate','Amount',...taxes.map(k=>k.toUpperCase()),'Total']
  const widths=[width-282-taxes.length*54,36,33,62,73,...taxes.map(()=>54),78]
  function tableHeader(){
    box(27,y,width,31,forest)
    let x=27
    cols.forEach((col,i)=>{
      put(col,x+5,y+10,widths[i]!-10,8,true,white,i?'right':'left')
      x+=widths[i]!
    })
    y+=31
  }
  tableHeader()
  for(const [index,item] of data.lines.entries()){
    const rate=item.taxBps!==undefined?item.taxBps/100+'%':item.subtotal?Number((item.tax*100/item.subtotal).toFixed(2))+'%':'—'
    const values=[(index+1)+'. '+item.name+'\n'+item.sku+' · HSN/SAC '+item.hsn,rate,String(item.quantity),rupees(item.unitPrice),rupees(item.subtotal),...taxes.map(t=>rupees(item[t])),rupees(item.subtotal+item.tax)]
    const sizes=values.map((val,i)=>i===0?8.5:Math.max(6.2,Math.min(8.5,(widths[i]!-11)*8.5/font(8.5).widthOfString(val))))
    const rowHeight=16+Math.max(...values.map((v,i)=>height(v,widths[i]!-10,sizes[i])))
    if(y+rowHeight>bottom){footer();start();tableHeader()}
    box(27,y,width,rowHeight,index%2?white:ivory)
    let x=27
    values.forEach((val,i)=>{
      put(val,x+5,y+8,widths[i]!-10,sizes[i],false,ink,i?'right':'left')
      x+=widths[i]!
    })
    y+=rowHeight
  }
  rule(27,y,width)
  const totals:[string,number][]=[['Amount',data.subtotal]]
  if(data.shippingAmount)totals.push(['Delivery charges',data.shippingAmount])
  for(const tax of ['cgst','sgst','igst'] as const){
    const value=data.lines.reduce((n,l)=>n+l[tax],0)
    if(value)totals.push([tax.toUpperCase(),value])
  }
  const bank = adjustment ? '' : data.bankDetails || ''
  const details=bank||'Ship to\n'+ship.name+'\n'+address(ship)
  const boxHeight=Math.max(data.upi && !paid && !adjustment ? 158 : 0,totals.length*21+105,height(details,159)+43)
  if(y+boxHeight+23>bottom){footer();start()}
  y+=17
  const left=y
  box(27,y,181,boxHeight,ivory)
  put(bank?'Bank details':'Order details',38,y+10,159,11,true,green)
  put(details,38,y+32,159)
  const due=Math.max(0,data.total-data.paid)
  if(data.upi && due && !adjustment){
    const params=new URLSearchParams({pa:data.upi,pn:company,am:(due/100).toFixed(2),cu:'INR',tn:row.number})
    const qr=await QRCode.toBuffer('upi://pay?'+params.toString(),{margin:4,width:384})
    put('Scan to pay via UPI',211,y+8,121,9,true,green,'center')
    doc.image(qr,219,y+24,{width:105})
    put(data.upi,211,y+131,121,7,false,ink,'center')
  }
  function summary(label:string,value:number,emphasis=false){
    const color=emphasis?white:ink
    if(emphasis)box(336,y,doc.page.width-363,28,forest)
    put(label,345,y+5,98,emphasis?11:9,emphasis,color)
    put(rupees(value),444,y+5,doc.page.width-480,emphasis?11:9,emphasis,color,'right')
    y+=emphasis?30:21
  }
  for(const [name,value] of totals)summary(name,value)
  summary('Total (INR)',data.total,true)
  if(!adjustment){
    if(data.receiptAmount!==undefined)summary('This payment',data.receiptAmount)
    summary('Amount paid',data.paid)
    if(due)summary('Balance due',due)
  }
  y=Math.max(y,left+boxHeight)
  footer()
}
