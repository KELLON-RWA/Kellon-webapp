"use client"

import type { Dispatch, SetStateAction } from "react"
import { Chip, Row, money } from "@/components/cards/CardFlowUI"
import { CARD_CHAIN_LABELS } from "@/services/api/cards"
import type {
  GiftProgram,
  GiftSellCardType,
  GiftSellQuote,
} from "@/services/api/giftcards"

const saleLabel = "text-xs font-semibold text-gray-500 dark:text-gray-400"
type Props = {
  sellQuote: GiftSellQuote | null
  payoutChain: string
  setPayoutChain: Dispatch<SetStateAction<string>>
  cardType: GiftSellCardType
  sellAmount: string
  program: GiftProgram
  saleAttempted: boolean
  payoutError: string
  quoteError: string | null
  amountError: string
}
export function GiftCardSaleReview({
  sellQuote,
  payoutChain,
  setPayoutChain,
  cardType,
  sellAmount,
  program,
  saleAttempted,
  payoutError,
  quoteError,
  amountError,
}: Props) {
  return (
    <>
      <div className="rounded-2xl border border-primary-70/30 bg-primary-70/5 p-4 dark:bg-primary-70/10">
        <p className="text-sm font-semibold text-cryptoNight dark:text-white">
          Estimated payout in {sellQuote?.payoutAsset ?? "USDC"}
          {payoutChain
            ? ` on ${CARD_CHAIN_LABELS[payoutChain] ?? payoutChain}`
            : ""}
        </p>
        <p className="mt-1 text-sm text-gray-30 dark:text-gray-40">
          The final amount depends on the rate when our partner accepts your
          card.
        </p>
      </div>
      <div className="space-y-5 rounded-2xl border border-black/10 bg-white/80 p-5 text-sm dark:border-white/10 dark:bg-secondary-50 sm:p-6">
        <div className="space-y-4 [&>div]:gap-4 [&>div>span:last-child]:text-right">
          <Row label="Card type" value={cardType.name} />
          <Row
            label="Card value"
            value={`${sellAmount} ${cardType.currency}`}
          />
        </div>
        <div className="border-t border-black/10 dark:border-white/10" />
        <fieldset className="space-y-2">
          <legend className={`${saleLabel} mb-2`}>Payout network</legend>
          <div className="flex flex-wrap gap-2">
            {program.payout.chains.map((c) => (
              <Chip
                key={c}
                active={c === payoutChain}
                label={CARD_CHAIN_LABELS[c] ?? c}
                onClick={() => setPayoutChain(c)}
              />
            ))}
          </div>
          {saleAttempted && payoutError ? (
            <p role="alert" className="text-xs text-red-500">
              {payoutError}
            </p>
          ) : null}
        </fieldset>
        <div className="border-t border-black/10 dark:border-white/10" />
        <div className="space-y-4">
          {sellQuote ? (
            <>
              <Row
                label="Estimated value"
                value={money(sellQuote.estimatedUsd)}
              />
              {Number(sellQuote.kellonFeeUsd) > 0 ? (
                <Row label="Kellon fee" value={money(sellQuote.kellonFeeUsd)} />
              ) : null}
              {Number(sellQuote.owedUsd) > 0 ? (
                <Row
                  label="Card fees you owe"
                  value={money(sellQuote.owedUsd)}
                />
              ) : null}
              <Row
                label="Estimated payout"
                value={`${Number(sellQuote.estimatedPayoutUsd).toFixed(2)} ${sellQuote.payoutAsset}`}
                strong
              />
            </>
          ) : (
            <p className="text-gray-30 dark:text-gray-40">
              {quoteError ??
                (saleAttempted && !amountError
                  ? "Waiting for your estimate…"
                  : "Enter a card value for an estimate.")}
            </p>
          )}
        </div>
      </div>
    </>
  )
}
