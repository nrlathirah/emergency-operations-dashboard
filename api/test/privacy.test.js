import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { setupApp, login, auth, findUserId, ADMIN, KKM_STAFF, NON_DEMO_KKM } from "./helpers.js";
import { LoginEvent } from "#models/index.js";
import { maskIp, summarizeUserAgent } from "#utils/privacy.util.js";

const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

let app;
let adminToken;

beforeAll(async () => {
  app = await setupApp();
  adminToken = await login(app, ADMIN);
});

const getActivity = () => request(app).get("/api/users/login-activity").query({ limit: 100 }).set(auth(adminToken));

describe("maskIp", () => {
  it.each([
    ["203.0.113.45", "203.0.x.x"],
    ["::ffff:203.0.113.45", "203.0.x.x"],
    ["2001:db8:12:34::1", "2001:db8:x:x"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:x:x"],
    ["2001::1", "2001:0:x:x"],
    ["::1", "0:0:x:x"],
    ["not an ip", null],
    [null, null],
  ])("%s -> %s", (ip, expected) => expect(maskIp(ip)).toBe(expected));
});

describe("summarizeUserAgent", () => {
  it("returns only the browser and system", () => {
    expect(summarizeUserAgent(CHROME_UA)).toBe("Chrome on Windows");
    expect(summarizeUserAgent(null)).toBe("Unknown browser");
  });
});

describe("login activity privacy", () => {
  it("never returns a full IP or user agent, including for rows saved before masking", async () => {
    await LoginEvent.bulkCreate([
      { email: ADMIN, success: true, ip: "203.0.113.45", userAgent: CHROME_UA },
      { email: ADMIN, success: true, ip: "2001:db8:12:34::1", userAgent: CHROME_UA },
    ]);
    const res = await getActivity();
    const body = JSON.stringify(res.body);
    for (const secret of ["203.0.113.45", "2001:db8:12:34", "127.0.0.1", "Mozilla", "143.0.0.0"]) {
      expect(body).not.toContain(secret);
    }
    const ips = res.body.data.map((e) => e.ip);
    expect(ips).toContain("203.0.x.x");
    expect(ips).toContain("2001:db8:x:x");
    expect(res.body.data.every((e) => !("userAgent" in e) && !("userId" in e))).toBe(true);
  });

  it("tags only exact IP matches as you, even when the masked IPs look the same", async () => {
    await LoginEvent.destroy({ where: {} });
    await login(app, ADMIN); // from this test's own address, 127.0.0.1
    await LoginEvent.bulkCreate([
      { email: ADMIN, success: true, ip: "127.0.9.9" },
      { email: ADMIN, success: true, ip: null },
    ]);
    const { data, yourIp } = (await getActivity()).body;
    expect(yourIp).toBe("127.0.x.x");
    expect(data.filter((e) => e.ip === "127.0.x.x")).toHaveLength(2);
    expect(data.filter((e) => e.isYou)).toHaveLength(1);
  });

  it("neither saves nor returns an email that isn't a demo account's", async () => {
    await LoginEvent.destroy({ where: {} });
    await request(app).post("/api/auth/login").send({ email: "real.person@gmail.com", password: "x" });
    await login(app, NON_DEMO_KKM);
    await login(app, KKM_STAFF);

    const saved = (await LoginEvent.findAll()).map((e) => e.email);
    expect(saved).toHaveLength(3);
    expect(saved).toContain(KKM_STAFF);
    expect(saved).not.toContain("real.person@gmail.com");
    expect(saved).not.toContain(NON_DEMO_KKM);

    const { data } = (await getActivity()).body;
    expect(data.filter((e) => e.email === null && e.name === null)).toHaveLength(2);
    expect(data.find((e) => e.email === KKM_STAFF)).toMatchObject({ name: "Ahmad Razak", success: true });
  });

  it("hides emails and names in rows saved before this rule existed", async () => {
    const userId = await findUserId(app, adminToken, NON_DEMO_KKM);
    await LoginEvent.bulkCreate([
      { email: "old.visitor@gmail.com", success: false },
      { email: NON_DEMO_KKM, userId, success: true },
    ]);
    const body = JSON.stringify((await getActivity()).body);
    expect(body).not.toContain("old.visitor@gmail.com");
    expect(body).not.toContain(NON_DEMO_KKM);
    expect(body).not.toContain("Siti Aminah");
  });
});

describe("new user emails", () => {
  const create = (email) =>
    request(app)
      .post("/api/users")
      .set(auth(adminToken))
      .send({ name: "Test Person", email, password: "password123", role: "staff", agencyCode: "KKM" });

  it.each(["person@gmail.com", "person@kkm.gov.my", "person@example.com.my", "person@notexample.com", "person@sub.example.com"])(
    "rejects %s with a clear message",
    async (email) => {
      const res = await create(email);
      expect(res.status).toBe(400);
      expect(res.body.message).toContain("@example.com");
    }
  );

  it("accepts @example.com, and that user can log in", async () => {
    expect((await create("new.person@example.com")).status).toBe(201);
    await expect(login(app, "new.person@example.com")).resolves.toEqual(expect.any(String));
  });

  it("still lets existing users with other domains be managed", async () => {
    const id = await findUserId(app, adminToken, "farah.nadia@kkm.gov.my");
    const res = await request(app).patch(`/api/users/${id}/name`).set(auth(adminToken)).send({ name: "Farah N" });
    expect(res.status).toBe(200);
  });
});
