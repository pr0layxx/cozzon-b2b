import Fastify from "fastify";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {googleReviewRoutes} from "../src/modules/google-reviews.js";
import {errors} from "../src/core/http.js";

const mocks=vi.hoisted(()=>({settings:vi.fn(),identity:vi.fn(),env:{GOOGLE_PLACES_API_KEY:"test-key"}}));
vi.mock("../src/core/settings.js",()=>({settings:mocks.settings}));
vi.mock("../src/core/config.js",()=>({env:mocks.env}));
vi.mock("../src/core/http.js",async original=>({
  ...await original<typeof import("../src/core/http.js")>(),identity:mocks.identity
}));

describe("Google reviews",()=>{
  const fetcher=vi.fn();
  let app:ReturnType<typeof Fastify>;
  const url="/google-reviews";
  const id="ChIJExample01";
  const place={displayName:{text:"Test shop"},rating:4.6,userRatingCount:26,reviews:[{
    authorAttribution:{displayName:"Buyer",photoUri:"https://example.org/avatar"},
    rating:5,text:{text:"Good fit"},googleMapsUri:"https://maps.google.com/example"
  }]};
  beforeEach(async()=>{
    vi.resetAllMocks();
    vi.stubGlobal("fetch",fetcher);
    mocks.env.GOOGLE_PLACES_API_KEY="test-key";
    mocks.settings.mockResolvedValue({googlePlaceId:id,googleReviewsEnabled:true});
    app=Fastify();
    errors(app);
    await app.register(googleReviewRoutes);
  });
  afterEach(async()=>{vi.unstubAllGlobals();await app.close();});

  it("switches listings on the next request and keeps credentials server-side",async()=>{
    for(const current of [id,"ChIJExample02"]){
      mocks.settings.mockResolvedValue({googlePlaceId:current,googleReviewsEnabled:true});
      fetcher.mockResolvedValueOnce(Response.json(place));
      const res=await app.inject({method:"GET",url});
      expect(res.json().data).toMatchObject({...place,id:current});
      expect(res.body).not.toContain("test-key");
      expect(res.headers["cache-control"]).toContain("no-store");
      expect(fetcher).toHaveBeenLastCalledWith("https://places.googleapis.com/v1/places/"+current+"?languageCode=en",
        expect.objectContaining({headers:expect.objectContaining({"X-Goog-Api-Key":"test-key"})}));
    }
  });

  it("skips requests when disabled or unconfigured",async()=>{
    mocks.settings.mockResolvedValueOnce({googlePlaceId:id,googleReviewsEnabled:false});
    expect((await app.inject({method:"GET",url})).json().data).toBeNull();
    mocks.env.GOOGLE_PLACES_API_KEY="";
    expect((await app.inject({method:"GET",url})).json().data).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("handles Google outages without surfacing provider errors to shoppers",async()=>{
    fetcher.mockResolvedValueOnce(new Response("unavailable",{status:503}));
    expect((await app.inject({method:"GET",url})).json().data).toBeNull();
  });

  it("checks an unsaved listing with the settings permission and rejects URLs",async()=>{
    const path="/admin/google-reviews/check";
    const post=(value:string)=>app.inject({method:"POST",url:path,payload:{id:value}});
    expect((await post("https://example.org")).statusCode).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(Response.json(place));
    expect((await post(id)).json().data).toMatchObject({name:"Test shop",count:1});
    expect(mocks.identity).toHaveBeenCalledWith(expect.anything(),"settings.update");
    expect(mocks.settings).not.toHaveBeenCalled();
  });
});
