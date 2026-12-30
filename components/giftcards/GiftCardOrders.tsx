"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "@/components/cards/CardFlowUI";
import type { GiftOrder } from "@/services/api/giftcards";

const STATUS_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: "Awaiting payment",
  PAID: "Paid",
  PROCESSING: "Processing",
  SUBMITTED: "With our partner",
  HELD: "Under review",
  PAYOUT_PENDING: "Paying out",
  PAYOUT_SENT: "Paying out",
  COMPLETED: "Completed",
  REFUNDED: "Refunded",
  FAILED: "Failed",
  EXPIRED: "Expired",
  NEEDS_REVIEW: "Being checked",
};


const panel = "rounded-2xl border border-gray-80 bg-white p-5 dark:border-white/10 dark:bg-secondary-50";

export function GiftCardOrders({ ordersQuery, busy, showCodes, selectedOrderId }: { ordersQuery: { isLoading: boolean; data?: GiftOrder[] }; busy: boolean; showCodes: (order: GiftOrder) => void; selectedOrderId?: string | null }) {
  const orders = ordersQuery.data ? [...ordersQuery.data].sort((a, b) => Number(b.id === selectedOrderId) - Number(a.id === selectedOrderId)) : [];
  return (
    <>
      {(
        <div className="space-y-3">
          {ordersQuery.isLoading ? (
            <Loader2 className="size-5 animate-spin text-primary-50" />
          ) : orders.length ? (
            orders.map((o) => (
              <div
                key={o.id}
                className={`${panel} flex flex-wrap items-center justify-between gap-3 ${o.id === selectedOrderId ? "ring-2 ring-primary-50" : ""}`}
              >
                <div>
                  <p className="text-sm font-semibold text-cryptoNight dark:text-white">
                    {o.side === "BUY" ? "Buy order" : "Sell order"} ·{" "}
                    {o.giftCard.title ?? "Gift card"}
                  </p>
                  <p className="text-xs text-gray-30 dark:text-gray-40">
                    {new Date(o.createdAt).toLocaleString()} ·{" "}
                    {o.side === "SELL" && (o.status === "SUBMITTED" || o.status === "HELD" || o.status === "NEEDS_REVIEW") ? "Pending verification" : STATUS_LABEL[o.status] ?? o.status}
                    {o.side === "BUY"
                      ? ` · total ${money(o.totalUsd)}`
                      : o.payoutUsd
                        ? ` · received ${money(o.payoutUsd)}`
                        : o.giftCard.estimatedUsd && !["FAILED", "EXPIRED", "REFUNDED"].includes(o.status)
                          ? ` · est. ${money(o.giftCard.estimatedUsd)}`
                          : ""}
                  </p>
                  {o.error && ["FAILED", "REFUNDED"].includes(o.status) ? (
                    <p className="text-xs text-rose-500">{o.error}</p>
                  ) : null}
                </div>
                {o.giftCard.codesReady ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => showCodes(o)}
                  >
                    Show code
                  </Button>
                ) : null}
              </div>
            ))
          ) : (
            <p className="text-sm text-gray-30 dark:text-gray-40">
              No gift card orders yet.
            </p>
          )}
        </div>
      )}

    </>
  );
}
