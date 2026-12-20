"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallets } from "@privy-io/react-auth";
import { Copy, Gift, ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";
import { giftCardAmountRanges, giftCardAmountUpperExclusive, validateGiftCardAmount } from "@/lib/gift-card-amount";
import FlowStepIndicator from "@/components/wallet/shared/FlowStepIndicator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import TransferVerificationModal from "@/components/wallet/send/TransferVerificationModal";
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
  type CardVerification,
  type FundingOrder,
} from "@/services/api/cards";
import {
  giftCardsService,
  isFinalGiftOrder,
  type GiftBuyQuote,
  type GiftCode,
  type GiftOrder,
  type GiftProduct,
  type GiftSellQuote,
} from "@/services/api/giftcards";
import type { User } from "@/types/db";

type Tab = "buy" | "sell" | "orders";
type VerificationType = CardVerification["verificationType"];
type Pending = {
  run: (verification: CardVerification) => Promise<void>;
  context: "card" | "transfer";
};

const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const saleField = "h-12 rounded-2xl border-black/5 bg-gray-95 text-sm text-black placeholder:text-gray-400 focus-visible:ring-primary-70/20 dark:border-white/10 dark:bg-secondary-60 dark:text-white";
const saleLabel = "text-xs font-semibold text-gray-500 dark:text-gray-400";

function plainTerms(value: string) {
  return value.replace(/<\s*br\s*\/?\s*>/gi, "\n").replace(/<\/(?:p|h[1-6]|li|div)>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").trim();
}

const GIFT_BRAND_COLORS: Record<string, [string, string]> = {
  amazon: ["#232f3e", "#ff9900"], steam: ["#171a21", "#66c0f4"],
  apple: ["#222222", "#d5d5d5"], itunes: ["#222222", "#d5d5d5"],
  googleplay: ["#292d3e", "#79c7a6"], walmart: ["#0071ce", "#ffc220"],
  nordstrom: ["#222222", "#eeeeee"], sephora: ["#151515", "#eeeeee"],
  ebay: ["#26334c", "#e5c458"], vanilla: ["#384151", "#c4ad81"],
  target: ["#b51a2b", "#ffffff"], playstation: ["#174198", "#ffffff"],
  nike: ["#252525", "#e6e6e6"], americanexpress: ["#1c5687", "#d7e5f3"],
  macys: ["#8e2634", "#ffffff"], xbox: ["#107c10", "#ffffff"],
  gamestop: ["#9b2531", "#ffffff"], bestbuy: ["#183d88", "#f8df54"],
  razergold: ["#2b2b28", "#d2aa55"], visa: ["#1a3272", "#d6e2fc"],
  mastercard: ["#292b32", "#eda34b"], roblox: ["#30343e", "#eeeeee"],
};

function GiftCategoryArtwork({ name, imageUrl }: { name: string; imageUrl?: string | null }) {
  const [failed, setFailed] = useState(false);
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const colors = Object.entries(GIFT_BRAND_COLORS).find(([brand]) => key.includes(brand))?.[1] ?? ["#303247", "#d5a4cc"];

  return (
    <span className="relative flex aspect-[1.45] w-full items-center justify-center overflow-hidden border border-black/5 dark:border-white/10" style={{ backgroundColor: colors[0] }}>
      {imageUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" onError={() => setFailed(true)} className="h-full w-full object-contain" />
      ) : (
        <svg aria-hidden="true" viewBox="0 0 290 200" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <rect width="290" height="200" fill={colors[0]} />
          <path d="M190 0h100v100zM0 120v80h100z" fill={colors[1]} opacity="0.1" />
          <rect x="18" y="18" width="254" height="164" fill="none" stroke={colors[1]} strokeOpacity="0.3" />
          <text x="145" y="105" textAnchor="middle" dominantBaseline="middle" fill="white" fontFamily="Arial, sans-serif" fontWeight="700" fontSize={name.length > 18 ? "17" : name.length > 12 ? "21" : "26"} textLength={name.length > 20 ? "230" : undefined} lengthAdjust="spacingAndGlyphs">{name}</text>
          <text x="145" y="154" textAnchor="middle" fill={colors[1]} fontFamily="Arial, sans-serif" fontSize="9" letterSpacing="3">GIFT CARD</text>
        </svg>
      )}
    </span>
  );
}

const money = (value?: number | string | null) =>
  value === null || value === undefined || value === ""
    ? "—"
    : `$${Number(value).toFixed(2)}`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const verificationTypeFor = (methods?: string[]): VerificationType =>
  methods?.includes("totp")
    ? "totp"
    : methods?.includes("sms_otp")
      ? "sms_otp"
      : "email_otp";

const STATUS_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: "Awaiting payment",
  PAID: "Paid",
  PROCESSING: "Processing",
  SUBMITTED: "With our partner",
  HELD: "Under review",
  PAYOUT_PENDING: "Paying out",
  PAYOUT_SENT: "Paying out",
  COMPLETED: "Completed",
  REFUNDED: "Refunded",
  FAILED: "Failed",
  EXPIRED: "Expired",
  NEEDS_REVIEW: "Being checked",
};

const ELIGIBILITY_MESSAGE: Record<string, string> = {
  KYC_REQUIRED: "Verify your identity in Settings to use gift cards.",
  COUNTRY_NOT_SUPPORTED: "Gift cards aren't available in your country yet.",
};

/** Shrinks a photo to a JPEG under the upload limit; PDFs and small images pass through. */
const toDataUri = async (file: File): Promise<string> => {
  const read = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read the file"));
      reader.readAsDataURL(blob);
    });
  if (file.type === "application/pdf" || file.size <= MAX_IMAGE_BYTES) {
    if (file.size > MAX_IMAGE_BYTES)
      throw new Error(`${file.name} is over 4 MB`);
    return read(file);
  }
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  for (let i = 0; i < 5; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (blob && blob.size <= MAX_IMAGE_BYTES) return read(blob);
    scale *= 0.7;
  }
  throw new Error(`${file.name} is too large`);
};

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

const panel =
  "rounded-2xl border border-gray-80 bg-white p-5 dark:border-white/10 dark:bg-secondary-50";
const field =
  "h-11 border-gray-80 bg-white dark:border-white/10 dark:bg-secondary-50";

export default function GiftCardsPage({ profile, initialTab = "buy", initialSale }: { profile: User; initialTab?: Tab; initialSale?: { categoryId: string; cardTypeId: string } }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { wallets } = useWallets();
  const { getSmartAccountClient } = useSmartAccount();
  const isDesktop = useMediaQuery("(min-width: 768px)");

  const tabParam = searchParams.get("tab");
  const tab: Tab = initialSale ? "sell" : tabParam === "sell" || tabParam === "orders" || tabParam === "buy" ? tabParam : initialTab;
  const setTab = (nextTab: Tab) => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", nextTab);
    window.history.pushState(null, "", url);
  };
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [verification, setVerification] = useState<{
    type: VerificationType;
    pending: Pending;
  } | null>(null);

  const [search, setSearch] = useState("");
  const [product, setProduct] = useState<GiftProduct | null>(null);
  const [regionOptions, setRegionOptions] = useState<GiftProduct[]>([]);
  const [regionSearch, setRegionSearch] = useState("");
  const [buyStep, setBuyStep] = useState<1 | 2>(1);
  const [unitPrice, setUnitPrice] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [chain, setChain] = useState("base");
  const [asset, setAsset] = useState("USDC");
  const [buyQuote, setBuyQuote] = useState<GiftBuyQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [categoryId, setCategoryId] = useState(initialSale?.categoryId ?? "");
  const [cardTypeOpen, setCardTypeOpen] = useState(false);
  const [cardTypeSearch, setCardTypeSearch] = useState("");
  const [sellSearch, setSellSearch] = useState("");
  const [cardTypeId, setCardTypeId] = useState(initialSale?.cardTypeId ?? "");
  const [sellAmount, setSellAmount] = useState("");
  const [payoutChain, setPayoutChain] = useState("");
  const [images, setImages] = useState<{ name: string; uri: string; kind: "card" | "receipt" }[]>([]);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [evidenceConfirmed, setEvidenceConfirmed] = useState(false);
  const [code, setCode] = useState("");
  const [sellQuote, setSellQuote] = useState<GiftSellQuote | null>(null);
  const [saleAttempted, setSaleAttempted] = useState(false);
  const [amountTouched, setAmountTouched] = useState(false);

  const [codes, setCodes] = useState<{
    order: GiftOrder;
    codes: GiftCode[];
  } | null>(null);

  const programQuery = useQuery({
    queryKey: ["giftcards-program"],
    queryFn: async () => (await giftCardsService.getProgram()).data,
  });
  const program = programQuery.data;
  const usable = Boolean(program?.enabled && !program.eligibility);

  const productsQuery = useQuery({
    queryKey: ["giftcards-products"],
    queryFn: async () => (await giftCardsService.products()).data,
    enabled: usable && program?.buyEnabled && tab === "buy",
  });
  const categoriesQuery = useQuery({
    queryKey: ["giftcards-categories"],
    queryFn: async () => (await giftCardsService.sellCategories()).data,
    enabled: usable && program?.sellEnabled && tab === "sell",
  });
  const cardTypesQuery = useQuery({
    queryKey: ["giftcards-card-types", categoryId],
    queryFn: async () =>
      (await giftCardsService.sellCardTypes(categoryId)).data,
    enabled: Boolean(usable && categoryId),
  });
  const ordersQuery = useQuery({
    queryKey: ["giftcards-orders"],
    queryFn: async () => (await giftCardsService.orders()).data,
    enabled: usable,
  });

  const products = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (productsQuery.data ?? []).filter(
      (p) => !term || p.title.toLowerCase().includes(term),
    );
  }, [productsQuery.data, search]);
  const displayedProducts = products.filter((item, index) => {
    const variants = products.filter((candidate) => candidate.title.trim().toLowerCase() === item.title.trim().toLowerCase() && candidate.country);
    if (new Set(variants.map((candidate) => candidate.country?.toUpperCase())).size < 2) return true;
    return products.findIndex((candidate) => candidate.title.trim().toLowerCase() === item.title.trim().toLowerCase()) === index;
  });
  const cardType =
    cardTypesQuery.data?.find((t) => t.id === cardTypeId) ?? null;
  const cardForm = cardType?.form?.trim().toLowerCase() ?? "";
  const isPhysicalCard = cardForm === "physical";
  const isElectronicCard = /^(e-?code|e-?card|electronic|digital)$/.test(cardForm);
  const receiptRequired = isPhysicalCard && /\b(?:cash|debit|credit)\s+receipt\b/i.test(cardType?.name ?? "") && !/\b(?:no|without)\s+(?:(?:cash|debit|credit)\s+)?receipt\b/i.test(cardType?.name ?? "");
  const amountNumber = Number(sellAmount);
  const amountError = validateGiftCardAmount(sellAmount, cardType);
  const showAmountError = Boolean(amountError && (saleAttempted || amountTouched || sellAmount.trim()));
  const amountRanges = cardType ? giftCardAmountRanges(cardType.name) : [];
  const amountUpperExclusive = cardType ? giftCardAmountUpperExclusive(cardType.name) : null;
  const amountHint = cardType ? (amountRanges.length
    ? `Accepted: ${amountRanges.map((range) => `${range.min}–${range.max}`).join(" or ")} ${cardType.currency}`
    : [cardType.minAmount != null ? `Min ${cardType.minAmount}` : "", cardType.maxAmount != null ? `Max ${cardType.maxAmount}` : "", amountUpperExclusive != null ? `Below ${amountUpperExclusive}` : ""].filter(Boolean).join(" · ") + (cardType.minAmount != null || cardType.maxAmount != null || amountUpperExclusive != null ? ` ${cardType.currency}` : "")) : "";
  const evidenceError = isPhysicalCard && !images.some((image) => image.kind === "card" && image.uri.startsWith("data:image/")) ? "Add a photo of your physical card." : receiptRequired && !images.some((image) => image.kind === "receipt") ? "Add your purchase receipt." : isElectronicCard && !code.trim() ? "Enter your e-card code." : !images.length && !code.trim() ? "Add a card photo or enter the card code." : !evidenceConfirmed ? "Confirm your evidence meets the terms of trade." : "";
  const saleStep = searchParams.get("step") === "review" && !amountError && !evidenceError ? 2 : 1;
  const setSaleStep = (step: 1 | 2) => {
    const url = new URL(window.location.href);
    if (step === 2) url.searchParams.set("step", "review");
    else url.searchParams.delete("step");
    window.history.pushState(null, "", url);
  };
  useEffect(() => {
    if (!initialSale || searchParams.get("step") !== "review" || saleStep === 2) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
    window.history.replaceState(null, "", url);
  }, [initialSale, searchParams, saleStep]);
  const payoutError = !payoutChain || !program?.payout.chains.includes(payoutChain) ? "Select a payout network." : "";
  const categories = (categoriesQuery.data ?? []).filter((category) =>
    category.name.toLowerCase().includes(sellSearch.trim().toLowerCase()),
  );
  const selectedCategory = categoriesQuery.data?.find((category) => category.id === categoryId);
  const continueSale = (typeId: string) => {
    const params = new URLSearchParams({ category: categoryId, type: typeId });
    setCardTypeOpen(false);
    router.push(`/cards/gift-cards/sell?${params.toString()}`);
  };

  useEffect(() => {
    if (!program) return;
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
    setPayoutChain((c) =>
      program.payout.chains.includes(c) ? c : (program.payout.chains[0] ?? ""),
    );
  }, [program]);

  useEffect(() => {
    setUnitPrice("");
    setQuantity(1);
  }, [product]);

  useEffect(() => {
    const price = Number(unitPrice);
    if (!product || !(price > 0)) {
      setBuyQuote(null);
      return;
    }
    setBuyQuote(null);
    let live = true;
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
        );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [product, unitPrice, quantity, chain, asset]);

  useEffect(() => {
    const amount = Number(sellAmount);
    if (!categoryId || !cardTypeId || !cardType || amountError || !payoutChain) {
      setSellQuote(null);
      return;
    }
    setSellQuote(null);
    let live = true;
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
        );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [categoryId, cardTypeId, cardType, amountError, sellAmount, payoutChain]);

  const refresh = () =>
    queryClient.invalidateQueries({
      predicate: (q) => String(q.queryKey[0]).startsWith("giftcards-"),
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

  const guarded = async (
    run: (v?: CardVerification) => Promise<void>,
    v?: CardVerification,
  ) => {
    setBusy(true);
    try {
      await run(v);
      setVerification(null);
    } catch (error) {
      if (
        !challenge(error, {
          run: (next) => guarded(run, next),
          context: "card",
        })
      ) {
        toast.error(
          error instanceof Error ? error.message : "Something went wrong",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const payOrder = async (order: FundingOrder): Promise<GiftOrder> => {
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
    setStatus("Confirming your payment…");
    let op = (await giftCardsService.confirmPayment(order.operation.id, txHash))
      .data;
    const started = Date.now();
    while (!isFinalGiftOrder(op.status) && Date.now() - started < 180_000) {
      setStatus(
        op.status === "AWAITING_PAYMENT"
          ? "Confirming your payment…"
          : "Getting your gift card…",
      );
      await sleep(4000);
      op = (await giftCardsService.order(op.id)).data;
    }
    return op;
  };

  const buy = async (transferVerification?: CardVerification) => {
    if (!product || !buyQuote) return;
    const balance = getMaxUsableBalanceForChain(profile, asset, chain);
    if (Number(buyQuote.totalUsd) > balance) {
      toast.error(
        `You need ${Number(buyQuote.totalUsd).toFixed(2)} ${asset} on ${CARD_CHAIN_LABELS[chain] ?? chain}.`,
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
      const order = (
        await giftCardsService.buy({
          sku: product.sku,
          unitPrice: Number(unitPrice),
          quantity,
          chain,
          asset,
        })
      ).data;
      const op = await payOrder(order);
      endOperation();
      if (op.status === "COMPLETED")
        toast.success("Your gift card is ready. Open it under My orders.");
      else if (
        op.status === "REFUNDED" ||
        op.status === "PAYOUT_PENDING" ||
        op.status === "PAYOUT_SENT"
      )
        toast.error(
          "The gift card couldn't be bought; your payment is being refunded.",
        );
      else if (op.status === "FAILED" || op.status === "EXPIRED")
        toast.error(op.error || "This order did not go through.");
      else
        toast.success(
          "Payment confirmed. We'll notify you when your gift card is ready.",
        );
      setProduct(null);
      setVerification(null);
      setTab("orders");
      refresh();
    } catch (error) {
      endOperation();
      if (!challenge(error, { run: (v) => buy(v), context: "transfer" }))
        toast.error(error instanceof Error ? error.message : "Payment failed");
    } finally {
      setStickyVerificationCode(null);
      setBusy(false);
      setStatus("");
    }
  };

  const addImages = async (files: FileList | null, kind: "card" | "receipt" = "card") => {
    if (!files?.length) return;
    if (Array.from(files).some((file) => !["image/jpeg", "image/png", "image/webp", ...(kind === "receipt" || !isPhysicalCard ? ["application/pdf"] : [])].includes(file.type) || file.size === 0)) return toast.error(kind === "card" && isPhysicalCard ? "Choose a valid JPEG, PNG, or WebP card photo." : "Choose a valid JPEG, PNG, WebP, or PDF file.");
    const room = MAX_IMAGES - images.length;
    if (room <= 0)
      return toast.error(`You can add at most ${MAX_IMAGES} photos.`);
    if (files.length > room) return toast.error(`You can add at most ${MAX_IMAGES} photos.`);
    setUploadingEvidence(true);
    try {
      const added = await Promise.all(
        Array.from(files)
          .slice(0, room)
          .map(async (f) => {
            const uri = await toDataUri(f);
            if (f.type.startsWith("image/")) {
              await new Promise<void>((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve();
                image.onerror = () => reject(new Error(`${f.name} is not a readable image.`));
                image.src = uri;
              });
            }
            return { name: f.name, uri, kind };
          }),
      );
      setImages((current) => [...current, ...added]);
      setEvidenceConfirmed(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add that photo",
      );
    } finally {
      setUploadingEvidence(false);
    }
  };

  const sell = () => {
    setSaleAttempted(true);
    if (!cardType || uploadingEvidence || amountError || evidenceError || payoutError || !sellQuote || Number(sellQuote.amount) !== amountNumber || sellQuote.cardType.id !== cardTypeId || sellQuote.payoutChain !== payoutChain) return;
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
      );
      toast.success(response.data.status === "SUBMITTED" || response.data.status === "HELD" ? "Your card was submitted and is pending verification." : "Your sale was submitted. Check your orders for its current status.");
      setImages([]);
      setEvidenceConfirmed(false);
      setCode("");
      setSellAmount("");
      setCardTypeOpen(false);
      if (initialSale) router.push("/cards/gift-cards?tab=orders");
      else setTab("orders");
      refresh();
    });
  };

  const showCodes = (order: GiftOrder) =>
    guarded(async (v) => {
      setCodes({
        order,
        codes: (await giftCardsService.codes(order.id, v)).data,
      });
    });

  if (programQuery.isLoading) {
    return (
      <section className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary-50" />
      </section>
    );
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
    );
  }

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: "buy", label: "Buy", show: program.buyEnabled },
    { key: "sell", label: "Sell", show: program.sellEnabled },
    { key: "orders", label: "My orders", show: true },
  ];

  return (
    <section className="space-y-6">
      {!initialSale && tab === "buy" ? <div aria-label={`Step ${product ? buyStep + 1 : 1} of 3`}><FlowStepIndicator currentStep={product ? buyStep : 0} totalSteps={3} /></div> : null}
      {tab === "sell" ? <div aria-label={`Step ${initialSale ? saleStep + 1 : 1} of 3`}><FlowStepIndicator currentStep={initialSale ? saleStep : 0} totalSteps={3} /></div> : null}
      {!initialSale && !product ? <div className="flex gap-2">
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
      </div> : null}

      {tab === "buy" && !product && (
        <div className="space-y-4">
          <p className="text-center text-sm text-gray-30 dark:text-gray-40">Step 1 of 3 · Select a gift card</p>
          <Input
            className={`${field} w-full`}
            placeholder="Search gift cards"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {productsQuery.isLoading ? (
            <div role="status" aria-label="Loading gift cards" className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4 sm:gap-x-4">
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="space-y-3"><Skeleton className="aspect-[1.45] w-full rounded-none" /><Skeleton className="mx-auto h-4 w-2/3" /></div>)}
            </div>
          ) : productsQuery.isError ? (
            <div role="alert" className="space-y-3 text-sm text-gray-30 dark:text-gray-40">
              <p>Couldn’t load gift cards. Please try again.</p>
              <Button type="button" variant="flowSecondary" onClick={() => productsQuery.refetch()}>Try again</Button>
            </div>
          ) : products.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4 sm:gap-x-4">
              {displayedProducts.map((p) => (
                <button
                  key={p.sku}
                  type="button"
                  onClick={() => {
                    const variants = (productsQuery.data ?? []).filter((item) => item.title.trim().toLowerCase() === p.title.trim().toLowerCase() && item.country);
                    if (new Set(variants.map((item) => item.country?.toUpperCase())).size > 1) { setRegionSearch(""); setRegionOptions(variants); }
                    else { setBuyStep(1); setProduct(p); }
                  }}
                  className="group flex min-w-0 flex-col items-center gap-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-70 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-secondary-50"
                >
                  <GiftCategoryArtwork name={p.title} imageUrl={p.imageUrl} />
                  <span className="w-full break-words text-sm font-semibold text-cryptoNight dark:text-white">
                    {p.title}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-30 dark:text-gray-40">
              {search.trim() ? "No gift cards match your search." : "No gift cards are currently available."}
            </p>
          )}
        </div>
      )}

      {tab === "sell" && (
        <div className="space-y-6">
          {!initialSale ? <>
          <Input className={`${field} w-full`} aria-label="Search gift cards to sell" placeholder="Search gift cards" value={sellSearch} onChange={(e) => setSellSearch(e.target.value)} />
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4 sm:gap-x-4">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === categoryId}
                onClick={() => {
                  setCategoryId(c.id);
                  setCardTypeId("");
                  setCardTypeSearch("");
                  setCardTypeOpen(true);
                }}
                className={`group flex min-w-0 flex-col items-center gap-2 border p-1 pb-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-70 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-secondary-50 ${c.id === categoryId ? "border-primary-60 bg-primary-70/5 ring-2 ring-primary-60/20" : "border-transparent hover:bg-gray-50 dark:hover:bg-secondary-60/50"}`}
              >
                <GiftCategoryArtwork name={c.name} imageUrl={c.image} />
                <span className={`w-full break-words text-sm font-semibold ${c.id === categoryId ? "text-primary-60" : "text-cryptoNight dark:text-white"}`}>{c.name}</span>
              </button>
            ))}
            {categoriesQuery.isLoading ? (
              Array.from({ length: 8 }, (_, index) => <div key={index} className="space-y-3"><Skeleton className="aspect-[1.45] w-full rounded-none" /><Skeleton className="mx-auto h-4 w-2/3" /></div>)
            ) : null}
          </div>
          {!categoriesQuery.isLoading && !categoriesQuery.isError && categories.length === 0 ? <p className="text-sm text-gray-30 dark:text-gray-40">{sellSearch.trim() ? "No gift cards match your search." : "No gift cards are currently available."}</p> : null}
          {categoriesQuery.isError ? <div role="alert" className="space-y-3 text-sm text-gray-30 dark:text-gray-40"><p>Couldn’t load gift card brands. Please try again.</p><Button type="button" variant="flowSecondary" onClick={() => categoriesQuery.refetch()}>Try again</Button></div> : null}
          </> : null}
          {initialSale && cardTypesQuery.isError ? <div role="alert" className="space-y-3 text-sm"><p>Couldn’t load card details.</p><Button type="button" variant="flowSecondary" onClick={() => cardTypesQuery.refetch()}>Try again</Button></div> : null}
          {initialSale && cardTypesQuery.isSuccess && !cardType ? <p role="alert" className="text-sm text-gray-30 dark:text-gray-40">This card type is unavailable. Go back and select another card.</p> : null}
          {initialSale && cardType ? (
            <form className={`w-full space-y-6 ${saleStep === 1 ? "rounded-2xl border border-black/10 bg-white/80 p-6 dark:border-white/10 dark:bg-secondary-50" : ""}`} noValidate onSubmit={(event) => { event.preventDefault(); if (saleStep === 1) { setSaleAttempted(true); if (!uploadingEvidence && !amountError && !evidenceError) setSaleStep(2); } else sell(); }}>
              {saleStep === 1 ? <h2 className="text-lg font-semibold text-cryptoNight dark:text-white">Card details</h2> : null}
              {saleStep === 1 ? <>
              <div className="grid gap-6 md:grid-cols-2 md:items-start">
              <div className="space-y-4">
              <div className="flex items-center gap-4"><div className="w-20 shrink-0 overflow-hidden rounded-lg"><GiftCategoryArtwork name={selectedCategory?.name ?? cardType.name} imageUrl={selectedCategory?.image} /></div><div><p className="text-sm font-semibold text-cryptoNight dark:text-white">{selectedCategory?.name ?? "Gift card"}</p><p className="mt-1 text-sm text-gray-30 dark:text-gray-40">{cardType.name}{cardType.form ? ` · ${cardType.form}` : ""}</p></div></div>
              {cardType.terms ? (
                <div className="space-y-2 rounded-xl border border-primary-70/25 bg-primary-70/5 p-4 dark:bg-primary-70/10"><p className="text-sm font-semibold text-cryptoNight dark:text-white">Terms of trade</p><p className="whitespace-pre-line text-sm leading-relaxed text-gray-30 dark:text-gray-40">{plainTerms(cardType.terms)}</p></div>
              ) : null}
              </div>
              <div className="space-y-6">
              <div className="grid gap-2">
              <label htmlFor="gift-card-value" className={saleLabel}>Card value ({cardType.currency})</label>
              {amountHint ? <p className="text-xs text-gray-500 dark:text-gray-400">{amountHint}</p> : null}
              <Input
                id="gift-card-value"
                className={`${saleField} ${showAmountError ? "border-red-500 dark:border-red-500" : ""}`}
                inputMode="decimal"
                placeholder="Enter amount"
                value={sellAmount}
                aria-invalid={showAmountError}
                aria-describedby={showAmountError ? "gift-card-value-error" : undefined}
                onBlur={() => setAmountTouched(true)}
                onChange={(e) => setSellAmount(e.target.value)}
              />
              {showAmountError ? <p id="gift-card-value-error" role="alert" className="text-xs text-red-500">{amountError}</p> : null}
              </div>
              <div className="space-y-2">
                <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">{isPhysicalCard ? "Upload clear photos required by the terms." : "Add evidence required by the terms."} Max {MAX_IMAGES} files, 4 MB each after compression.</p>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/5 bg-gray-95 px-4 py-3 text-sm font-semibold text-cryptoNight hover:bg-gray-90 dark:border-white/10 dark:bg-secondary-60 dark:text-white">
                  <ImagePlus className="size-4" /> Add card photos
                  <input
                    type="file"
                    accept={isPhysicalCard ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,application/pdf"}
                    multiple
                    disabled={uploadingEvidence}
                    className="sr-only"
                    onChange={(e) => {
                      addImages(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                {receiptRequired ? <label className="ml-2 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/5 bg-gray-95 px-4 py-3 text-sm font-semibold text-cryptoNight dark:border-white/10 dark:bg-secondary-60 dark:text-white"><ImagePlus className="size-4" /> Add required receipt<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploadingEvidence} className="sr-only" onChange={(e) => { addImages(e.target.files, "receipt"); e.target.value = ""; }} /></label> : null}
                {uploadingEvidence ? <p role="status" className="text-xs text-gray-500">Preparing your files…</p> : null}
                <div className="flex flex-wrap gap-2">
                  {images.map((img, i) => (
                    <div
                      key={`${img.name}-${i}`}
                      className="w-32 overflow-hidden rounded-xl border border-black/10 bg-gray-95 p-2 text-xs dark:border-white/10 dark:bg-secondary-60"
                    >
                      {img.uri.startsWith("data:image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img.uri} alt={`Preview of ${img.kind === "receipt" ? "receipt" : "card photo"} ${i + 1}`} className="mb-2 aspect-video w-full rounded-md object-contain" />
                      ) : <p className="mb-2">PDF document</p>}
                      <p className="break-all">{img.kind === "receipt" ? "Receipt: " : ""}{img.name}</p>
                      <button
                        type="button"
                        className="mt-2 inline-flex items-center gap-1 text-red-500"
                        onClick={() => { setImages((list) => list.filter((_, j) => j !== i)); setEvidenceConfirmed(false); }}
                        aria-label={`Remove ${img.name}`}
                      >
                        <X className="size-3" /> Remove
                      </button>
                    </div>
                  ))}
                </div>
                <div className="grid gap-2">
                <label htmlFor="gift-card-code" className={saleLabel}>Card code {!isElectronicCard ? <span className="font-normal">(optional)</span> : null}</label>
                <Input
                  id="gift-card-code"
                  className={saleField}
                  aria-invalid={Boolean(saleAttempted && isElectronicCard && !code.trim())}
                  aria-describedby={saleAttempted && isElectronicCard && !code.trim() ? "gift-card-evidence-error" : undefined}
                  maxLength={500}
                  placeholder="Enter card code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                </div>
                <label className="flex items-start gap-2 text-xs leading-relaxed text-gray-30 dark:text-gray-40"><input type="checkbox" className="mt-0.5 accent-primary-70" checked={evidenceConfirmed} aria-invalid={Boolean(saleAttempted && evidenceError && !evidenceConfirmed)} aria-describedby={saleAttempted && evidenceError && !evidenceConfirmed ? "gift-card-evidence-error" : undefined} onChange={(event) => setEvidenceConfirmed(event.target.checked)} /> <span>My evidence meets the terms of trade.</span></label>
                {saleAttempted && evidenceError ? <p id="gift-card-evidence-error" role="alert" className="text-xs text-red-500">{evidenceError}</p> : null}
              </div>
              <Button type="submit" variant="flow" size="flow" disabled={busy || uploadingEvidence || (Boolean(sellAmount.trim()) && Boolean(amountError))}>
                <span className="relative z-10 flex items-center justify-center gap-2 text-sm font-semibold xs:text-base">{busy ? <Loader2 className="animate-spin" /> : null} Continue</span>
                {!busy ? <span aria-hidden="true" className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full" /> : null}
              </Button>
              </div>
              </div>
              </> : <>
              <div className="rounded-2xl border border-primary-70/30 bg-primary-70/5 p-4 dark:bg-primary-70/10">
                <p className="text-sm font-semibold text-cryptoNight dark:text-white">Estimated payout in {sellQuote?.payoutAsset ?? "USDC"}{payoutChain ? ` on ${CARD_CHAIN_LABELS[payoutChain] ?? payoutChain}` : ""}</p>
                <p className="mt-1 text-sm text-gray-30 dark:text-gray-40">The final amount depends on the rate when our partner accepts your card.</p>
              </div>
              <div className="space-y-5 rounded-2xl border border-black/10 bg-white/80 p-5 text-sm dark:border-white/10 dark:bg-secondary-50 sm:p-6">
              <div className="space-y-4 [&>div]:gap-4 [&>div>span:last-child]:text-right"><Row label="Card type" value={cardType.name} /><Row label="Card value" value={`${sellAmount} ${cardType.currency}`} /></div>
              <div className="border-t border-black/10 dark:border-white/10" />
              <fieldset className="space-y-2"><legend className={`${saleLabel} mb-2`}>Payout network</legend>
              <div className="flex flex-wrap gap-2">
                {program.payout.chains.map((c) => (
                  <Chip
                    key={c}
                    active={c === payoutChain}
                    label={CARD_CHAIN_LABELS[c] ?? c}
                    onClick={() => setPayoutChain(c)}
                  />
                ))}
              </div>
              {saleAttempted && payoutError ? <p role="alert" className="text-xs text-red-500">{payoutError}</p> : null}</fieldset>
              <div className="border-t border-black/10 dark:border-white/10" />
              <div className="space-y-4">
                {sellQuote ? (
                  <>
                    <Row
                      label="Estimated value"
                      value={money(sellQuote.estimatedUsd)}
                    />
                    {Number(sellQuote.kellonFeeUsd) > 0 ? (
                      <Row
                        label="Kellon fee"
                        value={money(sellQuote.kellonFeeUsd)}
                      />
                    ) : null}
                    {Number(sellQuote.owedUsd) > 0 ? (
                      <Row
                        label="Card fees you owe"
                        value={money(sellQuote.owedUsd)}
                      />
                    ) : null}
                    <Row
                      label="Estimated payout"
                      value={`${Number(sellQuote.estimatedPayoutUsd).toFixed(2)} ${sellQuote.payoutAsset}`}
                      strong
                    />
                  </>
                ) : (
                  <p className="text-gray-30 dark:text-gray-40">
                    {quoteError ?? (saleAttempted && !amountError ? "Waiting for your estimate…" : "Enter a card value for an estimate.")}
                  </p>
                )}
              </div>
              </div>
              </>}
              {saleStep === 2 ? <div className="grid gap-3 md:grid-cols-2">
              <Button type="button" variant="flowSecondary" size="flow" onClick={() => window.history.back()}>Back</Button>
              <Button
                type="submit"
                variant="flow"
                size="flow"
                disabled={busy}
              >
                <span className="relative z-10 flex items-center justify-center gap-2 text-sm font-semibold xs:text-base">{busy ? <Loader2 className="animate-spin" /> : null} Sell gift card</span>
                {!busy ? <span aria-hidden="true" className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full" /> : null}
              </Button>
              </div> : null}
            </form>
          ) : null}
        </div>
      )}

      {tab === "orders" && (
        <div className="space-y-3">
          {ordersQuery.isLoading ? (
            <Loader2 className="size-5 animate-spin text-primary-50" />
          ) : ordersQuery.data?.length ? (
            ordersQuery.data.map((o) => (
              <div
                key={o.id}
                className={`${panel} flex flex-wrap items-center justify-between gap-3`}
              >
                <div>
                  <p className="text-sm font-semibold text-cryptoNight dark:text-white">
                    {o.side === "BUY" ? "Bought" : "Sold"} ·{" "}
                    {o.giftCard.title ?? "Gift card"}
                  </p>
                  <p className="text-xs text-gray-30 dark:text-gray-40">
                    {new Date(o.createdAt).toLocaleString()} ·{" "}
                    {o.side === "SELL" && (o.status === "SUBMITTED" || o.status === "HELD" || o.status === "NEEDS_REVIEW") ? "Pending verification" : STATUS_LABEL[o.status] ?? o.status}
                    {o.side === "BUY"
                      ? ` · paid ${money(o.totalUsd)}`
                      : o.payoutUsd
                        ? ` · received ${money(o.payoutUsd)}`
                        : o.giftCard.estimatedUsd
                          ? ` · est. ${money(o.giftCard.estimatedUsd)}`
                          : ""}
                  </p>
                  {o.error && ["FAILED", "REFUNDED"].includes(o.status) ? (
                    <p className="text-xs text-rose-500">{o.error}</p>
                  ) : null}
                </div>
                {o.giftCard.codesReady ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => showCodes(o)}
                  >
                    Show code
                  </Button>
                ) : null}
              </div>
            ))
          ) : (
            <p className="text-sm text-gray-30 dark:text-gray-40">
              No gift card orders yet.
            </p>
          )}
        </div>
      )}

      {isDesktop ? (
        <Dialog open={cardTypeOpen} onOpenChange={setCardTypeOpen}>
          <DialogContent showCloseButton={false} className="flex max-h-[85dvh] flex-col gap-4 sm:max-w-[425px] bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 dark:bg-none dark:bg-black2 border-none rounded-[32px] outline-none">
            <DialogHeader className="relative -mx-6 -mt-6 border-b border-black/10 px-6 py-6 pr-14 text-left dark:border-white/10">
              <DialogTitle className="text-xl font-bold text-black dark:text-white">Choose a card type</DialogTitle>
              <DialogDescription className="mt-2 text-sm text-gray-500 dark:text-gray-40">Select the type of {selectedCategory?.name ?? "gift card"} you want to sell.</DialogDescription>
              <button type="button" aria-label="Close" onClick={() => setCardTypeOpen(false)} className="absolute right-6 top-6 text-gray-500 hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-60 dark:text-gray-40 dark:hover:text-white"><X className="size-5" /></button>
            </DialogHeader>
            {cardTypesQuery.isLoading ? <p role="status" className="text-sm">Loading card types…</p> : cardTypesQuery.isError ? <div role="alert" className="space-y-3"><p>Couldn’t load card types.</p><Button type="button" variant="flowSecondary" onClick={() => cardTypesQuery.refetch()}>Try again</Button></div> : (cardTypesQuery.data ?? []).length === 0 ? <p className="text-sm">No card types are currently available.</p> : <>
                <div className="flex min-h-0 flex-col">
                  <Input aria-label="Search card types" value={cardTypeSearch} onChange={(event) => setCardTypeSearch(event.target.value)} maxLength={80} placeholder="Search..." className="mb-2 h-10 rounded-xl bg-gray-95 dark:bg-secondary-60" />
                  <div id="gift-card-types" className="max-h-[min(440px,50dvh)] overflow-y-auto" role="listbox" aria-label="Card type">
                    {(cardTypesQuery.data ?? []).map((t, index) => ({ t, index })).filter(({ t }) => `${t.name} ${t.country ?? ""} ${t.form ?? ""}`.toLowerCase().includes(cardTypeSearch.trim().toLowerCase())).map(({ t, index }) => <button key={`${t.id}-${index}`} type="button" role="option" aria-selected={cardTypeId === t.id} onClick={() => continueSale(t.id)} className="flex w-full items-center justify-between rounded-lg border border-transparent px-3 py-3 text-left text-sm font-semibold text-gray-30 hover:border-primary-60/40 hover:bg-primary-70/5 hover:text-primary-60 focus-visible:border-primary-60/40 focus-visible:bg-primary-70/5 focus-visible:text-primary-60 dark:text-gray-40 dark:hover:bg-primary-70/10">{t.name}{t.form ? ` · ${t.form}` : ""}</button>)}
                    {!(cardTypesQuery.data ?? []).some((t) => `${t.name} ${t.country ?? ""} ${t.form ?? ""}`.toLowerCase().includes(cardTypeSearch.trim().toLowerCase())) ? <p className="px-3 py-4 text-sm text-gray-500" role="status">No matching options.</p> : null}
                  </div>
                </div>
            </>}
          </DialogContent>
        </Dialog>
      ) : (
        <Drawer open={cardTypeOpen} onOpenChange={setCardTypeOpen}>
          <DrawerContent className="max-h-[85dvh] bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 dark:bg-none dark:bg-black2 border-none rounded-t-[32px] outline-none [&>button]:hidden">
            <div className="flex min-h-0 flex-col gap-4 p-5 pb-8">
              <div className="relative -mx-5 shrink-0 border-b border-black/10 px-5 pb-5 pr-14 text-left dark:border-white/10">
                <DrawerTitle className="text-xl font-bold text-black dark:text-white">Choose a card type</DrawerTitle>
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-40">Select the type of {selectedCategory?.name ?? "gift card"} you want to sell.</p>
                <button type="button" aria-label="Close" onClick={() => setCardTypeOpen(false)} className="absolute right-5 top-0 text-gray-500 hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-60 dark:text-gray-40 dark:hover:text-white"><X className="size-5" /></button>
              </div>
              {cardTypesQuery.isLoading ? <p role="status" className="text-sm">Loading card types…</p> : cardTypesQuery.isError ? <div role="alert" className="space-y-3"><p>Couldn’t load card types.</p><Button type="button" variant="flowSecondary" onClick={() => cardTypesQuery.refetch()}>Try again</Button></div> : (cardTypesQuery.data ?? []).length === 0 ? <p className="text-sm">No card types are currently available.</p> : <><Input aria-label="Search card types" value={cardTypeSearch} onChange={(event) => setCardTypeSearch(event.target.value)} maxLength={80} placeholder="Search..." className="h-10 shrink-0 rounded-xl bg-gray-95 dark:bg-secondary-60" /><div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain">{(cardTypesQuery.data ?? []).map((t, index) => ({ t, index })).filter(({ t }) => `${t.name} ${t.country ?? ""} ${t.form ?? ""}`.toLowerCase().includes(cardTypeSearch.trim().toLowerCase())).map(({ t, index }) => <button key={`${t.id}-${index}`} type="button" className="w-full rounded-[24px] border border-black/5 bg-white p-5 text-left text-sm font-bold text-black transition-all hover:bg-gray-50 dark:border-white/10 dark:bg-secondary-60 dark:text-white dark:hover:bg-secondary-60/50" onClick={() => continueSale(t.id)}>{t.name}{t.form ? ` · ${t.form}` : ""}</button>)}{!(cardTypesQuery.data ?? []).some((t) => `${t.name} ${t.country ?? ""} ${t.form ?? ""}`.toLowerCase().includes(cardTypeSearch.trim().toLowerCase())) ? <p role="status" className="text-sm text-gray-500">No matching options.</p> : null}</div></>}
            </div>
          </DrawerContent>
        </Drawer>
      )}

      <Dialog open={regionOptions.length > 0} onOpenChange={(open) => { if (!open) setRegionOptions([]); }}>
        <DialogContent className="max-h-[80dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Select region</DialogTitle><DialogDescription>Choose where the gift card will be redeemed.</DialogDescription></DialogHeader>
          <Input aria-label="Search regions" placeholder="Search regions" value={regionSearch} onChange={(event) => setRegionSearch(event.target.value)} />
          <div className="space-y-2">{regionOptions.filter((option) => `${option.title} ${option.country ?? ""}`.toLowerCase().includes(regionSearch.trim().toLowerCase())).map((option) => <button key={option.sku} type="button" className="w-full rounded-xl border border-gray-80 p-4 text-left text-sm font-semibold text-cryptoNight hover:border-primary-60 dark:border-white/10 dark:text-white" onClick={() => { setBuyStep(1); setProduct(option); setRegionOptions([]); }}>{option.title} · {option.country}</button>)}</div>
        </DialogContent>
      </Dialog>

          {product ? (
            <div className="w-full space-y-4 rounded-2xl border border-black/10 bg-white/80 p-6 dark:border-white/10 dark:bg-secondary-50">
              <p className="text-center text-sm text-gray-30 dark:text-gray-40">{buyStep === 1 ? "Step 2 of 3 · Choose an amount" : "Step 3 of 3 · Review and pay"}</p>
              {buyStep === 1 ? <>
              <h2 className="text-lg font-semibold text-cryptoNight dark:text-white">{product.title}</h2>
              {product.country ? <p className="text-sm text-gray-30 dark:text-gray-40">Redemption region: {product.country}</p> : null}
              <div className="mx-auto w-full max-w-sm"><GiftCategoryArtwork name={product.title} imageUrl={product.imageUrl} /></div>
              {product.fixedPrices.length ? (
                <div className="grid grid-cols-2 gap-3">
                  {product.fixedPrices.map((v) => (
                    <button key={v} type="button" aria-pressed={String(v) === unitPrice} onClick={() => setUnitPrice(String(v))} className={`rounded-xl border p-4 text-center text-sm font-semibold ${String(v) === unitPrice ? "border-primary-60 bg-primary-70/5 text-primary-60 ring-2 ring-primary-60/20" : "border-black/10 text-cryptoNight dark:border-white/10 dark:text-white"}`}>{v} {product.currency}</button>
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
              <Button type="button" variant="flowSecondary" size="flow" onClick={() => setProduct(null)}>Back to gift cards</Button>
              <Button type="button" variant="flow" size="flow" disabled={!Number.isFinite(Number(unitPrice)) || Number(unitPrice) <= 0 || (product.fixedPrices.length ? !product.fixedPrices.includes(Number(unitPrice)) : (product.minPrice != null && Number(unitPrice) < product.minPrice) || (product.maxPrice != null && Number(unitPrice) > product.maxPrice))} onClick={() => setBuyStep(2)}>Continue</Button>
              </> : <>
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
              <Button type="button" variant="flowSecondary" size="flow" disabled={busy} onClick={() => setBuyStep(1)}>Back to amount</Button>
              <Button
                variant="flow"
                size="flow"
                disabled={busy || !buyQuote || buyQuote.sku !== product.sku || Number(buyQuote.unitPrice) !== Number(unitPrice) || buyQuote.quantity !== quantity || buyQuote.chain !== chain || buyQuote.asset !== asset}
                onClick={() => buy()}
              >
                {busy ? <Loader2 className="animate-spin" /> : null}
                {buyQuote
                  ? `Pay ${Number(buyQuote.totalUsd).toFixed(2)} ${asset}`
                  : "Pay"}
              </Button>
              </>}
            </div>
          ) : null}

      <Dialog
        open={Boolean(codes)}
        onOpenChange={(open) => !open && setCodes(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {codes?.order.giftCard.title ?? "Your gift card"}
            </DialogTitle>
            <DialogDescription>
              Keep these private. Anyone with the code can spend the card.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {codes?.codes.map((c, i) => (
              <div
                key={i}
                className="space-y-1 rounded-lg bg-gray-90 p-3 text-sm dark:bg-secondary-60"
              >
                {(["cardNumber", "pin"] as const).map((k) =>
                  c[k] ? (
                    <div
                      key={k}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-xs text-gray-30 dark:text-gray-40">
                        {k === "pin" ? "PIN" : "Code"}
                      </span>
                      <button
                        type="button"
                        className="flex items-center gap-1 font-mono font-semibold text-cryptoNight dark:text-white"
                        onClick={() => {
                          navigator.clipboard.writeText(c[k]!);
                          toast.success("Copied");
                        }}
                      >
                        {c[k]} <Copy className="size-3" />
                      </button>
                    </div>
                  ) : null,
                )}
                {c.claimUrl ? (
                  <a
                    href={c.claimUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-primary-50 underline"
                  >
                    Open the card
                  </a>
                ) : null}
                {c.expiryDate ? (
                  <p className="text-xs text-gray-30 dark:text-gray-40">
                    Expires {c.expiryDate}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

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
  );
}
