import { Op, fn, col, where } from "sequelize";
import { sequelize } from "#config/database.js";

// Builds a "one of these columns contains this text" condition that ignores
// letter case. Not LIKE, because LIKE is case-sensitive on PostgreSQL but not
// on SQLite, and treats % and _ as wildcards. These functions look for plain
// text, so every character a visitor types means itself.
//
// `columns` include the model name ("User.name"), since a joined table can
// have a column with the same name. Returns null when there's nothing to
// search for.
export const containsText = (columns, text) => {
  const term = String(text ?? "").trim();
  if (!term) return null;
  const position = sequelize.getDialect() === "postgres" ? "strpos" : "instr"; // same thing, different name
  return {
    [Op.or]: columns.map((column) => where(fn(position, fn("lower", col(column)), fn("lower", term)), Op.gt, 0)),
  };
};
