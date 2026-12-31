// Uses Node's built-in test runner, so no extra package is needed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import axios from "axios";
import { getLoginErrorMessage } from "../src/utils/loginError.js";

const INVALID = "Invalid email or password. Please try again.";
const TOO_MANY = "Too many attempts. Please wait up to 15 minutes, then try again.";
const SERVER_ERROR = "Something went wrong on our side. Please try again in a moment.";
const UNREACHABLE = "Can't reach the server. Check your internet connection, or wait a minute and try again.";
const TOO_SLOW = "The server is taking too long to respond. Please try again.";

// Real HTTP replies, so these are the same errors axios gives the login page.
let server;
let baseURL;
before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/slow") return; // never answers
    res.writeHead(Number(req.url.slice(1))).end("{}");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseURL = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

const messageFor = (url, options) =>
  axios.post(url, {}, { baseURL, ...options }).then(() => assert.fail("should have failed"), getLoginErrorMessage);

for (const [status, expected] of [
  [400, INVALID],
  [401, INVALID],
  [429, TOO_MANY],
  [500, SERVER_ERROR],
  [502, UNREACHABLE],
  [503, UNREACHABLE],
  [504, UNREACHABLE],
]) {
  test(`status ${status}`, async () => assert.equal(await messageFor(`/${status}`), expected));
}

test("no connection", async () => {
  assert.equal(await messageFor("/", { baseURL: "http://127.0.0.1:1" }), UNREACHABLE);
});

test("no reply in time", async () => {
  assert.equal(await messageFor("/slow", { timeout: 50 }), TOO_SLOW);
});

test("a bug in the page isn't blamed on the connection", () => {
  assert.equal(getLoginErrorMessage(new TypeError("x is undefined")), SERVER_ERROR);
});
