import type { FastifyInstance, FastifyRequest } from "fastify";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { db, json } from "../core/db.js";
import { id, identity, invariant, ok, page, pageArgs } from "../core/http.js";
import { settings } from "../core/settings.js";

const label = z.string().trim().min(1).max(80);
const product = z.object({
  productId: id.nullable(),
  name: z.string().trim().min(1).max(150),
  printType: label,
  colours: z.array(z.object({
    colour: label,
    sizes: z.array(z.object({
      size: label,
      quantity: z.number().int().positive().max(100000)
    }).strict()).min(1).max(24)
  }).strict()).min(1).max(20)
}).strict();
const requestSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(30).regex(/^\+?[\d ()-]+$/)
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, ""))),
  designs: z.array(z.object({
    products: z.array(product).min(1).max(10)
  }).strict()).min(1).max(6)
}).strict();

export const quoteUpdate = z.object({
  status: z.enum(["NEW","REVIEWING","CONTACTED","CONFIRMED","CLOSED"]),
  notes: z.string().trim().max(5000)
}).strict();
const fileLimit = 8 * 1024 * 1024;
const mediaTypes = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

async function readQuote(req: FastifyRequest) {
  const parts = req.parts({limits:{fields:1, fieldSize:256*1024, files:6, fileSize:fileLimit, parts:8}});
  const hash = createHash("sha256").update(id.parse(req.headers["idempotency-key"]));
  const files: {id:string; mime:string; content:Uint8Array<ArrayBuffer>}[] = [];
  let details: unknown;
  let bytes = 0;
  for await (const part of parts) {
    if (part.type === "field") {
      invariant(part.fieldname==="details" && typeof part.value==="string","INVALID_FORM","Invalid quote details");
      try { details = JSON.parse(part.value); }
      catch { invariant(false,"INVALID_FORM","Invalid quote details"); }
      continue;
    }
    invariant(part.fieldname==="artwork","INVALID_FILE","Choose a design image.");
    const data = await part.toBuffer();
    invariant(data.length>0,"INVALID_ARTWORK","Choose a non-empty design image.");
    bytes += data.length;
    invariant(!part.file.truncated && bytes<=16*1024*1024,"UPLOAD_LIMIT","Use up to 8 MB per design and 16 MB in total.",413);
    const image = sharp(data,{limitInputPixels:25000000,failOn:"error"});
    const meta = await image.metadata().catch(()=>null);
    invariant(meta && (meta.format==="png" || meta.format==="jpeg" || meta.format==="webp") && (meta.pages??1)===1,
      "INVALID_ARTWORK","Upload a single-frame PNG, JPEG or WebP image up to 25 megapixels.");
    invariant(await image.stats().catch(()=>null),"INVALID_ARTWORK","This image could not be read.");
    // Store the original privately so production staff can download it at full resolution.
    files.push({id:randomUUID(), mime:mediaTypes[meta.format],content:new Uint8Array(data)});
    hash.update(createHash("sha256").update(data).digest());
  }
  const parsed = requestSchema.safeParse(details);
  invariant(parsed.success,"INVALID_QUOTE","Check your product, printing, colour, size, quantity and contact details.");
  const {name, phone, designs} = parsed.data;
  invariant(files.length===designs.length,"MISSING_ARTWORK","Upload one image per design.");
  const fingerprint = hash.update(JSON.stringify(parsed.data)).digest("hex");
  return {name,phone,designs,files,fingerprint};
}

export async function printQuoteRoutes(app: FastifyInstance) {
  app.post("/print-quotes",{config:{rateLimit:{max:5,timeWindow:"1 minute"}}},async req=>{
    const {name,phone,designs,files,fingerprint} = await readQuote(req);
    const existing = await db.printQuote.findUnique({where:{fingerprint},select:{id:true}});
    if (existing) return ok(existing);

    const lines = designs.flatMap(d=>d.products);
    const ids = lines.flatMap(p=>p.productId ? [p.productId] : []);
    const products = await db.product.findMany({
      where:{id:{in:ids},status:"ACTIVE"},select:{id:true,name:true,sku:true}
    });
    const catalogue = new Map(products.map(p=>[p.id,p]));
    const config = await settings();
    let total = 0;
    const snapshot = designs.map((design,i)=>({
      artworkId:files[i]!.id,
      products:design.products.map(item=>{
        const current = item.productId ? catalogue.get(item.productId) : null;
        invariant(!item.productId || current,"UNAVAILABLE","A selected product is unavailable. Please update your selection.");
        invariant(config.printTypes.includes(item.printType) || config.customServices.includes(item.printType),
          "INVALID_PRINT","Choose an available print type.");
        const colours = new Set<string>();
        for (const row of item.colours) {
          const key = row.colour.toLowerCase();
          invariant(!colours.has(key),"DUPLICATE_COLOUR","Combine duplicate colours for the same product.");
          colours.add(key);
          const sizes = new Set<string>();
          for (const cell of row.sizes) {
            invariant(!sizes.has(cell.size.toLowerCase()),"DUPLICATE_SIZE","Combine duplicate sizes.");
            sizes.add(cell.size.toLowerCase());
            total += cell.quantity;
          }
        }
        return {...item,name:current?.name??item.name,sku:current?.sku??null};
      })
    }));
    invariant(total<=1000000,"QUANTITY_LIMIT","Request up to 1,000,000 pieces at a time.");
    try {
      return ok(await db.printQuote.create({
        data:{fingerprint,name,phone,total,designs:json(snapshot),artworks:{create:files}},
        select:{id:true}
      }));
    } catch(error) {
      const retry = await db.printQuote.findUnique({where:{fingerprint},select:{id:true}});
      if (retry) return ok(retry);
      throw error;
    }
  });

  app.get("/admin/print-quotes",async req=>{
    await identity(req,"crm.manage");
    const query = page.extend({status:quoteUpdate.shape.status.optional(),q:z.string().trim().max(100).optional()}).parse(req.query);
    const where = {status:query.status,OR:query.q?[{name:{contains:query.q}},{phone:{contains:query.q}}]:undefined};
    const [rows,total] = await db.$transaction([
      db.printQuote.findMany({where,...pageArgs(query),orderBy:[{createdAt:"desc"},{id:"desc"}],
        select:{id:true,name:true,phone:true,total:true,status:true,createdAt:true}}),
      db.printQuote.count({where})
    ]);
    return {...ok(rows),meta:{total,page:query.page,limit:query.limit}};
  });

  app.get("/admin/print-quotes/:id",async req=>{
    await identity(req,"crm.manage");
    return ok(await db.printQuote.findUniqueOrThrow({
      where:{id:id.parse((req.params as {id:string}).id)},omit:{fingerprint:true}
    }));
  });

  app.patch("/admin/print-quotes/:id",async req=>{
    await identity(req,"crm.manage");
    return ok(await db.printQuote.update({
      where:{id:id.parse((req.params as {id:string}).id)},data:quoteUpdate.parse(req.body),omit:{fingerprint:true}
    }));
  });

  app.get("/admin/print-quotes/:id/artwork/:image/download",async(req,reply)=>{
    await identity(req,"crm.manage");
    const params = z.object({id,image:id}).parse(req.params);
    const file = await db.printArtwork.findFirstOrThrow({where:{id:params.image,quoteId:params.id}});
    return reply.type(file.mime).header("Cache-Control","private, no-store")
      .header("Content-Disposition",'attachment; filename="design.'+file.mime.split("/")[1]+'"')
      .send(Buffer.from(file.content));
  });
}
