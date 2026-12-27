import { expect, it } from "vitest";
import { offlinePromise } from "@/components/offline-recorders";

it("promises to keep records only where something on the page keeps them", () => {
  expect(offlinePromise("none", 0)).toBe("This can't be saved until you're back online.");
  expect(offlinePromise("keeps", 0)).toContain("wait on this device");
  // The device's storage is full or blocked: no promise, even on a farm page.
  expect(offlinePromise("storage_problem", 0)).not.toContain("wait on this device");
});

it("still says what's waiting from earlier, on any page", () => {
  expect(offlinePromise("none", 1)).toContain("1 record is waiting on this device to be sent.");
  expect(offlinePromise("keeps", 3)).toContain("3 records are waiting on this device to be sent.");
});
