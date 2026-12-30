"use client"

import type { Dispatch, SetStateAction } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { getMaxUsableBalanceForChain } from "@/components/earn/earn-utils"
import {
  CARD_CHAIN_LABELS,
  type CardProgram,
  type CardQuote,
  type VirtualCard,
} from "@/services/api/cards"
import type { User } from "@/types/db"
import { Chip, Row, money } from "./CardFlowUI"

type CardDialog = "issue" | "topup" | "withdraw" | null
type Props = {
  dialog: CardDialog
  setDialog: Dispatch<SetStateAction<CardDialog>>
  busy: boolean
  creatingCard: boolean
  setCreatingCard: (creating: boolean, replace?: boolean) => void
  card: VirtualCard | null
  program: CardProgram
  brand: string
  setBrand: Dispatch<SetStateAction<string>>
  amount: string
  setAmount: Dispatch<SetStateAction<string>>
  payoutChains: string[]
  chain: string
  setChain: Dispatch<SetStateAction<string>>
  profile: User
  asset: string
  setAsset: Dispatch<SetStateAction<string>>
  quote: CardQuote | null
  quoteError: string | null
  balance: number
  status: string
  pendingPayment: boolean
  withdraw: () => void
  fund: () => void
}
export function CardFundingDialog({
  dialog,
  setDialog,
  busy,
  creatingCard,
  setCreatingCard,
  card,
  program,
  brand,
  setBrand,
  amount,
  setAmount,
  payoutChains,
  chain,
  setChain,
  profile,
  asset,
  setAsset,
  quote,
  quoteError,
  balance,
  status,
  pendingPayment,
  withdraw,
  fund,
}: Props) {
  return (
    <Dialog
      open={dialog !== null}
      onOpenChange={(open) => {
        if (!busy && !open) {
          if (dialog === "issue" && creatingCard) setCreatingCard(false)
          setDialog(null)
        }
      }}
    >
      <DialogContent className="border-gray-80 bg-gray-99 dark:border-white/10 dark:bg-secondary-40 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-cryptoNight dark:text-white">
            {dialog === "issue"
              ? "Get a virtual card"
              : dialog === "topup"
                ? `Top up ••${card?.last4}`
                : `Withdraw from ••${card?.last4}`}
          </DialogTitle>
          <DialogDescription className="text-xs text-gray-30 dark:text-gray-40">
            {dialog === "withdraw"
              ? `Paid to your Kellon wallet in ${program.payout.asset} once the issuer releases the funds.`
              : "Pay from your Kellon wallet. Your card is loaded once the payment confirms."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {dialog === "issue" ? (
            <div className="flex flex-wrap gap-2">
              {program.brands.map((b) => (
                <Chip
                  key={b}
                  active={b === brand}
                  label={b}
                  onClick={() => setBrand(b)}
                />
              ))}
            </div>
          ) : null}

          <div className="relative">
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={
                dialog === "withdraw" && card?.withdrawableBalance != null
                  ? `Up to ${card.withdrawableBalance}`
                  : "0.00"
              }
              className="h-14 border-gray-80 bg-white pr-14 text-xl font-bold text-cryptoNight dark:border-white/10 dark:bg-secondary-50 dark:text-white"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-20 dark:text-gray-40">
              USD
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-20 dark:text-gray-40">
              {dialog === "withdraw" ? "Receive on" : "Pay from"}
            </p>
            <div className="flex flex-wrap gap-2">
              {(dialog === "withdraw"
                ? payoutChains
                : program.funding.chains
              ).map((c) => (
                <Chip
                  key={c}
                  active={c === chain}
                  label={CARD_CHAIN_LABELS[c] ?? c}
                  onClick={() => setChain(c)}
                />
              ))}
            </div>
            {dialog !== "withdraw" ? (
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
            ) : null}
          </div>

          <div className="space-y-1 rounded-lg bg-gray-90 p-3 text-xs dark:bg-secondary-60">
            {quote ? (
              dialog === "withdraw" ? (
                <>
                  {Number(quote.kellonFeeUsd) > 0 ? (
                    <Row label="Kellon fee" value={money(quote.kellonFeeUsd)} />
                  ) : null}
                  {Number(quote.owedUsd) > 0 ? (
                    <Row
                      label="Earlier card fees owed"
                      value={money(quote.owedUsd)}
                    />
                  ) : null}
                  <Row
                    label="You receive"
                    value={`${Number(quote.payoutUsd).toFixed(2)} ${program.payout.asset}`}
                    strong
                  />
                </>
              ) : (
                <>
                  <Row label="Loaded on card" value={money(quote.amountUsd)} />
                  <Row
                    label={
                      dialog === "issue"
                        ? "Card issuing & funding fee"
                        : "Funding fee"
                    }
                    value={money(quote.providerFeeUsd)}
                  />
                  {Number(quote.kellonFeeUsd) > 0 ? (
                    <Row label="Kellon fee" value={money(quote.kellonFeeUsd)} />
                  ) : null}
                  {Number(quote.owedUsd) > 0 ? (
                    <Row
                      label="Earlier card fees owed"
                      value={money(quote.owedUsd)}
                    />
                  ) : null}
                  <Row
                    label="You pay"
                    value={`${Number(quote.totalUsd).toFixed(2)} ${asset}`}
                    strong
                  />
                  {Number(quote.totalUsd) > balance ? (
                    <p className="pt-1 text-rose-600 dark:text-rose-400">
                      You have {balance.toFixed(2)} {asset} on{" "}
                      {CARD_CHAIN_LABELS[chain] ?? chain}.
                    </p>
                  ) : null}
                </>
              )
            ) : (
              <p className="text-gray-30 dark:text-gray-40">
                {quoteError || "Enter an amount to see the price."}
              </p>
            )}
          </div>

          {status ? (
            <p className="text-center text-xs text-gray-30 dark:text-gray-40">
              {status}
            </p>
          ) : null}

          <Button
            className="w-full"
            size="full"
            disabled={
              busy ||
              (dialog !== "withdraw" && Boolean(pendingPayment)) ||
              !quote ||
              (dialog !== "withdraw" && Number(quote.totalUsd) > balance)
            }
            onClick={() => (dialog === "withdraw" ? withdraw() : fund())}
          >
            {busy
              ? "Processing…"
              : dialog === "withdraw"
                ? "Withdraw"
                : quote
                  ? `Pay ${Number(quote.totalUsd).toFixed(2)} ${asset}`
                  : "Pay"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
