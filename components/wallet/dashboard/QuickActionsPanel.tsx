import { ArrowUp, ArrowUpRight, MoreHorizontal, Plus } from "lucide-react";
import QuickAction from "@/components/wallet/dashboard/QuickAction";

interface QuickActionsPanelProps {
  onAddFunds: () => void;
  onSend?: () => void;
  onWithdraw?: () => void;
  onMore: () => void;
}

export default function QuickActionsPanel({
  onAddFunds,
  onSend,
  onWithdraw,
  onMore,
}: QuickActionsPanelProps) {
  return (
    <section aria-label="Wallet actions" className="relative order-2 grid w-full grid-cols-4 gap-2 min-[1024px]:order-none min-[1024px]:col-span-full min-[1280px]:gap-0 min-[1280px]:overflow-hidden min-[1280px]:rounded-xl min-[1280px]:border min-[1280px]:border-black/10 min-[1280px]:bg-white/70 min-[1280px]:dark:border-white/10 min-[1280px]:dark:bg-secondary-50">
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/4 z-10 hidden w-px bg-black/10 dark:bg-white/10 min-[1280px]:block" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 z-10 hidden w-px bg-black/10 dark:bg-white/10 min-[1280px]:block" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3/4 z-10 hidden w-px bg-black/10 dark:bg-white/10 min-[1280px]:block" />
      <QuickAction
        icon={<Plus size={18} />}
        label="Add Funds"
        onClick={onAddFunds}
      />
      <QuickAction
        icon={<ArrowUpRight size={18} />}
        label="Send"
        href="/send"
        onClick={onSend}
      />
      <QuickAction
        icon={<ArrowUp size={18} />}
        label="Withdraw"
        href={onWithdraw ? undefined : "/withdraw"}
        onClick={onWithdraw}
      />
      <QuickAction
        icon={<MoreHorizontal size={18} />}
        label="More"
        onClick={onMore}
      />
    </section>
  );
}
