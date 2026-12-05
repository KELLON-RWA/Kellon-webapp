import { NextResponse } from "next/server";
import {
  COMPANY_FUNDAMENTALS_CACHE_TTL_MS,
  getCachedFundamentals,
} from "@/lib/stock-market-cache";

export const runtime = "nodejs";

const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";
const FINNHUB_SYMBOL_ALIASES: Record<string, string> = {
  SKHY: "000660.KS",
};

type FinnhubProfile = {
  error?: string;
  currency?: string;
  marketCapitalization?: number;
  name?: string;
  ticker?: string;
};

const marketCapCache = new Map<string, { value: number | null; expiresAt: number }>();
const pendingMarketCaps = new Map<string, Promise<number | null>>();

async function getMarketCap(symbol: string, token: string) {
  const marketCap = marketCapCache.get(symbol);
  if (marketCap && marketCap.expiresAt > Date.now()) return marketCap.value;

  const cached = getCachedFundamentals(symbol);
  const cachedProfile = cached?.profile as FinnhubProfile | null | undefined;
  if (cachedProfile?.marketCapitalization) {
    const expectedTicker = FINNHUB_SYMBOL_ALIASES[symbol] || symbol;
    return cachedProfile.currency === "USD" && cachedProfile.ticker?.toUpperCase() === expectedTicker && Number.isFinite(cachedProfile.marketCapitalization) && cachedProfile.marketCapitalization > 0
      ? cachedProfile.marketCapitalization
      : null;
  }

  const pending = pendingMarketCaps.get(symbol);
  if (pending) return pending;

  const request = fetchMarketCap(symbol, token);
  pendingMarketCaps.set(symbol, request);
  try {
    return await request;
  } finally {
    pendingMarketCaps.delete(symbol);
  }
}

async function fetchMarketCap(symbol: string, token: string): Promise<number | null> {
  try {
    const finnhubSymbol = FINNHUB_SYMBOL_ALIASES[symbol] || symbol;
    const response = await fetch(
      `${FINNHUB_BASE_URL}/stock/profile2?symbol=${encodeURIComponent(finnhubSymbol)}`,
      {
        headers: { "X-Finnhub-Token": token },
        next: { revalidate: 3_600 },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) return null;

    const profile = (await response.json()) as FinnhubProfile;
    if (!profile || typeof profile !== "object" || profile.error) return null;

    const value = profile.currency === "USD" && profile.ticker?.toUpperCase() === finnhubSymbol && typeof profile.marketCapitalization === "number" &&
      Number.isFinite(profile.marketCapitalization) &&
      profile.marketCapitalization > 0
      ? profile.marketCapitalization
      : null;
    marketCapCache.set(symbol, {
      value,
      expiresAt: Date.now() + COMPANY_FUNDAMENTALS_CACHE_TTL_MS,
    });
    return value;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const token = process.env.FINNHUB_API_KEY;
  if (!token) {
    return NextResponse.json(
      { message: "Finnhub is not configured" },
      { status: 503 },
    );
  }

  const requestedSymbols = new URL(request.url).searchParams
    .get("symbols")
    ?.split(",")
    .map((symbol) => symbol.trim().toUpperCase())
    .filter((symbol) => /^[A-Z0-9.-]{1,16}$/.test(symbol));

  if (!requestedSymbols?.length || requestedSymbols.length > 20) {
    return NextResponse.json(
      { message: "Provide between 1 and 20 valid symbols" },
      { status: 400 },
    );
  }

  const symbols = [...new Set(requestedSymbols)];
  const values = await Promise.all(
    symbols.map(async (symbol) => [symbol, await getMarketCap(symbol, token)] as const),
  );

  return NextResponse.json(
    { marketCaps: Object.fromEntries(values), source: "Finnhub" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
