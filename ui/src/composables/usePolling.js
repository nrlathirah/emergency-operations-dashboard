import { onMounted, onUnmounted } from "vue";

const IDLE_AFTER_MS = 10 * 60 * 1000;
const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];

// setInterval for live data, except it pauses while the tab is hidden or
// nobody has touched the page for 10 minutes, and refreshes immediately on
// return. Without this, one forgotten tab keeps the free-tier backend awake
// (it only sleeps after 15 minutes without a request) and burns its monthly
// instance hours.
//
// Call during setup, then call the returned start() when polling should begin
// (e.g. after an initial load). Cleanup on unmount is automatic.
export function usePolling(callback, intervalMs) {
  let timer = null;
  let started = false;
  let unmounted = false;
  let lastActivity = Date.now();

  const pause = () => {
    clearInterval(timer);
    timer = null;
  };

  const tick = () => {
    if (Date.now() - lastActivity > IDLE_AFTER_MS) pause();
    else callback();
  };

  const run = () => {
    if (started && !unmounted && !timer && !document.hidden) timer = setInterval(tick, intervalMs);
  };

  const handleActivity = () => {
    lastActivity = Date.now();
    if (!started || unmounted || timer || document.hidden) return;
    callback();
    run();
  };

  const handleVisibility = () => {
    if (document.hidden) pause();
    else handleActivity();
  };

  onMounted(() => {
    document.addEventListener("visibilitychange", handleVisibility);
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, handleActivity, { passive: true }));
  });
  onUnmounted(() => {
    unmounted = true;
    pause();
    document.removeEventListener("visibilitychange", handleVisibility);
    ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, handleActivity));
  });

  return () => {
    started = true;
    run();
  };
}
