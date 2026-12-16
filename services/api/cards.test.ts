import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("./index", () => ({
  apiFetch: fetchMock,
  handleResponse: async (response: Response) => response.json(),
}));

import { cardsService, isFinalCardOperation } from "./cards";

describe("cards service", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ success: true, data: {} })));
  });

  it("uses the documented versioned routes and does not cache card details", async () => {
    await cardsService.getProgram();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/cards/program", { method: "GET", cache: "no-store" });
    await cardsService.reveal("card-1", { verificationCode: "123456", verificationType: "email_otp" });
    expect(fetchMock).toHaveBeenLastCalledWith("/api/v1/cards/card-1/reveal", {
      method: "POST", cache: "no-store", body: JSON.stringify({ verificationCode: "123456", verificationType: "email_otp" }),
    });
  });

  it("submits funding confirmation and queries recent operations", async () => {
    await cardsService.confirmPayment("op-1", "0xabc");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/v1/cards/operations/op-1/confirm", {
      method: "POST", cache: "no-store", body: JSON.stringify({ txHash: "0xabc" }),
    });
    await cardsService.listOperations(5);
    expect(fetchMock).toHaveBeenLastCalledWith("/api/v1/cards/operations?limit=5", { method: "GET", cache: "no-store" });
  });

  it("continues polling while payouts are in progress", () => {
    expect(isFinalCardOperation("PAYOUT_PENDING")).toBe(false);
    expect(isFinalCardOperation("COMPLETED")).toBe(true);
    expect(isFinalCardOperation("NEEDS_REVIEW")).toBe(true);
  });
});
