import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../core/db.js";
import { id, identity, invariant, ok, page, pageArgs } from "../core/http.js";
import { env } from "../core/config.js";
import { settings } from "../core/settings.js";
import { enqueue } from "../core/jobs.js";

const line = z.string().trim().min(1).regex(/^[^\x00-\x1f\x7f]+$/);
export const callbackInput = z.object({
  name: line.max(100),
  phone: z.string().trim().max(30).regex(/^\+?[0-9 ()-]+$/)
    .transform(value => value.replace(/[ ()-]/g, "")).pipe(z.string().regex(/^\+?\d{7,15}$/)),
  section: z.enum(["Header", "Mobile bar", "Custom printing", "White labelling", "Checkout", "Sample checkout", "Hero", "Catalogue", "Client network", "Reviews", "Samples",
    "Sample details", "Product details", "Shopping bag", "Contact & policies", "Footer"]),
  placement: z.enum(["Header","Mobile bar"]).optional(),
  product: line.max(200).optional()
}).strict();
const status = z.enum(["NEW", "CONTACTED", "CLOSED"]);

export const callbackUpdate = z.object({status,notes:z.string().trim().max(3000).optional()}).strict();

export async function callbackRoutes(app: FastifyInstance) {
  app.post("/callback-requests", {config:{rateLimit:{max:5,timeWindow:"1 minute"}}}, async req => {
    const {placement,section,...contact} = callbackInput.parse(req.body);
    const data = {...contact,section:placement ? section+" · "+placement : section};
    const requestId = id.parse(req.headers["idempotency-key"]);
    const business = await settings();
    const recipients = new Set(business.salesEmails.map(email => email.toLowerCase()));
    const preview = env.NODE_ENV !== "production" && !env.SMTP_HOST;
    if (!recipients.size && (preview || !business.supportEmail.toLowerCase().endsWith("@example.com"))) {
      recipients.add(business.supportEmail);
    }
    const request = await db.$transaction(async tx => {
      const row = await tx.callbackRequest.upsert({
        where:{id:requestId}, create:{id:requestId,...data}, update:{}
      });
      invariant(row.name===data.name && row.phone===data.phone && row.section===data.section &&
        row.product===(data.product??null),"REQUEST_CONFLICT","This request has already been submitted.",409);
      for (const to of recipients) {
        const recipient = createHash("sha256").update(to).digest("hex");
        await enqueue(tx,"email","callback:"+row.id+":"+recipient,{
          to,template:"callback",variables:{
            name:row.name,phone:row.phone,section:row.section,product:row.product??"—",
            reference:row.id,received:row.createdAt.toISOString()
          }
        });
      }
      return {id:row.id};
    });
    return ok(request);
  });

  app.get("/admin/callback-requests", async req => {
    await identity(req,"crm.manage");
    const query = page.extend({status:status.optional(),q:z.string().trim().max(100).optional()}).parse(req.query);
    const where = {status:query.status,OR:query.q ? [
      {name:{contains:query.q}}, {phone:{contains:query.q}},
      {section:{contains:query.q}}, {product:{contains:query.q}}
    ] : undefined};
    const [rows,total] = await db.$transaction([
      db.callbackRequest.findMany({where,...pageArgs(query),orderBy:[{createdAt:"desc"},{id:"desc"}]}),
      db.callbackRequest.count({where})
    ]);
    return {...ok(rows),meta:{total,page:query.page,limit:query.limit}};
  });

  app.patch("/admin/callback-requests/:id", async req => {
    await identity(req,"crm.manage");
    const requestId = id.parse((req.params as {id:string}).id);
    const data = callbackUpdate.parse(req.body);
    return ok(await db.callbackRequest.update({where:{id:requestId},data}));
  });
}
