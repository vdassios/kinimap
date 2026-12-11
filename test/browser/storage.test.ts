import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText, storageGet, storageSet } from "../../src/storage";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("browser storage helpers", () => {
  it("reads nothing and writes nowhere when storage is blocked", () => {
    const blocked = () => {
      throw new DOMException("Access denied", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    expect(storageGet("visitorId")).toBeNull();
    expect(() => storageSet("visitorId", "abc")).not.toThrow();
  });

  it("reports a failed copy when the clipboard refuses", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new DOMException("Denied", "NotAllowedError")) } });
    expect(await copyText("042901234567")).toBe(false);
  });
});
