const ONDO_TICKER_REGEX =
  /^(AAPL|AMZN|NVDA|TSLA|GOOGL|MSFT|META|COIN|AVGO|AMD|NFLX|INTC|QCOM|SPY|QQQ|BABA|ORCL|DIS|PYPL|UBER|ABNB|CRM|PLTR|ARM|MSTR|SGOV|TLT|FXI|SHY|IEF|BIL|BND|AGG|GLD|SLV)ON$/i;

/** Legacy aliases that can be resolved even without a catalogue response. */
export function getLegacyStockTicker(symbol: string): string | undefined {
  return symbol.trim().toUpperCase() === "BNVDA" ? "NVDA" : undefined;
}

export function getStockDetailsHref(ticker: string): string {
  return `/earn/stocks/${encodeURIComponent(ticker)}`;
}

const KNOWN_TICKERS_ENDING_IN_B_OR_C = new Set([
  "AMC",
  "INTC",
  "BNC",
  "BAC",
  "BRK.B",
  "BRKB",
  "BF.B",
  "BFB",
  "DOC",
  "VMC",
  "KMB",
  "WMB",
  "MTB",
  "CFB",
  "STC",
  "TSMC",
  "CRCL",
  "EB",
  "C",
]);

/** Underlying company ticker shared by the unified catalog and global search. */
export function getUnderlyingTicker(
  symbol: string,
  provider?: string,
  ticker?: string,
): string {
  // The catalogue ticker is authoritative when a provider uses a prefixed
  // execution symbol (for example, GetEquity's gMTNN and gGTCO).
  const catalogueTicker = ticker?.trim().toUpperCase();
  if (catalogueTicker) return catalogueTicker;

  const raw = symbol.trim();
  const legacyTicker = getLegacyStockTicker(raw);
  if (legacyTicker) return legacyTicker;
  const isOndo =
    Boolean(provider?.toLowerCase().includes("ondo")) ||
    ONDO_TICKER_REGEX.test(raw) ||
    (/on$/i.test(raw) && raw.length > 3 && Boolean(provider?.toLowerCase().includes("ondo")));
  const withoutOndoSuffix =
    isOndo && /on$/i.test(raw) ? raw.slice(0, -2) : raw;

  const upperCandidate = withoutOndoSuffix.toUpperCase();
  const isKnownTickerEndingInBOrC =
    KNOWN_TICKERS_ENDING_IN_B_OR_C.has(upperCandidate);

  const shouldStripProviderSuffix =
    !isKnownTickerEndingInBOrC &&
    (/[bc]$/i.test(withoutOndoSuffix) &&
      (Boolean(provider) ||
        /[a-z]$/.test(withoutOndoSuffix) ||
        withoutOndoSuffix.length > 4));

  const withoutProviderSuffix = shouldStripProviderSuffix
    ? withoutOndoSuffix.slice(0, -1)
    : withoutOndoSuffix;
  const withoutXStockSuffix =
    provider?.toLowerCase().includes("xstock") &&
    /x$/i.test(withoutProviderSuffix)
      ? withoutProviderSuffix.slice(0, -1)
      : withoutProviderSuffix;

  return (
    withoutXStockSuffix.startsWith("b")
      ? withoutXStockSuffix.slice(1)
      : withoutXStockSuffix
  ).toUpperCase();
}

/** Resolve an uppercase portfolio execution symbol against its catalogue venue. */
export function resolveHoldingStock<
  T extends { symbol: string; provider: string; ticker?: string; tradeKey?: string },
>(
  symbol: string,
  provider: string,
  listings: readonly T[],
): { ticker: string; listing?: T } {
  const raw = symbol.trim().toUpperCase();
  const venue = provider.toLowerCase();
  const venues = listings.filter((item) => item.provider.toLowerCase() === venue);
  const listing =
    venues.find((item) => item.symbol.toUpperCase() === raw) ??
    venues.find((item) => item.tradeKey?.toUpperCase() === raw) ??
    (raw.startsWith("B") && venue.includes("pancakeswap")
      ? venues.find(
          (item) => getUnderlyingTicker(item.symbol, item.provider, item.ticker) === raw.slice(1),
        )
      : undefined);
  return {
    ticker: listing
      ? getUnderlyingTicker(listing.symbol, listing.provider, listing.ticker)
      : getUnderlyingTicker(symbol, provider),
    listing,
  };
}
