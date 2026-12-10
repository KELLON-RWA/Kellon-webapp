import { AtSign, Mail, Wallet } from "lucide-react";
import * as z from "zod";
import type { Asset, Transaction } from "@/types/db";
import type {
  RecipientKind,
  SendableAsset,
  SendableAssetGroup,
} from "./send-types";

export const SEND_STEPS = ["recipient", "asset", "amount", "review"] as const;

export const ASSET_NAMES: Record<string, string> = {
  USDC: "USD Coin",
  USDT: "Tether USD",
};

export const stepTitles = {
  recipient: "Who to?",
  asset: "Choose Asset",
  amount: "Enter Amount",
  review: "Review Send",
};

export const recipientSchema = z.object({
  recipient: z
    .string()
    .trim()
    .min(1, "Enter a recipient")
    .refine(
      (value) => isSupportedRecipient(getRecipientKind(value)),
      "Enter a valid email, username, @tag, EVM address, Solana address, or Stellar address.",
    ),
});

export function sanitizeAmountInput(
  value: string,
  maxDecimals: number = 6,
): string {
  if (!value) return "";

  // Normalize commas to dots
  let cleaned = value.replace(/,/g, ".");

  // Remove any non-numeric and non-decimal characters
  cleaned = cleaned.replace(/[^0-9.]/g, "");

  // Prevent multiple decimal points
  const parts = cleaned.split(".");
  if (parts.length > 2) {
    cleaned = `${parts[0]}.${parts.slice(1).join("")}`;
  }

  // Prepend 0 if starting with a dot (e.g. ".5" -> "0.5")
  if (cleaned.startsWith(".")) {
    cleaned = `0${cleaned}`;
  }

  // Enforce maximum decimal places
  if (cleaned.includes(".")) {
    const [whole, decimal] = cleaned.split(".");
    cleaned = `${whole}.${decimal.slice(0, maxDecimals)}`;
  }

  return cleaned;
}

export function createAmountSchema(selectedAsset?: SendableAsset | null) {
  const maxDecimals = selectedAsset?.decimals ?? 6;
  const balance = selectedAsset?.amount ?? 0;
  const symbol = selectedAsset?.symbol ?? "asset";

  return z.object({
    amount: z
      .string()
      .trim()
      .min(1, "Enter an amount")
      .regex(
        new RegExp(`^\\d+(\\.\\d{0,${maxDecimals}})?$`),
        `Invalid amount format (max ${maxDecimals} decimal places)`,
      )
      .refine(
        (value) => Number.isFinite(Number(value)) && Number(value) > 0,
        "Amount must be greater than 0",
      )
      .refine(
        (value) => {
          if (!selectedAsset) return true;
          const num = Number(value);
          return Number.isFinite(num) && num <= balance;
        },
        `Amount cannot exceed your ${formatAssetAmount(balance)} ${symbol} balance`,
      ),
  });
}

export const amountSchema = createAmountSchema();

export function parseAssetAmount(amount: Asset["amount"]): number {
  const parsed = typeof amount === "string" ? Number(amount) : amount;
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatAssetAmount(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: value > 0 && value < 1 ? 2 : 0,
    maximumFractionDigits: 6,
  }).format(value);
}

/** Display-only formatting; the full balance remains available for transfers. */
export function formatSendBalance(value: number, symbol?: string): string {
  if (value > 0 && value < 0.01) return "";
  return `${formatAssetAmount(value)}${symbol ? ` ${symbol}` : ""}`;
}

export function groupSendableAssets(
  assets: SendableAsset[],
): SendableAssetGroup[] {
  const groups = new Map<string, SendableAsset[]>();
  assets.forEach((asset) => {
    groups.set(asset.symbol, [...(groups.get(asset.symbol) || []), asset]);
  });

  return Array.from(groups.entries()).map(([symbol, options]) => ({
    symbol,
    name: options[0]?.name || symbol,
    assets: options,
    balance: options.reduce((total, asset) => total + asset.amount, 0),
    isMultiChain: options.length > 1,
  }));
}

export function getTokenIconUrl(symbol: string): string {
  if (symbol.toLowerCase() === "musdc") {
    return "https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/usdc.png";
  }
  return `https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${symbol.toLowerCase()}.png`;
}

function getMetadataValue(
  metadata: Transaction["metadata"] | undefined,
  key: string,
): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

export function getRecipientKind(value: string): RecipientKind {
  const trimmed = value.trim();

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return "email";
  if (/^0x[a-fA-F0-9]{40}$/.test(trimmed)) return "evm";
  if (/^G[A-Z2-7]{55}$/.test(trimmed)) return "stellar";
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) return "solana";
  if (/^@?[a-zA-Z0-9_.-]{3,30}$/.test(trimmed)) return "tag";

  return "unknown";
}

export function getRecipientIcon(kind: RecipientKind) {
  if (kind === "email") return Mail;
  if (kind === "tag") return AtSign;
  return Wallet;
}

export function getRecipientLabel(kind: RecipientKind): string {
  switch (kind) {
    case "email":
      return "Email";
    case "tag":
      return "Kellon tag";
    case "evm":
      return "EVM address";
    case "solana":
      return "Solana address";
    case "stellar":
      return "Stellar address";
    default:
      return "Recipient";
  }
}

export function getRecipientPendingLabel(kind: RecipientKind): string {
  if (kind === "email" || kind === "tag") return "Ready to verify";
  if (kind === "evm" || kind === "solana" || kind === "stellar")
    return "Wallet address format";
  return "Check recipient";
}

export function isSupportedRecipient(kind: RecipientKind): boolean {
  return kind !== "unknown";
}

export function getRecentRecipient(transaction: Transaction) {
  const recipientEmail = getMetadataValue(
    transaction.metadata,
    "recipientEmail",
  );
  const recipientTag = getMetadataValue(transaction.metadata, "recipientTag");
  const recipientAddress =
    getMetadataValue(transaction.metadata, "recipientAddress") ||
    getMetadataValue(transaction.metadata, "address");

  if (recipientEmail) return { value: recipientEmail, method: "Email" };
  if (recipientTag) return { value: recipientTag, method: "Kellon tag" };
  if (recipientAddress) return { value: recipientAddress, method: "Address" };

  return null;
}

export function truncateMiddle(value: string, visible = 7): string {
  if (value.length <= visible * 2 + 3) return value;
  return `${value.slice(0, visible)}...${value.slice(-visible)}`;
}

export function getRecipientInitials(
  name?: string | null,
  identifier?: string | null,
): string {
  if (name && name.trim().length > 0) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }

  if (identifier && identifier.trim().length > 0) {
    const clean = identifier.replace(/^@/, "").trim();
    return clean.slice(0, 2).toUpperCase();
  }

  return "U";
}
