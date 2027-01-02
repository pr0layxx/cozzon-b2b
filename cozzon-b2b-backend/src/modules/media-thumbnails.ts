import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { env } from "../core/config.js";
import { safePath, storedFileMode } from "./media-storage.js";

const run=promisify(execFile);
export function thumbnailKey(mediaId:string) {
  return "thumbnails/"+mediaId+".webp";
}

async function frame(file:string) {
  // Pick a representative early frame. A short clip also flushes at EOF.
  const {stdout}=await run(env.FFMPEG_PATH,[
    "-nostdin","-hide_banner","-loglevel","error","-protocol_whitelist","file,pipe",
    "-threads","1","-i",file,"-an","-map","0:v:0","-vf",
    "fps=10,scale=160:160:force_original_aspect_ratio=decrease,thumbnail=10",
    "-frames:v","1","-f","image2pipe","-vcodec","png","pipe:1"
  ],{encoding:"buffer",timeout:15000,maxBuffer:1024*1024,windowsHide:true});
  return stdout;
}

export async function createThumbnail(row:{id:string;path:string;mime:string}) {
  const source = safePath(row.path);
  const image = row.mime.startsWith("video/") ? await frame(source) : await readFile(source);
  const data = await sharp(image,{limitInputPixels:25000000}).rotate()
    .resize(64,64,{fit:"cover"}).webp({quality:86}).toBuffer();
  const key = thumbnailKey(row.id);
  const file = safePath(key);
  await mkdir(path.dirname(file),{recursive:true,mode:env.NGINX_ACCEL?0o2750:0o700});
  await writeFile(file,data,{mode:storedFileMode,flag:"wx"});
  return key;
}

export async function removeStored(relative:string) {
  await unlink(safePath(relative)).catch((error:NodeJS.ErrnoException)=>{
    if(error.code!=="ENOENT")throw error;
  });
}
