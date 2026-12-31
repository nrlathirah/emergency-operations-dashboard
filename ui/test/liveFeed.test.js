import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { createLiveFeed, loadTogether, filterCases } from "../src/utils/liveFeed.js";

const tooMany = Object.assign(new Error("429"), { response: { status: 429 } });
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
// Moves the clock one second at a time so chained timers fire when they should.
const advance = async (seconds) => {
  for (let i = 0; i < seconds; i++) {
    mock.timers.tick(1000);
    await settle();
  }
};

let feed, loads, result, hidden, data, errors;
beforeEach(async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  loads = 0; hidden = false; data = []; errors = [];
  result = () => Promise.resolve("fresh");
  feed = createLiveFeed({
    load: () => { loads++; return result(); },
    onData: (d) => data.push(d),
    onError: (e) => errors.push(e),
    isHidden: () => hidden,
  });
});
afterEach(() => {
  feed.stop();
  mock.timers.reset();
});
const start = async () => { feed.start(); await settle(); };
// Seconds until the next refresh begins.
const secondsToNextLoad = async () => {
  const before = loads;
  for (let s = 1; s <= 120; s++) {
    await advance(1);
    if (loads > before) return s;
  }
  return null;
};

test("refreshes 12 times a minute, which is 24 requests", async () => {
  await start();
  loads = 0;
  await advance(60);
  assert.equal(loads, 12);
});

test("waits longer after each 429, then returns to 5 seconds after a success", async () => {
  result = () => Promise.reject(tooMany);
  await start();
  const waits = [];
  for (let i = 0; i < 5; i++) waits.push(await secondsToNextLoad());
  assert.deepEqual(waits, [10, 20, 40, 60, 60]);

  result = () => Promise.resolve("fresh");
  await secondsToNextLoad();
  assert.equal(await secondsToNextLoad(), 5);
});

test("mouse, tab changes and Simulate don't skip the wait after a 429", async () => {
  result = () => Promise.reject(tooMany);
  await start();
  await secondsToNextLoad(); // now waiting 20s
  loads = 0;
  for (let i = 0; i < 19; i++) {
    feed.wake(); // mouse
    hidden = true; feed.pause(); // leave the tab
    hidden = false; feed.wake(); // and come back
    await feed.refresh(); // Simulate New Case
    await advance(1);
  }
  assert.equal(loads, 0);
  await advance(1);
  assert.equal(loads, 1);
});

test("Try again makes one request after a 429 but doesn't restore fast refreshing", async () => {
  result = () => Promise.reject(tooMany);
  await start();
  loads = 0;
  await feed.refresh({ force: true });
  assert.equal(loads, 1);
  assert.equal(await secondsToNextLoad(), 20);
});

test("other errors keep the normal 5 second refresh", async () => {
  result = () => Promise.reject(new Error("500"));
  await start();
  assert.equal(await secondsToNextLoad(), 5);
  assert.equal(errors.length, 2);
});

test("never overlaps, and refresh() during a refresh still gets newer data", async () => {
  let finish;
  result = () => new Promise((resolve) => (finish = resolve));
  await start();
  await advance(30);
  assert.equal(loads, 1); // slow server: still waiting, nothing piled up

  const refreshed = feed.refresh();
  await settle();
  assert.equal(loads, 1);
  finish("old");
  await settle();
  assert.equal(loads, 2);
  finish("new");
  await refreshed;
  assert.deepEqual(data, ["old", "new"]);
});

test("pauses while hidden and refreshes on return", async () => {
  await start();
  hidden = true; feed.pause();
  loads = 0;
  await advance(60);
  assert.equal(loads, 0);
  hidden = false; feed.wake();
  await advance(1);
  assert.equal(loads, 1);
});

test("pauses after 10 idle minutes and continues when the user moves", async () => {
  await start();
  await advance(11 * 60);
  loads = 0;
  await advance(60);
  assert.equal(loads, 0);
  feed.wake();
  await advance(1);
  assert.equal(loads, 1);
});

test("stops for good when leaving the page", async () => {
  await start();
  feed.stop();
  loads = 0;
  feed.wake();
  await feed.refresh();
  await advance(30);
  assert.equal(loads, 0);
});

test("loads both lists or neither, and reports a 429 first", async () => {
  assert.deepEqual(await loadTogether(Promise.resolve(1), Promise.resolve(2)), [1, 2]);
  await assert.rejects(loadTogether(Promise.resolve(1), Promise.reject(new Error("x"))), /x/);
  await assert.rejects(loadTogether(Promise.reject(new Error("x")), Promise.reject(tooMany)), /429/);
});

test("filters by agency, status and active cases", () => {
  const cases = [
    { id: 1, status: "open", Agency: { code: "KKM" } },
    { id: 2, status: "closed", Agency: { code: "KKM" } },
    { id: 3, status: "open", Agency: { code: "PDRM" } },
  ];
  const ids = (f) => filterCases(cases, f).map((c) => c.id);
  assert.deepEqual(ids({}), [1, 2, 3]);
  assert.deepEqual(ids({ agencyCode: "KKM" }), [1, 2]);
  assert.deepEqual(ids({ agencyCode: "KKM", status: "open" }), [1]);
  assert.deepEqual(ids({ activeOnly: true }), [1, 3]);
});
