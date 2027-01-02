import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { galleryBody, galleryPhotos } from "../src/modules/admin.js";

describe("Gallery publications", () => {
  const mediaId = randomUUID();
  it("defaults to a centred homepage crop without needing a separate image thumbnail", () => {
    expect(galleryBody.parse({mediaId})).toMatchObject({mediaId,featured:true,focalX:50,focalY:50});
  });
  it("allows page-only items and edge focus", () => {
    const body = {mediaId,thumbnailId:randomUUID(),featured:false,focalX:0,focalY:100};
    expect(galleryBody.parse(body)).toEqual(body);
  });
  it("rejects invalid focal points, arbitrary sources and string flags", () => {
    for (const invalid of [{focalX:-1},{focalY:101},{mediaId:"invalid"},{thumbnailId:"invalid"},{featured:"false"},{mediaUrl:"https://example.com"}]) {
      expect(galleryBody.safeParse({mediaId,...invalid}).success).toBe(false);
    }
  });
});

describe("Gallery photo uploads",()=>{
  const first={mediaId:randomUUID(),title:" Inspecting a tee "};
  const second={mediaId:randomUUID(),title:"Packing the order"};
  it("preserves photo order and defaults to private homepage drafts",()=>{
    const data=galleryPhotos.parse({photos:[second,first]});
    expect(data.publish).toBe(false);
    expect(data.featured).toBe(true);
    expect(data.photos).toEqual([second,{...first,title:"Inspecting a tee"}]);
  });
  it("accepts 10 different photos for a gallery-only publication",()=>{
    const photos=Array.from({length:10},()=>({...first,mediaId:randomUUID()}));
    expect(galleryPhotos.parse({publish:true,featured:false,photos}).photos).toHaveLength(10);
    expect(galleryPhotos.safeParse({photos:[...photos,second]}).success).toBe(false);
  });
  it("rejects duplicate files, empty batches and missing descriptions",()=>{
    for(const photos of [[],[first,first],[{...first,title:"   "}],[{...first,mediaId:"missing"}]]){
      expect(galleryPhotos.safeParse({photos}).success).toBe(false);
    }
  });
});
