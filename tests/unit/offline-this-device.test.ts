import { afterEach, describe, expect, it, vi } from "vitest";
import { computerChoice, isComputer, KEEP_ON_COMPUTER_KEY, keepsFarms, keepsFarmsHere, setComputerChoice, subscribeComputerChoice } from "@/lib/offline/this-device";

/** Which devices keep farms for use without a connection (OFC1-OFC4 in docs/ACCOUNTING-EXAMPLES.md). */

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const MAC = IPAD;

function browser(userAgent: string, maxTouchPoints: number) {
  const kept = new Map<string, string>();
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints });
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) } });
  return kept;
}

describe("which devices keep farms offline", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("OFC1 phones and tablets keep farms by themselves", () => {
    expect(keepsFarms(IPHONE, 5, false)).toBe(true);
    expect(keepsFarms(ANDROID, 5, false)).toBe(true);
    expect(keepsFarms(IPAD, 5, false)).toBe(true);
    expect(isComputer(IPHONE, 5)).toBe(false);
  });

  it("OFC2 a computer doesn't, touch screen or not, until it's turned on there", () => {
    expect(isComputer(WINDOWS, 0)).toBe(true);
    expect(isComputer(WINDOWS, 10)).toBe(true);
    expect(isComputer(MAC, 0)).toBe(true);
    expect(keepsFarms(WINDOWS, 0, false)).toBe(false);
    expect(keepsFarms(WINDOWS, 10, false)).toBe(false);
    expect(keepsFarms(MAC, 0, false)).toBe(false);
    expect(keepsFarms(WINDOWS, 0, true)).toBe(true);
  });

  it("OFC3 the choice stays with this browser, and tells the screens when it changes", () => {
    const kept = browser(WINDOWS, 0);
    const heard = vi.fn();
    const stop = subscribeComputerChoice(heard);
    expect(computerChoice()).toBe(false);
    expect(keepsFarmsHere()).toBe(false);
    setComputerChoice(true);
    expect(kept.get(KEEP_ON_COMPUTER_KEY)).toBe("on");
    expect(keepsFarmsHere()).toBe(true);
    setComputerChoice(false);
    expect(kept.has(KEEP_ON_COMPUTER_KEY)).toBe(false);
    expect(keepsFarmsHere()).toBe(false);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
  });

  it("OFC1 a phone keeps farms whatever was chosen", () => {
    browser(IPHONE, 5);
    expect(keepsFarmsHere()).toBe(true);
  });
});
