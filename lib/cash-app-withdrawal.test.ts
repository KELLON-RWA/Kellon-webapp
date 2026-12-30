import { describe, expect, it } from "vitest";
import { isCashAppDepositValid } from "./cash-app-withdrawal";
import type { OfframpResponse } from "@/services/api/off-ramp";
import { getActiveChains } from "@/lib/chains";

const address = "0x1111111111111111111111111111111111111111";
const selected = { network: { key: "base" }, symbol: "USDC", balance: 25 };
const order: OfframpResponse = { transactionId: "tx-1", fundingStatus: "AWAITING_FUNDING", tokenAddress: getActiveChains().base.usdcAddress, depositAddress: address, requiredTokenAmount: "20", depositInstructions: { address, amount: "20", network: "base", currency: "USDC", expiresAt: "2030-01-01T00:00:00Z" } };
const now = Date.parse("2029-01-01T00:00:00Z");

describe("Cash App withdrawal funding instructions", () => {
  it("accepts matching, unexpired instructions", () => expect(isCashAppDepositValid(order, selected, now)).toBe(true));
  it.each([
    { ...order, fundingStatus: "QUEUED" },
    { ...order, fundingStatus: undefined },
    { ...order, tokenAddress: address },
    { ...order, depositAddress: "not-an-address" },
    { ...order, requiredTokenAmount: "26" },
    { ...order, depositInstructions: { ...order.depositInstructions, network: "polygon" } },
    { ...order, depositInstructions: { ...order.depositInstructions, currency: "USDT" } },
    { ...order, depositInstructions: { ...order.depositInstructions, amount: "19" } },
    { ...order, depositInstructions: { ...order.depositInstructions, expiresAt: "2028-01-01T00:00:00Z" } },
    { ...order, depositInstructions: null },
  ])("rejects unsafe or incomplete instructions", (invalid) => expect(isCashAppDepositValid(invalid, selected, now)).toBe(false));
});
