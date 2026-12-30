"use client"

import type { ComponentProps, Dispatch, SetStateAction } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { GiftSellCardType } from "@/services/api/giftcards"
import { GiftCategoryArtwork } from "./GiftCategoryArtwork"
import { GiftCardEvidence } from "./GiftCardEvidence"
import { GiftCardSaleReview } from "./GiftCardSaleReview"

const saleField =
  "h-12 rounded-2xl border-black/5 bg-gray-95 text-sm text-black placeholder:text-gray-400 focus-visible:ring-primary-70/20 dark:border-white/10 dark:bg-secondary-60 dark:text-white"
const saleLabel = "text-xs font-semibold text-gray-500 dark:text-gray-400"
function plainTerms(value: string) {
  return value
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(?:p|h[1-6]|li|div)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .trim()
}

type Props = {
  cardType: GiftSellCardType
  selectedCategory?: { name: string; image?: string | null }
  saleStep: 1 | 2
  setSaleStep: (step: 1 | 2) => void
  setSaleAttempted: Dispatch<SetStateAction<boolean>>
  setAmountTouched: Dispatch<SetStateAction<boolean>>
  amountError: string
  amountHint: string
  showAmountError: boolean
  sellAmount: string
  setSellAmount: Dispatch<SetStateAction<string>>
  busy: boolean
  sell: () => void
  evidence: ComponentProps<typeof GiftCardEvidence>
  review: ComponentProps<typeof GiftCardSaleReview>
}
export function GiftCardSellForm({
  cardType,
  selectedCategory,
  saleStep,
  setSaleStep,
  setSaleAttempted,
  setAmountTouched,
  amountError,
  amountHint,
  showAmountError,
  sellAmount,
  setSellAmount,
  busy,
  sell,
  evidence,
  review,
}: Props) {
  const { uploadingEvidence, evidenceError } = evidence
  return (
    <form
      className={`w-full space-y-6 ${saleStep === 1 ? "rounded-2xl border border-black/10 bg-white/80 p-6 dark:border-white/10 dark:bg-secondary-50" : ""}`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (saleStep === 1) {
          setSaleAttempted(true)
          if (!uploadingEvidence && !amountError && !evidenceError)
            setSaleStep(2)
        } else sell()
      }}
    >
      {saleStep === 1 ? (
        <h2 className="text-lg font-semibold text-cryptoNight dark:text-white">
          Card details
        </h2>
      ) : null}
      {saleStep === 1 ? (
        <>
          <div className="grid gap-6 md:grid-cols-2 md:items-start">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-20 shrink-0 overflow-hidden rounded-lg">
                  <GiftCategoryArtwork
                    name={selectedCategory?.name ?? cardType.name}
                    imageUrl={selectedCategory?.image}
                  />
                </div>
                <div>
                  <p className="text-sm font-semibold text-cryptoNight dark:text-white">
                    {selectedCategory?.name ?? "Gift card"}
                  </p>
                  <p className="mt-1 text-sm text-gray-30 dark:text-gray-40">
                    {cardType.name}
                    {cardType.form ? ` · ${cardType.form}` : ""}
                  </p>
                </div>
              </div>
              {cardType.terms ? (
                <div className="space-y-2 rounded-xl border border-primary-70/25 bg-primary-70/5 p-4 dark:bg-primary-70/10">
                  <p className="text-sm font-semibold text-cryptoNight dark:text-white">
                    Terms of trade
                  </p>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-gray-30 dark:text-gray-40">
                    {plainTerms(cardType.terms)}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="space-y-6">
              <div className="grid gap-2">
                <label htmlFor="gift-card-value" className={saleLabel}>
                  Card value ({cardType.currency})
                </label>
                {amountHint ? (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {amountHint}
                  </p>
                ) : null}
                <Input
                  id="gift-card-value"
                  className={`${saleField} ${showAmountError ? "border-red-500 dark:border-red-500" : ""}`}
                  inputMode="decimal"
                  placeholder="Enter amount"
                  value={sellAmount}
                  aria-invalid={showAmountError}
                  aria-describedby={
                    showAmountError ? "gift-card-value-error" : undefined
                  }
                  onBlur={() => setAmountTouched(true)}
                  onChange={(e) => setSellAmount(e.target.value)}
                />
                {showAmountError ? (
                  <p
                    id="gift-card-value-error"
                    role="alert"
                    className="text-xs text-red-500"
                  >
                    {amountError}
                  </p>
                ) : null}
              </div>
              <GiftCardEvidence {...evidence} />
              <Button
                type="submit"
                variant="flow"
                size="flow"
                disabled={
                  busy ||
                  uploadingEvidence ||
                  (Boolean(sellAmount.trim()) && Boolean(amountError))
                }
              >
                <span className="relative z-10 flex items-center justify-center gap-2 text-sm font-semibold xs:text-base">
                  {busy ? <Loader2 className="animate-spin" /> : null} Continue
                </span>
                {!busy ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full"
                  />
                ) : null}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <GiftCardSaleReview {...review} />
        </>
      )}
      {saleStep === 2 ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Button
            type="button"
            variant="flowSecondary"
            size="flow"
            onClick={() => window.history.back()}
          >
            Back
          </Button>
          <Button type="submit" variant="flow" size="flow" disabled={busy}>
            <span className="relative z-10 flex items-center justify-center gap-2 text-sm font-semibold xs:text-base">
              {busy ? <Loader2 className="animate-spin" /> : null} Sell gift
              card
            </span>
            {!busy ? (
              <span
                aria-hidden="true"
                className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full"
              />
            ) : null}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
