"use client"

import { useEffect, useState, type Dispatch, type SetStateAction } from "react"
import {
  giftCardsService,
  type GiftProduct,
  type GiftSellCardType,
  type GiftBuyQuote,
  type GiftSellQuote,
} from "@/services/api/giftcards"

type Props = {
  product: GiftProduct | null
  unitPrice: string
  setUnitPrice: Dispatch<SetStateAction<string>>
  quantity: number
  setQuantity: Dispatch<SetStateAction<number>>
  chain: string
  asset: string
  categoryId: string
  cardTypeId: string
  cardType: GiftSellCardType | null
  amountError: string
  sellAmount: string
  payoutChain: string
}
export function useGiftCardQuotes({
  product,
  unitPrice,
  setUnitPrice,
  quantity,
  setQuantity,
  chain,
  asset,
  categoryId,
  cardTypeId,
  cardType,
  amountError,
  sellAmount,
  payoutChain,
}: Props) {
  const [buyQuote, setBuyQuote] = useState<GiftBuyQuote | null>(null)
  const [sellQuote, setSellQuote] = useState<GiftSellQuote | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)

  useEffect(() => {
    setUnitPrice("")
    setQuantity(1)
  }, [product, setUnitPrice, setQuantity])

  useEffect(() => {
    const price = Number(unitPrice)
    if (!product || !(price > 0)) {
      setBuyQuote(null)
      return
    }
    setBuyQuote(null)
    let live = true
    const timer = setTimeout(() => {
      giftCardsService
        .quoteBuy({
          sku: product.sku,
          unitPrice: price,
          quantity,
          chain,
          asset,
        })
        .then((res) => live && (setBuyQuote(res.data), setQuoteError(null)))
        .catch(
          (error: Error) =>
            live && (setBuyQuote(null), setQuoteError(error.message)),
        )
    }, 400)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [product, unitPrice, quantity, chain, asset])

  useEffect(() => {
    const amount = Number(sellAmount)
    if (
      !categoryId ||
      !cardTypeId ||
      !cardType ||
      amountError ||
      !payoutChain
    ) {
      setSellQuote(null)
      return
    }
    setSellQuote(null)
    let live = true
    const timer = setTimeout(() => {
      giftCardsService
        .quoteSell({
          categoryId,
          cardTypeId,
          amount,
          payoutChain: payoutChain || undefined,
        })
        .then((res) => live && (setSellQuote(res.data), setQuoteError(null)))
        .catch(
          (error: Error) =>
            live && (setSellQuote(null), setQuoteError(error.message)),
        )
    }, 400)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [categoryId, cardTypeId, cardType, amountError, sellAmount, payoutChain])

  return { buyQuote, sellQuote, quoteError }
}
