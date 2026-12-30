import { Op } from "sequelize";
import { LoginEvent, User } from "#models/index.js";
import { normalizeIp, maskIp, summarizeUserAgent } from "#utils/privacy.util.js";

const RETENTION_DAYS = 30;
// Login attempts are unauthenticated, so time-based retention alone isn't a
// ceiling — a script rotating emails could still write a lot of rows within
// 30 days. This caps the table outright; oldest rows go first.
const MAX_ROWS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

// Saved instead of the typed email when it isn't a demo account's: it could be
// a visitor's real address, or even a password typed in the wrong box.
const HIDDEN_EMAIL = "(hidden)";

const pruneOldLoginEvents = async () => {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * DAY_MS);
  await LoginEvent.destroy({ where: { createdAt: { [Op.lt]: cutoff } } });

  const overflowRow = await LoginEvent.findOne({ order: [["id", "DESC"]], offset: MAX_ROWS, attributes: ["id"] });
  if (overflowRow) await LoginEvent.destroy({ where: { id: { [Op.lte]: overflowRow.id } } });
};

// Never allowed to fail a login — a logging problem must not lock anyone out.
export const recordLoginEvent = async ({ user, success, ip, userAgent }) => {
  try {
    await LoginEvent.create({
      email: user?.isDemoAccount ? user.email : HIDDEN_EMAIL,
      userId: user?.id ?? null,
      success,
      ip: normalizeIp(ip),
      userAgent: userAgent ? userAgent.slice(0, 500) : null,
    });
    await pruneOldLoginEvents();
  } catch (error) {
    console.error("Failed to record login event:", error.message);
  }
};

// Built field by field rather than returning the row, so a column added later
// can't leak by accident. Masking here (not only when saving) also covers rows
// saved before these rules existed.
const toPublicEvent = (event, viewerIp) => {
  const demoUser = event.User?.isDemoAccount ? event.User : null;
  return {
    id: event.id,
    success: event.success,
    createdAt: event.createdAt,
    name: demoUser?.name ?? null,
    email: demoUser?.email ?? null,
    ip: maskIp(event.ip),
    device: summarizeUserAgent(event.userAgent),
    isYou: !!event.ip && event.ip === viewerIp,
  };
};

export const getLoginEvents = async ({ page = 1, limit = 20, viewerIp } = {}) => {
  const offset = (page - 1) * limit;
  const { rows, count } = await LoginEvent.findAndCountAll({
    include: [{ model: User, as: "User", attributes: ["name", "email", "isDemoAccount"] }],
    order: [["createdAt", "DESC"]],
    limit,
    offset,
  });
  const normalizedViewerIp = normalizeIp(viewerIp);
  return {
    events: rows.map((row) => toPublicEvent(row, normalizedViewerIp)),
    total: count,
    page,
    limit,
    yourIp: maskIp(viewerIp),
  };
};
