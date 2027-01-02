import type { FastifyInstance,FastifyReply } from "fastify";
import sharp from "sharp";
import { createHash,randomUUID } from "node:crypto";
import { mkdir,writeFile,unlink,readFile,stat,opendir } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { db } from "../core/db.js";
import { env } from "../core/config.js";
import { identity,id,invariant,ok,pageArgs } from "../core/http.js";
import { z } from "zod";
import { enqueue } from "../core/jobs.js";
import { safePath, storedFileMode } from "./media-storage.js";
import { createThumbnail, removeStored, thumbnailKey } from "./media-thumbnails.js";
import { uploadName, mediaDetails, mediaChange, mediaSearch, libraryFields, libraryQuery, pickerPermissions } from "./media-library.js";
const run=promisify(execFile);
async function processVideo(data:Buffer,fileId:string){
 const mp4=data.length>12&&data.subarray(4,8).toString()==="ftyp",webm=data.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
 invariant(mp4||webm,"INVALID_FILE","Unsupported video format");
 const folder=safePath("temporary"),input=path.join(folder,fileId+(mp4?".mp4":".webm")),output=path.join(folder,fileId+".processed.mp4");
 await mkdir(folder,{recursive:true});await writeFile(input,data,{flag:"wx",mode:0o600});
 try{
 await run(env.FFMPEG_PATH,["-nostdin","-hide_banner","-loglevel","error","-protocol_whitelist","file,pipe","-threads","1","-i",input,"-t","120","-map","0:v:0","-map","0:a:0?","-vf","scale='min(1280,iw)':-2","-c:v","libx264","-threads","1","-preset","fast","-crf","25","-c:a","aac","-movflags","+faststart","-fs","25000000","-y",output],{timeout:120000,maxBuffer:1024*1024,windowsHide:true});
 const info=await stat(output);invariant(info.size>0&&info.size<25000000,"INVALID_FILE","Video output exceeds limits");
 return await readFile(output);
 }finally{await unlink(input).catch(()=>{});await unlink(output).catch(()=>{});}
}
export { safePath, storedFileMode } from "./media-storage.js";
export function streamStored(reply:FastifyReply,relative:string,mime:string){
 const full=safePath(relative);
 if(env.NGINX_ACCEL)return reply.type(mime).header("X-Accel-Redirect","/_cozzon_media/"+relative.split("/").map(encodeURIComponent).join("/")).send();
 return reply.type(mime).send(createReadStream(full));
}

export async function mediaRoutes(app:FastifyInstance){
 app.post("/media",{config:{rateLimit:{max:10,timeWindow:"1 minute"}}},async req=>{
 const u=await identity(req),file=await req.file();
 invariant(file,"MISSING_FILE","Media required");
 const data=await file.toBuffer();
 invariant(!file.file.truncated,"UPLOAD_LIMIT","File too large",413);
 invariant(data.length>0 && data.length<=25*1024*1024,"UPLOAD_LIMIT","Empty or oversized file",413);
 const fileId=randomUUID();let output:Buffer,mime:string,extension:string;
 if(["video/mp4","video/webm"].includes(file.mimetype)){
 await identity(req,"media.manage");
 const mp4=data.subarray(4,8).toString()==="ftyp";
 invariant((file.mimetype==="video/mp4")===mp4,"INVALID_VIDEO","Video type does not match its contents",422);
 try{output=await processVideo(data,fileId);}catch{invariant(false,"INVALID_VIDEO","Video could not be safely processed",422);}
 mime="video/mp4";extension="mp4";
 }else{
 invariant(data.length<=8*1024*1024,"UPLOAD_LIMIT","Image exceeds 8 MB",413);
 invariant(["image/jpeg","image/png","image/webp","application/octet-stream"].includes(file.mimetype),
   "INVALID_FILE","Choose JPEG, PNG, WebP, MP4 or WebM media.");
 let image=sharp(data,{limitInputPixels:25000000,failOn:"error"});
 const metadata=await image.metadata().catch(()=>null);
 invariant(metadata&&["jpeg","png","webp"].includes(metadata.format??""),"INVALID_FILE","Only JPEG, PNG and WebP images are accepted");
 invariant(file.mimetype==="application/octet-stream" || file.mimetype==="image/"+metadata.format,
   "INVALID_FILE","The selected file type does not match its contents",422);
 image=image.rotate().resize({width:2000,height:2000,fit:"inside",withoutEnlargement:true});
 const decoded=await image.webp({quality:85}).toBuffer().catch(()=>null);
 invariant(decoded,"INVALID_FILE","Image could not be decoded",422);
 output=decoded;mime="image/webp";extension="webp";
 }
 const relative="private/"+fileId+"."+extension;
 const full=safePath(relative);await mkdir(path.dirname(full),{recursive:true,mode:env.NGINX_ACCEL?0o2750:0o700});await writeFile(full,output,{flag:"wx",mode:storedFileMode});
 const originalFilename=uploadName(file.filename);
 const thumbnailPath=await createThumbnail({id:fileId,path:relative,mime}).catch(()=>{
   req.log.warn({mediaId:fileId},"Thumbnail unavailable. Run media:backfill to retry.");
   return null;
 });
 try {
   const row=await db.media.create({
     data:{id:fileId,ownerId:u.id,path:relative,originalFilename,thumbnailPath,mime,bytes:output.length,
       sha256:createHash("sha256").update(output).digest("hex")},
     select:libraryFields
   });
   return ok(mediaDetails(row));
 }catch(error){
   await removeStored(relative);
   if(thumbnailPath) await removeStored(thumbnailPath);
   throw error;
 }
 });
 app.get("/media/:id",async(req,reply)=>{
 const mid=id.parse((req.params as {id:string}).id),row=await db.media.findUnique({where:{id:mid}});
 invariant(row&&!row.deletedAt,"NOT_FOUND","File not found",404);
 if(!row.public){const u=await identity(req);const proof=await db.artworkRevision.findFirst({where:{OR:[{proofMediaId:mid,customisation:{order:{userId:u.id}}},...(u.permissions.includes("customisations.manage")?[{mediaId:mid},{proofMediaId:mid}]:[])]},select:{id:true}});invariant(row.ownerId===u.id||u.permissions.includes("media.manage")||u.permissions.includes("*")||proof,"NOT_FOUND","File not found",404);}
 const preview=(req.query as {thumb?:string}).thumb;
 if(preview && row.public && row.mime.startsWith("image/")){
   const width=z.enum(["320","640","960"]).parse(preview);
   const thumb=await sharp(await readFile(safePath(row.path)),{limitInputPixels:25000000})
     .resize({width:Number(width),height:Number(width)*2,fit:"inside",withoutEnlargement:true})
     .webp({quality:82}).toBuffer();
   return reply.header("Cache-Control","public, max-age=3600").type("image/webp").send(thumb);
 }
 if(row.public && row.mime==="video/mp4" && !env.NGINX_ACCEL){
   reply.header("Accept-Ranges","bytes").header("Cache-Control","public, max-age=3600");
   const range=req.headers.range;
   if(range){
     const match=/^bytes=(\d*)-(\d*)$/.exec(range);
     const start=match?.[1]?Number(match[1]):Math.max(0,row.bytes-Number(match?.[2]));
     const end=match?.[1]&&match[2]?Math.min(row.bytes-1,Number(match[2])):row.bytes-1;
     if(!match||!Number.isInteger(start)||start>end)
       return reply.code(416).header("Content-Range","bytes */"+row.bytes).send();
     return reply.code(206).header("Content-Range","bytes "+start+"-"+end+"/"+row.bytes)
       .header("Content-Length",end-start+1).type(row.mime)
       .send(createReadStream(safePath(row.path),{start,end}));
   }
   reply.header("Content-Length",row.bytes);
 }
 if((req.query as {format?:string}).format==="png"){
   invariant(row.public&&row.mime.startsWith("image/"),"NOT_FOUND","Logo unavailable",404);
   const logo=await sharp(await readFile(safePath(row.path)),{limitInputPixels:25000000})
     .resize(480,200,{fit:"inside",withoutEnlargement:true}).png().toBuffer();
   return reply.header("Cache-Control","public, max-age=3600").type("image/png").send(logo);
 }
 return streamStored(reply.header("Cache-Control",row.public?"public, max-age=3600":"private, no-store"),row.path,row.mime);
 });
 app.get("/media/:id/thumbnail",async(req,reply)=>{
   const user=await identity(req);
   const mid=id.parse((req.params as {id:string}).id);
   const row=await db.media.findFirst({where:{id:mid,deletedAt:null}});
   const manager=user.permissions.includes("media.manage") || user.permissions.includes("*");
   const picker=user.permissions.some(p=>pickerPermissions.includes(p));
   invariant(row && row.thumbnailPath && (manager || (picker && (row.public || row.ownerId===user.id))),
     "NOT_FOUND","Thumbnail unavailable",404);
   const key=thumbnailKey(mid);
   invariant(row.thumbnailPath===key && await stat(safePath(key)).catch(()=>null),
     "NOT_FOUND","Thumbnail unavailable",404);
   return streamStored(reply.header("Cache-Control","private, no-store"),key,"image/webp");
 });
 app.get("/admin/media",async req=>{
   await identity(req,"media.manage");
   const query=libraryQuery.parse(req.query);
   const where={deletedAt:null,...mediaSearch(query.q)};
   const [rows,total]=await db.$transaction([
     db.media.findMany({where,...pageArgs(query),select:libraryFields,orderBy:[{createdAt:"desc"},{id:"desc"}]}),
     db.media.count({where})
   ]);
   return {...ok(rows.map(mediaDetails)),meta:{page:query.page,limit:query.limit,total}};
 });
 app.patch("/admin/media/:id",async req=>{
   const user=await identity(req,"media.manage");
   const mid=id.parse((req.params as {id:string}).id);
   const changes=mediaChange.parse(req.body);
   return ok(await db.$transaction(async tx=>{
     await tx.$queryRaw`SELECT id FROM Media WHERE id=${mid} FOR UPDATE`;
     const row=await tx.media.findUniqueOrThrow({where:{id:mid}});
     invariant(!row.deletedAt,"NOT_FOUND","File unavailable",404);
     invariant(changes.public!==true||row.ownerId===user.id,"FORBIDDEN","Only the uploading staff account can publish this file",403);
     const updated=await tx.media.update({where:{id:mid},data:changes,select:libraryFields});
     await tx.audit.create({data:{actorId:user.id,requestId:req.id,action:changes.displayName===undefined?"VISIBILITY":"RENAME",
       entity:"Media",entityId:mid,after:changes}});
     return mediaDetails(updated);
   }));
 });
 app.delete("/media/:id",async req=>{
 const u=await identity(req,"media.manage"),mid=id.parse((req.params as {id:string}).id);
 const confirmed=(req.query as {unpublish?:string}).unpublish==="true";
 return ok(await db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT id FROM Media WHERE id=${mid} FOR UPDATE`;
 const row=await tx.media.findUniqueOrThrow({where:{id:mid}});
 invariant(!row.deletedAt,"NOT_FOUND","File unavailable",404);
 invariant(!row.public || confirmed,"MEDIA_REFERENCED","Unpublish media first",409);
 const artwork=await tx.artworkRevision.count({where:{OR:[{mediaId:mid},{proofMediaId:mid}]}});
 const products=await tx.$queryRaw<{n:bigint}[]>`SELECT COUNT(*) n FROM Product WHERE JSON_CONTAINS(media,CAST(${JSON.stringify(mid)} AS JSON))`;
 const content=await tx.$queryRaw<{n:bigint}[]>`SELECT COUNT(*) n FROM Content WHERE JSON_SEARCH(body,'one',CONCAT('%',${mid},'%')) IS NOT NULL`;
 const business=await tx.$queryRaw<{n:bigint}[]>`SELECT COUNT(*) n FROM Setting WHERE JSON_SEARCH(value,'one',CONCAT('%',${mid},'%')) IS NOT NULL`;
 const uses=[
   artwork?"artwork or a proof":null,
   Number(products[0]?.n)?"a product":null,
   Number(content[0]?.n)?"website content or a gallery entry":null,
   Number(business[0]?.n)?"business settings":null
 ].filter(Boolean);
 invariant(!uses.length,"MEDIA_REFERENCED","This file is used by "+uses.join(", ")+". Replace or unlink it there first.",409);
 await tx.media.update({where:{id:mid},data:{public:false,deletedAt:new Date()}});
 await enqueue(tx,"mediaCleanup","media-delete:"+mid,{mediaId:mid});
 await tx.audit.create({data:{actorId:u.id,requestId:req.id,action:"DELETE",entity:"Media",entityId:mid,before:{public:row.public}}});
 return {id:mid};
 }));
 });
 app.get("/invoices/:id/download",async(req,reply)=>{
 const u=await identity(req),row=await db.invoice.findUnique({where:{id:id.parse((req.params as {id:string}).id)},include:{order:{select:{userId:true}}}});
 invariant(row?.path&&(row.order.userId===u.id||u.permissions.includes("invoices.view")||u.permissions.includes("*")),"NOT_FOUND","Invoice unavailable",404);
 return streamStored(reply.header("Cache-Control","private, no-store").header("Content-Disposition",'attachment; filename="'+row.number.replace(/[^A-Za-z0-9-]/g,"_")+'.pdf"'),row.path,"application/pdf");
 });
}
export async function mediaCleanup(payload:unknown){
 const {mediaId}=z.object({mediaId:id}).parse(payload),row=await db.media.findUnique({where:{id:mediaId}});
 if(!row?.deletedAt)return;
 if(row.thumbnailPath)await removeStored(thumbnailKey(row.id));
 await unlink(safePath(row.path)).catch((error:NodeJS.ErrnoException)=>{if(error.code!=="ENOENT")throw error;});
}
export async function cleanupOrphanMedia(){
 const cutoff=Date.now()-86400000;
 for(const folder of ["private","temporary","thumbnails"]){
 const directory=await opendir(safePath(folder)).catch((error:NodeJS.ErrnoException)=>{if(error.code==="ENOENT")return null;throw error;});
 if(!directory)continue;
 for await(const entry of directory){
 if(!entry.isFile()||! /^[a-f0-9-]{36}(?:\.processed)?\.(?:webp|mp4|webm)$/.test(entry.name))continue;
 const relative=folder+"/"+entry.name,full=safePath(relative),info=await stat(full).catch(()=>null);
 if(!info||info.mtimeMs>cutoff)continue;
 if(folder==="thumbnails"&&await db.media.findFirst({where:{thumbnailPath:relative,deletedAt:null},select:{id:true}}))continue;
 if(folder==="private"&&await db.media.findUnique({where:{path:relative},select:{id:true}}))continue;
 await unlink(full).catch((error:NodeJS.ErrnoException)=>{if(error.code!=="ENOENT")throw error;});
 }
 }
}

