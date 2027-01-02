import { z } from "zod";
import { db,json } from "./db.js";
import { invariant } from "./http.js";
export const settingsSchema=z.object({
 registeredName:z.string().trim().max(150).default(""),
 minimumCaption:z.string().trim().max(75).default("Low MOQ Sample"),
 mixCaption:z.string().trim().max(85).default("Mixed Size & Color"),
 dispatchWindow:z.string().trim().max(32).default("4–5 days"),
 dispatchTerms:z.string().trim().max(95).default("Ready stock after payment"),
 coverageLabel:z.string().trim().max(50).default("7 Days Delivery"),
 transitDays:z.number().int().min(0).max(90).default(0),
 issuePolicy:z.string().trim().max(1600).default(""),
 googleReviewsEnabled:z.boolean().default(false),
 googlePlaceId:z.string().trim().regex(/^(?:[A-Za-z0-9_-]{8,512})?$/).default(""),
 previewWhenEmpty:z.boolean().default(true),
 headline:z.string().max(55).default("Bulk apparel."),
 headlineAccent:z.string().max(55).default("Your brand."),
 heroText:z.string().max(160).default("Premium blank and custom apparel for businesses, teams and events."),
 heroPhoto:z.string().uuid().nullable().default(null),
 printTypes:z.array(z.string().trim().min(1).max(80)).min(1).max(30).default(["DTF","Screen print","DTG","Sublimation"]),
 customServices:z.array(z.string().trim().min(1).max(80)).max(30)
  .refine(names=>new Set(names.map(n=>n.toLowerCase())).size===names.length,"Each custom service must have a unique name")
  .default(["Custom printing","Multiple designs and sizes"]),
 planningPhoto:z.string().uuid().nullable().default(null),
 secondPhoto:z.string().uuid().nullable().default(null),
 secondHeadline:z.string().max(55).default("Custom orders."),
 secondAccent:z.string().max(55).default("Made for you."),
 secondCopy:z.string().max(160).default("Choose your garments, then call us to plan your prints, sizes and delivery."),
 catalogueTitle:z.string().max(70).default("Shop by category"),
 storeNotice:z.string().max(140).default("Wholesale apparel for businesses across India"),
 brand:z.string().min(1).max(100).default("CozzoN"),
 platformName:z.string().min(1).max(100).default("CozzoN"),
 logoMediaId:z.string().uuid().nullable().default(null),
 faviconMediaId:z.string().uuid().nullable().default(null),
 companyInformation:z.string().max(5000).default(""),
 contactPhone:z.string().max(30).default(""),
 cancellationPolicy:z.string().max(10000).default(""),
 returnPolicy:z.string().max(10000).default(""),
 featureFlags:z.record(z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),z.boolean()).default({}),
 testimonialsVisible:z.boolean().default(true),
 portfolioVisible:z.boolean().default(true),
 registrationEnabled:z.boolean().default(true),
 currency:z.literal("INR").default("INR"), companyAddress:z.string().default(""), gstin:z.string().default(""),
 stateCode:z.string().regex(/^\d{2}$/).default("19"), supportEmail:z.string().email().default("support@example.com"),
 salesEmails:z.array(z.string().email()).max(30).default([]), requireApproval:z.boolean().default(false),
 requireVerification:z.boolean().default(true), requireGstin:z.boolean().default(false),
 showPrices:z.boolean().default(true), reservationMinutes:z.number().int().min(5).max(120).default(20),
 advanceBps:z.number().int().min(1).max(10000).default(10000),
 shippingMinor:z.number().int().min(0).max(10000000).default(0), shippingTaxBps:z.number().int().min(0).max(10000).default(0),
 freeShippingMinor:z.number().int().positive().nullable().default(null),
 shippingRules:z.array(z.object({name:z.string().min(1).max(100),priority:z.number().int().min(0).max(999),states:z.array(z.string().regex(/^\d{2}$/)).max(40).default([]),postalPrefixes:z.array(z.string().regex(/^\d{1,6}$/)).max(100).default([]),method:z.enum(["FLAT","WEIGHT","QUANTITY","PICKUP","BLOCK"]),baseMinor:z.number().int().min(0).max(10000000).default(0),unitMinor:z.number().int().min(0).max(1000000).default(0),freeAbove:z.number().int().positive().nullable().default(null),taxBps:z.number().int().min(0).max(10000).default(0)}).strict()).max(100).default([]),
 guestCart:z.boolean().default(true),
 bookingTimeZone:z.string().refine(v=>{try{new Intl.DateTimeFormat("en",{timeZone:v});return true;}catch{return false;}}).default("Asia/Kolkata"),
 bookingDays:z.array(z.number().int().min(0).max(6)).default([1,2,3,4,5,6]),
 startHour:z.number().int().min(0).max(23).default(10), endHour:z.number().int().min(1).max(24).default(18),
 slotMinutes:z.number().int().min(15).max(120).default(30), bookingCapacity:z.number().int().min(1).max(20).default(1),
 bookingLeadMinutes:z.number().int().min(0).max(1440).default(60), bookingDaysAhead:z.number().int().min(1).max(90).default(30),
 bookingClosedDates:z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).default([]),
 bookingWindows:z.array(z.object({day:z.number().int().min(0).max(6),startMinute:z.number().int().min(0).max(1439),endMinute:z.number().int().min(1).max(1440),capacity:z.number().int().min(1).max(20)}).refine(w=>w.startMinute<w.endMinute)).max(50).default([]),
 bookingBreaks:z.array(z.object({day:z.number().int().min(0).max(6),startMinute:z.number().int().min(0).max(1439),endMinute:z.number().int().min(1).max(1440)}).refine(w=>w.startMinute<w.endMinute)).max(50).default([]),
 bookingCancellationMinutes:z.number().int().min(0).max(10080).default(0),
 bookingReminderMinutes:z.array(z.number().int().min(5).max(10080)).max(5).default([1440]),
 guestBooking:z.boolean().default(true), invoiceBankDetails:z.string().trim().max(200).default(""),
 invoiceUpi:z.string().trim().max(90).refine(v=>!v||/^[a-z0-9._-]+@[a-z0-9.-]+$/i.test(v),"Enter a valid UPI ID").default(""),
 invoicePrefix:z.string().regex(/^[A-Z0-9-]{1,15}$/).default("CZ"),
 paymentMethods:z.array(z.enum(["ONLINE","BANK_TRANSFER"])).min(1).max(2).default(["ONLINE","BANK_TRANSFER"]),
 templates:z.record(z.string(),z.string().max(10000)).default({}), socialLinks:z.record(z.string(),z.string().url().refine(v=>v.startsWith("https://")||v.startsWith("http://"))).default({})
}).strict().refine(s=>!s.googleReviewsEnabled || !!s.googlePlaceId,{message:"Enter the Google Place ID first"}).refine(s=>s.startHour<s.endHour,{message:"Working hours invalid"}).refine(s=>new Set(s.shippingRules.map(r=>r.priority)).size===s.shippingRules.length,{message:"Shipping rule priorities must be unique"}).refine(s=>s.bookingWindows.every((a,i)=>!s.bookingWindows.some((b,j)=>i!==j&&a.day===b.day&&a.startMinute<b.endMinute&&b.startMinute<a.endMinute)),{message:"Booking windows overlap"});
export type Settings=z.infer<typeof settingsSchema>;
let cache:{expires:number;value:Settings}|undefined;
export async function settings(fresh=false) {
 if(!fresh && cache && cache.expires>Date.now()) return cache.value;
 const row=await db.setting.findUnique({where:{key:"business"}});
 // Older business settings can contain the former callback labels.
 const stored=row?.value;
 const input=stored&&typeof stored==="object"&&!Array.isArray(stored)?{...stored}:stored??{};
 if(typeof input==="object"&&!Array.isArray(input)){
  delete input.callbackText;
  delete input.callbackTime;
  // Use the new headings for stores that still have the original secondary captions.
  if(input.minimumCaption==="Minimum order per style") delete input.minimumCaption;
  if(input.mixCaption==="On selected styles") delete input.mixCaption;
  if(input.coverageLabel==="Pan-India delivery") delete input.coverageLabel;
 }
 const value=settingsSchema.parse(input);
 cache={value,expires:Date.now()+15000};return value;
}
export async function updateSettings(input:unknown,actorId:string,requestId:string) {
 const value=settingsSchema.parse(input);
 invariant(value.bookingDays.length>0,"INVALID_SETTINGS","At least one working day required");
 await db.$transaction(async tx=>{
 for(const mediaId of [value.logoMediaId,value.faviconMediaId].filter((v):v is string=>v!==null).sort()){
 await tx.$queryRaw`SELECT id FROM Media WHERE id=${mediaId} FOR UPDATE`;
 invariant(await tx.media.findFirst({where:{id:mediaId,public:true,deletedAt:null,mime:{startsWith:"image/"}},select:{id:true}}),"INVALID_MEDIA","Brand image must be published");
 }
 const old=await tx.setting.findUnique({where:{key:"business"}});
 await tx.setting.upsert({where:{key:"business"},create:{key:"business",value:json(value)},update:{value:json(value)}});
 await tx.audit.create({data:{actorId,requestId,action:"UPDATE",entity:"Setting",entityId:"business",before:json(old?.value??{}),after:json(value)}});
 });
 cache=undefined;return value;
}

