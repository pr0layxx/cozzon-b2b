import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { uploadName,mediaChange,mediaDetails,mediaSearch,libraryQuery } from "../src/modules/media-library.js";

describe("media labels and storage",()=>{
  const id=randomUUID();
  const row={
    id,path:"private/"+id+".webp",mime:"image/webp",bytes:100,public:false,
    originalFilename:"Printed shirt.JPG",displayName:null,createdAt:new Date(),thumbnailPath:"thumbnails/"+id+".webp"
  };
  it("keeps the uploaded extension and strips path and control characters",()=>{
    expect(uploadName("C:\\fakepath\\夏のシャツ 02.PNG")).toBe("夏のシャツ 02.PNG");
    expect(uploadName("../../prints/Hello\u0000.WebP")).toBe("Hello.WebP");
    expect(uploadName("../..")).toBeNull();
    expect(uploadName("a".repeat(300)+".MP4")).toMatch(/^a{251}\.MP4$/);
  });
  it("uses the stored basename for legacy files and does not expose paths",()=>{
    const old=mediaDetails({...row,originalFilename:null,thumbnailPath:null});
    expect(old.filename).toBe(id+".webp");
    expect(old.originalFilename).toBeNull();
    expect(old.thumbnailUrl).toBeNull();
    expect(old).not.toHaveProperty("path");
    expect(old).not.toHaveProperty("thumbnailPath");
  });
  it("renames only the display label, preserving the source metadata and preview URL",()=>{
    const before=mediaDetails(row);
    const renamed=mediaDetails({...row,displayName:"Autumn collection"});
    expect(before.filename).toBe("Printed shirt.JPG");
    expect(renamed.filename).toBe("Autumn collection");
    expect(renamed.originalFilename).toBe(before.originalFilename);
    expect(renamed.thumbnailUrl).toBe(before.thumbnailUrl);
    expect(mediaChange.parse({displayName:null})).toEqual({displayName:null});
    for(const change of [{},{displayName:"../image.jpg"},{path:"files/new"},{originalFilename:"x.jpg"},{displayName:"\u0000"}]){
      expect(mediaChange.safeParse(change).success).toBe(false);
    }
  });
  it("accepts valid media searches and bounds each page",()=>{
    expect(libraryQuery.parse({q:"  .JPG  "}).q).toBe(".JPG");
    expect(libraryQuery.safeParse({page:"0"}).success).toBe(false);
    expect(mediaSearch(".JPG").OR).toContainEqual({mime:"image/jpeg"});
    expect(mediaSearch("50%").OR).toContainEqual({originalFilename:{contains:"50\\%"}});
  });
});
