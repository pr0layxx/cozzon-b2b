import {afterAll,beforeAll,describe,expect,it,vi} from "vitest";
import Fastify from "fastify";
import {settingsSchema} from "../src/core/settings.js";
import {errors} from "../src/core/http.js";
import {commerceRoutes} from "../src/modules/orders.js";

const current=vi.hoisted(()=>vi.fn());
vi.mock("../src/core/settings.js",async original=>({
  ...await original<typeof import("../src/core/settings.js")>(),settings:current
}));
vi.mock("../src/core/config.js",()=>({env:{PAYMENT_MODE:"test",TOTP_ENCRYPTION_KEY:"0".repeat(64)}}));

describe("Buyer delivery and order information",()=>{
 const app=Fastify();
 beforeAll(async()=>{
   errors(app);
   await app.register(commerceRoutes);
   current.mockResolvedValue(settingsSchema.parse({
     transitDays:3,
     shippingRules:[
       {name:"Local exception",priority:1,method:"FLAT",states:["19"],postalPrefixes:["700001"],baseMinor:15000,unitMinor:0},
       {name:"Outside delivery area",priority:2,method:"BLOCK",states:["19"],postalPrefixes:["700"],baseMinor:0,unitMinor:0}
     ]
   }));
 });
 afterAll(async()=>{await app.close();});
 const check=(stateCode:string,postalCode:string)=>app.inject({method:"GET",url:"/delivery/check",query:{stateCode,postalCode}});
 it("uses safe defaults for existing businesses and hides unconfigured transit estimates",()=>{
   expect(settingsSchema.parse({}).transitDays).toBe(0);
   expect(settingsSchema.safeParse({transitDays:-1}).success).toBe(false);
 });
 it("honours delivery priorities without exposing the store's shipping rates",async()=>{
   const res=await check("19","700001");
   expect(res.json().data).toEqual({available:true,transitDays:3});
   expect((await check("19","700002")).statusCode).toBe(409);
   expect((await check("27","400001")).statusCode).toBe(200);
 });
 it("validates state codes and PINs",async()=>{
   expect((await check("1","700001")).statusCode).toBe(400);
   expect((await check("19","000000")).statusCode).toBe(400);
 });
});
