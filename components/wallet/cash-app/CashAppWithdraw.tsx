"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Keypad from "@/components/Keypad";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";
import AssetNetworkIcon from "@/components/wallet/AssetNetworkIcon";
import ChainIcon from "@/components/wallet/ChainIcon";
import FlowHeader from "@/components/wallet/shared/FlowHeader";
import FlowStepIndicator from "@/components/wallet/shared/FlowStepIndicator";
import FlowActionFooter from "@/components/wallet/shared/FlowActionFooter";
import TransferVerificationModal from "@/components/wallet/send/TransferVerificationModal";
import { useOfframpFunding } from "@/hooks/useOfframpFunding";
import { useUser } from "@/hooks/use-user";
import { getWithdrawableAssets, type WithdrawableAsset } from "@/lib/withdraw-assets";
import { isCashAppDepositValid } from "@/lib/cash-app-withdrawal";
import { chainStatus } from "@/lib/chain-status";
import { getTransactionDetailsPath } from "@/lib/transaction-navigation";
import { beginOperation, endOperation } from "@/services/api";
import { OfframpApiError, OfframpVerificationRequiredError, offrampService, type OfframpResponse } from "@/services/api/off-ramp";
import { getEnabledTransactionVerificationMethods, securityService } from "@/services/api/security";
import { getOtpChannelForMethod, getVerificationTypeForMethod, transferService, type VerificationMethod } from "@/services/api/transfers";
import type { User } from "@/types/db";
import { cn } from "@/lib/utils";
import { formatNumberWithCommas } from "@/lib/format-number-with-comma";

const networks = [{ key: "base", name: "Base" }, { key: "polygon", name: "Polygon" }, { key: "solana", name: "Solana" }] as const;

export default function CashAppWithdraw({ profile }: { profile: User }) {
  const router = useRouter();
  const isMobile = useMediaQuery("(max-width: 1023px)");
  const [amountEditorOpen, setAmountEditorOpen] = useState(false);
  const { data: currentProfile } = useUser(profile, { live: true });
  const { fundOfframpOrder } = useOfframpFunding();
  const assets = useMemo(() => getWithdrawableAssets(currentProfile?.assets ?? profile.assets ?? []).filter((item) => ["base", "polygon", "solana"].includes(item.network.key)), [currentProfile?.assets, profile.assets]);
  const [selection, setSelection] = useState("");
  const [orderSelection, setOrderSelection] = useState<WithdrawableAsset | null>(null);
  const selected = orderSelection ?? (selection ? assets.find((item) => `${item.symbol}:${item.network.key}` === selection) : assets[0]);
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [step, setStep] = useState<"details" | "recipient" | "review" | "fund" | "submitted">("details");
  const [order, setOrder] = useState<OfframpResponse | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertainState, setUncertain] = useState(false);
  const [startedHere, setStartedHere] = useState(false);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [methods, setMethods] = useState<VerificationMethod[]>([]);
  const [method, setMethod] = useState<VerificationMethod>("email_otp");
  const [otpSent, setOtpSent] = useState(false);
  const [resending, setResending] = useState(false);
  const inFlight = useRef(false);
  const operationStarted = useRef(false);
  const fundingAttempted = useRef(false);
  const verificationRef = useRef<{ type: VerificationMethod; code: string } | null>(null);
  const pendingKey = `kellon-cash-app-withdrawal:${profile.id}`;
  const previous = useSyncExternalStore(
    (notify) => { window.addEventListener("storage", notify); return () => window.removeEventListener("storage", notify); },
    () => { try { return sessionStorage.getItem(pendingKey); } catch { return "storage-unavailable"; } },
    () => null,
  );
  const previousPending = !startedHere && previous !== null;
  const previousTransactionId = previous && previous !== "pending" && previous !== "storage-unavailable" ? previous : "";
  const uncertain = uncertainState || previousPending;
  const amountValue = Number(amount);
  const amountValid = Boolean(selected && /^\d+(?:\.\d{1,6})?$/.test(amount) && amountValue > 0 && amountValue <= selected.balance);
  const valid = amountValid && /^\$[A-Za-z0-9]{1,20}$/.test(recipient.trim());
  const transactionId = order?.transactionId;
  const destination = order?.depositAddress || order?.depositInstructions?.address;
  const selectedSymbol = selected?.symbol;
  const availableNetworks = assets.filter((item) => item.symbol === selectedSymbol);
  function updateAmount(value: string) {
    const next = value.replace(/,/g, "");
    if (/^\d*\.?\d{0,6}$/.test(next) && next.length <= 32) setAmount(next);
  }
  function keypadPress(key: string) {
    if (key === "clear") updateAmount("");
    else if (key === "delete") updateAmount(amount.slice(0, -1));
    else updateAmount(key === "." && !amount ? "0." : amount + key);
  }
  useEffect(() => {
    if (!order) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [order]);
  const depositValid = isCashAppDepositValid(order, selected, now);

  async function prepareVerification() {
    if (!valid || busy || uncertain || !selected) return;
    const blocked = chainStatus.blockedMessage(selected.network.key, "out");
    if (blocked) { setError(blocked); return; }
    setBusy(true);
    setError("");
    try {
      const available = getEnabledTransactionVerificationMethods(await securityService.getSettings());
      setMethods(available);
      const next = available[0] ?? "totp";
      setMethod(next);
      setOtpSent(next === "totp");
      setVerificationOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load verification methods.");
    } finally { setBusy(false); }
  }

  async function requestCode(next: VerificationMethod) {
    const channel = getOtpChannelForMethod(next);
    if (!channel || resending) return;
    setResending(true);
    try { await transferService.requestOTP("withdrawal", channel); setOtpSent(true); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not send a verification code."); }
    finally { setResending(false); }
  }

  async function initiate(code: string, selectedMethod: VerificationMethod) {
    if (!selected || !valid || inFlight.current || uncertain) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    beginOperation(operationStarted.current);
    operationStarted.current = true;
    try {
      setStartedHere(true);
      sessionStorage.setItem(pendingKey, "pending");
      const result = await offrampService.initiateBreez({ fiatCurrency: "USD", cryptoAmount: amountValue, cryptoCurrency: selected.symbol, cryptoCurrencyCode: selected.symbol, chain: selected.network.key, recipient: recipient.trim(), verificationCode: code, verificationType: getVerificationTypeForMethod(selectedMethod) });
      const created = result.data;
      if (!created?.transactionId) throw new Error("The order response did not include a transaction ID.");
      sessionStorage.setItem(pendingKey, created.transactionId);
      setOrderSelection(selected);
      setOrder(created);
      verificationRef.current = { type: selectedMethod, code };
      setVerificationOpen(false);
      endOperation();
      operationStarted.current = false;
      if (selected.network.key === "solana") {
        if (!created.fundingTxHash && !["QUEUED", "RETRY_REQUIRED", "SUBMITTED", "SETTLED"].includes(created.fundingStatus ?? "")) throw new Error("The backend did not confirm Solana funding status.");
        verificationRef.current = null;
        if (created.fundingStatus !== "RETRY_REQUIRED") sessionStorage.removeItem(pendingKey);
        setStep("submitted");
      } else if (created.fundingTxHash || ["QUEUED", "RETRY_REQUIRED", "SUBMITTED", "SETTLED"].includes(created.fundingStatus ?? "")) {
        verificationRef.current = null;
        if (created.fundingStatus !== "RETRY_REQUIRED") sessionStorage.removeItem(pendingKey);
        setStep("submitted");
      } else if (created.fundingStatus === "AWAITING_FUNDING") {
        setStep("fund");
      } else {
        throw new Error("The order did not include a reliable funding status.");
      }
    } catch (cause) {
      if (cause instanceof OfframpVerificationRequiredError) {
        try { sessionStorage.removeItem(pendingKey); } catch { /* Keep the safe fallback. */ }
        setError("Verification failed. Check your code and try again.");
      } else {
        endOperation();
        operationStarted.current = false;
        setVerificationOpen(false);
        const rejected = cause instanceof OfframpApiError && [400, 401, 403, 422].includes(cause.status);
        if (rejected) { try { sessionStorage.removeItem(pendingKey); } catch { /* Keep the safe fallback. */ } }
        else setUncertain(true);
        setError(cause instanceof Error ? cause.message : "Could not create the withdrawal.");
      }
    } finally { inFlight.current = false; setBusy(false); }
  }

  async function fund() {
    if (!order || !selected || !depositValid || inFlight.current || fundingAttempted.current) return;
    inFlight.current = true;
    fundingAttempted.current = true;
    setBusy(true);
    setError("");
    try {
      const hash = await fundOfframpOrder({ order, chainKey: selected.network.key, symbol: selected.symbol, verification: verificationRef.current ?? undefined });
      if (!hash) throw new Error("Funding was not submitted. Check the transaction before trying again.");
      verificationRef.current = null;
      sessionStorage.removeItem(pendingKey);
      setStep("submitted");
    } catch (cause) {
      verificationRef.current = null;
      setUncertain(true);
      setError(cause instanceof Error ? cause.message : "Funding could not be confirmed.");
    } finally { inFlight.current = false; setBusy(false); }
  }

  return (
    <main className="container mx-auto flex min-h-[100dvh] max-w-2xl flex-col pb-[env(safe-area-inset-bottom)] md:min-h-[90dvh] md:pb-32 md:pt-20">
      <FlowHeader title={step === "details" ? "Cash App" : step === "recipient" ? "Cash App details" : step === "review" ? "Review sale" : step === "fund" ? "Confirm funding" : "Sale submitted"} onBack={() => { if (step === "review") setStep("recipient"); else if (step === "recipient") setStep("details"); else if (step === "details") router.back(); else router.push(transactionId ? getTransactionDetailsPath(transactionId, "flow") : "/transactions"); }} onClose={() => router.push("/")} className="mb-4 px-3 pt-2 sm:mb-8 sm:px-4 sm:pt-4" />
      <FlowStepIndicator currentStep={step === "details" ? 0 : step === "recipient" ? 1 : 2} totalSteps={3} />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col space-y-5 px-3 sm:px-4 md:w-lg md:max-w-2xl md:px-0">
        {step === "details" ? <>
          <div className="space-y-3 pb-8 text-center">
            <label htmlFor="cash-app-sell-amount" className="block text-sm text-gray-500 dark:text-gray-40">You sell</label>
            <div className="flex items-center justify-center gap-2 text-3xl font-bold text-black dark:text-white"><input id="cash-app-sell-amount" type="text" inputMode="decimal" autoComplete="off" readOnly={isMobile} onClick={() => { if (isMobile) setAmountEditorOpen(true); }} value={formatNumberWithCommas(amount)} onChange={(event) => updateAmount(event.target.value)} placeholder="0.00" className="w-40 bg-transparent text-center outline-none placeholder:text-gray-400" /><span className="text-sm font-medium text-gray-500">{selectedSymbol ?? "USDC / USDT"}</span></div>
            {selected ? <p className="text-xs text-gray-500 dark:text-gray-400">{selected.balance.toFixed(4)} {selected.symbol} available on {selected.network.name}</p> : null}
            {selected && amountValue > selected.balance ? <p role="alert" className="text-sm text-red-500">Amount exceeds your available balance.</p> : null}
          </div>
          <section><h2 className="mb-3 text-xs font-light text-gray-500 dark:text-gray-400">Select Asset</h2><div className="grid grid-cols-2 gap-3">{([{ symbol: "USDC", name: "USD Coin" }, { symbol: "USDT", name: "Tether" }] as const).map((item) => { const balance = assets.find((asset) => asset.symbol === item.symbol); return <button key={item.symbol} type="button" disabled={!balance} aria-pressed={selectedSymbol === item.symbol} onClick={() => { if (balance) setSelection(`${balance.symbol}:${balance.network.key}`); }} className={cn("flex min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50", selectedSymbol === item.symbol ? "border-primary-60 bg-primary-70/5 ring-2 ring-primary-60/20" : "border-black/5 bg-white hover:bg-gray-50 dark:border-white/10 dark:bg-secondary-50 dark:hover:bg-secondary-60/50")}><AssetNetworkIcon symbol={item.symbol} /><span className="min-w-0"><span className="block truncate text-sm font-bold">{item.symbol}</span><span className="mt-0.5 block truncate text-xs text-gray-500">{balance ? item.name : "No available balance"}</span></span></button>; })}</div></section>
          <section className="pb-4"><h2 className="mb-3 text-xs font-light text-gray-500 dark:text-gray-400">Select Network</h2><div className="grid grid-cols-2 gap-3">{networks.map((network) => { const balance = availableNetworks.find((item) => item.network.key === network.key); return <button key={network.key} type="button" disabled={!balance} aria-pressed={selected?.network.key === network.key} onClick={() => { if (balance) setSelection(`${balance.symbol}:${balance.network.key}`); }} className={cn("flex items-center gap-3 rounded-xl border p-4 text-left text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50", selected?.network.key === network.key ? "border-primary-60 bg-primary-70/5 text-primary-60 ring-2 ring-primary-60/20" : "border-black/5 bg-white text-black hover:bg-gray-50 dark:border-white/10 dark:bg-secondary-50 dark:text-white dark:hover:bg-secondary-60/50")}><ChainIcon name={network.name} size={20} />{network.name}</button>; })}</div></section>
          {!assets.length ? <p className="text-sm text-gray-500">No USDC or USDT balance is available on a supported network.</p> : null}
          <FlowActionFooter sticky={false} disabled={!amountValid || uncertain} showShimmer={amountValid && !uncertain} onClick={() => { if (selected) { setSelection(`${selected.symbol}:${selected.network.key}`); setStep("recipient"); } }}>Continue <ArrowRight className="size-4" /></FlowActionFooter>
          <Drawer open={amountEditorOpen} onOpenChange={setAmountEditorOpen}><DrawerContent className="rounded-t-[28px] border-black/5 bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 dark:border-white/10 dark:bg-none dark:bg-secondary-50 xs:px-4 [&>div:first-child]:hidden"><DrawerHeader className="sr-only"><DrawerTitle>Enter amount</DrawerTitle><DrawerDescription aria-live="polite">Amount: {amount || "0"} {selectedSymbol ?? "stablecoins"}</DrawerDescription></DrawerHeader><div className="mx-auto w-full max-w-md"><FlowActionFooter sticky={false} className="mb-3 xs:mb-4" onClick={() => setAmountEditorOpen(false)}>Done</FlowActionFooter><Keypad onPress={keypadPress} className="gap-2 xs:gap-3" buttonClassName="h-12 xs:h-14 rounded-2xl bg-white dark:bg-secondary-60" /></div></DrawerContent></Drawer>
        </> : null}
        {step === "recipient" ? <>
          <label className="block space-y-2 text-sm font-semibold">Cash App $cashtag<Input autoComplete="off" value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="$cashtag" /></label>
          <p className="text-sm text-gray-500 dark:text-gray-400">Cash App receives Bitcoin over Lightning. Check the $cashtag carefully; the provider determines the payout and fees. Refunds return to your Kellon wallet.</p>
          {!amountValid ? <p role="alert" className="text-sm text-red-500">Your available balance has changed. Go back and check the amount.</p> : null}
          <FlowActionFooter sticky={false} disabled={!valid || uncertain} showShimmer={valid && !uncertain} onClick={() => setStep("review")}>Review sale <ArrowRight className="size-4" /></FlowActionFooter>
        </> : null}
        {step === "review" && selected ? <>
          <h2 className="text-lg font-semibold">Review transfer</h2>
          <p className="text-sm">Send {amount} {selected.symbol} on {selected.network.name} to {recipient.trim()}.</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">The recipient receives Bitcoin, not US dollars. The provider sets the payout and fees; the final debit may differ from the entered amount. On Solana, funding starts when the order is created, before the final debit can be shown here.</p>
          <Button variant="flowSecondary" size="flow" disabled={busy || uncertain} onClick={() => setStep("recipient")}>Back</Button>
          <FlowActionFooter sticky={false} disabled={busy || uncertain} onClick={prepareVerification}>{busy ? <><Loader2 className="size-4 animate-spin" /> Loading…</> : "Verify and create order"}</FlowActionFooter>
        </> : null}
        {step === "fund" && selected && order ? <>
          <h2 className="text-lg font-semibold">Confirm funding</h2>
          <p className="text-sm">The provider requires {order.requiredTokenAmount} {selected.symbol} on {selected.network.name} for {recipient.trim()}.</p>
          <p className="break-all text-xs text-gray-500 dark:text-gray-400">Deposit address: {destination}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">The payout remains pending until the provider completes the transfer.</p>
          {!depositValid ? <p role="alert" className="text-sm text-red-500">The funding instructions are missing, expired, or exceed your available balance. Do not send funds; check this order in your transaction history.</p> : null}
          <Button variant="flow" size="flow" disabled={!depositValid || busy || uncertain} onClick={fund}>{busy ? "Submitting…" : "Confirm funding"}</Button>
        </> : null}
        {step === "submitted" ? <><h2 className="text-lg font-semibold">Withdrawal submitted</h2><p className="text-sm text-gray-500 dark:text-gray-400">{order?.fundingStatus === "RETRY_REQUIRED" ? "Funding needs attention. Check your transaction for its current status." : "The payout is pending. Check your transaction for updates."}</p></> : null}
        {error || previousPending ? <p role="alert" className="text-sm text-red-500">{error || (previous === "storage-unavailable" ? "Session storage is unavailable; withdrawals are disabled to prevent duplicate orders." : "A previous Cash App withdrawal may still be in progress.")}{uncertain ? " Check your transaction history before starting another withdrawal." : ""}</p> : null}
        {(transactionId || uncertain) ? <Link className="inline-block text-sm font-semibold text-primary-60 underline" href={transactionId || previousTransactionId ? getTransactionDetailsPath(transactionId || previousTransactionId, "flow") : "/transactions"}>View transaction history</Link> : null}
      </div>
      <TransferVerificationModal isOpen={verificationOpen} isSubmitting={busy} verificationType={getVerificationTypeForMethod(method)} availableMethods={methods} selectedMethod={method} onMethodChange={(next) => { setMethod(next); setOtpSent(next === "totp"); setError(""); }} otpSent={otpSent} isResending={resending} onResend={() => void requestCode(method)} onClose={() => { if (!busy) { setVerificationOpen(false); endOperation(); operationStarted.current = false; } }} onSubmit={(code, chosen) => void initiate(code, chosen ?? method)} errorMessage={error || null} title="Confirm withdrawal" actionNoun="withdrawal" />
    </main>
  );
}
