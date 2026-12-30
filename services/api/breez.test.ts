import { describe, expect, it, vi } from "vitest";
import { initiateBreezPurchase, validateBreezPurchase } from "./breez";
import { apiFetch } from "./index";

vi.mock("./index", () => ({
  apiFetch: vi.fn(),
  handleResponse: async (response: Response) => ({
    data: await response.json(),
    success: true,
  }),
}));

const valid = {
  transactionId: "tx-1",
  invoice: "lnbc123abc",
  expiresAt: "2027-01-01T00:00:00Z",
  amount: { input: 10, receivable: 9.9 },
};

describe("Breez purchase response", () => {
  it("accepts complete orders", () =>
    expect(validateBreezPurchase(valid)).toEqual(valid));
  it("rejects incomplete or invalid payment instructions", () => {
    for (const order of [
      { ...valid, invoice: "bad" },
      { ...valid, transactionId: "" },
      { ...valid, expiresAt: "bad" },
      { ...valid, amount: { input: 10, receivable: 0 } },
    ]) {
      expect(() => validateBreezPurchase(order)).toThrow(
        "payment order was incomplete",
      );
    }
  });

  it("sends the documented USD purchase request as a signed call", async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(
      new Response(JSON.stringify(valid)),
    );
    await expect(
      initiateBreezPurchase({
        fiatAmount: 10,
        cryptoCurrencyCode: "USDC",
        chain: "base",
      }),
    ).resolves.toEqual(valid);
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/onramp/breez/initiate",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          fiatAmount: 10,
          cryptoCurrencyCode: "USDC",
          chain: "base",
          fiatCurrency: "USD",
        }),
      }),
      { signed: true },
    );
  });
});
