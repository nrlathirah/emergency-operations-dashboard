const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

// True only when the URL's exact host is this computer. Comparing the parsed
// host (not searching the text) matters: "localhost.example.com" and
// "postgres://localhost@example.com/db" both contain "localhost" but aren't.
export const isLocalDatabaseUrl = (value) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) return false;
  // Sequelize lets ?host=... replace the host in the URL, so never trust it.
  if ([...url.searchParams.keys()].some((key) => /^host/i.test(key))) return false;
  return LOCAL_HOSTS.includes(url.hostname.toLowerCase());
};

// The tests delete and recreate every table, so running them against the
// wrong database would erase it. Stops before anything connects.
export const assertSafeTestDatabaseUrl = (value) => {
  if (!isLocalDatabaseUrl(value)) {
    throw new Error(
      "TEST_DATABASE_URL must be a PostgreSQL database on localhost or 127.0.0.1. The tests delete every table, so they refuse to run anywhere else."
    );
  }
  // Protects other databases on the same computer from a copy-paste mistake.
  if (!new URL(value).pathname.endsWith("_test")) {
    throw new Error('TEST_DATABASE_URL must use a database whose name ends in "_test", because the tests delete every table in it.');
  }
  return value;
};
