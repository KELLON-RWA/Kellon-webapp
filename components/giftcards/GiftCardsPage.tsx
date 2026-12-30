"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Gift } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useMediaQuery } from "@/hooks/use-media-query"
import {
  giftCardAmountRanges,
  giftCardAmountUpperExclusive,
  validateGiftCardAmount,
} from "@/lib/gift-card-amount"
import { Chip } from "@/components/cards/CardFlowUI"
import { GiftCardOrders } from "./GiftCardOrders"
import { GiftCardTypePicker } from "./GiftCardTypePicker"
import { GiftCardBuyForm } from "./GiftCardBuyForm"
import { GiftCardCodesDialog } from "./GiftCardCodesDialog"
import { GiftCardBuyCatalog } from "./GiftCardBuyCatalog"
import { GiftCardSellCatalog } from "./GiftCardSellCatalog"
import { GiftCardSellForm } from "./GiftCardSellForm"
import { GiftCardSaleConfirmation } from "./GiftCardSaleConfirmation"
import { useGiftCardEvidence } from "./useGiftCardEvidence"
import { useGiftCardQuotes } from "./useGiftCardQuotes"
import { useGiftCardPayment } from "./useGiftCardPayment"
import FlowStepIndicator from "@/components/wallet/shared/FlowStepIndicator"
import TransferVerificationModal from "@/components/wallet/send/TransferVerificationModal"
import { getMaxUsableBalanceForChain } from "@/components/earn/earn-utils"
import { setStickyVerificationCode } from "@/hooks/useSmartAccount"
import { beginOperation, endOperation } from "@/services/api"
import {
  findTransferVerificationRequiredError,
  transferService,
} from "@/services/api/transfers"
import { CARD_CHAIN_LABELS, type CardVerification } from "@/services/api/cards"
import {
  giftCardsService,
  type GiftCode,
  type GiftOrder,
  type GiftProduct,
} from "@/services/api/giftcards"
import type { User } from "@/types/db"

type Tab = "buy" | "sell" | "orders"
type VerificationType = CardVerification["verificationType"]
type Pending = {
  run: (verification: CardVerification) => Promise<void>
  context: "card" | "transfer"
}
const verificationTypeFor = (methods?: string[]): VerificationType =>
  methods?.includes("totp")
    ? "totp"
    : methods?.includes("sms_otp")
      ? "sms_otp"
      : "email_otp"

const ELIGIBILITY_MESSAGE: Record<string, string> = {
  KYC_REQUIRED: "Verify your identity in Settings to use gift cards.",
  COUNTRY_NOT_SUPPORTED: "Gift cards aren't available in your country yet.",
}

export default function GiftCardsPage({
  profile,
  initialTab = "buy",
  initialSale,
}: {
  profile: User
  initialTab?: Tab
  initialSale?: { categoryId: string; cardTypeId: string }
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery("(min-width: 768px)")

  const tabParam = searchParams.get("tab")
  const tab: Tab = initialSale
    ? "sell"
    : tabParam === "sell" || tabParam === "orders" || tabParam === "buy"
      ? tabParam
      : initialTab
  const setTab = (nextTab: Tab) => {
    const url = new URL(window.location.href)
    url.searchParams.set("tab", nextTab)
    window.history.pushState(null, "", url)
  }
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const { payOrder } = useGiftCardPayment(profile, setStatus)
  const [verification, setVerification] = useState<{
    type: VerificationType
    pending: Pending
  } | null>(null)

  const [search, setSearch] = useState("")
  const [product, setProduct] = useState<GiftProduct | null>(null)
  const [regionOptions, setRegionOptions] = useState<GiftProduct[]>([])
  const [regionSearch, setRegionSearch] = useState("")
  const [buyStep, setBuyStep] = useState<1 | 2>(1)
  const [unitPrice, setUnitPrice] = useState("")
  const [quantity, setQuantity] = useState(1)
  const [chain, setChain] = useState("base")
  const [asset, setAsset] = useState("USDC")

  const [categoryId, setCategoryId] = useState(initialSale?.categoryId ?? "")
  const [cardTypeOpen, setCardTypeOpen] = useState(false)
  const [cardTypeSearch, setCardTypeSearch] = useState("")
  const [sellSearch, setSellSearch] = useState("")
  const [cardTypeId, setCardTypeId] = useState(initialSale?.cardTypeId ?? "")
  const [sellAmount, setSellAmount] = useState("")
  const [payoutChain, setPayoutChain] = useState("")
  const [saleAttempted, setSaleAttempted] = useState(false)
  const [amountTouched, setAmountTouched] = useState(false)
  const [submittedSale, setSubmittedSale] = useState<{
    order: GiftOrder
    cardName: string
    cardValue: string
    estimatedPayout: string
  } | null>(null)

  const [codes, setCodes] = useState<{
    order: GiftOrder
    codes: GiftCode[]
  } | null>(null)

  const programQuery = useQuery({
    queryKey: ["giftcards-program"],
    queryFn: async () => (await giftCardsService.getProgram()).data,
  })
  const program = programQuery.data
  const usable = Boolean(program?.enabled && !program.eligibility)

  const productsQuery = useQuery({
    queryKey: ["giftcards-products"],
    queryFn: async () => (await giftCardsService.products()).data,
    enabled: usable && program?.buyEnabled && tab === "buy",
  })
  const categoriesQuery = useQuery({
    queryKey: ["giftcards-categories"],
    queryFn: async () => (await giftCardsService.sellCategories()).data,
    enabled: usable && program?.sellEnabled && tab === "sell",
  })
  const cardTypesQuery = useQuery({
    queryKey: ["giftcards-card-types", categoryId],
    queryFn: async () =>
      (await giftCardsService.sellCardTypes(categoryId)).data,
    enabled: Boolean(usable && categoryId),
  })
  const ordersQuery = useQuery({
    queryKey: ["giftcards-orders"],
    queryFn: async () => (await giftCardsService.orders()).data,
    enabled: usable,
  })

  const products = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (productsQuery.data ?? []).filter(
      (p) => !term || p.title.toLowerCase().includes(term),
    )
  }, [productsQuery.data, search])
  const displayedProducts = products.filter((item, index) => {
    const variants = products.filter(
      (candidate) =>
        candidate.title.trim().toLowerCase() ===
          item.title.trim().toLowerCase() && candidate.country,
    )
    if (
      new Set(variants.map((candidate) => candidate.country?.toUpperCase()))
        .size < 2
    )
      return true
    return (
      products.findIndex(
        (candidate) =>
          candidate.title.trim().toLowerCase() ===
          item.title.trim().toLowerCase(),
      ) === index
    )
  })
  const cardType = cardTypesQuery.data?.find((t) => t.id === cardTypeId) ?? null
  const cardForm = cardType?.form?.trim().toLowerCase() ?? ""
  const isPhysicalCard = cardForm === "physical"
  const isElectronicCard = /^(e-?code|e-?card|electronic|digital)$/.test(
    cardForm,
  )
  const receiptRequired =
    isPhysicalCard &&
    /\b(?:cash|debit|credit)\s+receipt\b/i.test(cardType?.name ?? "") &&
    !/\b(?:no|without)\s+(?:(?:cash|debit|credit)\s+)?receipt\b/i.test(
      cardType?.name ?? "",
    )
  const amountNumber = Number(sellAmount)
  const amountError = validateGiftCardAmount(sellAmount, cardType)
  const showAmountError = Boolean(
    amountError && (saleAttempted || amountTouched || sellAmount.trim()),
  )
  const amountRanges = cardType ? giftCardAmountRanges(cardType.name) : []
  const amountUpperExclusive = cardType
    ? giftCardAmountUpperExclusive(cardType.name)
    : null
  const amountHint = cardType
    ? amountRanges.length
      ? `Accepted: ${amountRanges.map((range) => `${range.min}–${range.max}`).join(" or ")} ${cardType.currency}`
      : [
          cardType.minAmount != null ? `Min ${cardType.minAmount}` : "",
          cardType.maxAmount != null ? `Max ${cardType.maxAmount}` : "",
          amountUpperExclusive != null ? `Below ${amountUpperExclusive}` : "",
        ]
          .filter(Boolean)
          .join(" · ") +
        (cardType.minAmount != null ||
        cardType.maxAmount != null ||
        amountUpperExclusive != null
          ? ` ${cardType.currency}`
          : "")
    : ""
  const {
    images,
    setImages,
    uploadingEvidence,
    evidenceConfirmed,
    setEvidenceConfirmed,
    code,
    setCode,
    evidenceError,
    addImages,
  } = useGiftCardEvidence({ isPhysicalCard, isElectronicCard, receiptRequired })
  const saleStep =
    searchParams.get("step") === "review" && !amountError && !evidenceError
      ? 2
      : 1
  const setSaleStep = (step: 1 | 2) => {
    const url = new URL(window.location.href)
    if (step === 2) url.searchParams.set("step", "review")
    else url.searchParams.delete("step")
    window.history.pushState(null, "", url)
  }
  useEffect(() => {
    if (!initialSale || searchParams.get("step") !== "review" || saleStep === 2)
      return
    const url = new URL(window.location.href)
    url.searchParams.delete("step")
    window.history.replaceState(null, "", url)
  }, [initialSale, searchParams, saleStep])
  const payoutError =
    !payoutChain || !program?.payout.chains.includes(payoutChain)
      ? "Select a payout network."
      : ""
  const categories = (categoriesQuery.data ?? []).filter((category) =>
    category.name.toLowerCase().includes(sellSearch.trim().toLowerCase()),
  )
  const selectedCategory = categoriesQuery.data?.find(
    (category) => category.id === categoryId,
  )
  const continueSale = (typeId: string) => {
    const params = new URLSearchParams({ category: categoryId, type: typeId })
    setCardTypeOpen(false)
    router.push(`/cards/gift-cards/sell?${params.toString()}`)
  }

  useEffect(() => {
    if (!program) return
    setChain((c) =>
      program.funding.chains.includes(c)
        ? c
        : (program.funding.chains[0] ?? "base"),
    )
    setAsset((a) =>
      program.funding.assets.includes(a)
        ? a
        : (program.funding.assets[0] ?? "USDC"),
    )
    setPayoutChain((c) =>
      program.payout.chains.includes(c) ? c : (program.payout.chains[0] ?? ""),
    )
  }, [program])

  const { buyQuote, sellQuote, quoteError } = useGiftCardQuotes({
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
  })

  const refresh = () =>
    queryClient.invalidateQueries({
      predicate: (q) => String(q.queryKey[0]).startsWith("giftcards-"),
    })

  const challenge = (error: unknown, pending: Pending): boolean => {
    const mfa = findTransferVerificationRequiredError(error)
    if (!mfa) return false
    setVerification({
      type: verificationTypeFor(mfa.availableMethods),
      pending,
    })
    return true
  }

  const guarded = async (
    run: (v?: CardVerification) => Promise<void>,
    v?: CardVerification,
  ) => {
    setBusy(true)
    try {
      await run(v)
      setVerification(null)
    } catch (error) {
      if (
        !challenge(error, {
          run: (next) => guarded(run, next),
          context: "card",
        })
      ) {
        toast.error(
          error instanceof Error ? error.message : "Something went wrong",
        )
      }
    } finally {
      setBusy(false)
    }
  }

  const buy = async (transferVerification?: CardVerification) => {
    if (!product || !buyQuote) return
    const balance = getMaxUsableBalanceForChain(profile, asset, chain)
    if (Number(buyQuote.totalUsd) > balance) {
      toast.error(
        `You need ${Number(buyQuote.totalUsd).toFixed(2)} ${asset} on ${CARD_CHAIN_LABELS[chain] ?? chain}.`,
      )
      return
    }
    setBusy(true)
    beginOperation(Boolean(transferVerification))
    setStickyVerificationCode(
      transferVerification
        ? {
            type: transferVerification.verificationType,
            code: transferVerification.verificationCode,
          }
        : null,
    )
    try {
      setStatus("Preparing…")
      const order = (
        await giftCardsService.buy({
          sku: product.sku,
          unitPrice: Number(unitPrice),
          quantity,
          chain,
          asset,
        })
      ).data
      const op = await payOrder(order)
      endOperation()
      if (op.status === "COMPLETED")
        toast.success("Your gift card is ready. Open it under My orders.")
      else if (
        op.status === "REFUNDED" ||
        op.status === "PAYOUT_PENDING" ||
        op.status === "PAYOUT_SENT"
      )
        toast.error(
          "The gift card couldn't be bought; your payment is being refunded.",
        )
      else if (op.status === "FAILED" || op.status === "EXPIRED")
        toast.error(op.error || "This order did not go through.")
      else
        toast.success(
          "Payment confirmed. We'll notify you when your gift card is ready.",
        )
      setProduct(null)
      setVerification(null)
      setTab("orders")
      refresh()
    } catch (error) {
      endOperation()
      if (!challenge(error, { run: (v) => buy(v), context: "transfer" }))
        toast.error(error instanceof Error ? error.message : "Payment failed")
    } finally {
      setStickyVerificationCode(null)
      setBusy(false)
      setStatus("")
    }
  }

  const sell = () => {
    setSaleAttempted(true)
    if (
      !cardType ||
      uploadingEvidence ||
      amountError ||
      evidenceError ||
      payoutError ||
      !sellQuote ||
      Number(sellQuote.amount) !== amountNumber ||
      sellQuote.cardType.id !== cardTypeId ||
      sellQuote.payoutChain !== payoutChain
    )
      return
    return guarded(async (v) => {
      const response = await giftCardsService.sell(
        {
          categoryId,
          cardTypeId,
          amount: Number(sellAmount),
          payoutChain: payoutChain || undefined,
          images: images.map((i) => i.uri),
          comments: code.trim() || undefined,
        },
        v,
      )
      setSubmittedSale({
        order: response.data,
        cardName: response.data.giftCard.title ?? cardType.name,
        cardValue: `${sellAmount} ${cardType.currency}`,
        estimatedPayout: `${Number(sellQuote.estimatedPayoutUsd).toFixed(2)} ${sellQuote.payoutAsset}`,
      })
      setImages([])
      setEvidenceConfirmed(false)
      setCode("")
      setSellAmount("")
      setCardTypeOpen(false)
      refresh()
    })
  }

  const showCodes = (order: GiftOrder) =>
    guarded(async (v) => {
      setCodes({
        order,
        codes: (await giftCardsService.codes(order.id, v)).data,
      })
    })

  if (submittedSale) {
    return (
      <GiftCardSaleConfirmation
        {...submittedSale}
        onViewOrder={() =>
          router.push(
            `/cards/gift-cards?tab=orders&order=${encodeURIComponent(submittedSale.order.id)}`,
          )
        }
        onSellAnother={() => {
          if (initialSale) router.push("/cards/gift-cards?tab=sell")
          else {
            setSubmittedSale(null)
            setSaleAttempted(false)
            setAmountTouched(false)
            setTab("sell")
          }
        }}
      />
    )
  }

  if (programQuery.isLoading) {
    return (
      <section
        className="space-y-8"
        role="status"
        aria-label="Loading gift cards"
      >
        <div
          className="mx-auto flex w-full max-w-xs items-center gap-3"
          aria-hidden="true"
        >
          <Skeleton className="size-6 shrink-0 rounded-full" />
          <Skeleton className="h-1 flex-1" />
          <Skeleton className="size-6 shrink-0 rounded-full" />
          <Skeleton className="h-1 flex-1" />
          <Skeleton className="size-6 shrink-0 rounded-full" />
        </div>
        {initialSale ? (
          <div
            className="space-y-5 rounded-2xl border border-gray-80 p-6 dark:border-white/10"
            aria-hidden="true"
          >
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : (
          <div className="space-y-4" aria-hidden="true">
            <div className="flex gap-2">
              <Skeleton className="h-9 w-16 rounded-full" />
              <Skeleton className="h-9 w-16 rounded-full" />
              <Skeleton className="h-9 w-24 rounded-full" />
            </div>
            <Skeleton className="h-11 w-full" />
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="space-y-3">
                  <Skeleton className="aspect-[1.45] w-full rounded-none" />
                  <Skeleton className="mx-auto h-4 w-2/3" />
                </div>
              ))}
            </div>
          </div>
        )}
        <span className="sr-only">Loading gift cards</span>
      </section>
    )
  }

  if (!program?.enabled || program.eligibility) {
    return (
      <section className="mx-auto max-w-xl space-y-4 py-10 text-center">
        <Gift className="mx-auto size-10 text-primary-50" />
        <p className="text-sm text-gray-30 dark:text-gray-40">
          {program?.eligibility
            ? (ELIGIBILITY_MESSAGE[program.eligibility] ??
              "Gift cards aren't available for your account yet.")
            : "Gift cards are coming soon."}
        </p>
      </section>
    )
  }

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: "buy", label: "Buy", show: program.buyEnabled },
    { key: "sell", label: "Sell", show: program.sellEnabled },
    { key: "orders", label: "My orders", show: true },
  ]

  return (
    <section className="space-y-6">
      {!initialSale && tab === "buy" ? (
        <div aria-label={`Step ${product ? buyStep + 1 : 1} of 3`}>
          <FlowStepIndicator
            currentStep={product ? buyStep : 0}
            totalSteps={3}
          />
        </div>
      ) : null}
      {tab === "sell" ? (
        <div aria-label={`Step ${initialSale ? saleStep + 1 : 1} of 3`}>
          <FlowStepIndicator
            currentStep={initialSale ? saleStep : 0}
            totalSteps={3}
          />
        </div>
      ) : null}
      {!initialSale && !product ? (
        <div className="flex gap-2">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <Chip
                key={t.key}
                active={tab === t.key}
                label={t.label}
                onClick={() => setTab(t.key)}
              />
            ))}
        </div>
      ) : null}

      <GiftCardBuyCatalog
        tab={tab}
        product={product}
        setProduct={setProduct}
        search={search}
        setSearch={setSearch}
        productsQuery={productsQuery}
        products={products}
        displayedProducts={displayedProducts}
        regionOptions={regionOptions}
        setRegionOptions={setRegionOptions}
        regionSearch={regionSearch}
        setRegionSearch={setRegionSearch}
        setBuyStep={setBuyStep}
      />

      {tab === "sell" && (
        <div className="space-y-6">
          <GiftCardSellCatalog
            initialSale={initialSale}
            sellSearch={sellSearch}
            setSellSearch={setSellSearch}
            categories={categories}
            categoryId={categoryId}
            setCategoryId={setCategoryId}
            setCardTypeId={setCardTypeId}
            setCardTypeSearch={setCardTypeSearch}
            setCardTypeOpen={setCardTypeOpen}
            categoriesQuery={categoriesQuery}
          />
          {initialSale && cardTypesQuery.isError ? (
            <div role="alert" className="space-y-3 text-sm">
              <p>Couldn’t load card details.</p>
              <Button
                type="button"
                variant="flowSecondary"
                onClick={() => cardTypesQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : null}
          {initialSale && cardTypesQuery.isSuccess && !cardType ? (
            <p role="alert" className="text-sm text-gray-30 dark:text-gray-40">
              This card type is unavailable. Go back and select another card.
            </p>
          ) : null}
          {initialSale && cardType ? (
            <GiftCardSellForm
              cardType={cardType}
              selectedCategory={selectedCategory}
              saleStep={saleStep}
              setSaleStep={setSaleStep}
              setSaleAttempted={setSaleAttempted}
              setAmountTouched={setAmountTouched}
              amountError={amountError}
              amountHint={amountHint}
              showAmountError={showAmountError}
              sellAmount={sellAmount}
              setSellAmount={setSellAmount}
              busy={busy}
              sell={sell}
              evidence={{
                isPhysicalCard,
                isElectronicCard,
                receiptRequired,
                uploadingEvidence,
                images,
                setImages,
                addImages,
                code,
                setCode,
                saleAttempted,
                evidenceError,
                evidenceConfirmed,
                setEvidenceConfirmed,
              }}
              review={{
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
              }}
            />
          ) : null}
        </div>
      )}

      {tab === "orders" ? (
        <GiftCardOrders
          ordersQuery={ordersQuery}
          busy={busy}
          showCodes={showCodes}
          selectedOrderId={searchParams.get("order")}
        />
      ) : null}

      <GiftCardTypePicker
        isDesktop={isDesktop}
        cardTypeOpen={cardTypeOpen}
        setCardTypeOpen={setCardTypeOpen}
        selectedCategory={selectedCategory}
        cardTypesQuery={cardTypesQuery}
        cardTypeSearch={cardTypeSearch}
        setCardTypeSearch={setCardTypeSearch}
        cardTypeId={cardTypeId}
        continueSale={continueSale}
      />

      <GiftCardBuyForm
        product={product}
        setProduct={setProduct}
        buyStep={buyStep}
        setBuyStep={setBuyStep}
        unitPrice={unitPrice}
        setUnitPrice={setUnitPrice}
        quantity={quantity}
        setQuantity={setQuantity}
        program={program}
        chain={chain}
        setChain={setChain}
        profile={profile}
        asset={asset}
        setAsset={setAsset}
        buyQuote={buyQuote}
        quoteError={quoteError}
        status={status}
        busy={busy}
        buy={buy}
      />

      <GiftCardCodesDialog codes={codes} setCodes={setCodes} />

      <TransferVerificationModal
        isOpen={Boolean(verification)}
        isSubmitting={busy}
        verificationType={verification?.type ?? "email_otp"}
        onClose={() => setVerification(null)}
        title="Confirm it's you"
        actionNoun="gift card action"
        description={
          verification?.type === "totp"
            ? "Enter the code from your authenticator app."
            : "Enter the one-time code we sent you."
        }
        onResend={() =>
          transferService
            .requestOTP(
              verification?.pending.context === "transfer"
                ? "transfer"
                : "card",
              "email",
            )
            .then(() => toast.success("Code sent"))
            .catch(() => toast.error("Could not send a code"))
        }
        otpSent
        onSubmit={(c) =>
          verification?.pending.run({
            verificationCode: c,
            verificationType: verification.type,
          })
        }
      />
    </section>
  )
}
