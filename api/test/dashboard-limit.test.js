import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { setupApp, login, auth, ADMIN, KKM_STAFF } from "./helpers.js";
import { Case, Agency } from "#models/index.js";

let app;
let adminToken;

beforeAll(async () => {
  app = await setupApp();
  adminToken = await login(app, ADMIN);
});

const get = (path, query) => request(app).get(path).query(query).set(auth(adminToken));

describe("closed cases on the dashboard", () => {
  const HOUR = 60 * 60 * 1000;
  beforeAll(async () => {
    const agency = await Agency.findOne({ where: { code: "KKM" } });
    const closed = (caseNumber, hoursAgo) => {
      const at = new Date(Date.now() - hoursAgo * HOUR);
      return { agencyId: agency.id, caseNumber, category: "medical", priority: "low", status: "closed", location: "x", latitude: 3.1, longitude: 101.7, createdAt: at, updatedAt: at };
    };
    await Case.bulkCreate([closed("CLOSED-23H", 23), closed("CLOSED-25H", 25)], { silent: true });
  });

  it.each([{}, { status: "closed" }])("only include the last 24 hours (%o)", async (query) => {
    const numbers = (await get("/api/cases", query)).body.data.map((c) => c.caseNumber);
    expect(numbers).toContain("CLOSED-23H");
    expect(numbers).not.toContain("CLOSED-25H");
  });

  it("still filter by other statuses", async () => {
    const { data } = (await get("/api/cases", { status: "open" })).body;
    expect(data.length).toBeGreaterThan(0);
    expect(data.every((c) => c.status === "open")).toBe(true);
  });

  it("are all still in Reports", async () => {
    const allClosed = await Case.count({ where: { status: "closed", isSimulated: false } });
    expect((await get("/api/reports/cases-table", { status: "closed" })).body.total).toBe(allClosed);
    expect((await get("/api/reports/response-time")).body.data.sampleSize).toBe(allClosed);
    expect((await get("/api/reports/cases-table", { search: "CLOSED-25H" })).body.total).toBe(1);
  });
});

// Sends requests without a token: they're counted by the limit, then rejected
// with a 401 before reaching the database, which keeps this fast. Each group
// uses its own address so the counts don't mix.
describe("request limits", () => {
  const send = async (ip, count, method, path) => {
    const statuses = {};
    for (let sent = 0; sent < count; sent += 50) {
      const batch = Array.from({ length: Math.min(50, count - sent) }, () =>
        request(server)[method](path).set("X-Forwarded-For", ip)
      );
      for (const res of await Promise.all(batch)) statuses[res.status] = (statuses[res.status] || 0) + 1;
    }
    return statuses;
  };
  let server;
  beforeAll(() => {
    app.set("trust proxy", 1);
    server = app.listen(0);
    return () => server.close();
  });

  it("allows 2,400 dashboard reads, without using up the general limit", async () => {
    const ip = "203.0.113.1";
    expect(await send(ip, 1200, "get", "/api/cases?status=open")).toEqual({ 401: 1200 });
    expect(await send(ip, 1200, "get", "/api/vehicles")).toEqual({ 401: 1200 });
    expect(await send(ip, 1, "get", "/api/cases")).toEqual({ 429: 1 });
    expect(await send(ip, 1, "get", "/api/vehicles")).toEqual({ 429: 1 });
    expect(await send(ip, 1, "get", "/api/reports/cases-summary")).toEqual({ 401: 1 });
    const res = await request(server).post("/api/auth/login").set("X-Forwarded-For", ip).send({ email: KKM_STAFF, password: "password123" });
    expect(res.status).toBe(200);
  });

  it("keeps everything else under 600, including creating and dispatching cases", async () => {
    const ip = "203.0.113.2";
    expect(await send(ip, 600, "get", "/api/reports/cases-summary")).toEqual({ 401: 600 });
    for (const [method, path] of [
      ["post", "/api/cases/simulate"],
      ["patch", "/api/cases/1/dispatch"],
      ["post", "/api/cases"],
      ["head", "/api/cases"],
      ["get", "/api/cases/1"],
      ["get", "/api/stations"],
      ["get", "/api/users"],
      ["get", "/api/reports/cases/export"],
    ]) {
      expect(await send(ip, 1, method, path), `${method} ${path}`).toEqual({ 429: 1 });
    }
    expect(await send(ip, 1, "get", "/api/cases")).toEqual({ 401: 1 });
    expect(await send(ip, 1, "get", "/api/vehicles")).toEqual({ 401: 1 });
  });
});
