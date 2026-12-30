"use client";

import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowRight, Copy, Loader2 } from "lucide-react";
import QRCode from "qrcode";
import { beginOperation, endOperation } from "@/services/api";
import {
  initiateBreezPurchase,
  type BreezAsset,
  type BreezChain,
  type BreezPurchase,
} from "@/services/api/breez";
import { copyToClipboard } from "@/lib/copy-to-clipboard";
import { getTransactionDetailsPath } from "@/lib/transaction-navigation";
import { Button } from "@/components/ui/button";
import Keypad from "@/components/Keypad";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import AssetNetworkIcon from "@/components/wallet/AssetNetworkIcon";
import ChainIcon from "@/components/wallet/ChainIcon";
import FlowHeader from "@/components/wallet/shared/FlowHeader";
import FlowStepIndicator from "@/components/wallet/shared/FlowStepIndicator";
import FlowActionFooter from "@/components/wallet/shared/FlowActionFooter";
import { cn } from "@/lib/utils";
import { formatNumberWithCommas } from "@/lib/format-number-with-comma";
import { formatCashAppExpiry } from "@/lib/cash-app-expiry";
import {
  cashAppAmountSchema,
  applyCashAppKeypadInput,
  parseCashAppAmountInput,
  type CashAppAmountFormValues,
} from "@/lib/cash-app-amount";

const chains: { value: BreezChain; label: string }[] = [
  { value: "base", label: "Base" },
  { value: "polygon", label: "Polygon" },
  { value: "solana", label: "Solana" },
];

export default function CashAppBuy() {
  const router = useRouter();
  const isMobile = useMediaQuery("(max-width: 1023px)");
  const [isAmountEditorOpen, setIsAmountEditorOpen] = useState(false);
  const form = useForm<CashAppAmountFormValues>({
    resolver: zodResolver(cashAppAmountSchema),
    defaultValues: { amount: "" },
    mode: "onChange",
  });
  const currentAmount = useWatch({ control: form.control, name: "amount" });
  const [asset, setAsset] = useState<BreezAsset>("USDC");
  const [chain, setChain] = useState<BreezChain>("base");
  const [order, setOrder] = useState<BreezPurchase | null>(null);
  const [qr, setQr] = useState("");
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const inFlight = useRef(false);
  const validAmount = form.formState.isValid;

  const handleKeypadPress = (key: string) => {
    const current = form.getValues("amount");
    const next = applyCashAppKeypadInput(current, key);
    form.setValue("amount", next, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
    if (!uncertain) setError("");
  };

  useEffect(() => {
    if (!order) return;
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    let active = true;
    QRCode.toDataURL(order.invoice, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 320,
    })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        if (active) setQr("");
      });
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [order]);

  const submit = async ({ amount }: CashAppAmountFormValues) => {
    if (!validAmount || inFlight.current || uncertain) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    beginOperation(false);
    try {
      const created = await initiateBreezPurchase({
        fiatAmount: Number(amount),
        cryptoCurrencyCode: asset,
        chain,
      });
      setOrder(created);
    } catch (cause) {
      const status = (cause as { status?: number })?.status;
      const ambiguous = !status || status >= 500;
      setUncertain(ambiguous);
      setError(
        ambiguous
          ? "We couldn't confirm whether an order was created. Check your transaction history before starting another purchase."
          : cause instanceof Error
            ? cause.message
            : "Unable to create your order.",
      );
    } finally {
      endOperation();
      setBusy(false);
      inFlight.current = false;
    }
  };

  const seconds =
    order && now
      ? Math.max(0, Math.floor((Date.parse(order.expiresAt) - now) / 1000))
      : 0;
  const expired = Boolean(order && now && seconds === 0);
  const label = chains.find((item) => item.value === chain)?.label;

  return (
    <main className="container mx-auto flex min-h-[100dvh] max-w-2xl flex-col pb-[env(safe-area-inset-bottom)] md:min-h-[90dvh] md:pb-32 md:pt-20">
      <FlowHeader
        title={order ? "Complete payment" : "Cash App"}
        onBack={() => router.back()}
        onClose={() => router.push("/")}
        className="mb-4 px-3 pt-2 sm:mb-8 sm:px-4 sm:pt-4"
      />
      <FlowStepIndicator currentStep={order ? 1 : 0} totalSteps={2} />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-3 sm:px-4 md:w-lg md:max-w-2xl md:px-0">
        {!order ? (
          <Form {...form}>
            <div className="flex flex-1 flex-col">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem className="space-y-3 pb-8 text-center">
                    <FormLabel className="block text-sm text-gray-500 dark:text-gray-40">
                      You pay (USD)
                    </FormLabel>
                    <div className="flex items-center justify-center gap-2 text-3xl font-bold text-black dark:text-white">
                      <span>$</span>
                      <FormControl>
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          maxLength={32}
                          readOnly={isMobile}
                          onClick={() => {
                            if (isMobile) setIsAmountEditorOpen(true);
                          }}
                          {...field}
                          value={formatNumberWithCommas(field.value)}
                          onChange={(event) => {
                            const sanitized = parseCashAppAmountInput(
                              event.target.value,
                            );
                            if (sanitized === null) return;
                            field.onChange(sanitized);
                            if (!uncertain) setError("");
                          }}
                          placeholder="0.00"
                          className="w-40 bg-transparent text-center outline-none placeholder:text-gray-400"
                        />
                      </FormControl>
                      <span className="text-sm font-medium text-gray-500">
                        USD
                      </span>
                    </div>
                    <FormMessage className="text-center text-sm" />
                  </FormItem>
                )}
              />
              <section className="mb-8">
                <h2 className="mb-3 text-xs font-light text-gray-500 dark:text-gray-400">
                  Select Asset
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      { symbol: "USDC", name: "USD Coin" },
                      { symbol: "USDT", name: "Tether" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      aria-pressed={asset === item.symbol}
                      onClick={() => setAsset(item.symbol)}
                      className={cn(
                        "flex min-w-0 cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all",
                        asset === item.symbol
                          ? "border-primary-60 bg-primary-70/5 ring-2 ring-primary-60/20"
                          : "border-black/5 bg-white hover:bg-gray-50 dark:border-white/10 dark:bg-secondary-50 dark:hover:bg-secondary-60/50",
                      )}
                    >
                      <AssetNetworkIcon symbol={item.symbol} />
                      <span className="min-w-0">
                        <span
                          className={cn(
                            "block truncate text-sm font-bold",
                            asset === item.symbol
                              ? "text-primary-60"
                              : "text-black dark:text-white",
                          )}
                        >
                          {item.symbol}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-gray-500">
                          {item.name}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              <section className="mb-8">
                <h2 className="mb-3 text-xs font-light text-gray-500 dark:text-gray-400">
                  Select Network
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  {chains.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={chain === item.value}
                      onClick={() => setChain(item.value)}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-left text-sm font-bold transition-all",
                        chain === item.value
                          ? "border-primary-60 bg-primary-70/5 ring-2 ring-primary-60/20 text-primary-60"
                          : "border-black/5 bg-white text-black hover:bg-gray-50 dark:border-white/10 dark:bg-secondary-50 dark:text-white dark:hover:bg-secondary-60/50",
                      )}
                    >
                      <ChainIcon name={item.label} size={20} />
                      {item.label}
                    </button>
                  ))}
                </div>
              </section>
              {error && (
                <p role="alert" className="text-sm text-red-500">
                  {error}
                </p>
              )}
              <FlowActionFooter
                onClick={() => void form.handleSubmit(submit)()}
                disabled={!validAmount || busy || uncertain}
                showShimmer={validAmount && !busy && !uncertain}
                sticky={false}
              >
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Continue to Cash App{" "}
                {!busy && <ArrowRight className="h-4 w-4" />}
              </FlowActionFooter>
              {uncertain && (
                <Link
                  href="/transactions"
                  className="block text-center text-sm text-primary-50 underline"
                >
                  View transaction history
                </Link>
              )}
              <Drawer
                open={isAmountEditorOpen}
                onOpenChange={setIsAmountEditorOpen}
              >
                <DrawerContent className="rounded-t-[28px] border-black/5 bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 dark:border-white/10 dark:bg-none dark:bg-secondary-50 xs:px-4 [&>div:first-child]:hidden">
                  <DrawerHeader className="sr-only">
                    <DrawerTitle>Enter amount</DrawerTitle>
                    <DrawerDescription aria-live="polite">
                      Amount: {currentAmount || "0"} USD
                    </DrawerDescription>
                  </DrawerHeader>
                  <div className="mx-auto w-full max-w-md">
                    <FlowActionFooter
                      sticky={false}
                      className="mb-3 xs:mb-4"
                      onClick={() => setIsAmountEditorOpen(false)}
                      showShimmer={validAmount}
                    >
                      Done
                    </FlowActionFooter>
                    <Keypad
                      onPress={handleKeypadPress}
                      className="gap-2 xs:gap-3"
                      buttonClassName="h-12 xs:h-14 rounded-2xl bg-white dark:bg-secondary-60"
                    />
                  </div>
                </DrawerContent>
              </Drawer>
            </div>
          </Form>
        ) : (
          <div className="space-y-6">
            <div className="text-center">
              <p className="text-3xl font-bold text-black dark:text-white">
                ${formatNumberWithCommas(order.amount.input.toFixed(2))}
              </p>
              <p className="mt-2 text-sm text-gray-500 dark:text-gray-40">
                Pay this Lightning invoice in Cash App to receive {asset} on{" "}
                {label}.
              </p>
              <p className="mt-3 text-sm font-medium text-primary-50 dark:text-primary-80">
                {expired
                  ? "Invoice expired"
                  : now
                    ? `Expires in ${formatCashAppExpiry(seconds)}`
                    : "Checking expiry..."}
              </p>
            </div>
            <div className="flex flex-col items-center gap-4 rounded-lg border border-black/10 p-5 dark:border-white/10">
              {qr && !expired && now > 0 && (
                <Image
                  src={qr}
                  alt="Lightning invoice QR code"
                  width={260}
                  height={260}
                  unoptimized
                  className="h-auto w-full max-w-[260px] rounded-lg bg-white"
                />
              )}
              <button
                type="button"
                onClick={() =>
                  void copyToClipboard(
                    order.invoice,
                    "Lightning invoice copied",
                  )
                }
                disabled={expired || !now}
                className="inline-flex max-w-full items-center gap-2 rounded-lg border border-black/10 px-3 py-2 text-sm text-black disabled:opacity-50 dark:border-white/10 dark:text-white"
              >
                <span className="max-w-[200px] truncate">{order.invoice}</span>
                <Copy className="h-4 w-4 shrink-0" />
              </button>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-40">You receive</dt>
                <dd className="font-semibold text-black dark:text-white">
                  {formatNumberWithCommas(order.amount.receivable)} {asset}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-40">Destination</dt>
                <dd className="font-semibold text-black dark:text-white">
                  {label}
                </dd>
              </div>
              {order.fee != null && (
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500 dark:text-gray-40">
                    Service fee
                  </dt>
                  <dd className="font-semibold text-black dark:text-white">
                    {formatNumberWithCommas(order.fee)} {order.feeCurrency || ""}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-40">
                  Order reference
                </dt>
                <dd className="max-w-[60%] truncate font-semibold text-black dark:text-white">
                  {order.orderId || order.transactionId}
                </dd>
              </div>
            </dl>
            <Button
              type="button"
              disabled={expired || !now}
              onClick={() =>
                void copyToClipboard(order.invoice, "Lightning invoice copied")
              }
              className="w-full"
            >
              Copy Lightning invoice
            </Button>
            <Link
              href={getTransactionDetailsPath(order.transactionId, "flow")}
              className="block text-center text-sm text-primary-50 underline"
            >
              Track order status
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
