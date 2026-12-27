import {createHash} from "node:crypto"
import type {CheckoutIntent} from "@prisma/client"
import type {z} from "zod"
import {db,json,type Tx} from "../core/db.js"
import {env} from "../core/config.js"
import {invariant} from "../core/http.js"
import {settings} from "../core/settings.js"
import {roundRatio} from "./pricing.js"
import {checkout,prepareCheckout,placeCheckout,type CheckoutSnapshot} from "./orders.js"

type Gateway = {
  create:(amount:number,currency:string,receipt:string)=>Promise<{id:string;amount:number;currency:string}>
}

function details(intent:CheckoutIntent){
  return {id:intent.id,providerOrder:intent.providerOrder,amount:intent.amount,
    currency:intent.currency,key:intent.provider==="razorpay"?env.RAZORPAY_KEY_ID:undefined,
    expiresAt:intent.expiresAt,status:intent.status,orderId:intent.orderId}
}

export async function startCheckout(userId:string,key:string,body:z.infer<typeof checkout>,advance:boolean,gateway:Gateway){
  const config=await settings(true)
  invariant(config.paymentMethods.includes("ONLINE"),"PAYMENT_DISABLED","Online payment is unavailable. Please call us.",403)
  invariant(env.PAYMENT_MODE==="razorpay"||(env.NODE_ENV==="test"&&env.PAYMENT_MODE==="development"),"RAZORPAY_SETUP","Razorpay is not configured. Please call us.",503)
  const fingerprint=createHash("sha256").update(JSON.stringify({body,advance})).digest("hex")
  const result=await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM User WHERE id=${userId} FOR UPDATE`
    const prior=await tx.checkoutIntent.findUnique({where:{userId_key:{userId,key}}})
    if(prior){
      invariant(prior.fingerprint===fingerprint,"IDEMPOTENCY_CONFLICT","Checkout details changed",409)
      if(prior.orderId)return {intent:prior,created:false}
      invariant(prior.expiresAt>new Date()&&prior.status!=="CLOSED","CHECKOUT_EXPIRED","Checkout expired. Review the total and try again.",409)
      invariant(prior.provider===env.PAYMENT_MODE&&prior.providerOrder,"CHECKOUT_PENDING","Payment setup is still being checked. Retry shortly.",409)
      return {intent:prior,created:false}
    }
    const snapshot=await prepareCheckout(tx,userId,"ONLINE",body,config)
    const {total,currency,advanceBps,expiresAt}=snapshot.header
    const amount=advance?Math.max(1,roundRatio(total,advanceBps,10000)):total
    const intent=await tx.checkoutIntent.create({data:{id:snapshot.header.id,userId,key,fingerprint,snapshot:json(snapshot),provider:env.PAYMENT_MODE,amount,currency,expiresAt}})
    return {intent,created:true}
  },{isolationLevel:"ReadCommitted"})
  const {intent}=result
  if(!result.created)return details(intent)
  // A provider request must run outside the stock reservation transaction.
  try{
    const external=await gateway.create(intent.amount,intent.currency,intent.id)
    invariant(external.amount===intent.amount&&external.currency===intent.currency,"PAYMENT_MISMATCH","Gateway returned an unexpected total",502)
    const row=await db.checkoutIntent.update({where:{id:intent.id,status:"CREATING"},data:{status:"OPEN",providerOrder:external.id}})
    return details(row)
  }catch(error){
    await db.$transaction(tx=>closeCheckout(tx,intent.id))
    throw error
  }
}

async function lockIntent(tx:Tx,id:string){
  await tx.$queryRaw`SELECT id FROM CheckoutIntent WHERE id=${id} FOR UPDATE`
  return tx.checkoutIntent.findUniqueOrThrow({where:{id}})
}

// An abandoned checkout releases only its stock hold. It never becomes a cancelled sales order.
export async function closeCheckout(tx:Tx,id:string,userId?:string){
  const row=await lockIntent(tx,id)
  invariant(!userId||row.userId===userId,"NOT_FOUND","Checkout not found",404)
  if(row.orderId||row.status==="CLOSED")return details(row)
  const snapshot=row.snapshot as unknown as CheckoutSnapshot
  const lines=snapshot.quoted.lines.filter(l=>!l.madeToOrder).sort((a,b)=>a.variantId.localeCompare(b.variantId))
  for(const l of lines){
    const count=await tx.$executeRaw`UPDATE Variant SET reserved=reserved-${l.quantity} WHERE id=${l.variantId} AND reserved>=${l.quantity}`
    invariant(count,"INVENTORY_CONFLICT","Unable to release checkout hold",409)
    await tx.movement.create({data:{variantId:l.variantId,delta:0,reservedDelta:-l.quantity,reason:"RELEASE",reference:id}})
  }
  return details(await tx.checkoutIntent.update({where:{id},data:{status:"CLOSED"}}))
}

export async function expireCheckouts(){
  const rows=await db.checkoutIntent.findMany({where:{status:{in:["CREATING","OPEN"]},expiresAt:{lte:new Date()}},take:100,select:{id:true}})
  for(const row of rows)await db.$transaction(tx=>closeCheckout(tx,row.id))
}

// Called only by the verified capture path, with a row lock shared by callbacks,
// signed webhooks and reconciliation. Order, lines, payment and stock commit together.
export async function materialiseCheckout(tx:Tx,providerOrder:string,amount:number,currency:string){
  const [found]=await tx.$queryRaw<{id:string}[]>`SELECT id FROM CheckoutIntent WHERE providerOrder=${providerOrder} FOR UPDATE`
  if(!found)return
  const intent=await tx.checkoutIntent.findUniqueOrThrow({where:{id:found.id}})
  invariant(intent.amount===amount&&intent.currency===currency&&intent.providerOrder===providerOrder,"PAYMENT_MISMATCH","Unexpected payment total or currency",409)
  if(intent.orderId)return
  const snapshot=intent.snapshot as unknown as CheckoutSnapshot
  snapshot.header.expiresAt=intent.expiresAt
  const released=intent.status==="CLOSED"
  // Never fulfil against stock that was already released after a dismissal.
  if(released)snapshot.header.expiresAt=new Date(0)
  const order=await placeCheckout(tx,snapshot,released)
  await tx.payment.create({data:{id:intent.id,orderId:order.id,provider:intent.provider,providerOrder,amount,status:"PENDING"}})
  await tx.checkoutIntent.update({where:{id:intent.id},data:{status:"PAID",orderId:order.id}})
}
