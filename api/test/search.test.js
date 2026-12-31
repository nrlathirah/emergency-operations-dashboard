import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import ExcelJS from "exceljs";
import { setupApp, login, auth, ADMIN, KKM_STAFF } from "./helpers.js";
import { Case, Agency, User } from "#models/index.js";

let app;
let adminToken;

const get = (path, query, token = adminToken) => request(app).get(path).query(query).set(auth(token));

const searchCases = async (search, token) => {
  const res = await get("/api/reports/cases-table", { search, limit: 100 }, token);
  expect(res.status).toBe(200);
  return res.body.data.map((c) => c.caseNumber).sort();
};
const searchUsers = async (search) => {
  const res = await get("/api/users", { search, limit: 100 });
  expect(res.status).toBe(200);
  return res.body.data.map((u) => u.name).sort();
};
const exportText = async (path, search) => {
  const res = await get(path, { search }).responseType("blob");
  expect(res.status).toBe(200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(res.body);
  const cells = [];
  workbook.worksheets[0].eachRow((row) => cells.push(...row.values));
  return cells;
};

beforeAll(async () => {
  app = await setupApp();
  adminToken = await login(app, ADMIN);
  const [kkm, pdrm] = await Promise.all(["KKM", "PDRM"].map((code) => Agency.findOne({ where: { code } })));
  const base = { category: "medical", priority: "low", status: "closed", latitude: 3.1, longitude: 101.7 };
  await Case.bulkCreate([
    { ...base, agencyId: kkm.id, caseNumber: "FIND-KKM-1", location: "Lorong Mawar" },
    { ...base, agencyId: pdrm.id, caseNumber: "FIND-PDRM-1", location: "Lorong Mawar" },
    { ...base, agencyId: kkm.id, caseNumber: "FIND-PERCENT", location: "Block 50% done" },
    { ...base, agencyId: kkm.id, caseNumber: "FIND-UNDERSCORE", location: "Gate_7" },
    { ...base, agencyId: kkm.id, caseNumber: "FIND-SLASH", location: "Unit A\\B" },
    { ...base, agencyId: kkm.id, caseNumber: "FIND-QUOTE", location: "O'Brien Street" },
  ]);
  await User.create({ name: "Mei O'Brien_100%", email: "mei@example.com", password: "password123", agencyId: kkm.id });
});

describe("case search", () => {
  it.each(["kkm", "KKM", "Kkm"])("%s + number finds a case by its ID", async (prefix) => {
    // Case IDs contain the current year, so read a seeded one instead of typing it here.
    const { caseNumber } = await Case.findOne({ where: { location: "Jalan Ampang, KL" } });
    expect(await searchCases(prefix + caseNumber.slice(3))).toEqual([caseNumber]);
  });

  it.each(["jalan ampang", "JALAN AMPANG", "Jalan Ampang", "  jalan ampang  "])("'%s' finds a case by location", async (text) => {
    expect(await searchCases(text)).toHaveLength(1);
  });

  it.each([
    ["%", ["FIND-PERCENT"]],
    ["_", ["FIND-UNDERSCORE"]],
    ["\\", ["FIND-SLASH"]],
    ["o'brien", ["FIND-QUOTE"]],
    ["50% D", ["FIND-PERCENT"]],
  ])("treats %s as normal text", async (text, expected) => {
    expect(await searchCases(text)).toEqual(expected);
  });

  it("shows everything when the search is only spaces", async () => {
    expect((await searchCases("   ")).length).toBe((await searchCases(undefined)).length);
  });

  it("still keeps staff inside their own agency", async () => {
    expect(await searchCases("lorong mawar")).toEqual(["FIND-KKM-1", "FIND-PDRM-1"]);
    const staffToken = await login(app, KKM_STAFF);
    expect(await searchCases("lorong mawar", staffToken)).toEqual(["FIND-KKM-1"]);
    expect(await searchCases("find-pdrm", staffToken)).toEqual([]);
  });

  it("gives the same results in the Excel export", async () => {
    const cells = await exportText("/api/reports/cases/export", "find-kkm");
    expect(cells).toContain("FIND-KKM-1");
    expect(cells).not.toContain("FIND-PDRM-1");
    expect(await exportText("/api/reports/cases/export", "%")).not.toContain("FIND-KKM-1");
  });
});

describe("user search", () => {
  it.each(["AHMAD", "ahmad", "RAZAK@KKM", "ahmad razak"])("%s finds Ahmad Razak", async (text) => {
    expect(await searchUsers(text)).toEqual(["Ahmad Razak"]);
  });

  it.each(["%", "_", "o'brien"])("treats %s as normal text", async (text) => {
    expect(await searchUsers(text)).toEqual(["Mei O'Brien_100%"]);
  });

  it("gives the same results in the Excel export", async () => {
    const cells = await exportText("/api/users/export", "AHMAD");
    expect(cells).toContain("Ahmad Razak");
    expect(cells).not.toContain("Siti Aminah");
  });
});
