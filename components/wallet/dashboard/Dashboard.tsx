"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

const AddFundsModal = dynamic(
  () => import("@/components/modals/AddFundsModal"),
  { ssr: false },
);
const WithdrawMethodModal = dynamic(() => import("@/components/modals/WithdrawMethodModal"), { ssr: false });
const WalletServicesModal = dynamic(
  () => import("@/components/modals/WalletServicesModal"),
  { ssr: false },
);
import { getGreeting } from "@/lib/utils";
import {
  getStockDetailsHref,
  getUnderlyingTicker,
  resolveHoldingStock,
} from "@/lib/stock-catalog";
import { getCompanyLogoUrl, getDisplayStockName } from "@/lib/stock-branding";
import type { User } from "@/types/db";
import ActivityPanel from "./ActivityPanel";
import SystemUpdatesPanel from "./SystemUpdatesPanel";
import AssetsPanel from "./AssetsPanel";
import DashboardHeader from "./DashboardHeader";
import MobileFeaturedOpportunities from "./MobileFeaturedOpportunities";
import PortfolioAllocationPanel from "./PortfolioAllocationPanel";
import PortfolioBalanceCard from "./PortfolioBalanceCard";
import QuickActionsPanel from "./QuickActionsPanel";
import TopMoversPanel from "./TopMoversPanel";
import { useDashboardData } from "@/lib/use-dashboard-data";
import {
  formatCurrencyAmount,
  isStablecoinSymbol,
} from "@/lib/dashboard-utils";
import { useUser } from "@/hooks/use-user";
import { useRealtime } from "@/components/providers/RealtimeProvider";
import { isRwaStockListing, stocksService } from "@/services/api/stocks";
import { yieldService } from "@/services/api/yield";
import { PositionStatus } from "@/types/db";
import { getPositionValue } from "@/components/earn/earn-utils";
import { getStockCharts } from "@/components/earn/StockSparkline";

interface DashboardClientProps {
  profile: User;
}

export default function DashboardClient({ profile }: DashboardClientProps) {
  const router = useRouter();
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [isWalletServicesOpen, setIsWalletServicesOpen] = useState(false);
  const [greeting, setGreeting] = useState("Welcome back");
  const { isConnected: isRealtimeConnected } = useRealtime();
  // Realtime events keep this query fresh while connected. The 15-second
  // reconciliation only runs as a fallback when the socket is unavailable.
  const { data: liveProfile } = useUser(profile, {
    live: !isRealtimeConnected,
  });
  const activeProfile = liveProfile || profile;
  const dashboard = useDashboardData(activeProfile);
  const { data: stockPortfolio, isLoading: isStockPortfolioLoading } = useQuery(
    {
      queryKey: ["stock-portfolio"],
      queryFn: async () => (await stocksService.getPortfolio()).data,
      staleTime: 30_000,
    },
  );
  const { data: stockListings = [], isLoading: isStockListingsLoading } =
    useQuery({
      queryKey: ["available-stocks"],
      queryFn: async () => (await stocksService.getAvailableStocks("all")).data,
      staleTime: 60_000,
    });
  const heldStocks = useMemo(
    () =>
      (stockPortfolio?.holdings || [])
        .filter((holding) => Number(holding.shares) > 0)
        .map((holding) => ({
          holding,
          ...resolveHoldingStock(holding.symbol, holding.provider, stockListings),
        })),
    [stockPortfolio?.holdings, stockListings],
  );
  const heldStockTickers = useMemo(
    () =>
      Array.from(new Set(heldStocks.map(({ ticker }) => ticker))),
    [heldStocks],
  );
  const { data: heldStockCharts } = useQuery({
    queryKey: ["dashboard-held-stock-changes", heldStockTickers],
    queryFn: () => getStockCharts(heldStockTickers, "1D"),
    enabled: heldStockTickers.length > 0,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const { data: yieldPositions = [], isLoading: isYieldPositionsLoading } =
    useQuery({
      queryKey: ["yield-positions"],
      queryFn: async () => (await yieldService.getPositions()).data,
      staleTime: 30_000,
    });
  const { data: yieldOpportunities = [] } = useQuery({
    queryKey: ["yield-opportunities"],
    queryFn: async () => (await yieldService.getOpportunities()).data,
    staleTime: 60_000,
  });
  const activeYieldPositions = useMemo(
    () =>
      yieldPositions.filter(
        (position) => position.status !== PositionStatus.CLOSED,
      ),
    [yieldPositions],
  );
  const investmentAssets = useMemo(
    () =>
      heldStocks.map(({ holding, ticker, listing }) => {
        const displayListing = stockListings.find(
          (stock) =>
            getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker) === ticker,
        );
        const isRwa = listing
          ? isRwaStockListing(listing)
          : Boolean(holding.rwaCategory);
        const listingChange = Number(
          listing?.change24hPercentage ?? listing?.changePercentage,
        );
        const liveChange = heldStockCharts?.changes[ticker];

        return {
          id: `investment:${holding.provider}:${holding.symbol}`,
          symbol: ticker,
          executionSymbol: holding.symbol,
          name: getDisplayStockName(
            displayListing?.name || listing?.name || ticker,
          ),
          shares: Number(holding.shares),
          usdValue: Number(holding.currentValue) || 0,
          localValue:
            (Number(holding.currentValue) || 0) * dashboard.exchangeRate,
          provider: holding.provider,
          price: Number(listing?.price || holding.currentPrice) || 0,
          change24hPercentage:
            typeof liveChange === "number" && Number.isFinite(liveChange)
              ? liveChange
              : Number.isFinite(listingChange)
                ? listingChange
                : undefined,
          kind: isRwa ? ("rwa" as const) : ("stock" as const),
          href: getStockDetailsHref(ticker),
          logoUrl:
            getCompanyLogoUrl(ticker) ||
            displayListing?.logoUrl ||
            listing?.logoUrl ||
            `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(ticker)}`,
        };
      }),
    [
      dashboard.exchangeRate,
      heldStockCharts?.changes,
      stockListings,
      heldStocks,
    ],
  );
  const holdingCount = useMemo(() => {
    const stablecoinCount = dashboard.groupedAssets.filter(
      (asset) => asset.amount > 0 && isStablecoinSymbol(asset.symbol),
    ).length;
    const purchasedStockCount = investmentAssets.filter(
      (asset) => asset.kind === "stock" && asset.shares > 0,
    ).length;
    const total =
      stablecoinCount + purchasedStockCount + activeYieldPositions.length;

    return `${total} ${total === 1 ? "asset" : "assets"}`;
  }, [activeYieldPositions.length, dashboard.groupedAssets, investmentAssets]);
  const portfolioValue = useMemo(() => {
    const stocksUsdValue = investmentAssets.reduce(
      (total, asset) => total + asset.usdValue,
      0,
    );
    const yieldUsdValue = activeYieldPositions.reduce(
      (total, position) => total + getPositionValue(position),
      0,
    );

    const usdValue =
      dashboard.groupedAssets.reduce(
        (total, asset) => total + asset.usdValue,
        0,
      ) +
      stocksUsdValue +
      yieldUsdValue;
    const localValue = usdValue * dashboard.exchangeRate;

    return { localValue, usdValue };
  }, [
    activeYieldPositions,
    dashboard.exchangeRate,
    dashboard.groupedAssets,
    investmentAssets,
  ]);
  const activePortfolioValue = dashboard.isLocalDisplay
    ? portfolioValue.localValue
    : portfolioValue.usdValue;
  const secondaryPortfolioValue = dashboard.isLocalDisplay
    ? portfolioValue.usdValue
    : portfolioValue.localValue;
  const secondaryPortfolioCurrency = dashboard.isLocalDisplay
    ? "USD"
    : dashboard.localCurrency;
  // Do not present a partial portfolio as the user's available balance. Stablecoin
  // balances arrive with the wallet profile, while stock and yield positions load
  // independently. The card remains skeletal until all value-bearing sources settle.
  const isPortfolioLoading =
    dashboard.isPortfolioLoading ||
    isStockPortfolioLoading ||
    isYieldPositionsLoading;

  useEffect(() => {
    setGreeting(getGreeting());
    router.prefetch("/send");
    router.prefetch("/withdraw");
    // Preload quick action modals so opening them is instantaneous and never triggers route suspense
    void import("@/components/modals/AddFundsModal");
    void import("@/components/modals/WalletServicesModal");
  }, [router]);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 px-4 pb-32 pt-6 md:space-y-6 md:px-6 md:pb-12 md:pt-28 min-[1024px]:max-w-none min-[1024px]:space-y-4 min-[1024px]:px-6 min-[1024px]:!pt-6 min-[1200px]:px-8">
      <DashboardHeader greeting={greeting} profile={activeProfile} />

      <div className="grid grid-cols-1 gap-6 min-[1024px]:gap-4 min-[1280px]:grid-cols-12 min-[1280px]:items-stretch min-[1440px]:grid-cols-[minmax(0,1.7fr)_minmax(22rem,1fr)]">
        <div className="contents min-[1280px]:col-span-8 min-[1280px]:flex min-[1280px]:h-full min-[1280px]:min-w-0 min-[1280px]:flex-col min-[1280px]:gap-4 min-[1440px]:col-span-1">
          <PortfolioBalanceCard
            activeBalanceLabel={formatCurrencyAmount(
              activePortfolioValue,
              dashboard.activeCurrency,
            )}
            assetCountLabel={holdingCount}
            canToggleCurrency={dashboard.canToggleCurrency}
            countryCode={dashboard.countryCode}
            flag={dashboard.flag}
            hiddenActiveBalanceLabel={dashboard.hiddenActiveBalanceLabel}
            hiddenSecondaryBalanceLabel={dashboard.hiddenSecondaryBalanceLabel}
            isBalanceVisible={dashboard.isBalanceVisible}
            isDetecting={dashboard.isDetecting}
            isLocalDisplay={dashboard.isLocalDisplay}
            isPortfolioLoading={isPortfolioLoading}
            localCurrency={dashboard.localCurrency}
            portfolioLabel={`Portfolio balance (${dashboard.activeCurrency})`}
            secondaryBalanceLabel={formatCurrencyAmount(
              secondaryPortfolioValue,
              secondaryPortfolioCurrency,
            )}
            setDisplayCurrency={dashboard.setDisplayCurrency}
            setIsBalanceVisible={dashboard.setIsBalanceVisible}
            totalNetworks={dashboard.totalNetworks}
          />
          <div className="hidden min-[1024px]:order-2 min-[1024px]:block min-[1280px]:hidden">
            <QuickActionsPanel
              onAddFunds={() => setIsAddFundsOpen(true)}
              onWithdraw={() => setIsWithdrawOpen(true)}
              onMore={() => setIsWalletServicesOpen(true)}
            />
          </div>
          <SystemUpdatesPanel />
          <AssetsPanel
            activeCurrency={dashboard.activeCurrency}
            displayCurrency={dashboard.displayCurrency}
            groupedAssets={dashboard.groupedAssets}
            investmentAssets={investmentAssets}
            isInvestmentsLoading={isStockPortfolioLoading}
            isAssetValueLoading={dashboard.isAssetValueLoading}
            isBalanceVisible={dashboard.isBalanceVisible}
            yieldOpportunities={yieldOpportunities}
            yieldPositions={activeYieldPositions}
            isYieldPositionsLoading={isYieldPositionsLoading}
          />
          <MobileFeaturedOpportunities
            stockListings={stockListings}
            yieldOpportunities={yieldOpportunities}
          />
        </div>

        <aside className="contents min-[1024px]:order-4 min-[1024px]:grid min-[1024px]:min-w-0 min-[1024px]:grid-cols-2 min-[1024px]:items-start min-[1024px]:gap-3 min-[1280px]:order-none min-[1280px]:col-span-4 min-[1280px]:flex min-[1280px]:min-h-[1020px] min-[1280px]:flex-col min-[1280px]:items-stretch min-[1440px]:col-span-1">
          <div className="order-2 min-[1024px]:hidden min-[1280px]:order-none min-[1280px]:block min-[1280px]:w-full">
            <QuickActionsPanel
              onAddFunds={() => setIsAddFundsOpen(true)}
              onWithdraw={() => setIsWithdrawOpen(true)}
              onMore={() => setIsWalletServicesOpen(true)}
            />
          </div>
          <PortfolioAllocationPanel
            groupedAssets={dashboard.groupedAssets}
            investmentAssets={investmentAssets}
            yieldPositions={activeYieldPositions}
            exchangeRate={dashboard.exchangeRate}
            activeCurrency={dashboard.activeCurrency}
            isBalanceVisible={dashboard.isBalanceVisible}
            onAddFunds={() => setIsAddFundsOpen(true)}
          />
          <TopMoversPanel
            listings={stockListings}
            isListingsLoading={isStockListingsLoading}
          />
          <ActivityPanel
            isBalanceVisible={dashboard.isBalanceVisible}
            isTransactionsLoading={dashboard.isTransactionsLoading}
            recentTransactions={dashboard.recentTransactions}
            stockListings={stockListings}
            transactionsError={dashboard.transactionsError}
          />
        </aside>
      </div>

      <Suspense fallback={null}>
        {isAddFundsOpen ? (
          <AddFundsModal isOpen={isAddFundsOpen} onClose={setIsAddFundsOpen} />
        ) : null}
        {isWithdrawOpen ? <WithdrawMethodModal isOpen={isWithdrawOpen} onClose={setIsWithdrawOpen} /> : null}
        {isWalletServicesOpen ? (
          <WalletServicesModal
            isOpen={isWalletServicesOpen}
            onClose={setIsWalletServicesOpen}
          />
        ) : null}
      </Suspense>
    </div>
  );
}
