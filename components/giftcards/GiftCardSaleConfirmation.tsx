"use client"

import { CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { GiftOrder } from "@/services/api/giftcards"

export function GiftCardSaleConfirmation({
  order,
  cardName,
  cardValue,
  estimatedPayout,
  onViewOrder,
  onSellAnother,
}: {
  order: GiftOrder
  cardName: string
  cardValue: string
  estimatedPayout: string
  onViewOrder: () => void
  onSellAnother: () => void
}) {
  const pending = ["SUBMITTED", "HELD", "NEEDS_REVIEW"].includes(order.status)
  return (
    <div
      className="mx-auto max-w-xl space-y-6 rounded-2xl border border-gray-80 bg-white p-6 dark:border-white/10 dark:bg-secondary-50 sm:p-8"
      role="status"
    >
      <div className="space-y-3 text-center">
        <CheckCircle2
          className="mx-auto size-12 text-primary-50"
          aria-hidden="true"
        />
        <h2 className="text-xl font-semibold text-cryptoNight dark:text-white">
          Card submitted
        </h2>
        <p className="text-sm text-gray-30 dark:text-gray-40">
          {pending
            ? "Your card is pending verification. Your final payout will be confirmed after review."
            : "Check your order for its current status."}
        </p>
      </div>
      <dl className="space-y-3 rounded-xl bg-gray-100 p-4 text-sm dark:bg-white/5">
        {[
          [
            "Status",
            pending
              ? "Pending verification"
              : order.status.replaceAll("_", " "),
          ],
          ["Card", cardName],
          ["Card value", cardValue],
          ["Estimated payout", estimatedPayout],
          ["Order reference", order.id],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-gray-30 dark:text-gray-40">{label}</dt>
            <dd className="break-all text-right font-medium text-cryptoNight dark:text-white">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="flow"
          className="w-full"
          onClick={onViewOrder}
        >
          View order
        </Button>
        <Button
          type="button"
          variant="flowSecondary"
          className="w-full"
          onClick={onSellAnother}
        >
          Sell another card
        </Button>
      </div>
    </div>
  )
}
