"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useWallets } from "@privy-io/react-auth"
import { CreditCard, ArrowRight, ArrowLeft } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { CardsSkeleton } from "./CardDisplay"
import {
  CardHolderSetup,
  holderFormSchema,
  CARD_COUNTRY_STATES,
  type HolderFormValues,
} from "./CardHolderSetup"
import { VirtualCardList } from "./VirtualCardList"
import { VirtualCardDetails } from "./VirtualCardDetails"
import { CardFundingDialog } from "./CardFundingDialog"
import { money } from "./CardFlowUI"
import TransferVerificationModal from "@/components/wallet/send/TransferVerificationModal"
import { KycDialog } from "@/components/kyc/KycDialog"
import { kycService } from "@/services/api/kyc"
import { getMaxUsableBalanceForChain } from "@/components/earn/earn-utils"
import {
  useSmartAccount,
  setStickyVerificationCode,
} from "@/hooks/useSmartAccount"
import { expectedSafeFor, resolveEvmSigner } from "@/lib/evm-signer"
import { beginOperation, endOperation } from "@/services/api"
import {
  findTransferVerificationRequiredError,
  transferService,
} from "@/services/api/transfers"
import {
  CARD_CHAIN_LABELS,
  cardsService,
  isFinalCardOperation,
  type CardOperation,
  type CardProgram,
  type CardQuote,
  type CardSecrets,
  type CardVerification,
  type FundingOrder,
} from "@/services/api/cards"
import type { User } from "@/types/db"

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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export default function CardsPage({ profile }: { profile: User }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { wallets } = useWallets()
  const { getSmartAccountClient } = useSmartAccount()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const creatingCard = searchParams.get("view") === "create"
  const setCreatingCard = (creating: boolean, replace = false) => {
    const params = new URLSearchParams(searchParams.toString())
    if (creating) params.set("view", "create")
    else params.delete("view")
    const query = params.toString()
    const destination = query ? `${pathname}?${query}` : pathname
    if (replace) router.replace(destination, { scroll: false })
    else router.push(destination, { scroll: false })
  }
  const [secrets, setSecrets] = useState<CardSecrets | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [identityRequired, setIdentityRequired] = useState(false)
  const [identityDialogOpen, setIdentityDialogOpen] = useState(false)
  const [identityDetailsSaved, setIdentityDetailsSaved] = useState(false)
  const pendingPaymentKey = `kellon-card-payment:${profile.id}`
  const [pendingPayment, setPendingPayment] = useState<{
    operationId: string
    txHash: string
  } | null>(null)
  const [dialog, setDialog] = useState<"issue" | "topup" | "withdraw" | null>(
    null,
  )
  const [verification, setVerification] = useState<{
    type: VerificationType
    pending: Pending
  } | null>(null)

  const holderForm = useForm<HolderFormValues>({
    resolver: zodResolver(holderFormSchema),
    defaultValues: {
      line1: "",
      city: "",
      state: "",
      zipCode: "",
      country: "NG",
      phone: "",
    },
  })
  const holderCountry = holderForm.watch("country")
  const [brand, setBrand] = useState("Mastercard")
  const [amount, setAmount] = useState("20")
  const [chain, setChain] = useState("base")
  const [asset, setAsset] = useState("USDC")
  const [quote, setQuote] = useState<CardQuote | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)

  const programQuery = useQuery({
    queryKey: ["cards-program"],
    queryFn: async () => (await cardsService.getProgram()).data,
    retry: 1,
  })
  const program: CardProgram | undefined = programQuery.data
  const holder = program?.holder ?? null
  const approved = holder?.status === "APPROVED"
  const kycProfileQuery = useQuery({
    queryKey: ["card-holder-kyc-profile", profile.id],
    queryFn: async () => (await kycService.getProfile()).data.profile,
    enabled: Boolean(creatingCard && program?.enabled && !approved),
    retry: 1,
  })

  useEffect(() => {
    const phone = kycProfileQuery.data?.phoneE164
    if (phone && !holderForm.getFieldState("phone").isDirty) {
      holderForm.setValue("phone", phone)
    }
  }, [holderForm, kycProfileQuery.data?.phoneE164])

  const cardsQuery = useQuery({
    queryKey: ["cards-list"],
    queryFn: async () => (await cardsService.list()).data,
    enabled: Boolean(program?.enabled),
  })
  const operationsQuery = useQuery({
    queryKey: ["cards-operations"],
    queryFn: async () => (await cardsService.listOperations()).data,
    enabled: Boolean(program?.enabled && approved),
    refetchInterval: (query) =>
      query.state.data?.some(
        (operation) => !isFinalCardOperation(operation.status),
      )
        ? 10_000
        : false,
  })
  const cards = useMemo(
    () => (cardsQuery.data ?? []).filter((c) => c.status !== "TERMINATED"),
    [cardsQuery.data],
  )
  const selected = cards.find((c) => c.id === selectedId) ?? null

  const detailQuery = useQuery({
    queryKey: ["cards-detail", selected?.id],
    queryFn: async () => (await cardsService.get(selected!.id)).data,
    enabled: Boolean(selected),
  })
  const activityQuery = useQuery({
    queryKey: ["cards-activity", selected?.id],
    queryFn: async () => (await cardsService.activity(selected!.id)).data,
    enabled: Boolean(selected),
  })
  const card = detailQuery.data ?? selected

  useEffect(() => {
    if (!program) return
    setBrand(program.defaultBrand)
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
    const initialAddress = holder?.address
    const initialValues = {
      line1: initialAddress?.line1 ?? "",
      city: initialAddress?.city ?? "",
      state: initialAddress?.state ?? "",
      zipCode: initialAddress?.zipCode ?? "",
      country: initialAddress?.country ?? program.countries[0] ?? "NG",
    }
    for (const key of Object.keys(
      initialValues,
    ) as (keyof typeof initialValues)[]) {
      if (!holderForm.getFieldState(key).isDirty)
        holderForm.setValue(key, initialValues[key])
    }
  }, [program, holder, holderForm])

  useEffect(() => setSecrets(null), [selected?.id])

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(pendingPaymentKey)
      if (saved) {
        const pending = JSON.parse(saved)
        if (
          typeof pending.operationId === "string" &&
          typeof pending.txHash === "string"
        )
          setPendingPayment(pending)
      }
    } catch {
      /* Storage can be unavailable. */
    }
  }, [pendingPaymentKey])

  useEffect(() => {
    if (!secrets) return
    const timeout = window.setTimeout(() => setSecrets(null), 60_000)
    const hide = () => {
      if (document.hidden) setSecrets(null)
    }
    document.addEventListener("visibilitychange", hide)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener("visibilitychange", hide)
    }
  }, [secrets])

  const fundingType =
    dialog === "issue"
      ? "ISSUE"
      : dialog === "topup"
        ? "TOPUP"
        : dialog === "withdraw"
          ? "WITHDRAW"
          : null
  const payoutChains = useMemo(() => program?.payout.chains ?? [], [program])
  useEffect(() => {
    if (
      dialog === "withdraw" &&
      payoutChains.length &&
      !payoutChains.includes(chain)
    )
      setChain(payoutChains[0])
  }, [dialog, payoutChains, chain])

  useEffect(() => {
    const value = Number(amount)
    setQuote(null)
    setQuoteError(null)
    if (!fundingType || !(value > 0)) {
      setQuote(null)
      return
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) {
      setQuoteError("Enter an amount with at most two decimal places.")
      return
    }
    let live = true
    const timer = setTimeout(() => {
      cardsService
        .quote({
          type: fundingType,
          amount: value,
          chain,
          asset: fundingType === "WITHDRAW" ? undefined : asset,
        })
        .then((res) => live && (setQuote(res.data), setQuoteError(null)))
        .catch(
          (error: Error) =>
            live && (setQuote(null), setQuoteError(error.message)),
        )
    }, 400)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [fundingType, amount, chain, asset])

  const balance = getMaxUsableBalanceForChain(profile, asset, chain)
  const refresh = () =>
    queryClient.invalidateQueries({
      predicate: (q) => String(q.queryKey[0]).startsWith("cards-"),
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

  const runGuarded = async (
    run: (v?: CardVerification) => Promise<void>,
    verificationArg?: CardVerification,
  ) => {
    setBusy(true)
    beginOperation(Boolean(verificationArg))
    try {
      await run(verificationArg)
      setVerification(null)
      endOperation()
    } catch (error) {
      if (
        !challenge(error, { run: (v) => runGuarded(run, v), context: "card" })
      ) {
        endOperation()
        toast.error(
          error instanceof Error ? error.message : "Something went wrong",
        )
      }
    } finally {
      setBusy(false)
    }
  }

  const submitHolder = async ({ phone, ...address }: HolderFormValues) => {
    if (!program?.countries.includes(address.country)) {
      holderForm.setError("country", { message: "Select a supported country." })
      return
    }
    const states = CARD_COUNTRY_STATES[address.country]
    if (states && !states.includes(address.state)) {
      holderForm.setError("state", {
        message: "Select a valid state for this country.",
      })
      return
    }
    setBusy(true)
    try {
      const next = (await cardsService.submitHolder(address, phone.trim())).data
      if (next.verificationLink)
        window.open(next.verificationLink, "_blank", "noopener")
      else if (next.status === "PENDING")
        toast.success("Submitted. We'll notify you when you're approved.")
      await programQuery.refetch()
    } catch (error) {
      const code = (error as { code?: string }).code
      if (code === "KYC_REQUIRED") {
        setIdentityRequired(true)
        setIdentityDetailsSaved(false)
      } else if (code === "PHONE_REQUIRED") {
        holderForm.setError(
          "phone",
          { message: "A phone number is required for a card." },
          { shouldFocus: true },
        )
      } else {
        toast.error(error instanceof Error ? error.message : "Could not submit")
      }
    } finally {
      setBusy(false)
    }
  }

  const payOrder = async (order: FundingOrder): Promise<CardOperation> => {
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
    const pending = { operationId: order.operation.id, txHash }
    setPendingPayment(pending)
    try {
      sessionStorage.setItem(pendingPaymentKey, JSON.stringify(pending))
    } catch {
      /* Keep the payment in memory. */
    }
    setStatus("Confirming your payment…")
    let op = (await cardsService.confirmPayment(order.operation.id, txHash))
      .data
    setPendingPayment(null)
    try {
      sessionStorage.removeItem(pendingPaymentKey)
    } catch {
      /* No stored recovery record. */
    }
    const started = Date.now()
    while (!isFinalCardOperation(op.status) && Date.now() - started < 180_000) {
      setStatus(
        op.status === "AWAITING_PAYMENT"
          ? "Confirming your payment…"
          : order.operation.type === "ISSUE"
            ? "Creating your card…"
            : "Loading your card…",
      )
      await sleep(4000)
      try {
        op = (await cardsService.getOperation(op.id)).data
      } catch {
        // The payment is already reported; never ask the user to pay again.
        break
      }
    }
    return op
  }

  const fund = async (transferVerification?: CardVerification) => {
    if (!quote || !program || pendingPayment) return
    if (Number(quote.totalUsd) > balance) {
      toast.error(
        `You need ${Number(quote.totalUsd).toFixed(2)} ${asset} on ${CARD_CHAIN_LABELS[chain] ?? chain}.`,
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
      const value = Number(amount)
      const order =
        dialog === "issue"
          ? (await cardsService.issue({ amount: value, chain, asset, brand }))
              .data
          : (
              await cardsService.topUp(selected!.id, {
                amount: value,
                chain,
                asset,
              })
            ).data
      const op = await payOrder(order)
      endOperation()
      if (op.status === "COMPLETED") {
        toast.success(
          op.type === "ISSUE"
            ? "Your card is ready."
            : `$${op.amountUsd} added to your card.`,
        )
        if (op.cardId) {
          setSelectedId(op.cardId)
        }
      } else if (
        op.status === "PAYOUT_PENDING" ||
        op.status === "PAYOUT_SENT"
      ) {
        toast.error(
          "The card could not be completed; your payment is being refunded.",
        )
      } else if (op.status === "NEEDS_REVIEW") {
        toast.error(
          "Your payment arrived but needs a manual check. Support will finish it or refund you.",
        )
      } else if (op.status === "FAILED" || op.status === "EXPIRED") {
        toast.error(op.error || "This order did not go through.")
      } else {
        toast.success(
          "Payment confirmed. We'll notify you when the card is ready.",
        )
      }
      if (dialog === "issue" && creatingCard) setCreatingCard(false, true)
      setDialog(null)
      setVerification(null)
      refresh()
    } catch (error) {
      if (!challenge(error, { run: (v) => fund(v), context: "transfer" })) {
        endOperation()
        toast.error(
          "Unable to complete the card payment. If payment was sent, retry its confirmation above before paying again.",
        )
      }
    } finally {
      setStickyVerificationCode(null)
      setBusy(false)
      setStatus("")
    }
  }

  const withdraw = () =>
    runGuarded(async (v) => {
      const op = (
        await cardsService.withdraw(
          selected!.id,
          { amount: Number(amount), chain },
          v,
        )
      ).data
      toast.success(
        `${money(op.payoutUsd)} ${op.asset} will reach your wallet on ${CARD_CHAIN_LABELS[chain] ?? chain} once the card network releases it.`,
      )
      setDialog(null)
      refresh()
    })

  const reveal = () =>
    secrets
      ? setSecrets(null)
      : runGuarded(async (v) =>
          setSecrets((await cardsService.reveal(selected!.id, v)).data),
        )

  const toggleFreeze = () =>
    runGuarded(async (v) => {
      if (card?.status === "FROZEN")
        await cardsService.unfreeze(selected!.id, v)
      else await cardsService.freeze(selected!.id)
      refresh()
    })

  const closeCard = () => {
    if (
      !window.confirm(
        `Close the card ending ${card?.last4}? This can't be undone. Withdraw the balance first. ${program?.pricing ? `A $${program.pricing.terminationFee} closing fee applies.` : "A closing fee may apply."}`,
      )
    )
      return
    runGuarded(async (v) => {
      await cardsService.terminate(selected!.id, v)
      toast.success("Card closed.")
      setSelectedId(null)
      refresh()
    })
  }

  const openDialog = (kind: "issue" | "topup" | "withdraw") => {
    setAmount(
      kind === "withdraw"
        ? ""
        : String(
            Math.max(
              program?.limits.minFundingUsd ?? 5,
              kind === "issue" ? 10 : 20,
            ),
          ),
    )
    setQuote(null)
    setDialog(kind)
  }

  const startCardCreation = () => {
    if (!program?.issuanceEnabled || pendingPayment) return
    setSelectedId(null)
    setCreatingCard(true)
  }

  useEffect(() => {
    if (
      creatingCard &&
      approved &&
      program?.issuanceEnabled &&
      !pendingPayment
    ) {
      setAmount(String(Math.max(program.limits.minFundingUsd ?? 5, 10)))
      setQuote(null)
      setDialog("issue")
    } else if (!creatingCard) {
      setDialog((current) => (current === "issue" ? null : current))
    }
  }, [
    creatingCard,
    approved,
    program?.issuanceEnabled,
    program?.limits.minFundingUsd,
    pendingPayment,
  ])

  if (programQuery.isLoading) {
    return <CardsSkeleton />
  }

  if (programQuery.isError) {
    return (
      <section className="mx-auto max-w-xl space-y-4 py-16 text-center">
        <h1 className="text-xl font-bold">Cards unavailable</h1>
        <p>We couldn’t load your card information. Please try again.</p>
        <Button onClick={() => programQuery.refetch()}>Try again</Button>
      </section>
    )
  }

  if (!program?.enabled) {
    return (
      <section className="mx-auto max-w-xl space-y-6 py-16 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50/10 text-primary-50">
          <CreditCard className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-cryptoNight dark:text-white sm:text-3xl">
            Virtual Dollar Cards Coming Soon
          </h1>
          <p className="mx-auto max-w-md text-sm text-gray-30 dark:text-gray-40">
            We are currently polishing the cards experience. You will soon be
            able to spend USDC and USDT worldwide anywhere Visa and Mastercard
            are accepted, topped up straight from your Kellon wallet.
          </p>
        </div>
        <div className="flex justify-center gap-3 pt-2">
          <Button asChild>
            <Link href="/">Back to Home</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/earn">Explore Earn</Link>
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-6 md:space-y-8">
      {pendingPayment ? (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-amber-500/40 p-4 text-sm"
        >
          <p>
            A card payment was sent but its confirmation is still pending. Retry
            confirmation before starting another card payment.
          </p>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await cardsService.confirmPayment(
                  pendingPayment.operationId,
                  pendingPayment.txHash,
                )
                setPendingPayment(null)
                try {
                  sessionStorage.removeItem(pendingPaymentKey)
                } catch {}
                toast.success(
                  "Payment confirmation submitted. Your card order is being processed.",
                )
                refresh()
              } catch {
                toast.error(
                  "Couldn’t confirm the payment yet. Please try again.",
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            Retry confirmation
          </Button>
        </div>
      ) : null}
      {approved && operationsQuery.data?.length ? (
        <section className="space-y-3 rounded-2xl border border-gray-80 bg-white p-5 dark:border-white/10 dark:bg-secondary-50">
          <h2 className="text-sm font-semibold">Recent card orders</h2>
          {operationsQuery.data.slice(0, 5).map((operation) => (
            <div
              key={operation.id}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span>
                {operation.type === "ISSUE"
                  ? "Card order"
                  : operation.type === "TOPUP"
                    ? "Top-up"
                    : operation.type === "WITHDRAW"
                      ? "Withdrawal"
                      : "Refund"}{" "}
                · {money(operation.amountUsd)}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {operation.status.replaceAll("_", " ").toLowerCase()}
              </span>
            </div>
          ))}
        </section>
      ) : null}

      {cardsQuery.isLoading ? (
        <CardsSkeleton />
      ) : cardsQuery.isError ? (
        <div className="space-y-3 rounded-2xl border border-gray-80 p-6 dark:border-white/10">
          <p>We couldn’t load your cards. Please try again.</p>
          <Button onClick={() => cardsQuery.refetch()}>Try again</Button>
        </div>
      ) : !creatingCard && !selected ? (
        <VirtualCardList
          cards={cards}
          program={program}
          pendingPayment={Boolean(pendingPayment)}
          startCardCreation={startCardCreation}
          onSelect={(id) => {
            setSecrets(null)
            setSelectedId(id)
          }}
        />
      ) : creatingCard && !approved ? (
        <CardHolderSetup
          holder={holder}
          holderForm={holderForm}
          holderCountry={holderCountry}
          submitHolder={submitHolder}
          program={program}
          programQuery={programQuery}
          kycProfileQuery={kycProfileQuery}
          busy={busy}
          setBusy={setBusy}
          identityRequired={identityRequired}
          identityDetailsSaved={identityDetailsSaved}
          setIdentityDialogOpen={setIdentityDialogOpen}
        />
      ) : creatingCard ? (
        <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-black/10 bg-white/80 p-6 dark:border-white/10 dark:bg-secondary-50">
          <button
            type="button"
            onClick={() => setCreatingCard(false)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400"
          >
            <ArrowLeft className="h-4 w-4" /> Your cards
          </button>
          <h2 className="text-lg font-semibold">
            Cardholder verification approved
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            You can now continue to create your card.
          </p>
          {program.issuanceEnabled ? (
            <Button onClick={() => openDialog("issue")}>
              Continue <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <p className="text-sm text-gray-500">
              Card creation is currently unavailable.
            </p>
          )}
        </div>
      ) : (
        <VirtualCardDetails
          cards={cards}
          card={card}
          secrets={secrets}
          setSecrets={setSecrets}
          setSelectedId={setSelectedId}
          program={program}
          busy={busy}
          openDialog={openDialog}
          reveal={reveal}
          toggleFreeze={toggleFreeze}
          closeCard={closeCard}
          activityQuery={activityQuery}
        />
      )}

      <CardFundingDialog
        dialog={dialog}
        setDialog={setDialog}
        busy={busy}
        creatingCard={creatingCard}
        setCreatingCard={setCreatingCard}
        card={card}
        program={program}
        brand={brand}
        setBrand={setBrand}
        amount={amount}
        setAmount={setAmount}
        payoutChains={payoutChains}
        chain={chain}
        setChain={setChain}
        profile={profile}
        asset={asset}
        setAsset={setAsset}
        quote={quote}
        quoteError={quoteError}
        balance={balance}
        status={status}
        pendingPayment={Boolean(pendingPayment)}
        withdraw={withdraw}
        fund={fund}
      />

      <TransferVerificationModal
        isOpen={Boolean(verification)}
        isSubmitting={busy}
        verificationType={verification?.type ?? "email_otp"}
        onClose={() => {
          setVerification(null)
          endOperation()
        }}
        title="Confirm it's you"
        actionNoun="card action"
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
        onSubmit={(code) =>
          verification?.pending.run({
            verificationCode: code,
            verificationType: verification.type,
          })
        }
      />
      <KycDialog
        open={identityDialogOpen}
        onOpenChange={setIdentityDialogOpen}
        country={holderCountry}
        reason="Add your identity details to continue setting up your card."
        onSaved={() => {
          setIdentityRequired(false)
          setIdentityDetailsSaved(true)
          void kycProfileQuery.refetch()
        }}
      />
    </section>
  )
}
