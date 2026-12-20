import { describe, expect, it } from "vitest";
import { giftCardAmountRanges, validateGiftCardAmount } from "./gift-card-amount";
import type { GiftSellCardType } from "@/services/api/giftcards";

const card: GiftSellCardType = { id: "28", name: "USA iTunes/Apple Card (101-199 & 201-499)", currency: "USD", usdRate: 1 };

describe("gift card amount validation", () => {
  it("accepts both ranges including their boundaries", () => {
    for (const amount of ["101", "199", "201", "499"]) expect(validateGiftCardAmount(amount, card)).toBe("");
  });
  it("rejects gaps and values outside both ranges", () => {
    for (const amount of ["100", "200", "500", "1000"]) expect(validateGiftCardAmount(amount, card)).toContain("101–199 or 201–499");
  });
  it("checks structured minimum and maximum", () => {
    const bounded = { ...card, name: "Gift card", minAmount: 10, maxAmount: 100 };
    expect(validateGiftCardAmount("9", bounded)).toContain("minimum");
    expect(validateGiftCardAmount("101", bounded)).toContain("maximum");
    expect(validateGiftCardAmount("50", bounded)).toBe("");
  });
  it("enforces exclusive below limits alongside the structured minimum", () => {
    const below = { ...card, name: "USA iTunes/Apple Card (below 100)", minAmount: 10 };
    expect(validateGiftCardAmount("9", below)).toContain("minimum");
    expect(validateGiftCardAmount("10", below)).toBe("");
    expect(validateGiftCardAmount("99.99", below)).toBe("");
    expect(validateGiftCardAmount("100", below)).toContain("below 100");
    expect(validateGiftCardAmount("700", below)).toContain("below 100");
  });
  it.each([
    ["USA eBay Physical (50-99)", "50", "99", "100"],
    ["USA Nike Gift Card (100 to 299 )", "100", "299", "300"],
    ["Amazon Cash Receipt ( 200 - 499 )", "200", "499", "500"],
  ])("applies the selected card's range for %s", (name, minimum, maximum, invalid) => {
    const selected = { ...card, name };
    expect(validateGiftCardAmount(minimum, selected)).toBe("");
    expect(validateGiftCardAmount(maximum, selected)).toBe("");
    expect(validateGiftCardAmount(invalid, selected)).not.toBe("");
  });
  it("does not infer limits from unrelated names", () => {
    expect(giftCardAmountRanges("Card (issued 2024-2025)")).toEqual([]);
    expect(giftCardAmountRanges("Card 100, 200, 300")).toEqual([]);
  });
  it("validates numeric input", () => {
    for (const amount of ["", "0", "-1", "10.999", "Infinity", "abc"]) expect(validateGiftCardAmount(amount, card)).not.toBe("");
  });
});
