// Decides WHEN the dashboard asks for new data. Kept free of Vue and the
// browser so the timing rules can be tested on their own; useLiveData.js
// connects it to the page.
//
// - Normally refreshes 5s after the previous refresh finished, so requests
//   never pile up behind a slow server.
// - After a 429 it waits 10, 20, 40, then 60s, and returns to 5s after the
//   first success. Nothing except `force` (the Try again button) skips a wait.
// - Pauses while the tab is hidden or nobody has touched it for 10 minutes, so
//   a forgotten tab lets the free-tier backend sleep.
export const REFRESH_MS = 5000;
const SLOW_REFRESH_MS = [10000, 20000, 40000, 60000];
const IDLE_AFTER_MS = 10 * 60 * 1000;

export const isRateLimited = (error) => error?.response?.status === 429;

export const createLiveFeed = ({ load, onData, onError, isHidden = () => false }) => {
  let timer = null;
  let running = null; // the refresh in progress, if any
  let started = false;
  let stopped = false;
  let rateLimitedCount = 0;
  let nextAllowedAt = 0;
  let lastActivityAt = Date.now();

  const schedule = () => {
    clearTimeout(timer);
    timer = null;
    if (stopped || isHidden()) return; // wake() continues from here
    timer = setTimeout(() => {
      timer = null;
      if (Date.now() - lastActivityAt <= IDLE_AFTER_MS) run();
    }, Math.max(0, nextAllowedAt - Date.now()));
  };

  const run = () => {
    clearTimeout(timer);
    timer = null;
    running = (async () => {
      try {
        const data = await load();
        rateLimitedCount = 0;
        if (!stopped) onData(data);
      } catch (error) {
        if (isRateLimited(error)) rateLimitedCount++;
        if (!stopped) onError(error);
      } finally {
        const delay = rateLimitedCount
          ? SLOW_REFRESH_MS[Math.min(rateLimitedCount, SLOW_REFRESH_MS.length) - 1]
          : REFRESH_MS;
        nextAllowedAt = Date.now() + delay;
        running = null;
        schedule();
      }
    })();
    return running;
  };

  // Get fresh data now, e.g. after creating a case. If a refresh is already
  // running it may have started too early to include the change, so wait for it
  // and run once more. Does nothing while slowed down, unless forced.
  const refresh = async ({ force = false } = {}) => {
    while (running) await running;
    if (stopped || (rateLimitedCount && !force && Date.now() < nextAllowedAt)) return;
    await run();
  };

  // The user came back or moved. Only matters if the feed had paused.
  const wake = () => {
    lastActivityAt = Date.now();
    if (started && !stopped && !timer && !running) schedule();
  };

  return {
    start: () => {
      started = true;
      return run();
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
    pause: () => {
      clearTimeout(timer);
      timer = null;
    },
    refresh,
    wake,
  };
};

// Both lists or neither, so the map and table never show data from different
// moments. Waits for both to finish, and reports a 429 ahead of other errors
// because it's the one that slows the refresh down.
export const loadTogether = async (...requests) => {
  const results = await Promise.allSettled(requests);
  const errors = results.filter((r) => r.status === "rejected").map((r) => r.reason);
  if (errors.length) throw errors.find(isRateLimited) ?? errors[0];
  return results.map((r) => r.value);
};

export const filterCases = (cases, { agencyCode, status, activeOnly } = {}) =>
  cases.filter(
    (c) =>
      (!agencyCode || c.Agency?.code === agencyCode) &&
      (!status || c.status === status) &&
      (!activeOnly || c.status !== "closed")
  );
