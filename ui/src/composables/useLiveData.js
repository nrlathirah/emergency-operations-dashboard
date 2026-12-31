import { ref, shallowRef, onMounted, onUnmounted } from "vue";
import { caseService } from "../services/caseService";
import { vehicleService } from "../services/vehicleService";
import { createLiveFeed, loadTogether, isRateLimited } from "../utils/liveFeed";

const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];

// The dashboard's single source of cases and vehicles. DashboardPage calls this
// once and hands the same data to the map and the table. See liveFeed.js for
// when it refreshes.
export function useLiveData() {
  const cases = shallowRef([]);
  const vehicles = shallowRef([]);
  const loaded = ref(false); // true once both lists have arrived at least once
  const error = ref("");

  const feed = createLiveFeed({
    isHidden: () => document.hidden,
    load: () => loadTogether(caseService.getAll(), vehicleService.getAll()),
    onData: ([newCases, newVehicles]) => {
      cases.value = newCases;
      vehicles.value = newVehicles;
      loaded.value = true;
      error.value = "";
    },
    onError: (err) => {
      if (isRateLimited(err)) {
        error.value = loaded.value
          ? "Too many requests from your network. Live updates have slowed down and will return to normal automatically."
          : "Too many requests from your network. Please wait, this will try again automatically.";
      } else {
        error.value = loaded.value ? "Couldn't refresh live data. Showing last loaded data." : "Failed to load live data.";
      }
    },
  });

  const retry = () => {
    error.value = "";
    return feed.refresh({ force: true });
  };

  const handleVisibility = () => (document.hidden ? feed.pause() : feed.wake());

  onMounted(() => {
    document.addEventListener("visibilitychange", handleVisibility);
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, feed.wake, { passive: true }));
    feed.start();
  });
  onUnmounted(() => {
    feed.stop();
    document.removeEventListener("visibilitychange", handleVisibility);
    ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, feed.wake));
  });

  return { cases, vehicles, loaded, error, refresh: () => feed.refresh(), retry };
}
