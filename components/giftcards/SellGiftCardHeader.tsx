"use client"

import { useRouter } from "next/navigation"
import FlowHeader from "@/components/wallet/shared/FlowHeader"

export default function SellGiftCardHeader() {
  const router = useRouter()

  return (
    <FlowHeader
      title="Sell gift card"
      backLabel="Go back"
      onBack={() => {
        if (
          new URLSearchParams(window.location.search).get("step") === "review"
        ) {
          window.history.back()
        } else {
          router.push("/cards/gift-cards?tab=sell")
        }
      }}
    />
  )
}
