"use client"

import type { Dispatch, SetStateAction } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Chip, Row, money } from "@/components/cards/CardFlowUI"
import { GiftCategoryArtwork } from "./GiftCategoryArtwork"
import { getMaxUsableBalanceForChain } from "@/components/earn/earn-utils"
import { CARD_CHAIN_LABELS } from "@/services/api/cards"
import type {
  GiftProduct,
  GiftProgram,
  GiftBuyQuote,
} from "@/services/api/giftcards"
import type { User } from "@/types/db"

const field =
  "h-11 border-gray-80 bg-white dark:border-white/10 dark:bg-secondary-50"
type Props = {
  product: GiftProduct | null
  setProduct: Dispatch<SetStateAction<GiftProduct | null>>
  buyStep: 1 | 2
  setBuyStep: Dispatch<SetStateAction<1 | 2>>
  unitPrice: string
  setUnitPrice: Dispatch<SetStateAction<string>>
  quantity: number
  setQuantity: Dispatch<SetStateAction<number>>
  program: GiftProgram
  chain: string
  setChain: Dispatch<SetStateAction<string>>
  profile: User
  asset: string
  setAsset: Dispatch<SetStateAction<string>>
  buyQuote: GiftBuyQuote | null
  quoteError: string | null
  status: string
  busy: boolean
  buy: () => void
}
export function GiftCardBuyForm({
  product,
  setProduct,
  buyStep,
  setBuyStep,
  unitPrice,
  setUnitPrice,
  quantity,
  setQuantity,
  program,
  chain,
  setChain,
  profile,
  asset,
  setAsset,
  buyQuote,
  quoteError,
  status,
  busy,
  buy,
}: Props) {
  return (
    <>
      {product ? (
        <div className="w-full space-y-4 rounded-2xl border border-black/10 bg-white/80 p-6 dark:border-white/10 dark:bg-secondary-50">
          <p className="text-center text-sm text-gray-30 dark:text-gray-40">
            {buyStep === 1
              ? "Step 2 of 3 · Choose an amount"
              : "Step 3 of 3 · Review and pay"}
          </p>
          {buyStep === 1 ? (
            <>
              <h2 className="text-lg font-semibold text-cryptoNight dark:text-white">
                {product.title}
              </h2>
              {product.country ? (
                <p className="text-sm text-gray-30 dark:text-gray-40">
                  Redemption region: {product.country}
                </p>
              ) : null}
              <div className="mx-auto w-full max-w-sm">
                <GiftCategoryArtwork
                  name={product.title}
                  imageUrl={product.imageUrl}
                />
              </div>
              {product.fixedPrices.length ? (
                <div className="grid grid-cols-2 gap-3">
                  {product.fixedPrices.map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={String(v) === unitPrice}
                      onClick={() => setUnitPrice(String(v))}
                      className={`rounded-xl border p-4 text-center text-sm font-semibold ${String(v) === unitPrice ? "border-primary-60 bg-primary-70/5 text-primary-60 ring-2 ring-primary-60/20" : "border-black/10 text-cryptoNight dark:border-white/10 dark:text-white"}`}
                    >
                      {v} {product.currency}
                    </button>
                  ))}
                </div>
              ) : (
                <Input
                  className={field}
                  inputMode="decimal"
                  placeholder={`${product.minPrice ?? ""}–${product.maxPrice ?? ""} ${product.currency}`}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                />
              )}
              <div className="flex items-center gap-2 text-sm">
                <span className="text-gray-30 dark:text-gray-40">Quantity</span>
                {[1, 2, 3, 5].map((q) => (
                  <Chip
                    key={q}
                    active={q === quantity}
                    label={String(q)}
                    onClick={() => setQuantity(q)}
                  />
                ))}
              </div>
              <Button
                type="button"
                variant="flowSecondary"
                size="flow"
                onClick={() => setProduct(null)}
              >
                Back to gift cards
              </Button>
              <Button
                type="button"
                variant="flow"
                size="flow"
                disabled={
                  !Number.isFinite(Number(unitPrice)) ||
                  Number(unitPrice) <= 0 ||
                  (product.fixedPrices.length
                    ? !product.fixedPrices.includes(Number(unitPrice))
                    : (product.minPrice != null &&
                        Number(unitPrice) < product.minPrice) ||
                      (product.maxPrice != null &&
                        Number(unitPrice) > product.maxPrice))
                }
                onClick={() => setBuyStep(2)}
              >
                Continue
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {program.funding.chains.map((c) => (
                  <Chip
                    key={c}
                    active={c === chain}
                    label={CARD_CHAIN_LABELS[c] ?? c}
                    onClick={() => setChain(c)}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {program.funding.assets.map((a) => (
                  <Chip
                    key={a}
                    active={a === asset}
                    label={`${a} · ${getMaxUsableBalanceForChain(profile, a, chain).toFixed(2)}`}
                    onClick={() => setAsset(a)}
                  />
                ))}
              </div>
              <div className="space-y-1 rounded-lg bg-gray-90 p-3 text-xs dark:bg-secondary-60">
                {buyQuote ? (
                  <>
                    <Row
                      label="Gift card price"
                      value={money(buyQuote.providerUsd)}
                    />
                    {Number(buyQuote.kellonFeeUsd) > 0 ? (
                      <Row
                        label="Kellon fee"
                        value={money(buyQuote.kellonFeeUsd)}
                      />
                    ) : null}
                    <Row
                      label="You pay"
                      value={`${Number(buyQuote.totalUsd).toFixed(2)} ${asset}`}
                      strong
                    />
                  </>
                ) : (
                  <p className="text-gray-30 dark:text-gray-40">
                    {quoteError ?? "Choose a value to see the price."}
                  </p>
                )}
              </div>
              {status ? (
                <p className="text-xs text-gray-30 dark:text-gray-40">
                  {status}
                </p>
              ) : null}
              <Button
                type="button"
                variant="flowSecondary"
                size="flow"
                disabled={busy}
                onClick={() => setBuyStep(1)}
              >
                Back to amount
              </Button>
              <Button
                variant="flow"
                size="flow"
                disabled={
                  busy ||
                  !buyQuote ||
                  buyQuote.sku !== product.sku ||
                  Number(buyQuote.unitPrice) !== Number(unitPrice) ||
                  buyQuote.quantity !== quantity ||
                  buyQuote.chain !== chain ||
                  buyQuote.asset !== asset
                }
                onClick={() => buy()}
              >
                {busy ? <Loader2 className="animate-spin" /> : null}
                {buyQuote
                  ? `Pay ${Number(buyQuote.totalUsd).toFixed(2)} ${asset}`
                  : "Pay"}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </>
  )
}
