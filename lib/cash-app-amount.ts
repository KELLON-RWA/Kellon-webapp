import { z } from "zod";
import { getMinFiatBuyAmount } from "@/lib/stablecoin-amounts";

const minAmount = getMinFiatBuyAmount("USD");

export function parseCashAppAmountInput(value: string): string | null {
  const sanitized = value.replace(/,/g, "");
  return /^\d*\.?\d{0,2}$/.test(sanitized) ? sanitized : null;
}

export function applyCashAppKeypadInput(current: string, key: string): string {
  const next =
    key === "clear"
      ? ""
      : key === "delete"
        ? current.slice(0, -1)
        : key === "." && !current
          ? "0."
          : current + key;
  const sanitized = parseCashAppAmountInput(next);
  return sanitized !== null && sanitized.length <= 32 ? sanitized : current;
}

export const cashAppAmountSchema = z.object({
  amount: z
    .string()
    .min(1, "Amount is required")
    .regex(/^\d+(\.\d{0,2})?$/, "Invalid amount format (max 2 decimal places)")
    .refine(
      (value) => Number.isFinite(Number(value)) && Number(value) >= minAmount,
      `Minimum amount is $${minAmount}`,
    ),
});

export type CashAppAmountFormValues = z.infer<typeof cashAppAmountSchema>;
