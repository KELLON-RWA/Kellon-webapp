import { Eye, EyeOff } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { DisplayCurrency } from "@/lib/dashboard-types";
import { SkeletonLine } from "./DashboardSkeletons";
import { ActionToolTip } from "@/components/ActionTooltip";

interface PortfolioBalanceCardProps {
  activeBalanceLabel: string;
  assetCountLabel: string;
  canToggleCurrency: boolean;
  countryCode: string;
  flag: string;
  hiddenActiveBalanceLabel: string;
  hiddenSecondaryBalanceLabel: string;
  isBalanceVisible: boolean;
  isDetecting: boolean;
  isLocalDisplay: boolean;
  isPortfolioLoading: boolean;
  localCurrency: string;
  portfolioLabel: string;
  secondaryBalanceLabel: string;
  setDisplayCurrency: Dispatch<SetStateAction<DisplayCurrency>>;
  setIsBalanceVisible: Dispatch<SetStateAction<boolean>>;
  totalNetworks: number;
}

export default function PortfolioBalanceCard({
  activeBalanceLabel,
  assetCountLabel,
  canToggleCurrency,
  countryCode,
  flag,
  hiddenActiveBalanceLabel,
  hiddenSecondaryBalanceLabel,
  isBalanceVisible,
  isDetecting,
  isLocalDisplay,
  isPortfolioLoading,
  localCurrency,
  portfolioLabel,
  secondaryBalanceLabel,
  setDisplayCurrency,
  setIsBalanceVisible,
  totalNetworks,
}: PortfolioBalanceCardProps) {
  return (
    <section className="order-1 flex flex-col items-start space-y-4 md:mb-0 md:block min-[1024px]:col-span-full">
      <div className="relative flex w-full flex-col items-start gap-4 overflow-hidden rounded-xl border border-black/10 bg-[#faf8fa] p-4 text-left text-gray-20 dark:border-white/10 dark:bg-[#151522] dark:text-gray-40 md:min-h-[260px] md:items-stretch md:justify-between md:p-6 md:text-cryptoNight md:dark:text-white min-[1024px]:!min-h-[178px] min-[1024px]:gap-2 min-[1024px]:p-5">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,rgba(194,72,159,0.10),transparent_65%)] dark:bg-[linear-gradient(110deg,rgba(194,72,159,0.13),transparent_65%)]" />

        <div className="relative flex items-center justify-start gap-3 self-stretch md:justify-between">
          <div className="flex items-center gap-2 rounded-full border border-black/10 bg-white/70 px-3 py-1.5 text-[11px] font-semibold text-gray-20 dark:border-white/10 dark:bg-white/5 dark:text-white/75">
            <span
              className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-black/10 bg-primary-99 text-[11px] leading-none dark:border-white/10 dark:bg-transparent md:border-black/10 md:bg-primary-99 md:dark:border-white/20 md:dark:bg-white/5"
              aria-label={`Detected country ${countryCode}`}
              title={countryCode}
            >
              {isDetecting ? <SkeletonLine className="h-2.5 w-2.5" /> : flag}
            </span>
            {isDetecting ? (
              <SkeletonLine className="h-2.5 w-32" />
            ) : (
              portfolioLabel
            )}
            {canToggleCurrency && (
              <button
                type="button"
                onClick={() =>
                  setDisplayCurrency((currency) =>
                    currency === "LOCAL" ? "USD" : "LOCAL",
                  )
                }
                className="ml-1 cursor-pointer rounded-full border border-black/10 bg-primary-99 px-1.5 py-0.5 text-[10px] font-bold text-primary-50 transition hover:border-black/20 hover:text-primary-30 dark:border-white/10 dark:bg-transparent dark:text-gray-40 dark:hover:text-white md:border-black/10 md:bg-primary-99 md:text-[8px] md:text-primary-50 md:hover:text-primary-30 md:dark:border-white/10 md:dark:bg-white/5 md:dark:text-primary-80 md:dark:hover:text-primary-90"
              >
                {isLocalDisplay ? "USD" : localCurrency}
              </button>
            )}
          </div>

          <ActionToolTip
            label={isBalanceVisible ? "Hide balances" : "Show balances"}
            side="bottom"
          >
            <button
              type="button"
              onClick={() => setIsBalanceVisible((visible) => !visible)}
              className="hidden cursor-pointer rounded-full border border-black/10 bg-white/85 p-1.5 text-primary-50 shadow-sm shadow-primary-90/20 transition hover:border-black/20 hover:bg-primary-99 hover:text-primary-30 md:block md:dark:border-white/10 md:dark:bg-white/10 md:dark:text-white/70 md:dark:shadow-none md:dark:hover:bg-white/15 md:dark:hover:text-white"
              aria-label={isBalanceVisible ? "Hide balances" : "Show balances"}
            >
              {isBalanceVisible ? <Eye size={16} /> : <EyeOff size={16} />}
            </button>
          </ActionToolTip>
        </div>

        <div className="relative flex flex-1 flex-col justify-start self-stretch pt-1 md:justify-center md:pt-0 min-[1024px]:justify-start min-[1024px]:pt-1">
          <div
            className="group cursor-pointer select-none"
            onClick={() => setIsBalanceVisible((visible) => !visible)}
          >
            <div className="flex items-center justify-start gap-3">
              {isPortfolioLoading && isBalanceVisible ? (
                <SkeletonLine className="h-10 w-44 md:h-16 md:w-72 lg:h-20 lg:w-80" />
              ) : (
                <h2 className="text-3xl font-bold leading-none text-cryptoNight transition-opacity group-active:opacity-70 dark:text-white md:max-w-[11ch] md:text-5xl min-[1024px]:text-3xl">
                  {isBalanceVisible
                    ? activeBalanceLabel
                    : hiddenActiveBalanceLabel}
                </h2>
              )}
            </div>

            {isPortfolioLoading && isBalanceVisible ? (
              <SkeletonLine className="mt-3 h-4 w-24 md:w-32" />
            ) : (
              <p className="mt-1 text-[10px] font-semibold text-gray-20 dark:text-gray-40 md:mt-2 md:max-w-xl md:text-base md:dark:text-white/70 min-[1024px]:mt-1 min-[1024px]:text-sm">
                {isBalanceVisible
                  ? secondaryBalanceLabel
                  : hiddenSecondaryBalanceLabel}
              </p>
            )}
          </div>
        </div>

        <div className="hidden md:grid md:grid-cols-2 md:gap-3 md:pt-5 min-[1024px]:absolute min-[1024px]:right-4 min-[1024px]:top-1/2 min-[1024px]:w-[46%] min-[1024px]:-translate-y-1/2 min-[1024px]:gap-2 min-[1024px]:pt-0 lg:gap-2 lg:pt-0">
          <div className="border-l border-black/10 px-3 py-1 dark:border-white/15">
            <p className="text-xs font-medium text-gray-30 dark:text-white/60">
              Total Holdings
            </p>
            <p className="mt-1 text-sm font-semibold text-cryptoNight dark:text-white">
              {assetCountLabel}
            </p>
          </div>

          <div className="border-l border-black/10 px-3 py-1 dark:border-white/15">
            <p className="text-xs font-medium text-gray-30 dark:text-white/60">
              Supported networks
            </p>
            <p className="mt-1 text-sm font-semibold text-cryptoNight dark:text-white">
              {totalNetworks === 1 ? "1 network" : `${totalNetworks} networks`}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
