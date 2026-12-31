import { defineConfig } from "vitest/config";
import { assertSafeTestDatabaseUrl } from "./src/config/localDatabase.js";

// Normally unset: tests use SQLite in memory. Set it to also run them on a
// local PostgreSQL database (see README). DATABASE_URL and .env are never read.
const testDatabaseUrl = process.env.TEST_DATABASE_URL ? assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL) : "";

export default defineConfig({
  test: {
    include: ["test/**/*.test.js"],
    // Each test file starts from a freshly seeded database — in-memory SQLite
    // by default, so it never touches data/dev.sqlite or any real database.
    env: {
      SQLITE_STORAGE: ":memory:",
      DATABASE_URL: testDatabaseUrl,
      JWT_SECRET: "test-secret-not-used-anywhere-else",
      NODE_ENV: "test",
    },
    // Seeding hashes ~13 passwords with bcrypt — give setup some headroom.
    hookTimeout: 30000,
    testTimeout: 15000,
    fileParallelism: false,
  },
});
