"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallets } from "@privy-io/react-auth";
import {
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Plus,
  ArrowDownToLine,
  ArrowUpFromLine,
  XOctagon,
  Copy,
  ArrowRight,
  ChevronRight,
  ArrowLeft,
  ChevronDown,
  Check,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ALL_SUPPORTED_COUNTRIES } from "@/lib/supported-countries";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import TransferVerificationModal from "@/components/wallet/send/TransferVerificationModal";
import { KycDialog } from "@/components/kyc/KycDialog";
import { kycService } from "@/services/api/kyc";
import { getMaxUsableBalanceForChain } from "@/components/earn/earn-utils";
import {
  useSmartAccount,
  setStickyVerificationCode,
} from "@/hooks/useSmartAccount";
import { expectedSafeFor, resolveEvmSigner } from "@/lib/evm-signer";
import { beginOperation, endOperation } from "@/services/api";
import {
  findTransferVerificationRequiredError,
  transferService,
} from "@/services/api/transfers";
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
  type VirtualCard,
} from "@/services/api/cards";
import type { User } from "@/types/db";

type VerificationType = CardVerification["verificationType"];
type Pending = {
  run: (verification: CardVerification) => Promise<void>;
  context: "card" | "transfer";
};

const holderFormSchema = z.object({
  line1: z.string().trim().min(1, "Enter your street address."),
  city: z.string().trim().min(1, "Enter your city."),
  state: z.string().trim().min(1, "Enter your state or region."),
  zipCode: z.string().trim().min(1, "Enter your postal code.").refine((value) => /^[\p{L}\p{N}][\p{L}\p{N} -]{0,19}$/u.test(value), "Enter a valid postal code."),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, "Select a country."),
  phone: z.string().trim().refine((value) => !value || /^\+[1-9]\d{6,14}$/.test(value), "Use international format, for example +2348012345678."),
});
type HolderFormValues = z.infer<typeof holderFormSchema>;

const CARD_COUNTRY_STATES: Record<string, readonly string[]> = {
  NG: [
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
    "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
    "Federal Capital Territory", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano",
    "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger",
    "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba",
    "Yobe", "Zamfara",
  ],
};

function SearchableCardSelect({ value, options, placeholder, onChange, onBlur }: {
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase();
  const matches = options.filter((option) => option.label.toLocaleLowerCase().includes(query) || option.value.toLocaleLowerCase().includes(query));
  const selected = options.find((option) => option.value === value);

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) { setSearch(""); onBlur(); } }}>
      <PopoverTrigger asChild>
        <FormControl>
          <Button type="button" variant="outline" role="combobox" aria-expanded={open} className="h-12 w-full justify-between rounded-2xl border-black/5 bg-gray-95 px-3 text-left text-sm font-normal text-black hover:bg-gray-95 dark:border-white/10 dark:bg-secondary-60 dark:text-white dark:hover:bg-secondary-60">
            <span className="truncate">{selected?.label || placeholder}</span><ChevronDown className="h-4 w-4 opacity-50" />
          </Button>
        </FormControl>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] rounded-2xl border-black/10 bg-white p-2 dark:border-white/10 dark:bg-secondary-50">
        <Input aria-label={`Search ${placeholder.toLowerCase()}`} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={80} placeholder="Search..." className="mb-2 h-10 rounded-xl bg-gray-95 dark:bg-secondary-60" />
        <div className="max-h-60 overflow-y-auto" role="listbox" aria-label={placeholder}>
          {matches.length ? matches.map((option) => (
            <button key={option.value} type="button" role="option" aria-selected={value === option.value} onClick={() => { onChange(option.value); setOpen(false); setSearch(""); onBlur(); }} className="flex w-full items-center justify-between rounded-lg border border-transparent px-3 py-2.5 text-left text-sm font-semibold text-gray-30 hover:border-primary-60/40 hover:bg-primary-70/5 hover:text-primary-60 focus-visible:border-primary-60/40 focus-visible:bg-primary-70/5 focus-visible:text-primary-60 aria-selected:border-primary-60 aria-selected:bg-primary-70/5 aria-selected:text-primary-60 dark:text-gray-40 dark:hover:bg-primary-70/10 dark:focus-visible:bg-primary-70/10 dark:aria-selected:bg-primary-70/10">
              {option.label}{value === option.value ? <Check className="h-4 w-4" /> : null}
            </button>
          )) : <p className="px-3 py-4 text-sm text-gray-500" role="status">No matching options.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function CardsSkeleton({ showHeading = false }: { showHeading?: boolean }) {
  return (
    <div role="status" aria-label="Loading cards" className="space-y-8">
      {showHeading ? <Skeleton className="h-9 w-28" /> : null}
      <div className="space-y-4 rounded-2xl border border-black/10 p-6 dark:border-white/10">
        <Skeleton className="h-5 w-24" />
        {[0, 1].map((row) => (
          <div key={row} className="flex items-center gap-4 py-3">
            <Skeleton className="h-10 w-16 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-5 w-5" />
          </div>
        ))}
      </div>
    </div>
  );
}

const money = (value?: number | string | null) =>
  value === null || value === undefined || value === ""
    ? "—"
    : `$${Number(value).toFixed(2)}`;

const verificationTypeFor = (methods?: string[]): VerificationType =>
  methods?.includes("totp")
    ? "totp"
    : methods?.includes("sms_otp")
      ? "sms_otp"
      : "email_otp";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ACTIVITY_LABEL: Record<string, string> = {
  "transaction.authorized": "Payment",
  "transaction.settled": "Payment settled",
  "transaction.preauthorized": "Hold",
  "transaction.declined": "Declined",
  "transaction.reversed": "Reversed",
  "transaction.expired": "Hold released",
  "transaction.refund_authorized": "Refund pending",
  "transaction.refund_settled": "Refund",
  "fee.cross_border": "Cross-border fee",
  "fee.cross_border_reversed": "Fee reversed",
  "fee.contactless": "Contactless fee",
  "fee.decline": "Decline fee",
  "topup.completed": "Top-up",
  "withdrawal.completed": "Withdrawal",
  terminated: "Card closed",
};
const CREDIT_TYPES = new Set([
  "transaction.refund_settled",
  "transaction.reversed",
  "transaction.expired",
  "topup.completed",
  "fee.cross_border_reversed",
]);

function Chip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
        active
          ? "border-primary-50 bg-primary-50/10 text-primary-50 dark:text-primary-80"
          : "border-gray-80 text-cryptoNight hover:border-primary-50 dark:border-white/10 dark:text-white"
      }`}
    >
      {label}
    </button>
  );
}

function CardFace({
  card,
  secrets,
  onClick,
  active,
}: {
  card: VirtualCard;
  secrets?: CardSecrets | null;
  onClick?: () => void;
  active?: boolean;
}) {
  const dim = card.status !== "ACTIVE";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative isolate flex aspect-[1.586] w-full overflow-hidden flex-col justify-between rounded-2xl p-5 text-left text-white shadow-lg transition ${
        dim
          ? "bg-slate-700"
          : "bg-gradient-to-br from-[#b3479c] via-[#63265f] to-[#171a36]"
      } ${active ? "ring-2 ring-primary-50 ring-offset-2 dark:ring-offset-secondary-40" : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold tracking-widest">KELLON <span className="ml-2 font-normal tracking-normal text-white/70">virtual card</span></span>
        <span className="text-xs font-bold tracking-wider">
          {card.brand.toUpperCase()}
        </span>
      </div>
      <p className="font-mono text-lg tracking-widest sm:text-xl">
        {secrets
          ? secrets.cardNumber.match(/.{1,4}/g)?.join(" ")
          : `•••• •••• •••• ${card.last4}`}
      </p>
      <div className="flex items-end justify-between text-xs">
        <div>
          <p className="text-[10px] text-white/70">BALANCE</p>
          <p className="font-semibold">{money(card.balance)}</p>
        </div>
        {secrets ? (
          <div className="text-right">
            <p className="text-[10px] text-white/70">EXP · CVV</p>
            <p className="font-semibold">
              {secrets.expiry.slice(5, 7)}/{secrets.expiry.slice(2, 4)} ·{" "}
              {secrets.cvv}
            </p>
          </div>
        ) : dim ? (
          <span className="rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-bold">
            {card.status === "TERMINATED" ? "CLOSED" : card.status}
          </span>
        ) : null}
      </div>
    </button>
  );
}

export default function CardsPage({ profile }: { profile: User }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { wallets } = useWallets();
  const { getSmartAccountClient } = useSmartAccount();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const creatingCard = searchParams.get("view") === "create";
  const setCreatingCard = (creating: boolean, replace = false) => {
    const params = new URLSearchParams(searchParams.toString());
    if (creating) params.set("view", "create");
    else params.delete("view");
    const query = params.toString();
    const destination = query ? `${pathname}?${query}` : pathname;
    if (replace) router.replace(destination, { scroll: false });
    else router.push(destination, { scroll: false });
  };
  const [secrets, setSecrets] = useState<CardSecrets | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [identityRequired, setIdentityRequired] = useState(false);
  const [identityDialogOpen, setIdentityDialogOpen] = useState(false);
  const [identityDetailsSaved, setIdentityDetailsSaved] = useState(false);
  const pendingPaymentKey = `kellon-card-payment:${profile.id}`;
  const [pendingPayment, setPendingPayment] = useState<{ operationId: string; txHash: string } | null>(null);
  const [dialog, setDialog] = useState<"issue" | "topup" | "withdraw" | null>(
    null,
  );
  const [verification, setVerification] = useState<{
    type: VerificationType;
    pending: Pending;
  } | null>(null);

  const holderForm = useForm<HolderFormValues>({
    resolver: zodResolver(holderFormSchema),
    defaultValues: { line1: "", city: "", state: "", zipCode: "", country: "NG", phone: "" },
  });
  const holderCountry = holderForm.watch("country");
  const [brand, setBrand] = useState("Mastercard");
  const [amount, setAmount] = useState("20");
  const [chain, setChain] = useState("base");
  const [asset, setAsset] = useState("USDC");
  const [quote, setQuote] = useState<CardQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const programQuery = useQuery({
    queryKey: ["cards-program"],
    queryFn: async () => (await cardsService.getProgram()).data,
    retry: 1,
  });
  const program: CardProgram | undefined = programQuery.data;
  const holder = program?.holder ?? null;
  const approved = holder?.status === "APPROVED";
  const kycProfileQuery = useQuery({
    queryKey: ["card-holder-kyc-profile", profile.id],
    queryFn: async () => (await kycService.getProfile()).data.profile,
    enabled: Boolean(creatingCard && program?.enabled && !approved),
    retry: 1,
  });

  useEffect(() => {
    const phone = kycProfileQuery.data?.phoneE164;
    if (phone && !holderForm.getFieldState("phone").isDirty) {
      holderForm.setValue("phone", phone);
    }
  }, [holderForm, kycProfileQuery.data?.phoneE164]);

  const cardsQuery = useQuery({
    queryKey: ["cards-list"],
    queryFn: async () => (await cardsService.list()).data,
    enabled: Boolean(program?.enabled),
  });
  const operationsQuery = useQuery({
    queryKey: ["cards-operations"],
    queryFn: async () => (await cardsService.listOperations()).data,
    enabled: Boolean(program?.enabled && approved),
    refetchInterval: (query) => query.state.data?.some((operation) => !isFinalCardOperation(operation.status)) ? 10_000 : false,
  });
  const cards = useMemo(
    () => (cardsQuery.data ?? []).filter((c) => c.status !== "TERMINATED"),
    [cardsQuery.data],
  );
  const selected = cards.find((c) => c.id === selectedId) ?? null;

  const detailQuery = useQuery({
    queryKey: ["cards-detail", selected?.id],
    queryFn: async () => (await cardsService.get(selected!.id)).data,
    enabled: Boolean(selected),
  });
  const activityQuery = useQuery({
    queryKey: ["cards-activity", selected?.id],
    queryFn: async () => (await cardsService.activity(selected!.id)).data,
    enabled: Boolean(selected),
  });
  const card = detailQuery.data ?? selected;

  useEffect(() => {
    if (!program) return;
    setBrand(program.defaultBrand);
    setChain((c) =>
      program.funding.chains.includes(c)
        ? c
        : (program.funding.chains[0] ?? "base"),
    );
    setAsset((a) =>
      program.funding.assets.includes(a)
        ? a
        : (program.funding.assets[0] ?? "USDC"),
    );
    const initialAddress = holder?.address;
    const initialValues = {
      line1: initialAddress?.line1 ?? "",
      city: initialAddress?.city ?? "",
      state: initialAddress?.state ?? "",
      zipCode: initialAddress?.zipCode ?? "",
      country: initialAddress?.country ?? program.countries[0] ?? "NG",
    };
    for (const key of Object.keys(initialValues) as (keyof typeof initialValues)[]) {
      if (!holderForm.getFieldState(key).isDirty) holderForm.setValue(key, initialValues[key]);
    }
  }, [program, holder, holderForm]);

  useEffect(() => setSecrets(null), [selected?.id]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(pendingPaymentKey);
      if (saved) {
        const pending = JSON.parse(saved);
        if (typeof pending.operationId === "string" && typeof pending.txHash === "string") setPendingPayment(pending);
      }
    } catch { /* Storage can be unavailable. */ }
  }, [pendingPaymentKey]);

  useEffect(() => {
    if (!secrets) return;
    const timeout = window.setTimeout(() => setSecrets(null), 60_000);
    const hide = () => { if (document.hidden) setSecrets(null); };
    document.addEventListener("visibilitychange", hide);
    return () => { window.clearTimeout(timeout); document.removeEventListener("visibilitychange", hide); };
  }, [secrets]);

  const fundingType =
    dialog === "issue"
      ? "ISSUE"
      : dialog === "topup"
        ? "TOPUP"
        : dialog === "withdraw"
          ? "WITHDRAW"
          : null;
  const payoutChains = useMemo(() => program?.payout.chains ?? [], [program]);
  useEffect(() => {
    if (
      dialog === "withdraw" &&
      payoutChains.length &&
      !payoutChains.includes(chain)
    )
      setChain(payoutChains[0]);
  }, [dialog, payoutChains, chain]);

  useEffect(() => {
    const value = Number(amount);
    setQuote(null);
    setQuoteError(null);
    if (!fundingType || !(value > 0)) {
      setQuote(null);
      return;
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) {
      setQuoteError("Enter an amount with at most two decimal places.");
      return;
    }
    let live = true;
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
        );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [fundingType, amount, chain, asset]);

  const balance = getMaxUsableBalanceForChain(profile, asset, chain);
  const refresh = () =>
    queryClient.invalidateQueries({
      predicate: (q) => String(q.queryKey[0]).startsWith("cards-"),
    });

  const challenge = (error: unknown, pending: Pending): boolean => {
    const mfa = findTransferVerificationRequiredError(error);
    if (!mfa) return false;
    setVerification({
      type: verificationTypeFor(mfa.availableMethods),
      pending,
    });
    return true;
  };

  const runGuarded = async (
    run: (v?: CardVerification) => Promise<void>,
    verificationArg?: CardVerification,
  ) => {
    setBusy(true);
    beginOperation(Boolean(verificationArg));
    try {
      await run(verificationArg);
      setVerification(null);
      endOperation();
    } catch (error) {
      if (
        !challenge(error, { run: (v) => runGuarded(run, v), context: "card" })
      ) {
        endOperation();
        toast.error(
          error instanceof Error ? error.message : "Something went wrong",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const submitHolder = async ({ phone, ...address }: HolderFormValues) => {
    if (!program?.countries.includes(address.country)) {
      holderForm.setError("country", { message: "Select a supported country." });
      return;
    }
    const states = CARD_COUNTRY_STATES[address.country];
    if (states && !states.includes(address.state)) {
      holderForm.setError("state", { message: "Select a valid state for this country." });
      return;
    }
    setBusy(true);
    try {
      const next = (
        await cardsService.submitHolder(address, phone.trim() || undefined)
      ).data;
      if (next.verificationLink)
        window.open(next.verificationLink, "_blank", "noopener");
      else if (next.status === "PENDING")
        toast.success("Submitted. We'll notify you when you're approved.");
      await programQuery.refetch();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "KYC_REQUIRED") {
        setIdentityRequired(true);
        setIdentityDetailsSaved(false);
      } else {
        toast.error(error instanceof Error ? error.message : "Could not submit");
      }
    } finally {
      setBusy(false);
    }
  };

  const payOrder = async (order: FundingOrder): Promise<CardOperation> => {
    const signer = resolveEvmSigner(wallets, profile.chainAccounts);
    if (!signer)
      throw new Error(
        "Your wallet is not available on this device. Log out and back in.",
      );
    const client = await getSmartAccountClient(
      signer,
      order.payment.chain,
      expectedSafeFor(profile.chainAccounts, order.payment.chain),
    );
    if (!client?.account?.address)
      throw new Error("Your smart account is not ready for this network.");
    if (
      client.account.address.toLowerCase() !== order.payment.from.toLowerCase()
    ) {
      throw new Error(
        "This payment must come from your Kellon wallet on this network.",
      );
    }
    setStatus(`Paying ${order.payment.amount} ${order.payment.asset}…`);
    const sender = client as unknown as {
      sendTransaction: (args: Record<string, unknown>) => Promise<string>;
    };
    const txHash = await sender.sendTransaction({
      account: client.account,
      calls: order.calls.map((c) => ({
        to: c.to as `0x${string}`,
        data: (c.data || "0x") as `0x${string}`,
        value: BigInt(c.value || "0"),
      })),
    });
    const pending = { operationId: order.operation.id, txHash };
    setPendingPayment(pending);
    try { sessionStorage.setItem(pendingPaymentKey, JSON.stringify(pending)); } catch { /* Keep the payment in memory. */ }
    setStatus("Confirming your payment…");
    let op = (await cardsService.confirmPayment(order.operation.id, txHash))
      .data;
    setPendingPayment(null);
    try { sessionStorage.removeItem(pendingPaymentKey); } catch { /* No stored recovery record. */ }
    const started = Date.now();
    while (!isFinalCardOperation(op.status) && Date.now() - started < 180_000) {
      setStatus(
        op.status === "AWAITING_PAYMENT"
          ? "Confirming your payment…"
          : order.operation.type === "ISSUE"
            ? "Creating your card…"
            : "Loading your card…",
      );
      await sleep(4000);
      try {
        op = (await cardsService.getOperation(op.id)).data;
      } catch {
        // The payment is already reported; never ask the user to pay again.
        break;
      }
    }
    return op;
  };

  const fund = async (transferVerification?: CardVerification) => {
    if (!quote || !program || pendingPayment) return;
    if (Number(quote.totalUsd) > balance) {
      toast.error(
        `You need ${Number(quote.totalUsd).toFixed(2)} ${asset} on ${CARD_CHAIN_LABELS[chain] ?? chain}.`,
      );
      return;
    }
    setBusy(true);
    beginOperation(Boolean(transferVerification));
    setStickyVerificationCode(
      transferVerification
        ? {
            type: transferVerification.verificationType,
            code: transferVerification.verificationCode,
          }
        : null,
    );
    try {
      setStatus("Preparing…");
      const value = Number(amount);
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
            ).data;
      const op = await payOrder(order);
      endOperation();
      if (op.status === "COMPLETED") {
        toast.success(
          op.type === "ISSUE"
            ? "Your card is ready."
            : `$${op.amountUsd} added to your card.`,
        );
        if (op.cardId) {
          setSelectedId(op.cardId);
        }
      } else if (
        op.status === "PAYOUT_PENDING" ||
        op.status === "PAYOUT_SENT"
      ) {
        toast.error(
          "The card could not be completed; your payment is being refunded.",
        );
      } else if (op.status === "NEEDS_REVIEW") {
        toast.error(
          "Your payment arrived but needs a manual check. Support will finish it or refund you.",
        );
      } else if (op.status === "FAILED" || op.status === "EXPIRED") {
        toast.error(op.error || "This order did not go through.");
      } else {
        toast.success(
          "Payment confirmed. We'll notify you when the card is ready.",
        );
      }
      if (dialog === "issue" && creatingCard) setCreatingCard(false, true);
      setDialog(null);
      setVerification(null);
      refresh();
    } catch (error) {
      if (!challenge(error, { run: (v) => fund(v), context: "transfer" })) {
        endOperation();
        toast.error("Unable to complete the card payment. If payment was sent, retry its confirmation above before paying again.");
      }
    } finally {
      setStickyVerificationCode(null);
      setBusy(false);
      setStatus("");
    }
  };

  const withdraw = () =>
    runGuarded(async (v) => {
      const op = (
        await cardsService.withdraw(
          selected!.id,
          { amount: Number(amount), chain },
          v,
        )
      ).data;
      toast.success(
        `${money(op.payoutUsd)} ${op.asset} will reach your wallet on ${CARD_CHAIN_LABELS[chain] ?? chain} once the card network releases it.`,
      );
      setDialog(null);
      refresh();
    });

  const reveal = () =>
    secrets
      ? setSecrets(null)
      : runGuarded(async (v) =>
          setSecrets((await cardsService.reveal(selected!.id, v)).data),
        );

  const toggleFreeze = () =>
    runGuarded(async (v) => {
      if (card?.status === "FROZEN")
        await cardsService.unfreeze(selected!.id, v);
      else await cardsService.freeze(selected!.id);
      refresh();
    });

  const closeCard = () => {
    if (
      !window.confirm(
        `Close the card ending ${card?.last4}? This can't be undone. Withdraw the balance first. ${program?.pricing ? `A $${program.pricing.terminationFee} closing fee applies.` : "A closing fee may apply."}`,
      )
    )
      return;
    runGuarded(async (v) => {
      await cardsService.terminate(selected!.id, v);
      toast.success("Card closed.");
      setSelectedId(null);
      refresh();
    });
  };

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
    );
    setQuote(null);
    setDialog(kind);
  };

  const startCardCreation = () => {
    if (!program?.issuanceEnabled || pendingPayment) return;
    setSelectedId(null);
    setCreatingCard(true);
  };

  useEffect(() => {
    if (creatingCard && approved && program?.issuanceEnabled && !pendingPayment) {
      setAmount(String(Math.max(program.limits.minFundingUsd ?? 5, 10)));
      setQuote(null);
      setDialog("issue");
    } else if (!creatingCard) {
      setDialog((current) => current === "issue" ? null : current);
    }
  }, [creatingCard, approved, program?.issuanceEnabled, program?.limits.minFundingUsd, pendingPayment]);

  if (programQuery.isLoading) {
    return <CardsSkeleton />;
  }

  if (programQuery.isError) {
    return <section className="mx-auto max-w-xl space-y-4 py-16 text-center"><h1 className="text-xl font-bold">Cards unavailable</h1><p>We couldn’t load your card information. Please try again.</p><Button onClick={() => programQuery.refetch()}>Try again</Button></section>;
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
            We are currently polishing the cards experience. You will soon be able to spend USDC and USDT worldwide anywhere Visa and Mastercard are accepted, topped up straight from your Kellon wallet.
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
    );
  }

  const field = (name: "line1" | "city" | "state" | "zipCode", label: string) => (
    <FormField control={holderForm.control} name={name} render={({ field }) => (
      <FormItem>
        <FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">{label}</FormLabel>
        <FormControl><Input {...field} placeholder={label} className="h-12 rounded-2xl border-black/5 bg-gray-95 text-sm text-black placeholder:text-gray-400 focus-visible:ring-primary-70/20 dark:border-white/10 dark:bg-secondary-60 dark:text-white" /></FormControl>
        <FormMessage />
      </FormItem>
    )} />
  );

  return (
    <section className="space-y-6 md:space-y-8">
      {pendingPayment ? <div role="alert" className="space-y-2 rounded-xl border border-amber-500/40 p-4 text-sm"><p>A card payment was sent but its confirmation is still pending. Retry confirmation before starting another card payment.</p><Button disabled={busy} onClick={async () => { setBusy(true); try { await cardsService.confirmPayment(pendingPayment.operationId, pendingPayment.txHash); setPendingPayment(null); try { sessionStorage.removeItem(pendingPaymentKey); } catch {} toast.success("Payment confirmation submitted. Your card order is being processed."); refresh(); } catch { toast.error("Couldn’t confirm the payment yet. Please try again."); } finally { setBusy(false); } }}>Retry confirmation</Button></div> : null}
      {approved && operationsQuery.data?.length ? (
        <section className="space-y-3 rounded-2xl border border-gray-80 bg-white p-5 dark:border-white/10 dark:bg-secondary-50">
          <h2 className="text-sm font-semibold">Recent card orders</h2>
          {operationsQuery.data.slice(0, 5).map((operation) => (
            <div key={operation.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{operation.type === "ISSUE" ? "Card order" : operation.type === "TOPUP" ? "Top-up" : operation.type === "WITHDRAW" ? "Withdrawal" : "Refund"} · {money(operation.amountUsd)}</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">{operation.status.replaceAll("_", " ").toLowerCase()}</span>
            </div>
          ))}
        </section>
      ) : null}

      {cardsQuery.isLoading ? (
        <CardsSkeleton />
      ) : cardsQuery.isError ? (
        <div className="space-y-3 rounded-2xl border border-gray-80 p-6 dark:border-white/10"><p>We couldn’t load your cards. Please try again.</p><Button onClick={() => cardsQuery.refetch()}>Try again</Button></div>
      ) : !creatingCard && !selected ? (
        cards.length === 0 ? (
          <div className="flex min-h-[56dvh] flex-col items-center justify-center text-center">
            <h2 className="text-2xl font-semibold text-black dark:text-white">You don’t have a card yet</h2>
            <p className="mt-3 max-w-sm text-sm text-gray-500 dark:text-gray-400">Create a virtual card to make online payments.</p>
            {program.issuanceEnabled ? (
              <Button variant="flow" size="flow" disabled={Boolean(pendingPayment)} className="mt-8 max-w-[260px]" onClick={startCardCreation}>
                <span className="relative z-10 flex items-center justify-center gap-2 text-sm md:text-base">Create card <ArrowRight className="h-4 w-4" /></span>
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full" />
              </Button>
            ) : <p className="mt-4 text-sm text-gray-500">Card creation is currently unavailable.</p>}
          </div>
        ) : (
        <section className="w-full max-w-3xl rounded-2xl border border-black/10 bg-white/80 p-5 dark:border-white/10 dark:bg-secondary-50 md:p-6">
          <h2 className="text-base font-semibold text-cryptoNight dark:text-white">Your cards</h2>
            <div className="mt-3 divide-y divide-black/10 dark:divide-white/10">
              {program.issuanceEnabled && cards.length < program.limits.maxCards ? (
                <button type="button" disabled={Boolean(pendingPayment)} onClick={startCardCreation} className="flex w-full items-center gap-4 py-4 text-left transition hover:bg-black/[0.02] disabled:opacity-50 dark:hover:bg-white/5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-70/10 text-primary-60 dark:text-primary-80"><Plus className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-cryptoNight dark:text-white">New card</span><span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">Create another virtual card</span></span>
                  <ChevronRight className="h-5 w-5 text-gray-400" />
                </button>
              ) : null}
              {cards.map((item) => (
                <button key={item.id} type="button" onClick={() => { setSecrets(null); setSelectedId(item.id); }} className="flex w-full items-center gap-4 py-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/5">
                  <span aria-hidden="true" className="flex h-10 w-16 shrink-0 items-start rounded-lg bg-gradient-to-br from-[#b3479c] via-[#63265f] to-[#171a36] p-1.5 text-[8px] font-bold tracking-wide text-white">KELLON</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-cryptoNight dark:text-white">{item.brand} virtual card</span><span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">•••• {item.last4} · {item.status === "FROZEN" ? "Frozen" : item.status === "ACTIVE" ? "Active" : "Inactive"}</span></span>
                  <ChevronRight className="h-5 w-5 text-gray-400" />
                </button>
              ))}
              {cards.length >= program.limits.maxCards ? <p className="py-3 text-xs text-gray-500 dark:text-gray-400">You’ve reached the limit of {program.limits.maxCards} cards.</p> : null}
            </div>
        </section>
        )
      ) : creatingCard && !approved ? (
        <div className="w-full space-y-6 rounded-[32px] border border-slate-100 bg-white p-6 dark:border-white/10 dark:bg-secondary-50">
          {holder?.status === "PENDING" ? (
            <>
              <h2 className="text-lg font-bold text-cryptoNight dark:text-white">
                Verification in progress
              </h2>
              <p className="text-sm text-gray-30 dark:text-gray-40">
                {holder.verificationLink
                  ? "Finish the ID check to activate cards on your account."
                  : "We're checking your details with our card partner. This usually takes a few minutes."}
              </p>
              <div className="flex gap-2">
                {holder.verificationLink ? (
                  <Button
                    onClick={() =>
                      window.open(
                        holder.verificationLink!,
                        "_blank",
                        "noopener",
                      )
                    }
                  >
                    Continue verification
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await cardsService.getHolder(true).catch(() => null);
                    await programQuery.refetch();
                    setBusy(false);
                  }}
                >
                  {busy ? "Checking status…" : "Check status"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-cryptoNight dark:text-white">
                Set up your card account
              </h2>
              <p className="text-sm leading-relaxed text-gray-30 dark:text-gray-40">
                Add your residential address to start your cardholder verification.
              </p>
              {identityRequired ? (
                <div role="alert" className="space-y-3 rounded-xl border border-primary-70/25 bg-primary-70/5 p-4 dark:bg-primary-70/10">
                  <div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-cryptoNight dark:text-white">Identity verification required</p>
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">Add your identity details to continue setting up your card. Your address will stay here while you do this.</p>
                    </div>
                  </div>
                  <Button type="button" variant="flowSecondary" size="action" onClick={() => setIdentityDialogOpen(true)}>Add identity details <ArrowRight className="h-4 w-4" /></Button>
                </div>
              ) : identityDetailsSaved ? (
                <div role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs leading-relaxed text-emerald-700 dark:text-emerald-300">Identity details saved. Select Continue to try card setup again.</div>
              ) : null}
              {holder?.status === "REJECTED" ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300">
                  Verification failed:{" "}
                  {holder.reason || "check your details and try again."}
                </div>
              ) : null}
              <Form {...holderForm}>
              <form onSubmit={holderForm.handleSubmit(submitHolder)} className="space-y-6" noValidate>
              <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  {field("line1", "Street address")}
                </div>
                {field("city", "City")}
                {CARD_COUNTRY_STATES[holderCountry] ? (
                  <FormField control={holderForm.control} name="state" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">State</FormLabel>
                      <SearchableCardSelect value={field.value} onChange={field.onChange} onBlur={field.onBlur} placeholder="Select state" options={[
                        ...(field.value && !CARD_COUNTRY_STATES[holderCountry].includes(field.value) ? [{ value: field.value, label: field.value }] : []),
                        ...CARD_COUNTRY_STATES[holderCountry].map((state) => ({ value: state, label: state })),
                      ]} />
                      <FormMessage />
                    </FormItem>
                  )} />
                ) : field("state", "State")}
                {field("zipCode", "Postal code")}
                <FormField control={holderForm.control} name="country" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">Country</FormLabel>
                    <SearchableCardSelect value={field.value} onBlur={field.onBlur} placeholder="Select country" onChange={(country) => { if (country !== field.value) holderForm.setValue("state", "", { shouldDirty: true, shouldValidate: true }); field.onChange(country); }} options={program.countries.map((country) => ({ value: country, label: ALL_SUPPORTED_COUNTRIES.find((item) => item.code === country)?.name ?? country }))} />
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="sm:col-span-2">
                  <FormField control={holderForm.control} name="phone" render={({ field }) => <FormItem><FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">Phone number <span className="font-normal text-gray-400">(optional)</span></FormLabel><FormControl><Input {...field} type="tel" autoComplete="tel" placeholder="e.g. +2348012345678" className="h-12 rounded-2xl border-black/5 bg-gray-95 text-sm text-black placeholder:text-gray-400 focus-visible:ring-primary-70/20 dark:border-white/10 dark:bg-secondary-60 dark:text-white" /></FormControl><FormMessage />{kycProfileQuery.isError ? <p className="text-xs text-gray-500 dark:text-gray-400">Couldn’t load your profile phone number. You can enter it here.</p> : null}</FormItem>} />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">Your details are used to verify your cardholder account.</p>
              <Button type="submit" variant="flow" size="flow" disabled={busy}>
                {busy ? "Submitting…" : <>Continue <ArrowRight className="h-4 w-4" /></>}
              </Button>
              </form>
              </Form>
            </>
          )}
        </div>
      ) : creatingCard ? (
        <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-black/10 bg-white/80 p-6 dark:border-white/10 dark:bg-secondary-50">
          <button type="button" onClick={() => setCreatingCard(false)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400"><ArrowLeft className="h-4 w-4" /> Your cards</button>
          <h2 className="text-lg font-semibold">Cardholder verification approved</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">You can now continue to create your card.</p>
          {program.issuanceEnabled ? <Button onClick={() => openDialog("issue")}>Continue <ArrowRight className="h-4 w-4" /></Button> : <p className="text-sm text-gray-500">Card creation is currently unavailable.</p>}
        </div>
      ) : (
        <div className="space-y-4">
        <button type="button" onClick={() => { setSecrets(null); setSelectedId(null); }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-cryptoNight dark:text-gray-400 dark:hover:text-white"><ArrowLeft className="h-4 w-4" /> Your cards</button>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
          <div className="space-y-4">
            {cards.map((c) => (
              <CardFace
                key={c.id}
                card={c.id === card?.id ? card : c}
                secrets={c.id === card?.id ? secrets : null}
                active={c.id === card?.id}
                onClick={() => setSelectedId(c.id)}
              />
            ))}
          </div>

          {card ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-gray-80 bg-white p-5 dark:border-white/10 dark:bg-secondary-50">
                <div>
                  <p className="text-xs text-gray-30 dark:text-gray-40">
                    Balance
                  </p>
                  <p className="text-3xl font-bold text-cryptoNight dark:text-white">
                    {money(card.balance)}
                  </p>
                  {card.withdrawableBalance != null ? (
                    <p className="text-xs text-gray-30 dark:text-gray-40">
                      {money(card.withdrawableBalance)} withdrawable
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {program.topupEnabled ? (
                    <Button onClick={() => openDialog("topup")}>
                      <ArrowUpFromLine /> Top up
                    </Button>
                  ) : null}
                  {program.withdrawEnabled ? (
                    <Button
                      variant="outline"
                      onClick={() => openDialog("withdraw")}
                    >
                      <ArrowDownToLine /> Withdraw
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={reveal} disabled={busy}>
                  {secrets ? <EyeOff /> : <Eye />}{" "}
                  {secrets ? "Hide details" : "Show details"}
                </Button>
                {secrets ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(secrets.cardNumber);
                      toast.success("Card number copied");
                    }}
                  >
                    <Copy /> Copy number
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  onClick={toggleFreeze}
                  disabled={busy}
                >
                  {card.status === "FROZEN" ? <LockOpen /> : <Lock />}{" "}
                  {card.status === "FROZEN" ? "Unfreeze" : "Freeze"}
                </Button>
                <Button
                  variant="outline"
                  onClick={closeCard}
                  disabled={busy}
                  className="text-rose-600 dark:text-rose-400"
                >
                  <XOctagon /> Close card
                </Button>
              </div>

              {secrets?.billingAddress ? (
                <div className="rounded-2xl border border-gray-80 bg-white p-4 text-sm dark:border-white/10 dark:bg-secondary-50">
                  <p className="mb-1 text-xs font-semibold text-gray-30 dark:text-gray-40">
                    Billing address · {secrets.nameOnCard}
                  </p>
                  <p className="text-cryptoNight dark:text-white">
                    {[
                      secrets.billingAddress.line1,
                      secrets.billingAddress.line2,
                      [
                        secrets.billingAddress.city,
                        secrets.billingAddress.state,
                        secrets.billingAddress.postalCode,
                      ]
                        .filter(Boolean)
                        .join(" "),
                      secrets.billingAddress.country,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              ) : null}

              <div className="rounded-2xl border border-gray-80 bg-white dark:border-white/10 dark:bg-secondary-50">
                <p className="border-b border-gray-80 px-5 py-3 text-sm font-semibold text-cryptoNight dark:border-white/10 dark:text-white">
                  Activity
                </p>
                {activityQuery.data?.items.length ? (
                  <ul className="divide-y divide-gray-80 dark:divide-white/10">
                    {activityQuery.data.items.map((item) => {
                      const credit = CREDIT_TYPES.has(item.type);
                      const declined = item.type === "transaction.declined";
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-cryptoNight dark:text-white">
                              {item.merchantName ||
                                ACTIVITY_LABEL[item.type] ||
                                item.type}
                            </p>
                            <p
                              className={`truncate text-xs ${declined ? "text-rose-600 dark:text-rose-400" : "text-gray-30 dark:text-gray-40"}`}
                            >
                              {ACTIVITY_LABEL[item.type] ?? item.type}
                              {declined && item.description
                                ? ` · ${item.description}`
                                : ""}
                              {item.time
                                ? ` · ${new Date(item.time).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}`
                                : ""}
                            </p>
                          </div>
                          {item.amount != null ? (
                            <span
                              className={`shrink-0 font-semibold ${declined ? "text-gray-30 line-through" : credit ? "text-emerald-600 dark:text-emerald-400" : "text-cryptoNight dark:text-white"}`}
                            >
                              {credit ? "+" : "−"}
                              {money(Math.abs(Number(item.amount)))}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-5 py-6 text-sm text-gray-30 dark:text-gray-40">
                    No activity yet.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
        </div>
      )}

      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!busy && !open) {
            if (dialog === "issue" && creatingCard) setCreatingCard(false);
            setDialog(null);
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
                      <Row
                        label="Kellon fee"
                        value={money(quote.kellonFeeUsd)}
                      />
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
                    <Row
                      label="Loaded on card"
                      value={money(quote.amountUsd)}
                    />
                    <Row
                      label={
                        dialog === "issue"
                          ? "Card issuing & funding fee"
                          : "Funding fee"
                      }
                      value={money(quote.providerFeeUsd)}
                    />
                    {Number(quote.kellonFeeUsd) > 0 ? (
                      <Row
                        label="Kellon fee"
                        value={money(quote.kellonFeeUsd)}
                      />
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
              {busy ? "Processing…" : dialog === "withdraw"
                ? "Withdraw"
                : quote
                  ? `Pay ${Number(quote.totalUsd).toFixed(2)} ${asset}`
                  : "Pay"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <TransferVerificationModal
        isOpen={Boolean(verification)}
        isSubmitting={busy}
        verificationType={verification?.type ?? "email_otp"}
        onClose={() => { setVerification(null); endOperation(); }}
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
          setIdentityRequired(false);
          setIdentityDetailsSaved(true);
          void kycProfileQuery.refetch();
        }}
      />
    </section>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex justify-between ${strong ? "pt-1 font-bold text-cryptoNight dark:text-white" : "text-gray-20 dark:text-gray-30"}`}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
