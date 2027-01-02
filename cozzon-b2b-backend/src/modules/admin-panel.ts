import { pickerPermissions, mediaSearch, mediaDetails, libraryFields } from "./media-library.js";
import type { FastifyInstance,FastifyRequest } from "fastify";
import { z } from "zod";
import { db,json } from "../core/db.js";
import { identity,invariant,ok,id,page,pageArgs } from "../core/http.js";
import { calculate,checkout,address } from "./orders.js";

async function requireAny(req:FastifyRequest,permissions:string[]){
 const user=await identity(req);
 invariant(user.permissions.includes("*")||permissions.some(p=>user.permissions.includes(p)),"FORBIDDEN","Permission required",403);
 return user;
}
export async function adminPanelRoutes(app:FastifyInstance){
 app.get("/admin/me",async req=>{
 const u=await identity(req);
 invariant(u.permissions.length,"FORBIDDEN","Administrator access required",403);
 const account=await db.user.findUniqueOrThrow({where:{id:u.id},select:{name:true,roles:{select:{role:{select:{name:true}}}}}});
 return ok({...u,name:account.name,roles:account.roles.map(r=>r.role.name)});
 });
 app.get("/admin/lookups/:kind",async req=>{
 const q=page.extend({q:z.string().max(255).optional(),selected:id.optional()}).parse(req.query);
 const {kind}=z.object({kind:z.enum(["customers","products","variants","orders","media","staff","services","categories"])}).parse(req.params);
 const query=q.q?{contains:q.q}:undefined;
 const args=pageArgs(q);
 if(kind==="customers"){
 await requireAny(req,["customers.view","customers.manage","orders.create","products.update","payments.record"]);
 const data=await db.user.findMany({where:{id:q.selected,roles:{some:{role:{name:"Customer"}}},OR:q.q?[{name:query},{email:query},{business:{name:query}}]:undefined},...args,orderBy:{name:"asc"},select:{id:true,name:true,email:true,business:{select:{name:true}},status:true}});
 return ok(data.map(r=>({id:r.id,label:r.business?.name? r.business.name+" — "+r.name:r.name,description:r.email,status:r.status})));
 }
 if(kind==="products"||kind==="variants"){
 await requireAny(req,["products.update","products.create","orders.create","customisations.manage","inventory.adjust"]);
 if(kind==="products"){
 const rows=await db.product.findMany({where:{id:q.selected,OR:q.q?[{name:query},{sku:query}]:undefined},...args,orderBy:{name:"asc"},select:{id:true,name:true,sku:true,status:true}});
 return ok(rows.map(r=>({id:r.id,label:r.name,description:r.sku,status:r.status})));
 }
 const rows=await db.variant.findMany({where:{id:q.selected,OR:q.q?[{sku:query},{product:{name:query}},{colour:query}]:undefined},...args,orderBy:{sku:"asc"},select:{id:true,sku:true,colour:true,active:true,product:{select:{name:true,status:true}}}});
 return ok(rows.map(r=>({id:r.id,label:r.sku+" — "+r.product.name,description:r.colour??"",status:r.active?r.product.status:"INACTIVE"})));
 }
 if(kind==="orders"){
 await requireAny(req,["orders.view","payments.record","payments.refund","orders.fulfil"]);
 const rows=await db.order.findMany({where:{id:q.selected,number:query},...args,orderBy:{createdAt:"desc"},select:{id:true,number:true,status:true,total:true}});
 return ok(rows.map(r=>({id:r.id,label:r.number,description:r.status,status:r.status})));
 }
 if(kind==="staff"){
 await requireAny(req,["crm.manage","production.manage"]);
 const rows=await db.user.findMany({where:{id:q.selected,status:"ACTIVE",roles:{some:{role:{permissions:{some:{}}}}},OR:q.q?[{name:query},{email:query}]:undefined},...args,orderBy:{name:"asc"},select:{id:true,name:true,email:true}});
 return ok(rows.map(r=>({id:r.id,label:r.name,description:r.email})));
 }
 if(kind==="media"){
   const user=await requireAny(req,pickerPermissions);
   const where={id:q.selected,deletedAt:null,
     AND:[{OR:[{public:true},{ownerId:user.id}]},mediaSearch(q.q)]};
   const [rows,total]=await db.$transaction([
     db.media.findMany({where,...args,select:libraryFields,orderBy:[{createdAt:"desc"},{id:"desc"}]}),
     db.media.count({where})
   ]);
   const data=rows.map(row=>{
     const item=mediaDetails(row);
     return {...item,label:item.filename,description:item.mime+" · "+item.createdAt.toISOString().slice(0,10),
       status:row.public?"PUBLIC":"PRIVATE"};
   });
   return {...ok(data),meta:{total,page:q.page,limit:q.limit}};
 }
 if(kind==="services"){
 await requireAny(req,["orders.create","customisations.manage"]);
 const rows=await db.customisation.findMany({where:{id:q.selected,name:query},...args,orderBy:{name:"asc"},select:{id:true,name:true,active:true}});
 return ok(rows.map(r=>({id:r.id,label:r.name,status:r.active?"ACTIVE":"INACTIVE"})));
 }
 await requireAny(req,["products.create","products.update"]);
 const rows=await db.category.findMany({where:{id:q.selected,name:query},...args,orderBy:{name:"asc"},select:{id:true,name:true,slug:true}});
 return ok(rows.map(r=>({id:r.id,label:r.name,description:r.slug})));
 });
 app.get("/admin/customers/:id/order-addresses",async req=>{
 await requireAny(req,["orders.create","customers.view","customers.manage"]);
 const userId=id.parse((req.params as {id:string}).id);
 invariant(await db.user.findFirst({where:{id:userId,roles:{some:{role:{name:"Customer"}}}},select:{id:true}}),"NOT_FOUND","Customer unavailable",404);
 return ok(await db.address.findMany({where:{userId},...pageArgs(page.parse(req.query)),orderBy:{name:"asc"}}));
 });
 app.put("/admin/customers/:id/profile",async req=>{
 const u=await identity(req,"customers.manage"),customerId=id.parse((req.params as {id:string}).id);
 const b=z.object({name:z.string().min(1).max(100),businessName:z.string().min(1).max(150),phone:z.string().max(30).nullable(),gstin:z.string().regex(/^[A-Z0-9]{15}$/).nullable(),type:z.string().max(100).nullable(),website:z.string().url().nullable()}).strict().parse(req.body);
 return ok(await db.$transaction(async tx=>{
 const row=await tx.user.findFirst({where:{id:customerId,roles:{some:{role:{name:"Customer"}}}},select:{id:true,name:true,business:true}});
 invariant(row?.business,"NOT_FOUND","Customer unavailable",404);
 const business=await tx.business.update({where:{userId:customerId},data:{name:b.businessName,phone:b.phone,gstin:b.gstin,type:b.type,website:b.website,verified:row.business.gstin===b.gstin?row.business.verified:false}});
 await tx.user.update({where:{id:customerId},data:{name:b.name}});
 await tx.audit.create({data:{actorId:u.id,requestId:req.id,action:"PROFILE_UPDATE",entity:"Customer",entityId:customerId,before:json(row),after:json({name:b.name,business})}});return {name:b.name,business};
 }));
 });
 app.put("/admin/customers/:id/addresses/:addressId",async req=>{
 const u=await identity(req,"customers.manage"),p=z.object({id,addressId:id}).parse(req.params),b=address.parse(req.body);
 return ok(await db.$transaction(async tx=>{
 const old=await tx.address.findFirst({where:{id:p.addressId,userId:p.id}});invariant(old,"NOT_FOUND","Address unavailable",404);
 const updated=await tx.address.update({where:{id:p.addressId},data:b});
 await tx.audit.create({data:{actorId:u.id,requestId:req.id,action:"UPDATE",entity:"Address",entityId:p.addressId,before:json(old),after:json(updated)}});return updated;
 }));
 });
 app.delete("/admin/customers/:id/addresses/:addressId",async req=>{
 const u=await identity(req,"customers.manage"),p=z.object({id,addressId:id}).parse(req.params);
 await db.$transaction(async tx=>{
 const old=await tx.address.findFirst({where:{id:p.addressId,userId:p.id}});invariant(old,"NOT_FOUND","Address unavailable",404);
 await tx.address.delete({where:{id:p.addressId}});
 await tx.audit.create({data:{actorId:u.id,requestId:req.id,action:"DELETE",entity:"Address",entityId:p.addressId,before:json(old)}});
 });return ok(null);
 });
 app.post("/admin/orders/price",async req=>{
 await identity(req,"orders.create");
 const b=checkout.omit({expectedTotal:true,notes:true}).extend({userId:id}).parse(req.body);
 const customer=await db.user.findFirst({where:{id:b.userId,status:"ACTIVE",roles:{some:{role:{name:"Customer"}}}},select:{id:true}});
 invariant(customer,"NOT_FOUND","Customer unavailable",404);
 const [billing,shipping]=await Promise.all([db.address.findFirst({where:{id:b.billingId,userId:b.userId}}),db.address.findFirst({where:{id:b.shippingId,userId:b.userId}})]);
 invariant(billing&&shipping,"INVALID_ADDRESS","Address not owned by customer");
 return ok(await calculate(db,b.userId,b.items,shipping.stateCode,undefined,b.customisations,{staffOrder:true,postalCode:shipping.postalCode,method:b.shippingMethod}));
 });
 app.get("/admin/customisations",async req=>{
 await identity(req,"customisations.manage");return ok(await db.customisation.findMany({...pageArgs(page.parse(req.query)),orderBy:{name:"asc"}}));
 });
 app.get("/admin/products/:id",async req=>{
 await identity(req,"products.update");
 return ok(await db.product.findUniqueOrThrow({where:{id:id.parse((req.params as {id:string}).id)},include:{slabs:true,variants:true,category:{select:{name:true}}}}));
 });
 app.get("/admin/products/:id/customer-prices",async req=>{
 await identity(req,"products.update");return ok(await db.customerPrice.findMany({where:{productId:id.parse((req.params as {id:string}).id)},...pageArgs(page.parse(req.query)),orderBy:{userId:"asc"}}));
 });
 app.delete("/admin/products/:id/customer-prices/:userId",async req=>{
 const u=await identity(req,"products.update"),p=z.object({id,userId:id}).parse(req.params);
 await db.$transaction(async tx=>{
 const old=await tx.customerPrice.findUnique({where:{userId_productId:{userId:p.userId,productId:p.id}}});invariant(old,"NOT_FOUND","Customer price unavailable",404);
 await tx.customerPrice.delete({where:{id:old.id}});
 await tx.audit.create({data:{actorId:u.id,requestId:req.id,action:"DELETE",entity:"CustomerPrice",entityId:old.id,before:json(old)}});
 });return ok(null);
 });
 app.get("/admin/leads/:id",async req=>{
 await identity(req,"crm.manage");return ok(await db.lead.findUniqueOrThrow({where:{id:id.parse((req.params as {id:string}).id)}}));
 });
 app.get("/admin/production",async req=>{
 await requireAny(req,["production.manage","customisations.manage"]);
 const q=page.extend({status:z.string().max(40).optional()}).parse(req.query);
 return ok(await db.order.findMany({where:{productionStatus:q.status??{not:"NOT_REQUIRED"}},...pageArgs(q),orderBy:{createdAt:"desc"},select:{id:true,number:true,status:true,paymentStatus:true,productionStatus:true,createdAt:true,customisations:{select:{id:true,status:true,quantity:true,snapshot:true,revisions:{orderBy:{revision:"desc"},take:5}}},production:{select:{status:true,assignedTo:true,estimatedCompletion:true,completedAt:true,notes:true}}}}));
 });
 app.get("/admin/artwork",async req=>{
 await identity(req,"customisations.manage");
 const q=page.extend({status:z.string().max(40).optional()}).parse(req.query);
 return ok(await db.artworkRevision.findMany({where:{status:q.status,customisation:{status:{not:"CANCELLED"}}},...pageArgs(q),orderBy:{createdAt:"desc"},include:{customisation:{select:{id:true,orderId:true,status:true,snapshot:true,order:{select:{number:true,productionStatus:true}}}}}}));
 });
}
