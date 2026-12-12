"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useRealtime } from "@/components/providers/RealtimeProvider";
import {
  ArrowRight,
  Building2,
  CircleHelp,
  ChartLine,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  SlidersHorizontal,
  TrendingUp,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Pagination from "@/components/Pagination";
import { getRwaCategory, RWA_CATEGORIES } from "@/lib/rwa-category";
import { getRwaApy } from "@/lib/rwa-yield";
import AssetNetworkIcon from "@/components/wallet/AssetNetworkIcon";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getActiveChainKey, getActiveChains } from "@/lib/chains";
import { formatCurrencyAmount } from "@/lib/dashboard-utils";
import { getCompanyLogoUrl, getDisplayStockName } from "@/lib/stock-branding";
export { getDisplayStockName } from "@/lib/stock-branding";
import { getStockDetailsHref, getUnderlyingTicker } from "@/lib/stock-catalog";
export { getUnderlyingTicker } from "@/lib/stock-catalog";
import { cn } from "@/lib/utils";
import { useDetectCountry } from "@/hooks/use-detect-country";
import { useExchangeRate } from "@/hooks/use-exchange-rate";
import { yieldService, type YieldActionType } from "@/services/api/yield";
import { stockResearchService } from "@/services/api/stock-research";
import {
  isRwaStockListing,
  stocksService,
  type StockListing,
  type StockPortfolioHolding,
} from "@/services/api/stocks";
import {
  PositionStatus,
  RiskLevel,
  type User,
  type YieldOpportunity,
  type YieldPosition,
} from "@/types/db";
import type { StockActionType } from "./StockActionDialog";

const EarnActionDialog = dynamic(() => import("./EarnActionDialog"), {
  ssr: false,
});
const StockActionDialog = dynamic(() => import("./StockActionDialog"), {
  ssr: false,
});
import {
  availableNumber,
  formatApy,
  formatUsd,
  getPositionValue,
  getProtocolName,
  sumAvailable,
  toNumber,
} from "./earn-utils";
import { getStockCharts, StockSparkline } from "./StockSparkline";

interface EarnPageProps {
  profile: User;
}

type EarnCategory = "yield" | "stocks" | "rwa";
type StockSortKey = "name" | "price" | "change" | "marketCap";
type NetworkFilterOption = { id: string; label: string; count: number };

const STOCKS_PER_DESKTOP_PAGE = 15;
const YIELD_OPPORTUNITIES_PER_PAGE = 15;

function formatMarketCap(marketCapMillions: number | null | undefined): string {
  if (!marketCapMillions || !Number.isFinite(marketCapMillions)) {
    return "—";
  }
  const marketCap = marketCapMillions * 1_000_000;
  if (marketCap >= 1_000_000_000_000) {
    return `$${(marketCap / 1_000_000_000_000).toFixed(2)}T`;
  }
  if (marketCap >= 1_000_000_000) {
    return `$${(marketCap / 1_000_000_000).toFixed(2)}B`;
  }
  return `$${(marketCap / 1_000_000).toFixed(2)}M`;
}

function getRequestedStockPage(page: string | null): number {
  const parsedPage = Number(page);

  return Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
}

const earnCategories: Array<{
  id: EarnCategory;
  label: string;
}> = [
  {
    id: "yield",
    label: "Yield",
  },
  {
    id: "stocks",
    label: "Stocks",
  },
  {
    id: "rwa",
    label: "RWA",
  },
];

function getSupportedYieldChainKey(chain: string): string | null {
  return getActiveChainKey(chain);
}

function isRwaHolding(
  holding: StockPortfolioHolding,
  listings: StockListing[],
): boolean {
  const listing = listings.find(
    (stock) =>
      stock.symbol.toLowerCase() === holding.symbol.toLowerCase() &&
      stock.provider.toLowerCase() === holding.provider.toLowerCase(),
  );

  if (listing) return isRwaStockListing(listing);

  return isRwaStockListing({
    symbol: holding.symbol,
    name: holding.symbol,
    price: holding.currentPrice,
    currency: "USD",
    provider: holding.provider,
    rwaCategory: holding.rwaCategory,
  });
}

export function getListingChange(
  listing: StockListing,
  yahooChange?: number,
): number | undefined {
  const change = [
    listing.change24hPercentage,
    listing.changePercentage,
    listing.change,
  ]
    .map(availableNumber)
    .find((value) => value !== undefined);

  return change ?? yahooChange;
}

const STOCK_DOMAINS: Record<string, string> = {
  AAPL: "apple.com",
  ARM: "arm.com",
  AMZN: "amazon.com",
  AVGO: "broadcom.com",
  BABA: "alibaba.com",
  BE: "bloomenergy.com",
  COIN: "coinbase.com",
  CRCL: "circle.com",
  CRWV: "coreweave.com",
  DJT: "tmtgcorp.com",
  FLNC: "fluenceenergy.com",
  GME: "gamestop.com",
  GOOGL: "google.com",
  HOOD: "robinhood.com",
  INTC: "intel.com",
  KO: "coca-colacompany.com",
  LITE: "lumentum.com",
  META: "meta.com",
  MRNA: "modernatx.com",
  MRVL: "marvell.com",
  MSFT: "microsoft.com",
  MSTR: "strategy.com",
  NFLX: "netflix.com",
  NOK: "nokia.com",
  NVDA: "nvidia.com",
  QQQ: "invesco.com",
  SNDK: "sandisk.com",
  SKHY: "skhynix.com",
  SOXL: "direxion.com",
  SOXS: "direxion.com",
  SPCX: "spacex.com",
  SPY: "ssga.com",
  TQQQ: "proshares.com",
  TSLA: "tesla.com",
  TSM: "tsmc.com",
};

export function getDisplayStockSymbolParts(
  symbol: string,
  provider?: string,
): { base: string; suffix?: string } {
  const raw = symbol.trim();
  const normalizedProvider = provider?.toLowerCase() || "";
  const isXstock = normalizedProvider.includes("xstock");
  const suffix = raw.at(-1)?.toLowerCase();

  if (
    raw.length > 1 &&
    (suffix === "b" || suffix === "c" || (isXstock && suffix === "x"))
  ) {
    return { base: raw.slice(0, -1).toUpperCase(), suffix };
  }

  return { base: raw.toUpperCase() };
}

/** Display the underlying ticker while retaining provider symbols for execution. */
export function getDisplayStockSymbol(
  symbol: string,
  provider?: string,
  ticker?: string,
): string {
  return getUnderlyingTicker(symbol, provider, ticker);
}

export function StockSymbol({
  symbol,
  provider,
  ticker,
}: {
  symbol: string;
  provider?: string;
  ticker?: string;
}) {
  return (
    <span className="whitespace-nowrap">
      {getDisplayStockSymbol(symbol, provider, ticker)}
    </span>
  );
}

export function getStockLogoUrl(symbol: string, logoUrl?: string): string {
  const ticker = getUnderlyingTicker(symbol);
  const companyLogoUrl = getCompanyLogoUrl(ticker);

  if (companyLogoUrl) return companyLogoUrl;

  // Prefer a known company domain over inconsistent provider artwork while
  // keeping the logo's original form inside the circular icon frame.
  if (STOCK_DOMAINS[ticker]) {
    return getStockLogoFallbackUrl(symbol);
  }

  if (logoUrl) return logoUrl;
  return getStockLogoFallbackUrl(symbol);
}

function NetworkFilterMenu({
  networks,
  value,
  onValueChange,
  iconOnly = false,
  allValue = "all",
  allLabel = "All networks",
  filterLabel = "Filter by network",
}: {
  networks: NetworkFilterOption[];
  value: string;
  onValueChange: (value: string) => void;
  iconOnly?: boolean;
  allValue?: string;
  allLabel?: string;
  filterLabel?: string;
}) {
  const selectedNetwork = networks.find((network) => network.id === value);
  const label = selectedNetwork ? selectedNetwork.label : allLabel;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={filterLabel}
          title={filterLabel}
          className={cn(
            "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-gray-80 bg-white/70 px-2 text-xs font-semibold text-gray-30 transition hover:border-primary-60 hover:text-primary-60 dark:border-white/10 dark:bg-secondary-50/65 dark:text-gray-40 dark:hover:border-primary-60 dark:hover:text-primary-60",
            iconOnly &&
              "w-8 rounded-full border-transparent bg-transparent px-0 hover:border-transparent dark:border-transparent dark:bg-transparent",
            value !== allValue &&
              "border-primary-60/50 bg-primary-70/10 text-primary-60 dark:border-primary-60/50 dark:bg-primary-70/10 dark:text-primary-60",
          )}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {!iconOnly ? (
            <span className="max-w-28 truncate">{label}</span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-52 rounded-xl border border-gray-80 bg-white p-2 shadow-lg dark:border-white/10 dark:bg-secondary-50"
      >
        <DropdownMenuLabel className="text-xs text-gray-30 dark:text-gray-40">
          {filterLabel}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="dark:bg-white/10" />
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
          <DropdownMenuRadioItem
            value={allValue}
            className="cursor-pointer rounded-lg border border-transparent py-2.5 pr-3 pl-10 text-sm font-semibold text-gray-30 hover:border-primary-60/40 hover:bg-primary-70/5 hover:text-primary-60 focus:border-primary-60/40 focus:bg-primary-70/5 focus:text-primary-60 data-[state=checked]:border-primary-60 data-[state=checked]:bg-primary-70/5 data-[state=checked]:text-primary-60 dark:text-gray-40 dark:hover:bg-primary-70/10 dark:hover:text-primary-60 dark:focus:bg-primary-70/10 dark:focus:text-primary-60 dark:data-[state=checked]:border-primary-60 dark:data-[state=checked]:bg-primary-70/10 dark:data-[state=checked]:text-primary-60 [&>span:first-child]:left-3"
          >
            {allLabel}
          </DropdownMenuRadioItem>
          {networks.map((network) => (
            <DropdownMenuRadioItem
              key={network.id}
              value={network.id}
              className="group cursor-pointer rounded-lg border border-transparent py-2.5 pr-3 pl-10 text-sm font-semibold text-gray-30 hover:border-primary-60/40 hover:bg-primary-70/5 hover:text-primary-60 focus:border-primary-60/40 focus:bg-primary-70/5 focus:text-primary-60 data-[state=checked]:border-primary-60 data-[state=checked]:bg-primary-70/5 data-[state=checked]:text-primary-60 dark:text-gray-40 dark:hover:bg-primary-70/10 dark:hover:text-primary-60 dark:focus:bg-primary-70/10 dark:focus:text-primary-60 dark:data-[state=checked]:border-primary-60 dark:data-[state=checked]:bg-primary-70/10 dark:data-[state=checked]:text-primary-60 [&>span:first-child]:left-3"
            >
              <span className="flex w-full items-center justify-between gap-6">
                {network.label}
                <span className="text-xs text-gray-30 group-data-[state=checked]:text-primary-60 dark:text-gray-40 dark:group-data-[state=checked]:text-primary-60">
                  {network.count}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function getStockLogoFallbackUrl(symbol: string): string {
  const ticker = getUnderlyingTicker(symbol);
  const domain = STOCK_DOMAINS[ticker];

  return domain
    ? `https://www.google.com/s2/favicons?domain=${domain}&sz=128`
    : `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(ticker)}&backgroundType=gradientLinear`;
}

export function StockLogo({
  symbol,
  src,
  size = "md",
}: {
  symbol: string;
  src?: string;
  size?: "sm" | "md";
}) {
  const fallbackSrc = getStockLogoFallbackUrl(symbol);
  const ticker = getUnderlyingTicker(symbol);
  const isMicrosoft = ticker === "MSFT";

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-gray-80 bg-white font-extrabold text-primary-90 dark:border-white/10 dark:bg-secondary-60 dark:text-primary-30",
        size === "sm" ? "h-10 w-10 text-xs" : "h-12 w-12 text-sm",
      )}
    >
      {isMicrosoft ? (
        <span
          aria-label="Microsoft"
          className="grid grid-cols-2 gap-0.5"
          role="img"
        >
          <span className="h-3 w-3 bg-[#f25022]" />
          <span className="h-3 w-3 bg-[#7fba00]" />
          <span className="h-3 w-3 bg-[#00a4ef]" />
          <span className="h-3 w-3 bg-[#ffb900]" />
        </span>
      ) : (
        <>
          {symbol.slice(0, 2).toUpperCase()}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src || fallbackSrc}
            alt={`${symbol} logo`}
            className={cn(
              "absolute inset-0 h-full w-full rounded-full object-cover scale-150 transition-transform",
            )}
            data-fallback-src={fallbackSrc}
            onError={(event) => {
              const image = event.currentTarget;
              const fallback = image.dataset.fallbackSrc;
              if (fallback && image.src !== fallback) {
                image.src = fallback;
                return;
              }
              image.hidden = true;
            }}
          />
        </>
      )}
    </span>
  );
}

type SelectedAction = {
  action: YieldActionType;
  opportunity: YieldOpportunity;
  position?: YieldPosition;
} | null;

const yieldRiskStyles: Record<RiskLevel, string> = {
  [RiskLevel.CONSERVATIVE]:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  [RiskLevel.MODERATE]: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  [RiskLevel.AGGRESSIVE]: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

function PortfolioSummarySkeleton({ metricCount }: { metricCount: 2 | 3 }) {
  return (
    <section
      role="status"
      aria-busy="true"
      aria-label="Loading portfolio summary"
      className="relative mb-6 overflow-hidden rounded-xl border border-black/10 bg-[#faf8fa] p-5 md:mb-8 md:p-7 dark:border-white/10 dark:bg-secondary-50/40 dark:backdrop-blur-xl"
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,rgba(194,72,159,0.10),transparent_65%)] dark:bg-[linear-gradient(110deg,rgba(194,72,159,0.13),transparent_65%),radial-gradient(circle_at_90%_20%,rgba(255,255,255,0.1),transparent_40%),linear-gradient(to_right,#151522_35%,transparent_70%)]" />
      <div className="relative animate-pulse">
        <div className="h-2.5 w-32 rounded bg-gray-90 dark:bg-white/10" />
        <div className="mt-3 h-9 w-36 rounded bg-gray-90 dark:bg-white/10" />
        <div
          className={cn(
            "mt-7 grid border-t border-gray-80 pt-4 md:mt-8 md:pt-5",
            metricCount === 3
              ? "grid-cols-3 max-w-2xl"
              : "grid-cols-2 max-w-xl",
          )}
        >
          {Array.from({ length: metricCount }).map((_, index) => (
            <div
              key={index}
              className={cn(
                "min-w-0 px-2 first:pl-0 last:pr-0 md:px-6 md:first:pl-0 md:last:pr-0",
                index > 0 && "border-l border-gray-80 dark:border-white/10",
              )}
            >
              <div className="h-2.5 w-16 rounded bg-gray-90 dark:bg-white/10" />
              <div className="mt-2 h-4 w-20 rounded bg-gray-90 dark:bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function YieldOpportunitySkeleton() {
  const rows = Array.from({ length: 6 });

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading yield opportunities"
    >
      <div className="md:hidden">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 px-1 pb-2 text-[11px] font-semibold text-gray-30 dark:text-gray-40">
          <span>Protocol</span>
          <span>Est. APY</span>
        </div>
        <div className="space-y-1">
          {rows.map((_, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-1 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-gray-90 dark:bg-white/10" />
                <div className="space-y-2">
                  <div className="h-3 w-20 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                  <div className="h-2.5 w-16 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                </div>
              </div>
              <div className="space-y-2 text-right">
                <div className="ml-auto h-3 w-12 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                <div className="ml-auto h-2.5 w-14 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="hidden overflow-hidden rounded-2xl border border-gray-80 dark:border-white/10 md:block">
        <div className="grid grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_5rem] gap-4 border-b border-gray-80 px-5 py-3 text-[11px] font-semibold text-gray-30 dark:border-white/10 dark:text-gray-40">
          <span>Protocol</span>
          <span className="text-right">Est. APY</span>
          <span>Risk</span>
          <span>Network</span>
          <span />
        </div>
        {rows.map((_, index) => (
          <div
            key={index}
            className="grid grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_5rem] items-center gap-4 border-b border-gray-80 px-5 py-3.5 last:border-b-0 dark:border-white/10"
          >
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 animate-pulse rounded-full bg-gray-90 dark:bg-white/10" />
              <div className="space-y-2">
                <div className="h-3 w-20 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                <div className="h-2.5 w-24 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
              </div>
            </div>
            <div className="ml-auto h-3 w-12 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-gray-90 dark:bg-white/10" />
            <div className="h-5 w-14 animate-pulse rounded-full bg-gray-90 dark:bg-white/10" />
            <div className="h-8 w-16 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
          </div>
        ))}
      </div>
    </div>
  );
}

function StockListSkeleton({ category }: { category: "stocks" | "rwa" }) {
  const rows = Array.from({ length: 8 });
  const isRwa = category === "rwa";

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={`Loading ${category === "rwa" ? "RWA" : "stock"} opportunities`}
    >
      <div className="md:hidden">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 px-1 pb-2 text-[11px] font-semibold text-gray-30 dark:text-gray-40">
          <span>Name</span>
          <span>{isRwa ? "Price | Yield / APY" : "Price | 24h change"}</span>
        </div>
        <div className="space-y-1">
          {rows.map((_, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-1 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-gray-90 dark:bg-white/10" />
                <div className="space-y-2">
                  <div className="h-3 w-14 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                  <div className="h-2.5 w-24 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                </div>
              </div>
              <div className="space-y-2 text-right">
                <div className="ml-auto h-3 w-14 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                <div className="ml-auto h-2.5 w-10 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="hidden overflow-hidden rounded-2xl border border-gray-80 dark:border-white/10 md:block">
        <div
          className={cn(
            "grid gap-4 border-b border-gray-80 px-5 py-3 text-[11px] font-semibold text-gray-30 dark:border-white/10 dark:text-gray-40",
            isRwa
              ? "grid-cols-[minmax(0,2fr)_1fr_1fr_5rem]"
              : "grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr_5rem]",
          )}
        >
          <span>Name</span>
          <span className="text-right">Price</span>
          <span className="text-right">{isRwa ? "Yield / APY" : "24h change"}</span>
          {!isRwa ? <><span>Market cap</span><span>Last 24h</span></> : null}
          <span />
        </div>
        {rows.map((_, index) => (
          <div
            key={index}
            className={cn(
              "grid items-center gap-4 border-b border-gray-80 px-5 py-3.5 last:border-b-0 dark:border-white/10",
              isRwa
                ? "grid-cols-[minmax(0,2fr)_1fr_1fr_5rem]"
                : "grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr_5rem]",
            )}
          >
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 animate-pulse rounded-full bg-gray-90 dark:bg-white/10" />
              <div className="space-y-2">
                <div className="h-3 w-16 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                <div className="h-2.5 w-28 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
              </div>
            </div>
            <div className="ml-auto h-3 w-16 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
            <div className="ml-auto h-3 w-12 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
            {!isRwa ? <><div className="h-3 w-16 animate-pulse rounded bg-gray-90 dark:bg-white/10" /><div className="h-7 w-24 animate-pulse rounded bg-gray-90 dark:bg-white/10" /></> : null}
            <div className="h-8 w-14 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
          </div>
        ))}
      </div>
    </div>
  );
}

type BalanceSummaryStat = {
  label: string;
  value: string;
  explanation?: string;
  tone?: "default" | "positive" | "negative";
};

function MetricLabel({ label, explanation }: { label: string; explanation: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {label}
      <span className="hidden [@media(hover:hover)]:inline-flex">
        <TooltipProvider>
          <Tooltip delayDuration={100}>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`About ${label}`} className="rounded text-gray-30 focus-visible:outline-2 focus-visible:outline-primary-60 dark:text-gray-40">
                <CircleHelp size={13} aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-56 text-left text-xs leading-4">{explanation}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </span>
      <span className="inline-flex [@media(hover:hover)]:hidden">
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label={`About ${label}`} className="rounded text-gray-30 focus-visible:outline-2 focus-visible:outline-primary-60 dark:text-gray-40">
              <CircleHelp size={13} aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-56 rounded-md text-left text-xs font-normal leading-4" side="top">{explanation}</PopoverContent>
        </Popover>
      </span>
    </span>
  );
}

function MobileBalanceSummary({
  label,
  value,
  secondaryValue,
  flag,
  currency,
  localCurrency,
  canToggleCurrency,
  onToggleCurrency,
  stats,
}: {
  label: string;
  value: string;
  secondaryValue?: string;
  flag: string;
  currency: string;
  localCurrency: string;
  canToggleCurrency: boolean;
  onToggleCurrency: () => void;
  stats: BalanceSummaryStat[];
}) {
  return (
    <section className="relative mb-6 overflow-hidden rounded-xl border border-black/10 bg-[#faf8fa] p-4 md:hidden dark:border-white/10 dark:bg-secondary-50/40 dark:backdrop-blur-xl">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,rgba(194,72,159,0.10),transparent_65%)] dark:bg-[linear-gradient(110deg,rgba(194,72,159,0.13),transparent_65%),radial-gradient(circle_at_90%_20%,rgba(255,255,255,0.1),transparent_40%),linear-gradient(to_right,#151522_35%,transparent_70%)]" />

      <div className="relative">
        <PortfolioCurrencyLabel
          label={label}
          flag={flag}
          currency={currency}
          localCurrency={localCurrency}
          canToggleCurrency={canToggleCurrency}
          onToggleCurrency={onToggleCurrency}
        />
        <p className="mt-2 break-all text-2xl font-extrabold text-cryptoNight tabular-nums min-[360px]:text-3xl dark:text-white">
          {value}
        </p>
        {secondaryValue ? (
          <p className="mt-1 text-xs font-semibold text-gray-20 dark:text-gray-40">
            {secondaryValue}
          </p>
        ) : null}

        <div
          className={cn(
            "mt-5 grid border-t border-gray-80 pt-3 dark:border-white/10",
            stats.length === 2 ? "grid-cols-2" : "grid-cols-3",
          )}
        >
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className={cn(
                "min-w-0 px-2 text-center first:pl-0 last:pr-0",
                index > 0 && "border-l border-gray-80 dark:border-white/10",
              )}
            >
              <p className="min-h-6 text-[8px] leading-3 font-medium text-gray-30 min-[360px]:text-[9px] dark:text-gray-40">
                {stat.explanation ? <MetricLabel label={stat.label} explanation={stat.explanation} /> : stat.label}
              </p>
              <p
                className={cn(
                  "mt-1 break-words text-xs font-bold tabular-nums text-cryptoNight dark:text-white",
                  stat.tone === "positive" &&
                    "text-emerald-600 dark:text-emerald-300",
                  stat.tone === "negative" &&
                    "text-rose-600 dark:text-rose-300",
                )}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PortfolioCurrencyLabel({
  label,
  flag,
  currency,
  localCurrency,
  canToggleCurrency,
  onToggleCurrency,
}: {
  label: string;
  flag: string;
  currency: string;
  localCurrency: string;
  canToggleCurrency: boolean;
  onToggleCurrency: () => void;
}) {
  return (
    <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-black/10 bg-white/80 px-3 py-1.5 text-[10px] font-bold tracking-tight text-gray-20 shadow-sm shadow-primary-90/20 dark:border-white/10 dark:bg-white/10 dark:text-white/75 dark:shadow-none">
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-black/10 bg-primary-99 text-[11px] leading-none dark:border-white/10 dark:bg-transparent">
        {flag}
      </span>
      <span className="truncate">{label} ({currency})</span>
      {canToggleCurrency ? (
        <button
          type="button"
          onClick={onToggleCurrency}
          aria-label={`Show portfolio value in ${currency === "USD" ? localCurrency : "USD"}`}
          className="ml-1 shrink-0 cursor-pointer rounded-full border border-black/10 bg-primary-99 px-1.5 py-0.5 text-[9px] font-bold text-primary-50 transition hover:border-black/20 hover:text-primary-30 dark:border-white/10 dark:bg-white/5 dark:text-primary-80 dark:hover:text-primary-90"
        >
          {currency === "USD" ? localCurrency : "USD"}
        </button>
      ) : null}
    </div>
  );
}

export default function EarnPage({ profile }: EarnPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isConnected } = useRealtime();
  const { currencyCode: localCurrency, flag } = useDetectCountry();
  const { exchangeRate: localExchangeRate, isRateLoading: isLocalRateLoading } =
    useExchangeRate(localCurrency, null);
  const marketEtfsRef = useRef<HTMLDivElement>(null);
  const mobileYieldSearchInputRef = useRef<HTMLInputElement>(null);
  const desktopYieldSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileStockSearchInputRef = useRef<HTMLInputElement>(null);
  const desktopStockSearchInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<EarnCategory>("yield");
  const [stockSort, setStockSort] = useState<{
    key: StockSortKey;
    direction: "asc" | "desc";
  }>({ key: "name", direction: "asc" });
  const [stockPage, setStockPage] = useState(() =>
    getRequestedStockPage(searchParams.get("page")),
  );
  const [yieldPage, setYieldPage] = useState(1);
  const [isStockSearchOpen, setIsStockSearchOpen] = useState(false);
  const [stockSearchQuery, setStockSearchQuery] = useState("");
  const [stockDisplayCurrency, setStockDisplayCurrency] = useState<
    "LOCAL" | "USD"
  >("LOCAL");
  const [stockCategory, setStockCategory] = useState("all");
  const [rwaCategory, setRwaCategory] = useState("All RWAs");
  const [isYieldSearchOpen, setIsYieldSearchOpen] = useState(false);
  const [yieldSearchQuery, setYieldSearchQuery] = useState("");
  const [yieldChainFilter, setYieldChainFilter] = useState("all");
  const [selectedAction, setSelectedAction] = useState<SelectedAction>(null);
  const [selectedStockAction, setSelectedStockAction] = useState<{
    action: StockActionType;
    stock?: StockListing | null;
    holding?: StockPortfolioHolding | null;
  } | null>(null);

  const isShowingLocalStockPrices =
    stockDisplayCurrency === "LOCAL" &&
    localCurrency !== "USD" &&
    !isLocalRateLoading &&
    localExchangeRate > 0;

  const formatStockPrice = (price: number | undefined) =>
    price === undefined || !Number.isFinite(price) || price <= 0 ? "—" : isShowingLocalStockPrices
      ? formatCurrencyAmount(price * localExchangeRate, localCurrency)
      : formatUsd(price);
  const portfolioCurrency = isShowingLocalStockPrices ? localCurrency : "USD";
  const canTogglePortfolioCurrency = localCurrency !== "USD";
  const togglePortfolioCurrency = () =>
    setStockDisplayCurrency((currency) =>
      currency === "LOCAL" ? "USD" : "LOCAL",
    );
  const formatPortfolioValue = (amountUsd: number) =>
    isShowingLocalStockPrices
      ? formatCurrencyAmount(amountUsd * localExchangeRate, localCurrency)
      : formatUsd(amountUsd);
  const formatSecondaryPortfolioValue = (amountUsd: number) => {
    if (isShowingLocalStockPrices) return formatUsd(amountUsd);
    if (localCurrency !== "USD" && !isLocalRateLoading && localExchangeRate > 0) {
      return formatCurrencyAmount(amountUsd * localExchangeRate, localCurrency);
    }
    return undefined;
  };
  const {
    data: opportunities = [],
    isLoading: opportunitiesLoading,
    error: opportunitiesError,
    refetch: refetchOpportunities,
  } = useQuery({
    queryKey: ["yield-opportunities"],
    queryFn: async () => (await yieldService.getOpportunities()).data,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchInterval: isConnected ? 120_000 : 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const { data: stockCatalog } = useQuery({
    queryKey: ["stock-catalog"],
    queryFn: async () => (await stocksService.getCatalog()).data,
    enabled: activeTab === "stocks" || activeTab === "rwa",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  const {
    data: stocks = [],
    isLoading: stocksLoading,
    error: stocksError,
    refetch: refetchStocks,
  } = useQuery({
    queryKey: ["available-stocks"],
    queryFn: async () => {
      const response = await stocksService.getAvailableStocks("all");
      return response.data;
    },
    enabled: activeTab === "stocks" || activeTab === "rwa",
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });

  const {
    data: stockPortfolio,
    isLoading: stockPortfolioLoading,
    error: stockPortfolioError,
    refetch: refetchStockPortfolio,
  } = useQuery({
    queryKey: ["stock-portfolio"],
    queryFn: async () => (await stocksService.getPortfolio()).data,
    enabled: activeTab === "stocks" || activeTab === "rwa",
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  const {
    data: marketIndices = [],
    error: marketIndicesError,
    refetch: refetchMarketIndices,
  } = useQuery({
    queryKey: ["market-indices"],
    queryFn: async () => (await stocksService.getIndices()).data,
    enabled: activeTab === "stocks",
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });

  useEffect(() => {
    const requestedCategory = searchParams.get("category");
    if (
      requestedCategory === "yield" ||
      requestedCategory === "stocks" ||
      requestedCategory === "rwa"
    ) {
      setActiveTab(requestedCategory);
    }
  }, [searchParams]);

  useEffect(() => {
    const stockSymbol = searchParams.get("stock");
    const provider = searchParams.get("provider");
    if (!stockSymbol || !stocks.length) return;

    const stock = stocks.find(
      (item) =>
        (item.symbol.toLowerCase() === stockSymbol.toLowerCase() ||
          getUnderlyingTicker(item.symbol, item.provider, item.ticker) ===
            getUnderlyingTicker(stockSymbol, provider || undefined)) &&
        (!provider || item.provider.toLowerCase() === provider.toLowerCase()),
    );
    if (!stock) return;

    setSelectedStockAction({ action: "buy", stock });
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("stock");
    nextParams.delete("provider");
    router.replace(`/earn?${nextParams.toString()}`, { scroll: false });
  }, [router, searchParams, stocks]);

  const {
    data: positions = [],
    isLoading: positionsLoading,
    error: positionsError,
    refetch: refetchPositions,
  } = useQuery({
    queryKey: ["yield-positions"],
    queryFn: async () => (await yieldService.getPositions()).data,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchInterval: isConnected ? 120_000 : 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const activePositions = useMemo(
    () =>
      positions.filter((position) => position.status !== PositionStatus.CLOSED),
    [positions],
  );
  const openYieldOpportunity = (opportunity: YieldOpportunity) => {
    const existingPosition = activePositions.find(
      (position) => position.opportunityId === opportunity.id,
    );

    if (existingPosition) {
      router.push(`/earn/positions/${existingPosition.id}`);
      return;
    }

    setSelectedAction({ action: "supply", opportunity });
  };

  useEffect(() => {
    const opportunityId = searchParams.get("opportunity");
    if (!opportunityId || !opportunities.length || positionsLoading) return;

    const opportunity = opportunities.find((item) => item.id === opportunityId);
    if (!opportunity) return;

    const existingPosition = activePositions.find(
      (position) => position.opportunityId === opportunity.id,
    );
    if (existingPosition) {
      router.push(`/earn/positions/${existingPosition.id}`);
      return;
    }

    setSelectedAction({ action: "supply", opportunity });
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("opportunity");
    router.replace(`/earn?${nextParams.toString()}`, { scroll: false });
  }, [activePositions, opportunities, positionsLoading, router, searchParams]);
  const yieldChains = useMemo(
    () =>
      Object.entries(getActiveChains()).map(([id, chain]) => ({
        id,
        label: chain.name.replace(/\s+(network|smart chain)$/i, ""),
      })),
    [],
  );
  const yieldNetworks = useMemo(
    () =>
      yieldChains
        .map((chain) => ({
          ...chain,
          count: opportunities.filter(
            (opportunity) =>
              getSupportedYieldChainKey(opportunity.chain) === chain.id,
          ).length,
        }))
        .filter((chain) => chain.count > 0),
    [opportunities, yieldChains],
  );
  const filteredOpportunities = useMemo(() => {
    const query = yieldSearchQuery.trim().toLowerCase();
    const matchingChain = opportunities.filter((opportunity) => {
      const supportedChain = getSupportedYieldChainKey(opportunity.chain);
      return (
        supportedChain !== null &&
        (yieldChainFilter === "all" || supportedChain === yieldChainFilter)
      );
    });
    if (!query) return matchingChain;

    return matchingChain.filter((opportunity) =>
      [
        opportunity.symbol,
        opportunity.chain,
        opportunity.protocol,
        getProtocolName(opportunity.protocol),
      ].some((value) => value.toLowerCase().includes(query)),
    );
  }, [opportunities, yieldChainFilter, yieldSearchQuery]);
  const yieldPageCount = Math.max(
    1,
    Math.ceil(filteredOpportunities.length / YIELD_OPPORTUNITIES_PER_PAGE),
  );
  const activeYieldPage = Math.min(yieldPage, yieldPageCount);
  const pagedOpportunities = useMemo(
    () =>
      filteredOpportunities.slice(
        (activeYieldPage - 1) * YIELD_OPPORTUNITIES_PER_PAGE,
        activeYieldPage * YIELD_OPPORTUNITIES_PER_PAGE,
      ),
    [activeYieldPage, filteredOpportunities],
  );
  const totalSupplied = activePositions.reduce(
    (total, position) => total + getPositionValue(position),
    0,
  );
  const currentPositionMetrics = useMemo(
    () =>
      activePositions.map((position) => {
        const currentOpportunity =
          opportunities.find(
            (opportunity) => opportunity.id === position.opportunityId,
          ) || position.opportunity;
        const apy = toNumber(currentOpportunity?.apy ?? position.entryApy);
        const amount = getPositionValue(position);

        return {
          amount,
          apy,
        };
      }),
    [activePositions, opportunities],
  );
  const averageApy =
    totalSupplied > 0
      ? currentPositionMetrics.reduce(
          (total, position) => total + position.amount * position.apy,
          0,
        ) / totalSupplied
      : 0;
  const categoryStocks = useMemo(
    () =>
      stocks.filter((stock) =>
        activeTab === "rwa"
          ? isRwaStockListing(stock)
          : !isRwaStockListing(stock),
      ),
    [activeTab, stocks],
  );
  const unifiedStocks = useMemo(() => {
    const listingsByTicker = new Map<string, StockListing>();

    categoryStocks.forEach((stock) => {
      const ticker = getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker);

      // A ticker is a single product in the catalog. Provider listings are
      // retained for the trade flow, where the buyer chooses a supported route.
      if (!listingsByTicker.has(ticker)) {
        listingsByTicker.set(ticker, stock);
      } else {
        const existing = listingsByTicker.get(ticker)!;
        const isCurrentExact = stock.symbol.toUpperCase() === ticker;
        const isExistingExact = existing.symbol.toUpperCase() === ticker;
        if (isCurrentExact && !isExistingExact) {
          listingsByTicker.set(ticker, stock);
        } else if (
          !isExistingExact &&
          !/on$/i.test(stock.symbol) &&
          /on$/i.test(existing.symbol)
        ) {
          listingsByTicker.set(ticker, stock);
        }
      }
    });

    return [...listingsByTicker.values()];
  }, [categoryStocks]);
  const stockCategories = useMemo(
    () =>
      (stockCatalog?.categories || []).filter(
        (category) => category.section === "tradfi" && category.id !== "all",
      ),
    [stockCatalog],
  );
  const catalogCategoriesByTicker = useMemo(
    () =>
      new Map(
        (stockCatalog?.instruments || []).map((instrument) => [
          instrument.ticker.toUpperCase(),
          instrument.categories.map((category) => category.toLowerCase()),
        ]),
      ),
    [stockCatalog],
  );
  const searchedStocks = useMemo(() => {
    const query = stockSearchQuery.trim().toLowerCase();
    const listings =
      activeTab === "rwa" && rwaCategory !== "All RWAs"
        ? unifiedStocks.filter((stock) => getRwaCategory(stock) === rwaCategory)
        : activeTab === "stocks" && stockCategory !== "all"
          ? unifiedStocks.filter((stock) => {
              const ticker = getUnderlyingTicker(
                stock.symbol,
                stock.provider,
                stock.ticker,
              );
              const categories =
                catalogCategoriesByTicker.get(ticker) ||
                stock.categories?.map((category) => category.toLowerCase()) ||
                (stock.category ? [stock.category.toLowerCase()] : []);
                [];
              return categories.includes(stockCategory);
            })
          : unifiedStocks;
    if (!query) return listings;

    return listings.filter((stock) =>
      [
        getDisplayStockSymbol(stock.symbol, stock.provider),
        getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker),
        getDisplayStockName(stock.name),
      ].some((value) => value.toLowerCase().includes(query)),
    );
  }, [
    activeTab,
    catalogCategoriesByTicker,
    rwaCategory,
    stockCategory,
    stockSearchQuery,
    unifiedStocks,
  ]);
  const sortMarketCapSymbols = useMemo(
    () => activeTab === "stocks" && stockSort.key === "marketCap"
      ? [...new Set(searchedStocks.map((stock) => getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker)))]
      : [],
    [activeTab, stockSort.key, searchedStocks],
  );
  const sortMarketCapsQuery = useQuery({
    queryKey: ["stock-market-caps-sort", sortMarketCapSymbols],
    queryFn: async () => {
      const caps: Record<string, number | null> = {};
      for (let i = 0; i < sortMarketCapSymbols.length; i += 20) {
        const result = await stockResearchService.getMarketCaps(sortMarketCapSymbols.slice(i, i + 20));
        Object.assign(caps, result.marketCaps);
      }
      return caps;
    },
    enabled: sortMarketCapSymbols.length > 0,
    staleTime: 60 * 60_000,
  });
  const sortedStocks = useMemo(() => {
    const multiplier = stockSort.direction === "asc" ? 1 : -1;
    return [...searchedStocks].sort((left, right) => {
      if (stockSort.key === "marketCap") {
        const leftCap = sortMarketCapsQuery.data?.[getUnderlyingTicker(left.symbol, left.provider, left.ticker)];
        const rightCap = sortMarketCapsQuery.data?.[getUnderlyingTicker(right.symbol, right.provider, right.ticker)];
        if (leftCap == null) return rightCap == null ? 0 : 1;
        if (rightCap == null) return -1;
        return multiplier * (leftCap - rightCap);
      }
      if (stockSort.key === "name") {
        const tickerOrder = getUnderlyingTicker(
          left.symbol,
          left.provider,
          left.ticker,
        ).localeCompare(getUnderlyingTicker(right.symbol, right.provider, right.ticker));
        return (
          multiplier * (tickerOrder || left.symbol.localeCompare(right.symbol))
        );
      }

      const leftValue =
        stockSort.key === "price"
          ? Number(left.price) || 0
          : getListingChange(left) || 0;
      const rightValue =
        stockSort.key === "price"
          ? Number(right.price) || 0
          : getListingChange(right) || 0;
      return multiplier * (leftValue - rightValue);
    });
  }, [searchedStocks, stockSort, sortMarketCapsQuery.data]);
  const stockPageCount = Math.max(
    1,
    Math.ceil(sortedStocks.length / STOCKS_PER_DESKTOP_PAGE),
  );
  const activeStockPage = Math.min(stockPage, stockPageCount);
  const desktopStocks = useMemo(
    () =>
      sortedStocks.slice(
        (activeStockPage - 1) * STOCKS_PER_DESKTOP_PAGE,
        activeStockPage * STOCKS_PER_DESKTOP_PAGE,
      ),
    [activeStockPage, sortedStocks],
  );
  const chartSymbols = useMemo(
    () =>
      activeTab === "stocks"
        ? desktopStocks.map((stock) =>
            getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker),
          )
        : [],
    [activeTab, desktopStocks],
  );
  const chartQuery = useQuery({
    queryKey: ["stock-charts", chartSymbols],
    queryFn: () => getStockCharts(chartSymbols),
    enabled: chartSymbols.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchInterval: isConnected ? 60_000 : false,
  });
  const stockCharts = chartQuery.data?.charts || {};
  const stockChartChanges = chartQuery.data?.changes || {};
  const marketCapSymbols = useMemo(
    () =>
      activeTab === "stocks"
        ? [
            ...new Set(
              desktopStocks.map((stock) =>
                getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker),
              ),
            ),
          ]
        : [],
    [activeTab, desktopStocks],
  );
  const marketCapsQuery = useQuery({
    queryKey: ["stock-market-caps", marketCapSymbols],
    queryFn: () => stockResearchService.getMarketCaps(marketCapSymbols),
    enabled: marketCapSymbols.length > 0,
    staleTime: 60 * 60_000,
    gcTime: 6 * 60 * 60_000,
  });
  const marketCaps = marketCapsQuery.data?.marketCaps || {};
  useEffect(() => {
    setStockPage(getRequestedStockPage(searchParams.get("page")));
  }, [searchParams]);
  useEffect(() => {
    setYieldPage(1);
  }, [yieldChainFilter, yieldSearchQuery]);
  useEffect(() => {
    setYieldPage((page) => Math.min(page, yieldPageCount));
  }, [yieldPageCount]);
  useEffect(() => {
    if (!isStockSearchOpen) return;

    const input = window.matchMedia("(min-width: 768px)").matches
      ? desktopStockSearchInputRef.current
      : mobileStockSearchInputRef.current;
    input?.focus();
  }, [isStockSearchOpen]);
  useEffect(() => {
    if (!isYieldSearchOpen) return;

    const input = window.matchMedia("(min-width: 768px)").matches
      ? desktopYieldSearchInputRef.current
      : mobileYieldSearchInputRef.current;
    input?.focus();
  }, [isYieldSearchOpen]);
  const toggleStockSort = (key: StockSortKey) => {
    setStockSort((current) => ({
      key,
      direction:
        current.key === key
          ? current.direction === "asc"
            ? "desc"
            : "asc"
          : key === "name"
            ? "asc"
            : "desc",
    }));
  };
  const goToStockPage = (page: number) => {
    const nextPage = Math.max(1, Math.min(stockPageCount, page));
    const nextParams = new URLSearchParams(searchParams.toString());

    nextParams.set("category", activeTab);
    if (nextPage === 1) {
      nextParams.delete("page");
    } else {
      nextParams.set("page", String(nextPage));
    }

    setStockPage(nextPage);
    router.replace(`/earn?${nextParams.toString()}`, { scroll: false });
  };
  const getListingDetailsHref = (stock: StockListing) => {
    return getStockDetailsHref(
      getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker),
    );
  };
  const prefetchStockDetails = (stock: StockListing) => {
    router.prefetch(getListingDetailsHref(stock));
  };
  const openStockDetails = (stock: StockListing) => {
    router.push(getListingDetailsHref(stock));
  };
  const marketEtfs = useMemo(() => {
    if (marketIndices.length) {
      return marketIndices.map((idx) => ({
        symbol: idx.symbol,
        name: idx.name,
        price: availableNumber(idx.price),
        currency: idx.currency,
        change: idx.change24hPercentage,
      }));
    }

    return stocks
      .filter((stock) => /\b(etf|trust|s&p 500|nasdaq 100)\b/i.test(stock.name))
      .slice(0, 6)
      .map((stock) => ({
        symbol: getDisplayStockSymbol(stock.symbol, stock.provider),
        name: getDisplayStockName(stock.name),
        price: availableNumber(stock.price),
        currency: stock.currency,
        change: getListingChange(stock),
      }));
  }, [marketIndices, stocks]);
  const categoryPortfolioHoldings = useMemo(() => {
    const holdings = stockPortfolio?.holdings || [];

    return holdings.filter((holding) =>
      activeTab === "rwa"
        ? isRwaHolding(holding, stocks)
        : !isRwaHolding(holding, stocks),
    );
  }, [activeTab, stockPortfolio?.holdings, stocks]);
  const categoryPortfolio = useMemo(() => {
    const hasHoldings = Array.isArray(stockPortfolio?.holdings);
    const totalPortfolioValue = hasHoldings ? sumAvailable(categoryPortfolioHoldings.map((holding) => holding.currentValue)) : undefined;
    const totalCostBasis = hasHoldings ? sumAvailable(categoryPortfolioHoldings.map((holding) => holding.costBasis)) : undefined;
    const totalUnrealizedPnL = hasHoldings ? sumAvailable(categoryPortfolioHoldings.map((holding) => holding.unrealizedPnL)) : undefined;

    return {
      totalPortfolioValue,
      totalCostBasis,
      totalUnrealizedPnL,
      totalUnrealizedPnLPercentage:
        totalCostBasis !== undefined && totalCostBasis > 0 && totalUnrealizedPnL !== undefined ? (totalUnrealizedPnL / totalCostBasis) * 100 : undefined,
    };
  }, [categoryPortfolioHoldings, stockPortfolio]);
  const portfolioValueLabel = categoryPortfolio.totalPortfolioValue === undefined ? "—" : formatPortfolioValue(categoryPortfolio.totalPortfolioValue);
  const costBasisLabel = categoryPortfolio.totalCostBasis === undefined ? "—" : formatPortfolioValue(categoryPortfolio.totalCostBasis);
  const pnl = categoryPortfolio.totalUnrealizedPnL;
  const pnlPercentage = categoryPortfolio.totalUnrealizedPnLPercentage;
  const pnlLabel = pnl === undefined ? "—" : `${pnl > 0 ? "+" : ""}${formatPortfolioValue(pnl)}${pnlPercentage === undefined ? "" : ` (${pnlPercentage.toFixed(2)}%)`}`;
  const isYieldLoading = opportunitiesLoading || positionsLoading;
  const isLoading = activeTab === "yield" ? isYieldLoading : stocksLoading;
  const error =
    activeTab === "yield"
      ? opportunitiesError || positionsError
      : stocksError ||
        stockPortfolioError ||
        (activeTab === "stocks" ? marketIndicesError : null);
  const assetCategoryLabel = activeTab === "rwa" ? "RWA" : "Stock";
  const rwaFilter =
    activeTab === "rwa" ? (
      <NetworkFilterMenu
        networks={RWA_CATEGORIES.map((label) => ({
          id: label,
          label,
          count: unifiedStocks.filter(
            (stock) => getRwaCategory(stock) === label,
          ).length,
        }))}
        value={rwaCategory}
        onValueChange={(value) => {
          setRwaCategory(value);
          setStockPage(1);
        }}
        allValue="All RWAs"
        allLabel="All RWAs"
        filterLabel="Filter RWA by category"
        iconOnly
      />
    ) : null;
  const stockCategoryFilter =
    activeTab === "stocks" && stockCategories.length ? (
      <NetworkFilterMenu
        networks={stockCategories.map((category) => ({
          id: category.id,
          label: category.label,
          count: unifiedStocks.filter((stock) => {
            const ticker = getUnderlyingTicker(
              stock.symbol,
              stock.provider,
              stock.ticker,
            );
            const categories =
              catalogCategoriesByTicker.get(ticker) ||
              stock.categories?.map((item) => item.toLowerCase()) ||
              (stock.category ? [stock.category.toLowerCase()] : []);
              [];
            return categories.includes(category.id);
          }).length,
        }))}
        value={stockCategory}
        onValueChange={(value) => {
          setStockCategory(value);
          setStockPage(1);
        }}
        allValue="all"
        allLabel="All"
        filterLabel="Filter stocks by category"
      />
    ) : null;
  const isSecureSessionError =
    error instanceof Error &&
    error.message === "Secure session missing. Please log in again.";

  const refresh = async () => {
    if (activeTab === "yield") {
      await Promise.all([refetchOpportunities(), refetchPositions()]);
      return;
    }

    await Promise.all([
      refetchStocks(),
      refetchStockPortfolio(),
      ...(activeTab === "stocks" ? [refetchMarketIndices()] : []),
    ]);
  };

  const selectCategory = (category: EarnCategory) => {
    setActiveTab(category);

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set("category", category);
    router.replace(`/earn?${nextParams.toString()}`, { scroll: false });
  };

  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-[1600px] px-4 pb-32 pt-4 md:px-6 md:pb-12 md:max-lg:pt-20 lg:max-w-none lg:px-6 lg:pt-3.5 xl:px-8">
      <div className="relative z-10 mb-5 flex w-full items-center gap-2 md:mb-6 md:w-fit">
        <div
          role="tablist"
          aria-label="Earn categories"
          className="grid w-full grid-cols-3 items-center gap-1 rounded-xl border border-gray-80 bg-white/60 p-1 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-secondary-50/40 md:inline-flex md:w-auto md:rounded-full"
        >
          {earnCategories.map((category, index) => {
            const isActive = activeTab === category.id;
            const CategoryIcon =
              category.id === "yield"
                ? TrendingUp
                : category.id === "stocks"
                  ? ChartLine
                  : Building2;

            return (
              <button
                key={category.id}
                id={`tab-${category.id}`}
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${category.id}`}
                tabIndex={isActive ? 0 : -1}
                type="button"
                onClick={() => {
                  selectCategory(category.id);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight") {
                    event.preventDefault();
                    const next =
                      earnCategories[(index + 1) % earnCategories.length].id;
                    selectCategory(next);
                    document.getElementById(`tab-${next}`)?.focus();
                  } else if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    const prev =
                      earnCategories[
                        (index - 1 + earnCategories.length) %
                          earnCategories.length
                      ].id;
                    selectCategory(prev);
                    document.getElementById(`tab-${prev}`)?.focus();
                  }
                }}
                className={cn(
                  "flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 md:rounded-full md:py-1.5 md:px-4",
                  isActive
                    ? "bg-gradient-to-r from-primary-70 to-primary-60 text-white dark:bg-primary-70 dark:bg-none"
                    : "text-gray-30 hover:bg-gray-90 dark:text-gray-40 dark:hover:bg-white/10",
                )}
              >
                <CategoryIcon
                  className="h-4 w-4 shrink-0 md:hidden"
                  aria-hidden="true"
                />
                <span className="block truncate text-xs font-bold min-[360px]:text-sm">
                  {category.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && !isSecureSessionError ? (
        <section className="mb-8 flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-300">
          <span>
            {error instanceof Error
              ? error.message
              : "Earn data could not be loaded."}
          </span>
          <Button variant="outline" size="sm" onClick={refresh}>
            Try again
          </Button>
        </section>
      ) : null}

      {activeTab === "yield" ? (
        <div id="panel-yield" role="tabpanel" aria-labelledby="tab-yield">
          {isYieldLoading ? (
            <PortfolioSummarySkeleton metricCount={2} />
          ) : (
            <>
              <MobileBalanceSummary
                label="Total portfolio balance"
                value={formatPortfolioValue(totalSupplied)}
                secondaryValue={formatSecondaryPortfolioValue(totalSupplied)}
                flag={flag}
                currency={portfolioCurrency}
                localCurrency={localCurrency}
                canToggleCurrency={canTogglePortfolioCurrency}
                onToggleCurrency={togglePortfolioCurrency}
                stats={[
                  {
                    label: "Active pools",
                    value: activePositions.length.toString(),
                  },
                  {
                    label: "Average APY",
                    value: `${averageApy.toFixed(2)}%`,
                    tone: averageApy > 0 ? "positive" : "default",
                  },
                ]}
              />

              <section className="relative mb-8 hidden min-h-[178px] overflow-hidden rounded-xl border border-black/10 bg-[#faf8fa] p-5 md:block dark:border-white/10 dark:bg-secondary-50/40 dark:backdrop-blur-xl">
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,rgba(194,72,159,0.10),transparent_65%)] dark:bg-[linear-gradient(110deg,rgba(194,72,159,0.13),transparent_65%),radial-gradient(circle_at_90%_20%,rgba(255,255,255,0.1),transparent_40%),linear-gradient(to_right,#151522_35%,transparent_70%)]" />
                <div className="relative md:pr-[48%]">
                  <PortfolioCurrencyLabel
                    label="Total portfolio balance"
                    flag={flag}
                    currency={portfolioCurrency}
                    localCurrency={localCurrency}
                    canToggleCurrency={canTogglePortfolioCurrency}
                    onToggleCurrency={togglePortfolioCurrency}
                  />
                  <p className="mt-3 text-4xl font-extrabold tabular-nums text-cryptoNight dark:text-white">
                    {formatPortfolioValue(totalSupplied)}
                  </p>
                  {formatSecondaryPortfolioValue(totalSupplied) ? (
                    <p className="mt-1 text-xs font-semibold text-gray-20 dark:text-gray-40">
                      {formatSecondaryPortfolioValue(totalSupplied)}
                    </p>
                  ) : null}
                  <div className="mt-6 grid grid-cols-2 gap-2 md:absolute md:right-0 md:top-1/2 md:mt-0 md:w-[46%] md:-translate-y-1/2">
                    <div className="border-l border-black/10 px-3 py-1 dark:border-white/15">
                      <p className="text-xs font-medium text-gray-30 dark:text-gray-40">
                        Active pools
                      </p>
                      <p className="mt-2 text-lg font-bold tabular-nums text-cryptoNight dark:text-white">
                        {activePositions.length}
                      </p>
                    </div>
                    <div className="border-l border-black/10 px-3 py-1 dark:border-white/15">
                      <p className="text-xs font-medium text-gray-30 dark:text-gray-40">
                        Average APY
                      </p>
                      <p
                        className={cn(
                          "mt-2 text-lg font-bold tabular-nums",
                          averageApy > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-cryptoNight dark:text-white",
                        )}
                      >
                        {averageApy.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          <div className="w-full">
            <div className="mb-4 min-h-8">
              {isYieldSearchOpen ? (
                <>
                  <div className="flex w-full items-center gap-3 md:hidden">
                    <div className="relative min-w-0 flex-1">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-40 dark:text-white/70"
                        aria-hidden="true"
                      />
                      <input
                        ref={mobileYieldSearchInputRef}
                        id="mobile-yield-search"
                        value={yieldSearchQuery}
                        onChange={(event) =>
                          setYieldSearchQuery(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            setIsYieldSearchOpen(false);
                            setYieldSearchQuery("");
                          }
                        }}
                        placeholder="Search yield"
                        aria-label="Search yield opportunities"
                        autoComplete="off"
                        className="h-10 w-full rounded-xl border border-gray-80 bg-white py-2 pl-10 pr-10 text-sm text-cryptoNight backdrop-blur-xl outline-none caret-primary-90 transition-all placeholder:text-gray-30 focus:border-primary-60 focus:ring-1 focus:ring-primary-50 dark:border-white/10 dark:bg-secondary-50/55 dark:text-white dark:caret-primary-30 dark:placeholder:text-white/38 dark:focus:border-primary-80 dark:focus:ring-primary-80/70"
                      />
                      {yieldSearchQuery ? (
                        <button
                          type="button"
                          onClick={() => setYieldSearchQuery("")}
                          aria-label="Clear yield search"
                          className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-30 transition hover:bg-gray-90 hover:text-cryptoNight dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsYieldSearchOpen(false);
                        setYieldSearchQuery("");
                      }}
                      aria-label="Cancel yield search"
                      className="shrink-0 cursor-pointer text-sm text-gray-30 transition hover:text-cryptoNight dark:text-gray-40 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="hidden items-center gap-4 pb-2 md:flex">
                    <h2 className="text-base font-bold text-cryptoNight dark:text-white">
                      Yield opportunities
                    </h2>
                    <div className="ml-auto flex w-full max-w-sm items-center gap-3">
                      <div className="relative min-w-0 flex-1">
                        <Search
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-40 dark:text-white/70"
                          aria-hidden="true"
                        />
                        <input
                          ref={desktopYieldSearchInputRef}
                          id="desktop-yield-search"
                          value={yieldSearchQuery}
                          onChange={(event) =>
                            setYieldSearchQuery(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              setIsYieldSearchOpen(false);
                              setYieldSearchQuery("");
                            }
                          }}
                          placeholder="Search yield"
                          aria-label="Search yield opportunities"
                          autoComplete="off"
                          className="h-8 w-full rounded-xl border border-gray-80 bg-white py-1 pl-10 pr-10 text-sm text-cryptoNight backdrop-blur-xl outline-none caret-primary-90 transition-all placeholder:text-gray-30 focus:border-primary-60 focus:ring-1 focus:ring-primary-50 dark:border-white/10 dark:bg-secondary-50/55 dark:text-white dark:caret-primary-30 dark:placeholder:text-white/38 dark:focus:border-primary-80 dark:focus:ring-primary-80/70"
                        />
                        {yieldSearchQuery ? (
                          <button
                            type="button"
                            onClick={() => setYieldSearchQuery("")}
                            aria-label="Clear yield search"
                            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-30 transition hover:bg-gray-90 hover:text-cryptoNight dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsYieldSearchOpen(false);
                          setYieldSearchQuery("");
                        }}
                        aria-label="Cancel yield search"
                        className="shrink-0 cursor-pointer text-sm text-gray-30 transition hover:text-cryptoNight dark:text-gray-40 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-cryptoNight dark:text-white">
                    Yield opportunities
                  </h2>
                  <div className="flex items-center gap-1">
                    {yieldNetworks.length > 1 ? (
                      <NetworkFilterMenu
                        networks={yieldNetworks}
                        value={yieldChainFilter}
                        onValueChange={setYieldChainFilter}
                        iconOnly
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setIsYieldSearchOpen(true)}
                      aria-label="Search yield opportunities"
                      aria-expanded={isYieldSearchOpen}
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-30 transition hover:bg-primary-90/[0.08] hover:text-primary-60 dark:text-gray-40 dark:hover:bg-white/[0.08] dark:hover:text-primary-60"
                    >
                      <Search className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
            {opportunitiesLoading ? (
              <YieldOpportunitySkeleton />
            ) : filteredOpportunities.length ? (
              <>
                <div className="md:hidden">
                  <div className="space-y-2">
                    {pagedOpportunities.map((opportunity) => {
                      return (
                        <button
                          key={opportunity.id}
                          type="button"
                          onClick={() => openYieldOpportunity(opportunity)}
                          disabled={positionsLoading}
                          aria-label={`Deposit into ${getProtocolName(opportunity.protocol)} ${opportunity.symbol} on ${opportunity.chain}, APY ${formatApy(opportunity.apy)}`}
                          className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-gray-80 bg-white/70 px-3 py-2.5 text-left shadow-sm transition-colors hover:border-primary-90/40 hover:bg-primary-90/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 active:bg-primary-90/[0.08] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-secondary-50/65 dark:shadow-none dark:hover:border-primary-70/50 dark:hover:bg-white/[0.04] dark:active:bg-white/[0.07]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <AssetNetworkIcon
                              symbol={opportunity.symbol}
                              network={opportunity.chain}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-cryptoNight dark:text-white">
                                {getProtocolName(opportunity.protocol)}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-gray-30 dark:text-gray-40">
                                {opportunity.symbol} · {opportunity.chain}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-[10px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatApy(opportunity.apy)}
                            </p>
                            <span className="mt-1 inline-flex rounded-md bg-gradient-to-r from-primary-70 to-primary-60 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-primary-70 dark:bg-none">
                              Deposit
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="hidden overflow-x-auto rounded-2xl border border-gray-80 bg-white/70 dark:border-white/10 dark:bg-secondary-50/65 md:block">
                  <table
                    className="w-full min-w-[720px] border-collapse text-left"
                    aria-label="Yield opportunities"
                  >
                    <thead className="border-b border-gray-80 bg-gray-95 text-[11px] text-gray-30 dark:border-white/10 dark:bg-secondary-50 dark:text-gray-40">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-semibold">
                          Protocol
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-right font-semibold"
                        >
                          Est. APY
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Risk
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Network
                        </th>
                        <th scope="col" className="px-5 py-3" aria-label="Action" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-80 dark:divide-white/10">
                      {pagedOpportunities.map((opportunity) => {
                        const risk = Object.values(RiskLevel).includes(
                          opportunity.riskLevel,
                        )
                          ? opportunity.riskLevel
                          : null;
                        return (
                          <tr
                            key={opportunity.id}
                            className="transition-colors hover:bg-primary-90/[0.035] dark:hover:bg-white/[0.025]"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex min-w-0 items-center gap-3">
                                <AssetNetworkIcon
                                  symbol={opportunity.symbol}
                                  network={opportunity.chain}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-cryptoNight dark:text-white">
                                    {getProtocolName(opportunity.protocol)}
                                  </p>
                                  <p className="mt-0.5 text-xs text-gray-30 dark:text-gray-40">
                                    {opportunity.symbol} · {opportunity.chain}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <span className="font-normal tabular-nums text-emerald-600 dark:text-emerald-400">
                                {formatApy(opportunity.apy)}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              {risk ? (
                                <span
                                  className={cn(
                                    "inline-flex rounded-full px-2 py-1 text-[10px] font-bold capitalize",
                                    yieldRiskStyles[risk],
                                  )}
                                >
                                  {risk.toLowerCase()}
                                </span>
                              ) : (
                                <span className="text-sm text-gray-30 dark:text-gray-40">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex rounded-md border border-primary-90/25 bg-primary-90/15 px-2.5 py-1 text-[10px] font-bold text-primary-50 dark:border-primary-70/45 dark:bg-primary-70/30 dark:text-primary-20">
                                {opportunity.chain}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <Button
                                type="button"
                                variant="flow"
                                size="sm"
                                className="h-9 shrink-0 px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60"
                                disabled={positionsLoading}
                                aria-label={`Deposit into ${getProtocolName(opportunity.protocol)} ${opportunity.symbol}`}
                                onClick={() =>
                                  openYieldOpportunity(opportunity)
                                }
                              >
                                <span className="relative z-10 flex items-center justify-center gap-1.5">
                                  Deposit
                                  <ArrowRight
                                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                                    aria-hidden="true"
                                  />
                                </span>
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  ariaLabel="Yield opportunity pages"
                  currentPage={activeYieldPage}
                  onPageChange={setYieldPage}
                  pageCount={yieldPageCount}
                />
              </>
            ) : (
              <div className="flex min-h-36 items-center justify-center rounded-lg border border-gray-80 bg-white/65 px-4 text-center dark:border-white/10 dark:bg-secondary-50/55">
                <div>
                  <p className="text-sm font-semibold text-cryptoNight dark:text-white">
                    {yieldSearchQuery
                      ? "No yield opportunities match your search."
                      : "No opportunities available"}
                  </p>
                  <p className="mt-1 text-xs text-gray-30 dark:text-gray-40">
                    New yield options will appear here when they are enabled.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
        >
            {stockPortfolioLoading ? (
              <PortfolioSummarySkeleton metricCount={2} />
            ) : (
              <>
                <MobileBalanceSummary
                  label={`${assetCategoryLabel} portfolio value`}
                  value={portfolioValueLabel}
                  secondaryValue={categoryPortfolio.totalPortfolioValue === undefined ? undefined : formatSecondaryPortfolioValue(categoryPortfolio.totalPortfolioValue)}
                  flag={flag}
                  currency={portfolioCurrency}
                  localCurrency={localCurrency}
                  canToggleCurrency={canTogglePortfolioCurrency}
                  onToggleCurrency={togglePortfolioCurrency}
                  stats={[
                    {
                      label: "Total return (PnL)",
                      value: pnlLabel,
                      explanation: "Estimated gain or loss on current holdings, before selling fees.",
                      tone:
                        pnl !== undefined && pnl > 0
                          ? "positive"
                          : pnl !== undefined && pnl < 0
                            ? "negative"
                            : "default",
                    },
                    {
                      label: "Cost basis",
                      value: costBasisLabel,
                      explanation: "The reported purchase cost of your current holdings.",
                    },
                  ]}
                />

                {/* Portfolio Performance Summary */}
                {
                  <div className="relative mb-8 hidden min-h-[178px] overflow-hidden rounded-xl border border-black/10 bg-[#faf8fa] p-5 md:block dark:border-white/10 dark:bg-secondary-50/40 dark:backdrop-blur-xl">
                    <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,rgba(194,72,159,0.10),transparent_65%)] dark:bg-[linear-gradient(110deg,rgba(194,72,159,0.13),transparent_65%),radial-gradient(circle_at_90%_20%,rgba(255,255,255,0.1),transparent_40%),linear-gradient(to_right,#151522_35%,transparent_70%)]" />

                    <div className="relative md:pr-[48%]">
                      <PortfolioCurrencyLabel
                        label={`${assetCategoryLabel} portfolio value`}
                        flag={flag}
                        currency={portfolioCurrency}
                        localCurrency={localCurrency}
                        canToggleCurrency={canTogglePortfolioCurrency}
                        onToggleCurrency={togglePortfolioCurrency}
                      />
                      <p className="mt-3 text-4xl font-extrabold tabular-nums text-cryptoNight dark:text-white">
                        {portfolioValueLabel}
                      </p>
                      {categoryPortfolio.totalPortfolioValue !== undefined && formatSecondaryPortfolioValue(categoryPortfolio.totalPortfolioValue) ? (
                        <p className="mt-1 text-xs font-semibold text-gray-20 dark:text-gray-40">
                          {formatSecondaryPortfolioValue(categoryPortfolio.totalPortfolioValue)}
                        </p>
                      ) : null}

                      <div className="mt-6 grid grid-cols-2 gap-2 md:absolute md:right-0 md:top-1/2 md:mt-0 md:w-[46%] md:-translate-y-1/2">
                        <div className="border-l border-black/10 px-3 py-1 dark:border-white/15">
                          <p className="text-xs font-medium text-gray-30 dark:text-gray-40">
                            <MetricLabel label="Total return (PnL)" explanation="Estimated gain or loss on current holdings, before selling fees." />
                          </p>
                          <p
                            className={cn(
                              "mt-2 text-lg font-bold tabular-nums",
                              pnl !== undefined && pnl > 0
                                ? "text-emerald-600 dark:text-emerald-300"
                                : pnl !== undefined && pnl < 0
                                  ? "text-rose-600 dark:text-rose-300"
                                  : "text-cryptoNight dark:text-white",
                            )}
                          >
                            {pnlLabel}
                          </p>
                        </div>
                        <div className="border-l border-black/10 px-3 py-1 dark:border-white/15">
                          <p className="text-xs font-medium text-gray-30 dark:text-gray-40">
                            <MetricLabel label="Cost basis" explanation="The reported purchase cost of your current holdings." />
                          </p>
                          <p className="mt-2 text-lg font-bold tabular-nums text-cryptoNight dark:text-white">
                            {costBasisLabel}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                }
              </>
            )}

            {/* Market ETFs */}
            {activeTab === "stocks" && marketEtfs.length > 0 && (
              <div className="mb-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h4 className="text-sm font-bold text-cryptoNight dark:text-white">
                    Market ETFs
                  </h4>
                  <div className="hidden items-center gap-1 md:flex">
                    <button
                      type="button"
                      aria-label="Show previous market ETFs"
                      onClick={() =>
                        marketEtfsRef.current?.scrollBy({
                          left: -220,
                          behavior: "smooth",
                        })
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-80 text-gray-30 transition hover:border-primary-90 hover:text-primary-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:border-white/10 dark:text-gray-40 dark:hover:border-primary-70 dark:hover:text-primary-30"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Show more market ETFs"
                      onClick={() =>
                        marketEtfsRef.current?.scrollBy({
                          left: 220,
                          behavior: "smooth",
                        })
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-80 text-gray-30 transition hover:border-primary-90 hover:text-primary-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:border-white/10 dark:text-gray-40 dark:hover:border-primary-70 dark:hover:text-primary-30"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div
                  ref={marketEtfsRef}
                  role="region"
                  aria-label="Market ETFs"
                  tabIndex={0}
                  className="mr-[calc(50%_-_50vw)] flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 pr-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mr-0 md:pr-0"
                >
                  {marketEtfs.map((idx) => (
                    <div
                      key={idx.symbol}
                      className="flex min-h-[120px] w-[46%] min-w-[160px] shrink-0 snap-start flex-col rounded-xl border border-gray-80 bg-white/60 p-2.5 dark:border-white/10 dark:bg-secondary-50/50 md:min-h-[116px] md:w-44 md:min-w-44 md:p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-cryptoNight dark:text-white">
                          {idx.symbol}
                        </span>
                      </div>
                      <p className="mt-0.5 flex-1 break-words text-[10px] leading-4 text-gray-30 dark:text-gray-40 md:mt-1 md:text-[11px]">
                        {idx.name}
                      </p>
                      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5 md:mt-3">
                        <p className="min-w-0 break-words text-xs font-bold text-cryptoNight dark:text-white min-[360px]:text-sm md:text-base">
                          {formatStockPrice(idx.price)}
                        </p>
                        {idx.change !== undefined ? (
                          <span
                            className={cn(
                              "text-[10px] font-semibold tabular-nums",
                              idx.change >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400",
                            )}
                          >
                            <span className="sr-only">
                              {idx.change >= 0 ? "Increased by" : "Decreased by"}
                            </span>
                            {idx.change >= 0 ? "+" : ""}
                            {idx.change.toFixed(2)}%
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-4 min-h-8">
              {isStockSearchOpen ? (
                <>
                  <div className="flex w-full items-center gap-3 md:hidden">
                    <div className="relative min-w-0 flex-1">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-40 dark:text-white/70"
                        aria-hidden="true"
                      />
                      <input
                        ref={mobileStockSearchInputRef}
                        id="mobile-stock-search"
                        value={stockSearchQuery}
                        onChange={(event) =>
                          setStockSearchQuery(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            setIsStockSearchOpen(false);
                            setStockSearchQuery("");
                          }
                        }}
                        placeholder={`Search ${assetCategoryLabel.toLowerCase()} opportunities`}
                        aria-label={`Search ${assetCategoryLabel} opportunities`}
                        autoComplete="off"
                        className="h-10 w-full rounded-xl border border-gray-80 bg-white py-2 pl-10 pr-10 text-sm text-cryptoNight backdrop-blur-xl outline-none caret-primary-90 transition-all placeholder:text-gray-30 focus:border-primary-60 focus:ring-1 focus:ring-primary-50 dark:border-white/10 dark:bg-secondary-50/55 dark:text-white dark:caret-primary-30 dark:placeholder:text-white/38 dark:focus:border-primary-80 dark:focus:ring-primary-80/70"
                      />
                      {stockSearchQuery ? (
                        <button
                          type="button"
                          onClick={() => setStockSearchQuery("")}
                          aria-label={`Clear ${assetCategoryLabel.toLowerCase()} search`}
                          className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-30 transition hover:bg-gray-90 hover:text-cryptoNight dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsStockSearchOpen(false);
                        setStockSearchQuery("");
                      }}
                      aria-label={`Cancel ${assetCategoryLabel.toLowerCase()} search`}
                      className="shrink-0 cursor-pointer text-sm text-gray-30 transition hover:text-cryptoNight dark:text-gray-40 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="hidden items-center gap-4 pb-2 md:flex">
                    <h2 className="text-base font-bold text-cryptoNight dark:text-white">
                      {assetCategoryLabel} opportunities
                    </h2>
                    <div className="ml-auto flex w-full max-w-sm items-center gap-3">
                      <div className="relative min-w-0 flex-1">
                        <Search
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-40 dark:text-white/70"
                          aria-hidden="true"
                        />
                        <input
                          ref={desktopStockSearchInputRef}
                          id="desktop-stock-search"
                          value={stockSearchQuery}
                          onChange={(event) =>
                            setStockSearchQuery(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              setIsStockSearchOpen(false);
                              setStockSearchQuery("");
                            }
                          }}
                          placeholder={`Search ${assetCategoryLabel.toLowerCase()} opportunities`}
                          aria-label={`Search ${assetCategoryLabel} opportunities`}
                          autoComplete="off"
                          className="h-8 w-full rounded-xl border border-gray-80 bg-white py-1 pl-10 pr-10 text-sm text-cryptoNight backdrop-blur-xl outline-none caret-primary-90 transition-all placeholder:text-gray-30 focus:border-primary-60 focus:ring-1 focus:ring-primary-50 dark:border-white/10 dark:bg-secondary-50/55 dark:text-white dark:caret-primary-30 dark:placeholder:text-white/38 dark:focus:border-primary-80 dark:focus:ring-primary-80/70"
                        />
                        {stockSearchQuery ? (
                          <button
                            type="button"
                            onClick={() => setStockSearchQuery("")}
                            aria-label={`Clear ${assetCategoryLabel.toLowerCase()} search`}
                            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-30 transition hover:bg-gray-90 hover:text-cryptoNight dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsStockSearchOpen(false);
                          setStockSearchQuery("");
                        }}
                        aria-label={`Cancel ${assetCategoryLabel.toLowerCase()} search`}
                        className="shrink-0 cursor-pointer text-sm text-gray-30 transition hover:text-cryptoNight dark:text-gray-40 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-cryptoNight dark:text-white">
                    {assetCategoryLabel} opportunities
                  </h2>
                  <div className="flex items-center gap-1">
                    {rwaFilter}
                    {stockCategoryFilter}
                    <button
                      type="button"
                      onClick={() => setIsStockSearchOpen(true)}
                      aria-label={`Search ${assetCategoryLabel} opportunities`}
                      aria-expanded={isStockSearchOpen}
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-30 transition hover:bg-primary-90/[0.08] hover:text-primary-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:text-gray-40 dark:hover:bg-white/[0.08] dark:hover:text-primary-60"
                    >
                      <Search className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {stocksLoading || (stockSort.key === "marketCap" && sortMarketCapsQuery.isFetching && !sortMarketCapsQuery.data) ? (
              <StockListSkeleton
                category={activeTab === "rwa" ? "rwa" : "stocks"}
              />
            ) : sortedStocks.length ? (
              <>
                <div className="md:hidden">
                  <div className="space-y-2">
                    {desktopStocks.map((stock) => (
                      <button
                        key={getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker)}
                        type="button"
                        onPointerEnter={() => prefetchStockDetails(stock)}
                        onFocus={() => prefetchStockDetails(stock)}
                        onClick={() => openStockDetails(stock)}
                        aria-label={`View ${getDisplayStockSymbol(stock.symbol, stock.provider)} details`}
                        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-gray-80 bg-white/70 px-3 py-2.5 text-left shadow-sm transition-colors hover:border-primary-90/40 hover:bg-primary-90/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 active:bg-primary-90/[0.08] dark:border-white/10 dark:bg-secondary-50/65 dark:shadow-none dark:hover:border-primary-70/50 dark:hover:bg-white/[0.04] dark:active:bg-white/[0.07]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <StockLogo
                            symbol={stock.symbol}
                            src={getStockLogoUrl(stock.symbol, stock.logoUrl)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-cryptoNight dark:text-white">
                              <StockSymbol
                                symbol={stock.symbol}
                                provider={stock.provider}
                                ticker={stock.ticker}
                              />
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-gray-30 dark:text-gray-40">
                              {getDisplayStockName(stock.name)}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-normal tabular-nums text-cryptoNight dark:text-white">
                            {formatStockPrice(availableNumber(stock.price))}
                          </p>
                          {activeTab === "rwa" ? (
                            <p className="mt-0.5 text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                              +{getRwaApy(stock).toFixed(2)}% APY
                            </p>
                          ) : (() => {
                            const change = getListingChange(
                              stock,
                              stockChartChanges[
                                getUnderlyingTicker(
                                  stock.symbol,
                                  stock.provider,
                                  stock.ticker,
                                )
                              ],
                            );
                            return change === undefined && chartQuery.isFetching ? (
                              <span role="status" aria-label="Loading 24 hour change" className="ml-auto mt-1 block h-3 w-12 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                            ) : change === undefined ? null : (
                              <p
                                className={cn(
                                  "mt-0.5 text-xs font-normal tabular-nums",
                                  change >= 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400",
                                )}
                              >
                                <span className="sr-only">
                                  {change >= 0 ? "Increased by" : "Decreased by"}
                                </span>
                                {change >= 0 ? "+" : ""}
                                {change.toFixed(2)}%
                              </p>
                            );
                          })()}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="hidden overflow-x-auto rounded-2xl border border-gray-80 bg-white/70 dark:border-white/10 dark:bg-secondary-50/65 md:block">
                  <table
                    className={cn(
                      "w-full border-collapse text-left",
                      activeTab === "stocks" ? "min-w-[940px]" : "min-w-[680px]",
                    )}
                    aria-label={`${assetCategoryLabel} opportunities`}
                  >
                    <thead className="border-b border-gray-80 bg-gray-95 text-[11px] text-gray-30 dark:border-white/10 dark:bg-secondary-50 dark:text-gray-40">
                      <tr>
                        <th
                          scope="col"
                          className="px-5 py-3 font-semibold"
                          aria-sort={
                            stockSort.key === "name"
                              ? stockSort.direction === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            onClick={() => toggleStockSort("name")}
                            aria-label={`Sort by Name ${stockSort.key === "name" && stockSort.direction === "asc" ? "descending" : "ascending"}`}
                            className="inline-flex items-center gap-1 rounded hover:text-cryptoNight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:hover:text-white"
                          >
                            Name
                            <span aria-hidden="true">
                              {stockSort.key === "name"
                                ? stockSort.direction === "asc"
                                  ? " ↑"
                                  : " ↓"
                                : ""}
                            </span>
                          </button>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-right font-semibold"
                          aria-sort={
                            stockSort.key === "price"
                              ? stockSort.direction === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            onClick={() => toggleStockSort("price")}
                            aria-label={`Sort by Price ${stockSort.key === "price" && stockSort.direction === "asc" ? "descending" : "ascending"}`}
                            className="inline-flex items-center gap-1 rounded hover:text-cryptoNight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:hover:text-white"
                          >
                            Price{isShowingLocalStockPrices ? ` (${localCurrency})` : ""}
                            <span aria-hidden="true">
                              {stockSort.key === "price"
                                ? stockSort.direction === "asc"
                                  ? " ↑"
                                  : " ↓"
                                : ""}
                            </span>
                          </button>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-right font-semibold"
                          aria-sort={
                            stockSort.key === "change"
                              ? stockSort.direction === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            onClick={() => toggleStockSort("change")}
                            aria-label={`Sort by 24h change ${stockSort.key === "change" && stockSort.direction === "asc" ? "descending" : "ascending"}`}
                            className="inline-flex items-center gap-1 rounded hover:text-cryptoNight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:hover:text-white"
                          >
                            {activeTab === "rwa" ? "Yield / APY" : "24h change"}
                            <span aria-hidden="true">
                              {stockSort.key === "change"
                                ? stockSort.direction === "asc"
                                  ? " ↑"
                                  : " ↓"
                                : ""}
                            </span>
                          </button>
                        </th>
                        {activeTab === "stocks" ? (
                          <>
                            <th
                              scope="col"
                              className="px-4 py-3 text-right font-semibold"
                              aria-sort={stockSort.key === "marketCap" ? (stockSort.direction === "asc" ? "ascending" : "descending") : "none"}
                            >
                              <button type="button" onClick={() => toggleStockSort("marketCap")} className="inline-flex items-center gap-1 rounded hover:text-cryptoNight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:hover:text-white" aria-label={`Sort by market cap ${stockSort.key === "marketCap" && stockSort.direction === "asc" ? "descending" : "ascending"}`}>
                                Market cap{stockSort.key === "marketCap" ? (stockSort.direction === "asc" ? " ↑" : " ↓") : ""}
                              </button>
                            </th>
                            <th scope="col" className="px-4 py-3 font-semibold">
                              Last 24h
                            </th>
                          </>
                        ) : null}
                        <th scope="col" className="px-5 py-3" aria-label="Action" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-80 dark:divide-white/10">
                      {desktopStocks.map((stock) => {
                        const change = getListingChange(
                          stock,
                          stockChartChanges[
                            getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker)
                          ],
                        );
                        return (
                          <tr
                            key={getUnderlyingTicker(
                              stock.symbol,
                              stock.provider,
                              stock.ticker,
                            )}
                            onPointerEnter={() => prefetchStockDetails(stock)}
                            onFocus={() => prefetchStockDetails(stock)}
                            onClick={() => openStockDetails(stock)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                openStockDetails(stock);
                              }
                            }}
                            tabIndex={0}
                            role="link"
                            aria-label={`View ${getDisplayStockSymbol(stock.symbol, stock.provider)} details`}
                            className="cursor-pointer transition-colors hover:bg-primary-90/[0.035] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60 dark:hover:bg-white/[0.025]"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex min-w-0 items-center gap-3">
                                <StockLogo
                                  symbol={stock.symbol}
                                  src={getStockLogoUrl(
                                    stock.symbol,
                                    stock.logoUrl,
                                  )}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="font-bold text-cryptoNight dark:text-white">
                                    <StockSymbol
                                      symbol={stock.symbol}
                                      provider={stock.provider}
                                      ticker={stock.ticker}
                                    />
                                  </p>
                                  <p className="text-xs text-gray-30 dark:text-gray-40">
                                    {getDisplayStockName(stock.name)}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <p className="font-normal tabular-nums text-cryptoNight dark:text-white">
                                {formatStockPrice(availableNumber(stock.price))}
                              </p>
                              <p className="text-[10px] font-semibold uppercase text-gray-30 dark:text-gray-40">
                                {isShowingLocalStockPrices
                                  ? localCurrency
                                  : stock.currency}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              {activeTab === "rwa" ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                  +{getRwaApy(stock).toFixed(2)}% APY
                                </span>
                              ) : change === undefined && chartQuery.isFetching ? (
                                <span role="status" aria-label="Loading 24 hour change" className="ml-auto block h-3 w-14 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                              ) : change === undefined ? (
                                <span className="text-sm text-gray-30 dark:text-gray-40">
                                  —
                                </span>
                              ) : (
                                <span
                                  className={cn(
                                    "font-normal tabular-nums",
                                    change >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400",
                                  )}
                                >
                                  <span className="sr-only">
                                    {change >= 0 ? "Increased by" : "Decreased by"}
                                  </span>
                                  {change >= 0 ? "+" : ""}
                                  {change.toFixed(2)}%
                                </span>
                              )}
                            </td>
                            {activeTab === "stocks" ? (
                              <>
                                <td className="px-4 py-3.5 text-right text-sm tabular-nums text-gray-30 dark:text-gray-40">
                                  {marketCaps[getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker)] === undefined && marketCapsQuery.isFetching ? (
                                    <span role="status" aria-label="Loading market cap" className="ml-auto block h-3 w-16 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                                  ) : formatMarketCap(marketCaps[getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker)])}
                                </td>
                                <td className="px-4 py-3.5">
                                  {!stockCharts[getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker)] && chartQuery.isFetching ? (
                                    <span role="status" aria-label="Loading price chart" className="block h-7 w-24 animate-pulse rounded bg-gray-90 dark:bg-white/10" />
                                  ) : (
                                    <StockSparkline values={stockCharts[getUnderlyingTicker(stock.symbol, stock.provider, stock.ticker)]} />
                                  )}
                                </td>
                              </>
                            ) : null}
                            <td className="px-5 py-3.5 text-right">
                              <Button
                                type="button"
                                variant="flow"
                                size="sm"
                                className="h-9 px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-60"
                                aria-label={`Buy ${getDisplayStockSymbol(stock.symbol, stock.provider)}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openStockDetails(stock);
                                }}
                              >
                                <span className="relative z-10 flex items-center gap-1.5">
                                  Buy <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </span>
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  ariaLabel={`${assetCategoryLabel} listing pages`}
                  currentPage={activeStockPage}
                  onPageChange={goToStockPage}
                  pageCount={stockPageCount}
                  className="mt-1"
                />
              </>
            ) : (
              <div className="flex min-h-36 items-center justify-center rounded-lg border border-gray-80 bg-white/65 px-4 text-center dark:border-white/10 dark:bg-secondary-50/55">
                <p className="text-sm font-semibold text-cryptoNight dark:text-white">
                  {stockSearchQuery
                    ? `No ${assetCategoryLabel.toLowerCase()} opportunities match your search.`
                    : `No ${assetCategoryLabel.toLowerCase()} opportunities are available in this category.`}
                </p>
              </div>
            )}
        </div>
      )}

      <EarnActionDialog
        action={selectedAction?.action || "supply"}
        opportunity={selectedAction?.opportunity || null}
        position={selectedAction?.position}
        profile={profile}
        open={Boolean(selectedAction)}
        onOpenChange={(open) => {
          if (!open) setSelectedAction(null);
        }}
        onComplete={refresh}
        onFullWithdrawal={() => router.push("/")}
      />

      <StockActionDialog
        action={selectedStockAction?.action || "buy"}
        stock={selectedStockAction?.stock || null}
        holding={selectedStockAction?.holding || null}
        stockOptions={(() => {
          const selectedStock = selectedStockAction?.stock;
          return selectedStock
            ? stocks.filter(
                (option) =>
                  getUnderlyingTicker(option.symbol, option.provider, option.ticker) ===
                  getUnderlyingTicker(
                    selectedStock.symbol,
                    selectedStock.provider,
                    selectedStock.ticker,
                  ),
              )
            : [];
        })()}
        profile={profile}
        open={Boolean(selectedStockAction)}
        onOpenChange={(open) => {
          if (!open) setSelectedStockAction(null);
        }}
        onComplete={async () => {
          await Promise.all([
            refetchStocks(),
            refetchStockPortfolio(),
            refresh(),
          ]);
          router.refresh();
        }}
      />

      {isLoading ? (
        <span className="sr-only">
          <Loader2 className="animate-spin" />
          Loading Earn
        </span>
      ) : null}
    </main>
  );
}
