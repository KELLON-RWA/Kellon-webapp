"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Loader2 } from "lucide-react";
import AddFundsModal from "@/components/modals/AddFundsModal";
import BridgeFundingOverlay, {
  type BridgeFundingRequest,
} from "@/components/wallet/bridge/BridgeFundingOverlay";
import StepIndicator from "@/components/wallet/shared/FlowStepIndicator";
import FlowActionFooter from "@/components/wallet/shared/FlowActionFooter";
import FlowHeader from "@/components/wallet/shared/FlowHeader";
import { TransactionType, type User } from "@/types/db";
import { useUser } from "@/hooks/use-user";
import AmountStep from "./AmountStep";
import AssetStep from "./AssetStep";
import RecipientStep from "./RecipientStep";
import ReviewStep from "./ReviewStep";
import NewAddressConfirmationModal from "./NewAddressConfirmationModal";
import SendSuccessModal from "./SendSuccessModal";
import TransferVerificationModal from "./TransferVerificationModal";
import {
  getTransactionDetailsPath,
  resolveFlowTransactionId,
} from "@/lib/transaction-navigation";
import { SEND_STEPS, getRecipientLabel, stepTitles } from "./send-utils";
import { useSendFlow } from "./use-send-flow";

interface SendFlowProps {
  profile: User;
}

export default function SendFlow({ profile }: SendFlowProps) {
  const router = useRouter();
  const [bridgeRequest, setBridgeRequest] =
    useState<BridgeFundingRequest | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const updateViewport = () => setIsDesktop(mediaQuery.matches);
    updateViewport();
    mediaQuery.addEventListener("change", updateViewport);
    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    router.prefetch("/transactions");
    router.prefetch("/");
  }, [router]);

  const { data: liveProfile } = useUser(profile, { live: true });
  const activeProfile = liveProfile || profile;
  const {
    amount,
    amountForm,
    amountValue,
    candidateRecipient,
    isRecipientConfirmed,
    isNewAddressModalOpen,
    confirmNewAddressAndProceed,
    cancelNewAddressConfirmation,
    confirmRecipient,
    resetRecipientConfirmation,
    closeTransferVerification,
    closeSend,
    goBack,
    goNext,
    handleAmountKeypadPress,
    handleRecipientChange,
    isAddFundsOpen,
    isAmountValid,
    isRecipientValid,
    isResendingVerification,
    isSubmitting,
    isVerifyingRecipient,
    primaryButtonDisabled,
    recipientForm,
    recipientInput,
    recipientKind,
    recipientLookupMessage,
    selectedAsset,
    selectTransferVerificationMethod,
    sendableAssets,
    setAmount,
    setIsAddFundsOpen,
    setSelectedAssetId,
    setStep,
    selfRecipientError,
    step,
    submitTransfer,
    sendFee,
    isSendFeeLoading,
    sendFeeError,
    submitTransferVerification,
    resendTransferVerification,
    verificationRequest,
    verificationError,
    setVerificationError,
    successState,
    verifiedRecipient,
    verifyRecipient,
  } = useSendFlow(activeProfile);

  const queryClient = useQueryClient();
  const [resolvedTransactionId, setResolvedTransactionId] = useState<string | null>(null);

  const hasTransferred = Boolean(successState);

  useEffect(() => {
    if (!successState) {
      setResolvedTransactionId(null);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: ["transactions"] });

    let isMounted = true;
    void resolveFlowTransactionId({
      transactionId: successState.transactionId,
      txHash: successState.txHash,
      type: [TransactionType.TRANSFER_OUT, "TRANSFER", "SEND"],
      symbol: successState.symbol,
      amount: successState.amount,
      maxAttempts: 6,
    }).then((id) => {
      if (isMounted && id) {
        setResolvedTransactionId(id);
        router.prefetch(getTransactionDetailsPath(id, "flow"));
      }
    });

    return () => {
      isMounted = false;
    };
  }, [successState, router, queryClient]);

  const handleSuccessDone = () => {
    // Keep modal visible over the review step while Next.js routes home
    router.push("/");
  };

  const handleViewTransactions = async () => {
    let targetId: string | null | undefined =
      resolvedTransactionId || successState?.transactionId;

    if (!targetId && successState) {
      targetId = await resolveFlowTransactionId({
        transactionId: successState.transactionId,
        txHash: successState.txHash,
        type: [TransactionType.TRANSFER_OUT, "TRANSFER", "SEND"],
        symbol: successState.symbol,
        amount: successState.amount,
        maxAttempts: 5,
      });
    }

    if (targetId) {
      router.push(getTransactionDetailsPath(targetId, "flow"));
    } else {
      router.push("/transactions");
    }
  };

  const isCombinedAssetAndAmountStep =
    isDesktop && (step === "asset" || step === "amount");
  const visibleSteps = isDesktop
    ? (["recipient", "asset", "review"] as const)
    : SEND_STEPS;
  const currentStepIndex = isDesktop
    ? step === "recipient"
      ? 0
      : step === "review"
        ? 2
        : 1
    : SEND_STEPS.indexOf(step);
  const primaryActionDisabled = isCombinedAssetAndAmountStep
    ? !isAmountValid
    : primaryButtonDisabled || hasTransferred;

  const handlePrimaryAction = () => {
    if (hasTransferred) return;
    if (step === "review") {
      submitTransfer();
      return;
    }

    if (isCombinedAssetAndAmountStep) {
      if (isAmountValid) setStep("review");
      return;
    }

    goNext();
  };

  return (
    <div className="container mx-auto flex min-h-[100dvh] max-w-2xl flex-col pb-[env(safe-area-inset-bottom)] md:min-h-[90dvh] md:pb-32 md:pt-20">
      <FlowHeader
        title={isCombinedAssetAndAmountStep ? "Send" : stepTitles[step]}
        onBack={goBack}
        onClose={closeSend}
        closeLabel="Close send flow"
        className="mb-8 px-4 pt-4"
      />

      <StepIndicator
        currentStep={currentStepIndex}
        totalSteps={visibleSteps.length}
      />

      <div
        className={
          step === "review"
            ? "mx-auto flex w-11/12 min-w-0 flex-1 flex-col gap-8 pt-1 md:w-lg"
            : "mx-auto flex w-11/12 min-w-0 flex-1 flex-col gap-5 pt-4 md:w-lg"
        }
      >
        <section
          className={
            step === "review"
              ? "h-full min-w-0 overflow-visible"
              : "h-full min-w-0 overflow-visible md:overflow-hidden md:rounded-[24px] md:border md:border-black/5 md:bg-white/80 md:p-6 md:shadow-sm md:dark:border-white/10 md:dark:bg-secondary-50/80 md:dark:shadow-none"
          }
        >
          {step === "recipient" ? (
            <RecipientStep
              recipientForm={recipientForm}
              recipientInput={recipientInput}
              recipientKind={recipientKind}
              isRecipientValid={isRecipientValid}
              selfRecipientError={selfRecipientError}
              verifiedRecipient={verifiedRecipient}
              candidateRecipient={candidateRecipient}
              isRecipientConfirmed={isRecipientConfirmed}
              isVerifyingRecipient={isVerifyingRecipient}
              recipientLookupMessage={recipientLookupMessage}
              onVerifyRecipient={verifyRecipient}
              onConfirmRecipient={confirmRecipient}
              onResetConfirmation={resetRecipientConfirmation}
              onRecipientChange={handleRecipientChange}
            />
          ) : null}

          {isCombinedAssetAndAmountStep ? (
            <div className="flex min-w-0 flex-col gap-6">
              <AssetStep
                sendableAssets={sendableAssets}
                selectedAsset={selectedAsset}
                recipientKind={recipientKind}
                onSelectAsset={setSelectedAssetId}
                onOpenAddFunds={() => setIsAddFundsOpen(true)}
              />
              <div className="border-t border-black/5 pt-6 dark:border-white/10">
                <AmountStep
                  amountForm={amountForm}
                  amount={amount}
                  selectedAsset={selectedAsset}
                  isAmountValid={isAmountValid}
                  onAmountChange={setAmount}
                  onKeypadPress={handleAmountKeypadPress}
                  onReview={() => setStep("review")}
                  onBridge={() => {
                    if (!selectedAsset) return;
                    setBridgeRequest({
                      symbol: selectedAsset.symbol,
                      targetChain: selectedAsset.chain,
                      requiredAmount: amountValue,
                      targetBalance: selectedAsset.amount,
                    });
                  }}
                />
              </div>
            </div>
          ) : null}

          {step === "asset" && !isCombinedAssetAndAmountStep ? (
            <AssetStep
              sendableAssets={sendableAssets}
              selectedAsset={selectedAsset}
              recipientKind={recipientKind}
              onSelectAsset={setSelectedAssetId}
              onOpenAddFunds={() => setIsAddFundsOpen(true)}
            />
          ) : null}

          {step === "amount" && !isCombinedAssetAndAmountStep ? (
            <AmountStep
              amountForm={amountForm}
              amount={amount}
              selectedAsset={selectedAsset}
              isAmountValid={isAmountValid}
              onAmountChange={setAmount}
              onKeypadPress={handleAmountKeypadPress}
              onReview={() => setStep("review")}
              onBridge={() => {
                if (!selectedAsset) return;
                setBridgeRequest({
                  symbol: selectedAsset.symbol,
                  targetChain: selectedAsset.chain,
                  requiredAmount: amountValue,
                  targetBalance: selectedAsset.amount,
                });
              }}
            />
          ) : null}

          {step === "review" ? (
            <ReviewStep
              amountValue={amountValue}
              selectedAsset={selectedAsset}
              recipientInput={recipientInput}
              recipientKind={recipientKind}
              fee={sendFee}
              isFeeLoading={isSendFeeLoading}
              feeError={sendFeeError}
            />
          ) : null}
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <FlowActionFooter
            sticky={false}
            className={
              step === "amount"
                ? "hidden w-full min-w-0 max-w-full md:block"
                : "w-full min-w-0 max-w-full"
            }
            innerClassName="w-full min-w-0"
            buttonClassName="min-w-0"
            onClick={handlePrimaryAction}
            disabled={primaryActionDisabled}
          >
            {step === "review" ? (
              isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <span>Send Now</span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )
            ) : step === "recipient" && isVerifyingRecipient ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>
                  {step === "amount" || isCombinedAssetAndAmountStep
                    ? "Review Send"
                    : "Continue"}
                </span>
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </FlowActionFooter>
        </div>
      </div>

      <AddFundsModal isOpen={isAddFundsOpen} onClose={setIsAddFundsOpen} />
      <NewAddressConfirmationModal
        isOpen={isNewAddressModalOpen}
        address={recipientInput.trim()}
        networkLabel={getRecipientLabel(recipientKind)}
        onCancel={cancelNewAddressConfirmation}
        onConfirm={confirmNewAddressAndProceed}
      />
      <TransferVerificationModal
        isOpen={Boolean(verificationRequest)}
        isSubmitting={isSubmitting}
        verificationType={verificationRequest?.verificationType || "email_otp"}
        availableMethods={verificationRequest?.availableMethods}
        selectedMethod={verificationRequest?.selectedMethod}
        onMethodChange={selectTransferVerificationMethod}
        otpSent={verificationRequest?.otpSent}
        onResend={resendTransferVerification}
        isResending={isResendingVerification}
        onClose={closeTransferVerification}
        onSubmit={submitTransferVerification}
        errorMessage={verificationError}
        onClearError={() => setVerificationError(null)}
      />
      <BridgeFundingOverlay
        profile={activeProfile}
        request={bridgeRequest}
        onOpenChange={(open) => !open && setBridgeRequest(null)}
      />
      <SendSuccessModal
        open={Boolean(successState)}
        state={successState}
        onDone={handleSuccessDone}
        onViewTransactions={handleViewTransactions}
      />
    </div>
  );
}
