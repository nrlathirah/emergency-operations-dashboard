import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import { setupApp, login, auth, ADMIN, KKM_STAFF, NON_DEMO_KKM, PASSWORD } from "./helpers.js";
import { User } from "#models/index.js";

const INACTIVE = "danial.iqbal@kkm.gov.my";
const SECRET_DETAIL = "connect ECONNREFUSED db-secret-host:5432";

let app;
let adminToken;

const tryLogin = (email, password = PASSWORD) => request(app).post("/api/auth/login").send({ email, password });

beforeAll(async () => {
  app = await setupApp();
  adminToken = await login(app, ADMIN);
  await User.update({ status: "inactive" }, { where: { email: INACTIVE } });
});

afterEach(() => vi.restoreAllMocks());

describe("when the database fails", () => {
  it("login returns 500, not 401, and shows no internal details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(User, "scope").mockReturnValue({ findOne: () => Promise.reject(new Error(SECRET_DETAIL)) });
    const res = await tryLogin(KKM_STAFF);
    expect(res.status).toBe(500);
    expect(res.text).not.toContain("db-secret-host");
  });

  it("a session check returns 500, so the website doesn't log the user out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(User, "findByPk").mockRejectedValue(new Error(SECRET_DETAIL));
    const res = await request(app).get("/api/cases").set(auth(adminToken));
    expect(res.status).toBe(500);
    expect(res.text).not.toContain("db-secret-host");
  });

  it("a fake session is still 401", async () => {
    vi.spyOn(User, "findByPk").mockRejectedValue(new Error(SECRET_DETAIL));
    expect((await request(app).get("/api/cases").set(auth("not.a.real.token"))).status).toBe(401);
  });
});

describe("a failed login reveals nothing about the account", () => {
  const attempts = [
    ["a wrong password", KKM_STAFF, "wrong-password"],
    ["an unknown email", "nobody@example.com", PASSWORD],
    ["an inactive account with the right password", INACTIVE, PASSWORD],
  ];

  it.each(attempts)("%s gets the same reply", async (_label, email, password) => {
    const res = await tryLogin(email, password);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "Invalid email or password" });
  });

  it.each(attempts)("%s takes the same work: one password check at the real cost", async (_label, email, password) => {
    const { password: realHash } = await User.scope("withPassword").findOne({ where: { email: KKM_STAFF } });
    const compare = vi.spyOn(bcrypt, "compare");
    await tryLogin(email, password);
    expect(compare).toHaveBeenCalledTimes(1);
    const usedHash = compare.mock.calls[0][1];
    expect(bcrypt.getRounds(usedHash)).toBe(bcrypt.getRounds(realHash));
    expect(usedHash).toHaveLength(realHash.length);
  });
});

describe("too many attempts", () => {
  it.each([
    ["a real email", NON_DEMO_KKM],
    ["an unknown email", "guess@example.com"],
  ])("blocks the 11th try for %s with the same reply", async (_label, email) => {
    for (let i = 0; i < 10; i++) expect((await tryLogin(email, "wrong-password")).status).toBe(401);
    const res = await tryLogin(email, "wrong-password");
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ message: "Too many login attempts. Please wait a few minutes and try again." });
  });
});
