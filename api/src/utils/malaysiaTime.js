// The one place that decides what "today", "midnight" and "9am" mean. The
// database stores exact moments (UTC), but reports are read by people in
// Malaysia, so days and hours must follow Malaysia time wherever the server
// runs (Render's clock is UTC). Malaysia is always UTC+8 with no daylight
// saving, so a fixed offset is enough. Kept in JS rather than SQL so
// PostgreSQL and SQLite behave the same.
//
// A "date key" is a plain "YYYY-MM-DD" string meaning a Malaysia calendar day.
const TIME_ZONE = "Asia/Kuala_Lumpur";
const OFFSET_MS = 8 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

// Moves a moment forward 8 hours, so its UTC fields read as Malaysia time.
const shift = (date) => new Date(new Date(date).getTime() + OFFSET_MS);

export const toDateKey = (date) => shift(date).toISOString().slice(0, 10);
export const getHour = (date) => shift(date).getUTCHours();
export const getYear = (date = new Date()) => shift(date).getUTCFullYear();

// First and last moment of a Malaysia day.
export const startOfDay = (dateKey) => new Date(`${dateKey}T00:00:00.000+08:00`);
export const endOfDay = (dateKey) => new Date(startOfDay(dateKey).getTime() + DAY_MS - 1);

export const addDays = (dateKey, days) =>
  new Date(Date.parse(`${dateKey}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);

// Whole days from one date key to another (same day = 0).
export const daysBetween = (startKey, endKey) =>
  Math.round((startOfDay(endKey) - startOfDay(startKey)) / DAY_MS);

// Rejects impossible dates too: JS would quietly turn 2026-02-30 into 2 March.
export const isDateKey = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

// Excel cells have no timezone and ExcelJS writes a Date's UTC fields, so the
// value must be shifted for the cell to show Malaysia time.
export const toExcelDate = (date) => shift(date);

export const formatDateTime = (date = new Date()) =>
  date.toLocaleString("en-MY", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
