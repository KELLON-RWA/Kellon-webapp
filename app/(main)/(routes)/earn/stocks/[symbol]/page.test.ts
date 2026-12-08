import { describe, expect, it, vi } from "vitest";
import StockDetailsRoute, { generateMetadata } from "./page";

vi.mock("@/lib/current-profile", () => ({
  currentProfile: async () => ({ id: "test-user" }),
}));
vi.mock("@/components/earn/StockDetailsPage", () => ({
  default: () => null,
}));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    throw new Error(`Redirect: ${href}`);
  },
}));

describe("stock detail routes", () => {
  it("redirects the old wallet link to the unified NVIDIA page", async () => {
    const request = {
      params: Promise.resolve({ symbol: "BNVDA" }),
      searchParams: Promise.resolve({ provider: "pancakeswap" }),
    };
    await expect(StockDetailsRoute(request)).rejects.toThrow(
      "Redirect: /earn/stocks/NVDA",
    );
  });

  it("uses the canonical ticker in metadata for a legacy URL", async () => {
    await expect(
      generateMetadata({ params: Promise.resolve({ symbol: "BNVDA" }) }),
    ).resolves.toMatchObject({
      title: "NVDA Stock",
      alternates: { canonical: "/earn/stocks/NVDA" },
    });
  });
});
