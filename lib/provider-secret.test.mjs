import { describe, expect, test } from "bun:test";
import { maskApiKey } from "./provider-secret.ts";

describe("maskApiKey", () => {
  test("empty / null returns empty string", () => {
    expect(maskApiKey("")).toBe("");
    expect(maskApiKey(null)).toBe("");
    expect(maskApiKey(undefined)).toBe("");
  });

  test("short keys are fully masked", () => {
    expect(maskApiKey("abcd")).toBe("••••");
    expect(maskApiKey("sk-abc")).toBe("••••••");
  });

  test("long keys keep first 4 and last 4 characters", () => {
    expect(maskApiKey("sk-1234567890abcdef")).toBe("sk-1••••••••cdef");
  });

  test("exactly 9 chars has 1 bullet (4 + 1 + 4)", () => {
    expect(maskApiKey("123456789")).toBe("1234•6789");
  });

  test("exactly 8 chars is fully masked (boundary)", () => {
    expect(maskApiKey("12345678")).toBe("••••••••");
  });

  test("very long key still produces stable mask", () => {
    const masked = maskApiKey("a".repeat(64));
    expect(masked.startsWith("aaaa")).toBe(true);
    expect(masked.endsWith("aaaa")).toBe(true);
    expect(masked.length).toBeLessThan(64);
  });
});