import type { Media, Prisma } from "@prisma/client";
import { z } from "zod";
import path from "node:path";
import { page } from "../core/http.js";

export const libraryQuery = page.extend({q:z.string().trim().max(255).optional()});
export const pickerPermissions = ["products.update","products.create","content.manage","settings.update","media.manage","customisations.manage"];

function filename(value:string) {
  // Multipart names are labels only. Never join one to a storage directory.
  const leaf = path.posix.basename(value.replaceAll("\\","/"));
  const clean = leaf.normalize("NFC").replace(/[\p{Cc}\p{Cf}<>:"|?*]/gu,"").trim().replace(/^[. ]+|[. ]+$/g,"");
  const suffix = path.extname(clean);
  const chars = Array.from(clean);
  if (chars.length <= 255) return clean;
  const ext = Array.from(suffix).slice(0,32);
  return chars.slice(0,255-ext.length).join("") + ext.join("");
}

export function uploadName(raw:string | undefined) {
  if (!raw) return null;
  return filename(raw) || null;
}

const displayName = z.string().trim().min(1).max(255)
  .refine(value=>filename(value)===value.normalize("NFC"),"Use a filename without paths or special characters.")
  .transform(value=>value.normalize("NFC"));

export const mediaChange = z.object({
  public:z.boolean().optional(), displayName:displayName.nullable().optional()
}).strict().refine(data=>data.public!==undefined || data.displayName!==undefined,"Choose a name or visibility.");

export function mediaSearch(query?:string):Prisma.MediaWhereInput {
  if (!query) return {};
  // MySQL's existing utf8mb4_unicode_ci collation matches names regardless of case.
  const contains = query.replace(/[\\%_]/g, char=>"\\"+char);
  const extension = query.replace(/^\./,"").toLowerCase();
  const mime = ({jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",mp4:"video/mp4",webm:"video/webm"} as Record<string,string>)[extension];
  return {OR:[
    {originalFilename:{contains}}, {displayName:{contains}}, {mime:{contains}},
    {originalFilename:null,path:{contains}},
    ...(typeof mime==="string"?[{mime}]:[])
  ]};
}

export const libraryFields = {
  id:true,originalFilename:true,displayName:true,path:true,mime:true,bytes:true,
  thumbnailPath:true,public:true,createdAt:true
} satisfies Prisma.MediaSelect;

export function mediaDetails(row:Pick<Media,keyof typeof libraryFields>) {
  const {path:storageKey,thumbnailPath,...data}=row;
  const filename = row.displayName || row.originalFilename || path.posix.basename(storageKey.replaceAll("\\","/"));
  return {...data,filename,thumbnailUrl:thumbnailPath ? "/media/"+row.id+"/thumbnail" : null};
}
