import { describe, expect, it } from "vitest";
import { formatNumberWithCommas } from "@/lib/format-number-with-comma";
import {
  applyCashAppKeypadInput,
  cashAppAmountSchema,
  parseCashAppAmountInput,
} from "./cash-app-amount";

describe("Cash App keypad", () => {
  it("handles decimals, deletion, clearing and invalid input", () => {
    expect(applyCashAppKeypadInput("", ".")).toBe("0.");
    expect(applyCashAppKeypadInput("12.3", "4")).toBe("12.34");
    expect(applyCashAppKeypadInput("12.34", "5")).toBe("12.34");
    expect(applyCashAppKeypadInput("12.34", ".")).toBe("12.34");
    expect(applyCashAppKeypadInput("12.34", "delete")).toBe("12.3");
    expect(applyCashAppKeypadInput("12.34", "clear")).toBe("");
  });
});

describe("Cash App amount validation", () => {
  it("accepts USD amounts meeting the buy flow minimum", () => {
    for (const amount of ["5", "5.00", "10.5", "10.25"]) {
      expect(cashAppAmountSchema.safeParse({ amount }).success).toBe(true);
    }
  });

  it("rejects missing, invalid, overly precise and below-minimum amounts", () => {
    for (const amount of [
      "",
      "0",
      "4.99",
      "-5",
      "1e2",
      ".5",
      "5.001",
      "1,000",
      "Infinity",
    ]) {
      expect(cashAppAmountSchema.safeParse({ amount }).success).toBe(false);
    }
  });
});

describe("Cash App amount input", () => {
  it("formats the displayed amount without changing the value sent for validation", () => {
    const raw = "500000.25";
    expect(formatNumberWithCommas(raw)).toBe("500,000.25");
    expect(parseCashAppAmountInput(formatNumberWithCommas(raw))).toBe(raw);
    expect(formatNumberWithCommas("5000.")).toBe("5,000.");
  });
  it("accepts numeric edits and removes pasted grouping commas", () => {
    for (const value of ["", ".", "5.", ".5", "123.45"]) {
      expect(parseCashAppAmountInput(value)).toBe(value);
    }
    expect(parseCashAppAmountInput("1,234.56")).toBe("1234.56");
  });

  it("rejects letters, extra decimal points and more than two decimal places", () => {
    for (const value of ["abc", "12a", "1e2", "-1", "1.2.3", "1.234"]) {
      expect(parseCashAppAmountInput(value)).toBeNull();
    }
  });
});
