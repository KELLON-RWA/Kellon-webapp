import { isAddress } from "viem";
import { getActiveChains, type SupportedChainKeys } from "@/lib/chains";
import type { OfframpResponse } from "@/services/api/off-ramp";

/** Do not sign a transfer unless the provider's complete instructions match the user's selection. */
export function isCashAppDepositValid(order: OfframpResponse | null, selected: { network: { key: string }; symbol: string; balance: number } | undefined, now: number): boolean {
  const instructions = order?.depositInstructions;
  const destination = order?.depositAddress || instructions?.address;
  const required = Number(order?.requiredTokenAmount);
  const expiry = instructions?.expiresAt;
  const chain = selected && getActiveChains()[selected.network.key as SupportedChainKeys];
  const expectedToken = selected?.symbol === "USDC" ? chain?.usdcAddress : selected?.symbol === "USDT" ? chain?.usdtAddress : undefined;
  return Boolean(now && selected && chain?.type === "evm" && expectedToken && order?.tokenAddress && order.tokenAddress.toLowerCase() === expectedToken.toLowerCase() && order.fundingStatus === "AWAITING_FUNDING" && destination && isAddress(destination) && instructions?.address?.toLowerCase() === destination.toLowerCase() && instructions?.network?.toLowerCase() === selected.network.key && instructions?.currency?.toUpperCase() === selected.symbol && Number(instructions?.amount) === required && Number.isFinite(required) && required > 0 && required <= selected.balance && expiry && Number.isFinite(Date.parse(expiry)) && Date.parse(expiry) > now);
}
