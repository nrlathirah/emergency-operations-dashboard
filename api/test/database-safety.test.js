import { describe, it, expect } from "vitest";
import { isLocalDatabaseUrl, assertSafeTestDatabaseUrl } from "#config/localDatabase.js";
import { sequelize } from "#models/index.js";

describe("test database safety check", () => {
  it.each([
    "postgres://postgres:pw@localhost:5432/eod_test",
    "postgresql://postgres@127.0.0.1/eod_test",
    "postgres://postgres@LOCALHOST/eod_test",
  ])("allows %s", (url) => {
    expect(assertSafeTestDatabaseUrl(url)).toBe(url);
  });

  it.each([
    ["a remote host", "postgresql://user:pw@ep-demo.ap-southeast-1.aws.neon.tech/app_test?sslmode=require"],
    ["a host starting with localhost", "postgres://user@localhost.example.com/app_test"],
    ["a host ending with localhost", "postgres://user@notlocalhost/app_test"],
    ["localhost as the username", "postgres://localhost@example.com/app_test"],
    ["localhost as the password", "postgres://user:localhost@example.com/app_test"],
    ["localhost as the database name", "postgres://user@example.com/localhost_test"],
    ["a host hidden in the query", "postgres://user@localhost/app_test?host=example.com"],
    ["another address starting with 127", "postgres://user@127.0.0.1.example.com/app_test"],
    ["another protocol", "http://localhost/app_test"],
    ["text that isn't a URL", "localhost"],
    ["an empty value", ""],
  ])("refuses %s", (_label, url) => {
    expect(isLocalDatabaseUrl(url)).toBe(false);
    expect(() => assertSafeTestDatabaseUrl(url)).toThrow("must be a PostgreSQL database on localhost or 127.0.0.1");
  });

  it("refuses a local database that isn't named as a test database", () => {
    expect(() => assertSafeTestDatabaseUrl("postgres://postgres@localhost/my_project")).toThrow('ends in "_test"');
  });

  it("is really connected to a safe database now", () => {
    if (sequelize.getDialect() === "sqlite") expect(sequelize.options.storage).toBe(":memory:");
    else expect(["localhost", "127.0.0.1"]).toContain(sequelize.config.host);
  });
});
