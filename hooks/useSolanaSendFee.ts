"use client"

import { useCallback, useEffect, useState } from "react"
import { transferService } from "@/services/api/transfers"
import type { SolanaSendFee } from "@/lib/solana-send-fee"

export interface SolanaRecipient {
  toAddress?: string
  recipientEmail?: string
  recipientTag?: string
}

/** What a Solana send will cost, read while the review step is open. */
export function useSolanaSendFee(
  active: boolean,
  symbol: string | undefined,
  { toAddress, recipientEmail, recipientTag }: SolanaRecipient,
) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    key: string
    fee: SolanaSendFee | null
  } | null>(null)
  const key =
    active && symbol
      ? [symbol, toAddress, recipientEmail, recipientTag, attempt].join("|")
      : null

  useEffect(() => {
    if (!key || !symbol) return
    let current = true
    transferService
      .quoteSolanaSend({ symbol, toAddress, recipientEmail, recipientTag })
      .then((response) => response.data?.fee ?? null)
      .catch((error) => {
        console.warn("Solana fee lookup failed", error)
        return null
      })
      .then((fee) => {
        if (current) setResult({ key, fee })
      })
    return () => {
      current = false
    }
  }, [key, symbol, toAddress, recipientEmail, recipientTag])

  const refresh = useCallback(() => setAttempt((n) => n + 1), [])
  const isCurrent = key !== null && result?.key === key
  return {
    fee: isCurrent ? result.fee : null,
    isLoading: key !== null && !isCurrent,
    refresh,
  }
}
