import { Sequelize } from "sequelize";
import { isLocalDatabaseUrl } from "#config/localDatabase.js";

export const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, {
      dialect: "postgres",
      protocol: "postgres",
      // Always SSL, except for a database on this computer, which has none.
      dialectOptions: isLocalDatabaseUrl(process.env.DATABASE_URL)
        ? {}
        : { ssl: { require: true, rejectUnauthorized: false } },
      logging: false,
    })
  : new Sequelize({
      dialect: "sqlite",
      // Overridable so the test suite can use a throwaway in-memory DB.
      storage: process.env.SQLITE_STORAGE || "./data/dev.sqlite",
      logging: false,
    });
