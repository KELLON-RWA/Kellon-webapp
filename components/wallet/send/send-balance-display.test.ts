import { describe, expect, it } from "vitest";
import { formatSendBalance } from "./send-utils";

describe("send balance display", () => {
  it("hides positive balances below one cent", () => {
    expect(formatSendBalance(0.000001)).toBe("");
    expect(formatSendBalance(0.000001, "USDC")).toBe("");
  });

  it("keeps zero and balances at or above the threshold visible", () => {
    expect(formatSendBalance(0, "USDC")).toBe("0 USDC");
    expect(formatSendBalance(0.01, "USDC")).toBe("0.01 USDC");
    expect(formatSendBalance(23.370259)).toBe("23.370259");
  });
});
