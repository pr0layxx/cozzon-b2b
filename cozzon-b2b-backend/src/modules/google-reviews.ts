import { z } from "zod";
import { env } from "../core/config.js";
import { identity, invariant, ok } from "../core/http.js";
import { settings } from "../core/settings.js";
import type { FastifyInstance } from "fastify";

export const placeId = z.string().trim().regex(/^[a-zA-Z0-9_-]{8,512}$/, "Enter a Google Place ID, not a Maps URL.");
const link = z.string().url().startsWith("https://");
const localized = z.object({text:z.string()});
const review = z.object({
  authorAttribution:z.object({displayName:z.string(), uri:link.optional(), photoUri:link.optional()}),
  rating:z.number().min(1).max(5),
  text:localized.optional(),
  relativePublishTimeDescription:z.string().optional(),
  googleMapsUri:link,
  visitDate:z.object({month:z.number(),year:z.number()}).optional()
});
const listing = z.object({
  displayName:localized, formattedAddress:z.string().optional(),
  rating:z.number().optional(), userRatingCount:z.number().default(0),
  reviews:z.array(review).default([]),
  attributions:z.array(z.object({provider:z.string(),providerUri:link.optional()})).default([])
});

export async function fetchListing(id:string, key:string) {
  const response=await fetch("https://places.googleapis.com/v1/places/"+placeId.parse(id)+"?languageCode=en",{
    headers:{"X-Goog-Api-Key":key,"X-Goog-FieldMask":"displayName,formattedAddress,rating,userRatingCount,reviews,attributions"},
    signal:AbortSignal.timeout(5000)
  });
  if(!response.ok) throw new Error("Places returned HTTP "+response.status);
  return listing.parse(await response.json());
}

export async function googleReviewRoutes(app:FastifyInstance) {
  app.get("/google-reviews", {config:{rateLimit:{max:10,timeWindow:"1 minute"}}}, async(req,reply)=>{
    reply.header("Cache-Control","private, no-store");
    const {googlePlaceId,googleReviewsEnabled}=await settings();
    if(!googleReviewsEnabled || !googlePlaceId || !env.GOOGLE_PLACES_API_KEY) return ok(null);
    try {
      return ok({id:googlePlaceId,...await fetchListing(googlePlaceId,env.GOOGLE_PLACES_API_KEY)});
    } catch(error) {
      req.log.warn({reason:error instanceof Error ? error.name : "error"},"Google reviews unavailable");
      return ok(null);
    }
  });
  app.post("/admin/google-reviews/check",async(req,reply)=>{
    await identity(req,"settings.update");
    reply.header("Cache-Control","private, no-store");
    const {id}=z.object({id:placeId}).parse(req.body);
    invariant(env.GOOGLE_PLACES_API_KEY,"MISSING_KEY","Set GOOGLE_PLACES_API_KEY in the backend .env and restart the API.",503);
    const result=await fetchListing(id,env.GOOGLE_PLACES_API_KEY).catch(()=>null);
    invariant(result,"LISTING_UNAVAILABLE","Could not load this listing. Check the Place ID, Places API (New), billing and key restrictions.",502);
    return ok({name:result.displayName.text,address:result.formattedAddress,count:result.reviews.length});
  });
}
