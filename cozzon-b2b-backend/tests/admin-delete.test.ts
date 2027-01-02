import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errors } from "../src/core/http.js";
import { adminRoutes } from "../src/modules/admin.js";
import { catalogRoutes } from "../src/modules/catalog.js";
import { feedbackRoutes } from "../src/modules/reports.js";
import { mediaRoutes } from "../src/modules/media.js";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  product: { findUniqueOrThrow: vi.fn(), delete: vi.fn() },
  variant: { findUniqueOrThrow: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
  customerPrice: { deleteMany: vi.fn() },
  priceSlab: { deleteMany: vi.fn() },
  promotion: { deleteMany: vi.fn() },
  media: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
  artworkRevision: { count: vi.fn() },
  feedback: { delete: vi.fn() },
  content: { delete: vi.fn() },
  audit: { create: vi.fn() }
}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../src/core/config.js", () => ({env: {TOTP_ENCRYPTION_KEY:"0".repeat(64), PAYMENT_MODE:"test"}}));
vi.mock("../src/core/jobs.js", () => ({enqueue: vi.fn()}));
vi.mock("../src/core/db.js", () => ({
  db: { session: {findUnique:session}, $transaction: (work:(client:unknown)=>unknown) => work(tx) },
  json: (data:unknown) => data
}));

describe("Admin delete controls", () => {
  const id = randomUUID();
  const actorId = randomUUID();
  let app:ReturnType<typeof Fastify>;
  function allow(...keys:string[]) {
    const permissions = keys.map(permissionKey => ({permissionKey}));
    session.mockResolvedValue({userId:actorId, expiresAt:new Date(Date.now()+60000),
      user:{status:"ACTIVE",roles:[{role:{permissions}}]}});
  }
  const remove = (path:string) => app.inject({method:"DELETE", url:path+id, payload:{}});
  beforeEach(async () => {
    vi.resetAllMocks();
    app = Fastify();
    errors(app);
    app.decorateRequest("jwtVerify", async function(){
      this.user = {sub:actorId,sid:randomUUID()};
    });
    for (const routes of [adminRoutes, catalogRoutes, feedbackRoutes, mediaRoutes]) await app.register(routes);
    allow();
  });
  afterEach(async () => { await app.close(); });

  it.each(["/admin/content/","/admin/feedback/","/admin/products/","/admin/variants/","/media/"])(
    "requires management permission for %s", async path => {
      expect((await remove(path)).statusCode).toBe(403);
      expect(tx.audit.create).not.toHaveBeenCalled();
    });

  it.each(["content","feedback"] as const)("removes only the selected %s entry and audits it", async resource => {
    allow("content.manage");
    tx[resource].delete.mockResolvedValue({status:"PUBLISHED",kind:"TESTIMONIAL",title:"Buyer"});
    expect((await remove("/admin/"+resource+"/")).statusCode).toBe(200);
    expect(tx[resource].delete).toHaveBeenCalledWith({where:{id}});
    expect(tx.audit.create).toHaveBeenCalledWith({data:expect.objectContaining({actorId,entityId:id,action:"DELETE"})});
    expect(tx.media.update).not.toHaveBeenCalled();
  });

  it("checks all variants before clearing product prices", async () => {
    allow("products.update");
    tx.product.findUniqueOrThrow.mockResolvedValue({sku:"T1",name:"Tee"});
    tx.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{id:randomUUID()},{id:randomUUID()}])
      .mockResolvedValueOnce([{used:0}]);
    const empty = {stock:0,reserved:0,damaged:0,incoming:0,inProduction:0,_count:{orderItems:0}};
    tx.variant.findUniqueOrThrow.mockResolvedValueOnce(empty).mockResolvedValueOnce({...empty,_count:{orderItems:1}});
    expect((await remove("/admin/products/")).statusCode).toBe(409);
    expect(tx.customerPrice.deleteMany).not.toHaveBeenCalled();
    expect(tx.variant.deleteMany).not.toHaveBeenCalled();
    expect(tx.product.delete).not.toHaveBeenCalled();
  });

  it("keeps a public file published when gallery content references it", async () => {
    allow("media.manage");
    tx.media.findUniqueOrThrow.mockResolvedValue({public:true});
    tx.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{n:0}])
      .mockResolvedValueOnce([{n:1}]).mockResolvedValueOnce([{n:0}]);
    const response = await app.inject({method:"DELETE", url:"/media/"+id+"?unpublish=true"});
    expect(response.statusCode).toBe(409);
    expect(response.json().error.message).toContain("gallery");
    expect(tx.media.update).not.toHaveBeenCalled();
  });
});
