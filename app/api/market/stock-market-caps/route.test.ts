import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("stock market cap cache", () => {
  it("reuses results and deduplicates concurrent requests", async () => {
    vi.stubEnv("FINNHUB_API_KEY", "test-key");
    const fetchMock = vi.fn(async () =>
      Response.json({ ticker: "CACHEATEST", currency: "USD", marketCapitalization: 1234 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = () => new Request("http://localhost/api/market/stock-market-caps?symbols=CACHEATEST");

    const [first, second] = await Promise.all([GET(request()), GET(request())]);
    expect((await first.json()).marketCaps.CACHEATEST).toBe(1234);
    expect((await second.json()).marketCaps.CACHEATEST).toBe(1234);
    await GET(request());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("caches unavailable market caps", async () => {
    vi.stubEnv("FINNHUB_API_KEY", "test-key");
    const fetchMock = vi.fn(async () => Response.json({}));
    vi.stubGlobal("fetch", fetchMock);
    const request = () => new Request("http://localhost/api/market/stock-market-caps?symbols=CACHEBTEST");

    expect((await (await GET(request())).json()).marketCaps.CACHEBTEST).toBeNull();
    await GET(request());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not present non-USD market caps as USD", async () => {
    vi.stubEnv("FINNHUB_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ currency: "TWD", marketCapitalization: 59903759 })));
    const response = await GET(new Request("http://localhost/api/market/stock-market-caps?symbols=CACHECTEST"));
    expect((await response.json()).marketCaps.CACHECTEST).toBeNull();
  });

  it("rejects a USD profile for a different ticker", async () => {
    vi.stubEnv("FINNHUB_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ticker: "OTHER", currency: "USD", marketCapitalization: 1234 })));
    const response = await GET(new Request("http://localhost/api/market/stock-market-caps?symbols=CACHEDTEST"));
    expect((await response.json()).marketCaps.CACHEDTEST).toBeNull();
  });
});
