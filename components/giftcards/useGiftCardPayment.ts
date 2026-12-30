"use client"

import { useWallets } from "@privy-io/react-auth"
import type { Dispatch, SetStateAction } from "react"
import { useSmartAccount } from "@/hooks/useSmartAccount"
import { expectedSafeFor, resolveEvmSigner } from "@/lib/evm-signer"
import type { FundingOrder } from "@/services/api/cards"
import {
  giftCardsService,
  isFinalGiftOrder,
  type GiftOrder,
} from "@/services/api/giftcards"
import type { User } from "@/types/db"

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function useGiftCardPayment(
  profile: User,
  setStatus: Dispatch<SetStateAction<string>>,
) {
  const { wallets } = useWallets()
  const { getSmartAccountClient } = useSmartAccount()
  const payOrder = async (order: FundingOrder): Promise<GiftOrder> => {
    const signer = resolveEvmSigner(wallets, profile.chainAccounts)
    if (!signer)
      throw new Error(
        "Your wallet is not available on this device. Log out and back in.",
      )
    const client = await getSmartAccountClient(
      signer,
      order.payment.chain,
      expectedSafeFor(profile.chainAccounts, order.payment.chain),
    )
    if (!client?.account?.address)
      throw new Error("Your smart account is not ready for this network.")
    if (
      client.account.address.toLowerCase() !== order.payment.from.toLowerCase()
    ) {
      throw new Error(
        "This payment must come from your Kellon wallet on this network.",
      )
    }
    setStatus(`Paying ${order.payment.amount} ${order.payment.asset}…`)
    const sender = client as unknown as {
      sendTransaction: (args: Record<string, unknown>) => Promise<string>
    }
    const txHash = await sender.sendTransaction({
      account: client.account,
      calls: order.calls.map((c) => ({
        to: c.to as `0x${string}`,
        data: (c.data || "0x") as `0x${string}`,
        value: BigInt(c.value || "0"),
      })),
    })
    setStatus("Confirming your payment…")
    let op = (await giftCardsService.confirmPayment(order.operation.id, txHash))
      .data
    const started = Date.now()
    while (!isFinalGiftOrder(op.status) && Date.now() - started < 180_000) {
      setStatus(
        op.status === "AWAITING_PAYMENT"
          ? "Confirming your payment…"
          : "Getting your gift card…",
      )
      await sleep(4000)
      op = (await giftCardsService.order(op.id)).data
    }
    return op
  }

  return { payOrder }
}
