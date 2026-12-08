import { describe, expect, it } from "vitest";
import {
  getLegacyStockTicker,
  getStockDetailsHref,
  getUnderlyingTicker,
  resolveHoldingStock,
} from "./stock-catalog";

describe("getUnderlyingTicker", () => {
  it("normalizes base, bsc, and xstock symbols", () => {
    expect(getUnderlyingTicker("AAPL")).toBe("AAPL");
    expect(getUnderlyingTicker("AAPLc")).toBe("AAPL");
    expect(getUnderlyingTicker("AAPLB")).toBe("AAPL");
    expect(getUnderlyingTicker("bAAPL")).toBe("AAPL");
    expect(getUnderlyingTicker("AAPLx", "solana_xstocks")).toBe("AAPL");
    expect(getUnderlyingTicker("AMC")).toBe("AMC");
    expect(getUnderlyingTicker("amc")).toBe("AMC");
    expect(getUnderlyingTicker("AMCc")).toBe("AMC");
    expect(getUnderlyingTicker("AMCc", "base_b20")).toBe("AMC");
    expect(getUnderlyingTicker("INTC")).toBe("INTC");
    expect(getUnderlyingTicker("intc")).toBe("INTC");
    expect(getUnderlyingTicker("INTCc")).toBe("INTC");
    expect(getUnderlyingTicker("BNC")).toBe("BNC");
    expect(getUnderlyingTicker("BNCc")).toBe("BNC");
  });

  it("normalizes ondo tickers to underlying instrument ticker", () => {
    expect(getUnderlyingTicker("AAPLON")).toBe("AAPL");
    expect(getUnderlyingTicker("AAPLON", "ondo")).toBe("AAPL");
    expect(getUnderlyingTicker("AMZNON", "ondo")).toBe("AMZN");
    expect(getUnderlyingTicker("NVDAON")).toBe("NVDA");
    expect(getUnderlyingTicker("TSLAON", "ondo_finance")).toBe("TSLA");
    expect(getUnderlyingTicker("SPYON", "ondo")).toBe("SPY");
  });

  it("does not strip ON from unrelated tickers when provider is not ondo", () => {
    expect(getUnderlyingTicker("AON")).toBe("AON");
  });

  it("uses the catalogue ticker for prefixed provider execution symbols", () => {
    expect(getUnderlyingTicker("gMTNN", "getequity_base", "MTNN")).toBe("MTNN");
    expect(getUnderlyingTicker("gGTCO", "getequity_base", "GTCO")).toBe("GTCO");
  });
});

describe("wallet stock identity", () => {
  it("resolves a legacy BNVDA holding and URL to the same page as the stock catalogue", () => {
    const catalogueListing = {
      symbol: "NVDAB",
      provider: "pancakeswap",
      ticker: "NVDA",
    };
    const holding = resolveHoldingStock("BNVDA", "pancakeswap", [
      catalogueListing,
    ]);

    expect(holding).toEqual({ ticker: "NVDA", listing: catalogueListing });
    expect(getStockDetailsHref(holding.ticker)).toBe("/earn/stocks/NVDA");
    expect(getLegacyStockTicker("BNVDA")).toBe(holding.ticker);
    expect(resolveHoldingStock("BNVDA", "pancakeswap", []).ticker).toBe("NVDA");
  });

  it("uses the venue trade key without mistaking regular B tickers for aliases", () => {
    const listing = {
      symbol: "gMTNN",
      tradeKey: "legacy_mtn",
      provider: "getequity_base",
      ticker: "MTNN",
    };
    expect(resolveHoldingStock("LEGACY_MTN", "getequity_base", [listing])).toEqual({
      ticker: "MTNN",
      listing,
    });
    expect(getLegacyStockTicker("BABA")).toBeUndefined();
    expect(resolveHoldingStock("BABA", "pancakeswap", []).ticker).toBe("BABA");
  });
});
