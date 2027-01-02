import { stat } from "node:fs/promises";
import { db } from "../src/core/db.js";
import { safePath } from "../src/modules/media-storage.js";
import { uploadName } from "../src/modules/media-library.js";
import { createThumbnail, thumbnailKey, removeStored } from "../src/modules/media-thumbnails.js";
import sharp from "sharp";

function recordedName(snapshot:unknown) {
  if (!snapshot || typeof snapshot!=="object" || Array.isArray(snapshot)) return null;
  const fields = snapshot as Record<string,unknown>;
  for (const key of ["originalFilename","original_filename","originalName"]) {
    const value=fields[key];
    if (typeof value==="string" && value.trim()) return uploadName(value);
  }
  return null;
}

async function backfill(){
  let cursor:string|undefined;
  const counts={examined:0,recovered:0,generated:0,failed:0};
  while(true){
    const batch=await db.media.findMany({
      where:{deletedAt:null,id:cursor?{gt:cursor}:undefined},orderBy:{id:"asc"},take:50,
      select:{id:true,path:true,mime:true,originalFilename:true,thumbnailPath:true}
    });
    if(!batch.length)break;
    cursor=batch.at(-1)!.id;
    const missing=batch.filter(file=>!file.originalFilename).map(file=>file.id);
    const history=missing.length?await db.audit.findMany({
      where:{entity:"Media",entityId:{in:missing}},select:{entityId:true,before:true,after:true},orderBy:{createdAt:"asc"}
    }):[];
    for(const file of batch){
      counts.examined++;
      try {
        if(!file.originalFilename){
          const name=history.filter(log=>log.entityId===file.id)
            .map(log=>recordedName(log.after)||recordedName(log.before)).find(Boolean);
          if(name){
            const result=await db.media.updateMany({where:{id:file.id,originalFilename:null,deletedAt:null},data:{originalFilename:name}});
            counts.recovered+=result.count;
          }
        }
        const key=thumbnailKey(file.id);
        const exists=await stat(safePath(key)).catch(()=>null);
        // Resume safely if the file was written before a previous interrupted database update.
        if(exists && file.thumbnailPath===key)continue;
        if(exists){
          const metadata=await sharp(safePath(key)).metadata();
          if(metadata.format!=="webp" || metadata.width!==64 || metadata.height!==64)throw Error("Invalid thumbnail");
        }else{
          await createThumbnail(file);
          counts.generated++;
        }
        const saved=await db.media.updateMany({where:{id:file.id,deletedAt:null},data:{thumbnailPath:key}});
        if(!saved.count)await removeStored(key);
      } catch {
        counts.failed++;
        console.warn("Preview unavailable for media",file.id);
      }
    }
  }
  console.log(counts);
  if(counts.failed)process.exitCode=1;
}

backfill().catch(()=>{console.error("Backfill failed. Check database and storage access.");process.exitCode=1;})
  .finally(()=>db.$disconnect());
