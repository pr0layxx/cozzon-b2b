import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { callbackRoutes } from "../src/modules/callbacks.js";
import { errors } from "../src/core/http.js";

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn(),
  enqueue: vi.fn(), settings: vi.fn(), identity: vi.fn()
}));
vi.mock("../src/core/db.js", () => ({
  db: {
    callbackRequest: mocks,
    $transaction: (work: ((tx: unknown) => unknown) | Promise<unknown>[]) =>
      Array.isArray(work) ? Promise.all(work) : work({ callbackRequest: mocks })
  }
}));
vi.mock("../src/core/jobs.js", () => ({enqueue: mocks.enqueue}));
vi.mock("../src/core/config.js", () => ({env: { NODE_ENV:"production", SMTP_HOST:"mail.example.org" }}));
vi.mock("../src/core/settings.js", () => ({settings: mocks.settings}));
vi.mock("../src/core/http.js", async original => ({
  ...await original<typeof import("../src/core/http.js")>(), identity: mocks.identity
}));

describe("Buyer callbacks", () => {
  let app: ReturnType<typeof Fastify>;
  const url = "/callback-requests";
  const headers = {"idempotency-key":randomUUID()};
  const payload = {name:"A Buyer",phone:"+91 90000 00000",section:"Product details",product:"Cotton polo"};
  beforeEach(async () => {
    vi.resetAllMocks();
    app = Fastify();
    errors(app);
    await app.register(callbackRoutes);
    mocks.settings.mockResolvedValue({salesEmails:["team@example.org","Team@example.org"],supportEmail:"help@example.org"});
    mocks.upsert.mockImplementation(({create}) => ({product:null,...create,createdAt:new Date()}));
  });
  afterEach(async () => { await app.close(); });

  it("includes the same contact and product in the admin record and sales notification", async () => {
    const response = await app.inject({method:"POST",url,headers,payload});
    expect(response.statusCode).toBe(200);
    const contact = {...payload,phone:"+919000000000"};
    expect(mocks.upsert.mock.calls[0]?.[0].create).toMatchObject(contact);
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
    expect(mocks.enqueue.mock.calls[0]?.[3]).toMatchObject({
      to:"team@example.org",template:"callback",variables:contact
    });
    expect(response.json().data).toEqual({id:headers["idempotency-key"]});
  });

  it("preserves the current section for a sticky button and falls back to support", async () => {
    mocks.settings.mockResolvedValue({salesEmails:[],supportEmail:"help@example.org"});
    await app.inject({method:"POST",url,headers,payload:{
      name:"Buyer",phone:"9000000000",section:"White labelling",placement:"Mobile bar"
    }});
    expect(mocks.enqueue.mock.calls[0]?.[3]).toMatchObject({
      to:"help@example.org",variables:{section:"White labelling · Mobile bar"}
    });
  });

  it("rejects invalid numbers, forged sources and extra fields",async () => {
    for (const invalid of [{phone:"123"},{section:"Unknown"},{status:"CLOSED"},{name:" "}]) {
      const reply = await app.inject({method:"POST",url,headers,payload:{...payload,...invalid}});
      expect(reply.statusCode).toBe(400);
    }
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("requires CRM access and supports filtering and follow-up notes", async () => {
    mocks.findMany.mockResolvedValue([]);
    mocks.count.mockResolvedValue(0);
    const list = await app.inject({url:"/admin"+url+"?q=Samples&status=NEW"});
    expect(list.json().meta.total).toBe(0);
    expect(mocks.findMany.mock.calls[0]?.[0].where).toMatchObject({status:"NEW",OR:expect.arrayContaining([{section:{contains:"Samples"}}])});
    const id = randomUUID(), data = {status:"CONTACTED",notes:"Requested size chart"};
    mocks.update.mockResolvedValue({id,...data});
    const result = await app.inject({method:"PATCH",url:"/admin"+url+"/"+id,payload:data});
    expect(result.json().data).toEqual({id,...data});
    expect(mocks.update).toHaveBeenCalledWith({where:{id},data});
    expect(mocks.identity).toHaveBeenCalledTimes(2);
    expect(mocks.identity).toHaveBeenCalledWith(expect.anything(),"crm.manage");
  });
});
