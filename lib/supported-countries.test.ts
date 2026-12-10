import { describe, expect, it } from "vitest";
import { COUNTRY_CURRENCY_MAP } from "./country-currency-map";
import {
  ALL_SUPPORTED_COUNTRIES,
  SUPPORTED_RAMP_COUNTRIES,
  SUPPORTED_WITHDRAW_COUNTRIES,
} from "./supported-countries";

describe("supported ramp countries", () => {
  it("includes the supplied countries with their correct currencies", () => {
    const expected: Record<string, string> = {
      KE: "KES", TZ: "TZS", UG: "UGX", GH: "GHS", RW: "RWF",
      ZM: "ZMW", MW: "MWK", ZA: "ZAR", CI: "XOF", SN: "XOF",
      ML: "XOF", BJ: "XOF", TG: "XOF", GA: "XAF",
    };
    for (const [country, currency] of Object.entries(expected)) {
      expect(ALL_SUPPORTED_COUNTRIES.some((item) => item.code === country)).toBe(true);
      expect(SUPPORTED_WITHDRAW_COUNTRIES).toContain(country);
      expect(COUNTRY_CURRENCY_MAP[country]).toBe(currency);
    }
  });

  it("does not add withdrawal-only countries to the buy list", () => {
    for (const country of ["MW", "TG", "GA"]) {
      expect(SUPPORTED_RAMP_COUNTRIES).not.toContain(country);
    }
    for (const country of ["ZM", "ML", "BJ"]) {
      expect(SUPPORTED_RAMP_COUNTRIES).toContain(country);
    }
  });
});
