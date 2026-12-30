import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import request from "supertest";
import ExcelJS from "exceljs";
import { setupApp, login, auth, ADMIN } from "./helpers.js";
import { Case, Agency, User } from "#models/index.js";
import { simulateNewCase } from "#services/case.service.js";
import { ensureHistoricalCoverage } from "#services/reportBackfill.service.js";
import { toDateKey, getHour, addDays, isDateKey } from "#utils/malaysiaTime.js";

// Midnight on 10 Oct 2025 in Malaysia is 16:00 on 9 Oct in UTC. That year is
// used because the seeded demo data (last 90 days) never reaches it.
const BEFORE_MIDNIGHT = new Date("2025-10-09T15:59:59.000Z"); // 9 Oct, 11:59:59pm
const AT_MIDNIGHT = new Date("2025-10-09T16:00:00.000Z"); // 10 Oct, 12:00:00am

let app;
let adminToken;

const get = (path, query) => request(app).get(path).query(query).set(auth(adminToken));
const on = (day) => ({ startDate: day, endDate: day });

const getSheet = async (path, query) => {
  const res = await get(path, query).responseType("blob");
  expect(res.status).toBe(200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(res.body);
  return workbook.worksheets[0];
};
// Finds the row containing `text` and returns its cell values.
const findRow = (sheet, text) => {
  let found;
  sheet.eachRow((row) => {
    if (row.values.includes(text)) found = row.values;
  });
  return found;
};

beforeAll(async () => {
  app = await setupApp();
  adminToken = await login(app, ADMIN);
  const agency = await Agency.findOne({ where: { code: "KKM" } });
  const base = { agencyId: agency.id, category: "medical", priority: "low", status: "closed", location: "x", latitude: 3.1, longitude: 101.7 };
  await Case.bulkCreate(
    [
      { ...base, caseNumber: "TZ-BEFORE", createdAt: BEFORE_MIDNIGHT, updatedAt: BEFORE_MIDNIGHT },
      { ...base, caseNumber: "TZ-AFTER", createdAt: AT_MIDNIGHT, updatedAt: AT_MIDNIGHT },
    ],
    { silent: true }
  );
});

afterEach(() => vi.useRealTimers());

describe("cases on either side of midnight, Malaysia time", () => {
  it("get the right day and hour", () => {
    expect([toDateKey(BEFORE_MIDNIGHT), getHour(BEFORE_MIDNIGHT)]).toEqual(["2025-10-09", 23]);
    expect([toDateKey(AT_MIDNIGHT), getHour(AT_MIDNIGHT)]).toEqual(["2025-10-10", 0]);
  });

  it.each([
    ["2025-10-09", "TZ-BEFORE", 23],
    ["2025-10-10", "TZ-AFTER", 0],
  ])("filtering by %s finds only %s", async (day, caseNumber, hour) => {
    const table = await get("/api/reports/cases-table", on(day));
    expect(table.body.data.map((c) => c.caseNumber)).toEqual([caseNumber]);

    const summary = await get("/api/reports/cases-summary", on(day));
    expect(summary.body.data).toEqual({ closed: 1 });

    const hours = await get("/api/reports/cases-by-hour", on(day));
    expect(hours.body.data.filter((h) => h.count > 0)).toEqual([{ hour, count: 1 }]);
  });

  it("land on separate days in the daily trend", async () => {
    const res = await get("/api/reports/cases-trend", { startDate: "2025-10-08", endDate: "2025-10-11" });
    expect(res.body.data).toEqual([
      { date: "2025-10-08", count: 0 },
      { date: "2025-10-09", count: 1 },
      { date: "2025-10-10", count: 1 },
      { date: "2025-10-11", count: 0 },
    ]);
  });

  it("compare one day with the day before it", async () => {
    const res = await get("/api/reports/period-comparison", on("2025-10-10"));
    expect(res.body.data.current.totalCases).toBe(1);
    expect(res.body.data.previous.totalCases).toBe(1);
  });
});

describe("Excel exports", () => {
  it("show Malaysia time and include only the chosen day", async () => {
    const sheet = await getSheet("/api/reports/cases/export", on("2025-10-10"));
    expect(findRow(sheet, "TZ-BEFORE")).toBeUndefined();
    // An Excel cell has no timezone; ExcelJS reads its clock time back as UTC.
    const created = findRow(sheet, "TZ-AFTER").find((v) => v instanceof Date);
    expect(created.toISOString()).toBe("2025-10-10T00:00:00.000Z");
  });

  it("show Malaysia time in the Users export, and still say Never", async () => {
    await User.update({ lastLoginAt: AT_MIDNIGHT }, { where: { email: "farah.nadia@kkm.gov.my" } });
    const sheet = await getSheet("/api/users/export", {});
    const dates = findRow(sheet, "farah.nadia@kkm.gov.my").filter((v) => v instanceof Date).map((d) => d.toISOString());
    expect(dates).toContain("2025-10-10T00:00:00.000Z");
    expect(findRow(sheet, "danial.iqbal@kkm.gov.my")).toContain("Never");
  });
});

describe("case number year", () => {
  it("changes at midnight on 1 January, Malaysia time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const simulate = () => simulateNewCase({ requesterRole: "staff", requesterAgencyCode: "PDRM" });

    vi.setSystemTime(new Date("2026-12-31T15:59:59Z"));
    expect((await simulate()).caseNumber).toMatch(/^PDRM2026/);
    vi.setSystemTime(new Date("2026-12-31T16:00:00Z"));
    expect((await simulate()).caseNumber).toBe("PDRM202700001");
  });
});

describe("report backfill", () => {
  it("fills every Malaysia day, never adds to a full day, and never creates a future case", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 7:30am in Malaysia, when UTC is still on the previous day.
    const start = new Date("2027-06-14T23:30:00Z").getTime();
    vi.setSystemTime(start);
    await ensureHistoricalCoverage();

    const today = "2027-06-15";
    const filled = await Case.findAll({ where: { isSimulated: false, status: "closed" } });
    const days = new Set(filled.map((c) => toDateKey(c.createdAt)));
    for (let i = 1; i <= 90; i++) expect(days.has(addDays(today, -i)), addDays(today, -i)).toBe(true);
    expect(Math.max(...filled.map((c) => c.createdAt.getTime()))).toBeLessThanOrEqual(start);

    await ensureHistoricalCoverage();
    expect(await Case.count({ where: { isSimulated: false, status: "closed" } })).toBe(filled.length);

    // Later the same day only today may grow. The oldest day used to be
    // topped up again on every run.
    vi.setSystemTime(start + 12 * 60 * 60 * 1000);
    await ensureHistoricalCoverage();
    const known = new Set(filled.map((c) => c.id));
    const added = (await Case.findAll({ where: { isSimulated: false, status: "closed" } })).filter((c) => !known.has(c.id));
    expect(added.length).toBeGreaterThan(0);
    expect(new Set(added.map((c) => toDateKey(c.createdAt)))).toEqual(new Set([today]));
  });
});

describe("date validation", () => {
  it.each(["2026-02-30", "2026-13-01", "2026-1-5", "2026-01-01T00:00:00Z", "yesterday"])("rejects %s", async (value) => {
    expect(isDateKey(value)).toBe(false);
    const res = await get("/api/reports/cases-summary", on(value));
    expect(res.status).toBe(400);
    expect(res.body.message).toContain("YYYY-MM-DD");
  });

  it("accepts a leap day", async () => {
    expect((await get("/api/reports/cases-summary", on("2028-02-29"))).status).toBe(200);
  });
});
