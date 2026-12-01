// Local development only. Loaded with `node --require` before Next.js starts,
// so it survives hot reloads. Sends Neon serverless HTTP queries for the local
// `*.localtest.me` database to the local Neon HTTP proxy. Does nothing for any
// other host, so it cannot redirect a hosted database.
const original = globalThis.fetch;
const LOCAL_SQL_ENDPOINT = /^https?:\/\/[^/]*\.localtest\.me(:\d+)?\/sql$/;
globalThis.fetch = function imsLocalNeonFetch(input, init) {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input && input.url;
  if (href && LOCAL_SQL_ENDPOINT.test(href)) return original("http://localhost:4444/sql", init);
  return original(input, init);
};
