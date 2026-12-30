"use client";

import { ArrowLeft, Banknote, ChevronRight, Landmark } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

export default function WithdrawMethodModal({ isOpen, onClose }: { isOpen: boolean; onClose: (open: boolean) => void }) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const router = useRouter();
  const navigate = (path: string) => { onClose(false); router.push(path); };
  const methods = [
    { title: "Cash App", description: "Sell USDC or USDT to a Cash App $cashtag.", icon: <Banknote className="size-6 text-green-500" />, path: "/withdraw/cash-app" },
    { title: "Bank transfer & mobile money", description: "Bank withdrawals available. Mobile money coming soon.", icon: <Landmark className="size-6 text-pink-500" />, path: "/withdraw" },
  ];
  const content = <div className="px-4 pb-8 md:px-0 md:pb-0">
    <div className="mb-6 flex justify-start"><button type="button" aria-label="Close withdrawal methods" onClick={() => onClose(false)} className="cursor-pointer rounded-full border border-black/5 bg-white p-2 transition-opacity hover:opacity-80 dark:border-none dark:bg-secondary-60/50"><ArrowLeft className="size-5 text-slate-600 dark:text-white" /></button></div>
    <div className="mb-6 text-center"><h2 className="text-xl font-bold text-black dark:text-white">Withdraw</h2><p className="text-sm text-gray-500 dark:text-secondary-90">Select a withdrawal method</p></div>
    <div className="space-y-4">{methods.map((method) => <button key={method.title} type="button" disabled={!method.path} onClick={() => { if (method.path) navigate(method.path); }} className="group flex w-full items-center justify-between rounded-[24px] border border-black/5 bg-white p-5 text-left transition-all hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-secondary-60 dark:hover:bg-secondary-60/50"><div className="flex items-center gap-4"><div className="flex size-12 items-center justify-center rounded-full border border-black/5 bg-white dark:border-white/5 dark:bg-white/5">{method.icon}</div><div><p className="text-sm font-bold text-black dark:text-white">{method.title}</p><p className="text-xs text-gray-500 dark:text-gray-400">{method.description}</p></div></div>{method.path ? <ChevronRight className="size-5 text-gray-400" /> : null}</button>)}</div>
  </div>;
  return isDesktop ? <Dialog open={isOpen} onOpenChange={onClose}><DialogContent className="rounded-[32px] border-none bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 outline-none dark:bg-black2 dark:bg-none sm:max-w-[425px] [&>button]:hidden"><DialogHeader className="sr-only"><DialogTitle>Withdraw</DialogTitle></DialogHeader>{content}</DialogContent></Dialog> : <Drawer open={isOpen} onOpenChange={onClose}><DrawerContent className="rounded-t-[32px] border-none bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 outline-none dark:bg-black2 dark:bg-none [&>button]:hidden"><DrawerHeader className="sr-only"><DrawerTitle>Withdraw</DrawerTitle></DrawerHeader>{content}</DrawerContent></Drawer>;
}
