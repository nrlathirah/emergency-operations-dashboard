// Dates and times are shown in Malaysia time for every visitor, so they always
// match the reports, which the API groups by Malaysia day and hour (see
// api/src/utils/malaysiaTime.js). Malaysia is always UTC+8, no daylight saving.
export const TIME_ZONE = "Asia/Kuala_Lumpur";
const OFFSET_MS = 8 * 60 * 60 * 1000;

const shiftedIso = (date) => new Date(new Date(date).getTime() + OFFSET_MS).toISOString();

// "2026-10-10": the Malaysia calendar day of a moment.
export const toDateKey = (date) => shiftedIso(date).slice(0, 10);

// "140532": Malaysia time of day, for filenames.
export const toTimeKey = (date) => shiftedIso(date).slice(11, 19).replaceAll(":", "");

// Turns "2026-10-10" back into a moment (Malaysia midnight) for formatting.
export const startOfDay = (dateKey) => new Date(`${dateKey}T00:00:00+08:00`);
