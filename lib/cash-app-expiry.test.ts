import { describe, expect, it } from "vitest";
import { formatCashAppExpiry } from "./cash-app-expiry";

describe("Cash App expiry countdown", () => {
  it("formats days, hours, minutes and seconds", () => {
    expect(formatCashAppExpiry(86386)).toBe("23h 59m 46s");
    expect(formatCashAppExpiry(90061)).toBe("1d 1h 1m 1s");
    expect(formatCashAppExpiry(125)).toBe("2m 5s");
    expect(formatCashAppExpiry(9)).toBe("9s");
    expect(formatCashAppExpiry(0)).toBe("0s");
  });
});
