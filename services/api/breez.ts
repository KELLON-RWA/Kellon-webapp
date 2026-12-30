import { apiFetch, handleResponse } from "./index";

export type BreezAsset = "USDC" | "USDT";
export type BreezChain = "base" | "polygon" | "solana";

export interface BreezPurchase {
  transactionId: string;
  invoice: string;
  expiresAt: string;
  amount: { input: number; receivable: number };
  fee?: string | number;
  feeCurrency?: string;
  orderId?: string;
}

export function validateBreezPurchase(value: unknown): BreezPurchase {
  if (!value || typeof value !== "object")
    throw new Error(
      "The payment order was incomplete. Check your transaction history before trying again.",
    );
  const order = value as Partial<BreezPurchase>;
  const invoice = typeof order.invoice === "string" ? order.invoice.trim() : "";
  if (
    !order.transactionId ||
    !/^ln(?:bc|tb|tbs|bcrt)[0-9a-z]+$/i.test(invoice) ||
    !order.expiresAt ||
    !Number.isFinite(Date.parse(order.expiresAt)) ||
    !order.amount ||
    !Number.isFinite(order.amount.input) ||
    order.amount.input <= 0 ||
    !Number.isFinite(order.amount.receivable) ||
    order.amount.receivable <= 0
  ) {
    throw new Error(
      "The payment order was incomplete. Check your transaction history before trying again.",
    );
  }
  return { ...order, invoice } as BreezPurchase;
}

export async function initiateBreezPurchase(input: {
  fiatAmount: number;
  cryptoCurrencyCode: BreezAsset;
  chain: BreezChain;
}): Promise<BreezPurchase> {
  const response = await apiFetch(
    "/api/onramp/breez/initiate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, fiatCurrency: "USD" }),
    },
    { signed: true },
  );
  const result = await handleResponse<unknown>(response);
  return validateBreezPurchase(result.data);
}
