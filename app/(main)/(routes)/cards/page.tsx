import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Wifi } from "lucide-react";
import FlowHeader from "@/components/wallet/shared/FlowHeader";
import { currentProfile } from "@/lib/current-profile";
import type { User } from "@/types/db";

export const metadata: Metadata = {
  title: "Cards",
  description:
    "Manage your Kellon cards and spending tools from one secure place.",
  alternates: {
    canonical: "/cards",
  },
};

export default async function CardsRoute() {
  const profile = (await currentProfile()) as User;

  if (!profile) {
    redirect("/");
  }

  return (
    <section className="container mx-auto flex min-h-[100dvh] max-w-4xl flex-col px-4 pb-28 pt-4 md:px-6 md:pb-12 md:pt-20">
      <FlowHeader title="Cards" backHref="/" backLabel="Back to home" />

      <div className="mt-10 sm:mt-14">
        <h2 className="text-xl font-semibold text-cryptoNight dark:text-white">Choose a card type</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 sm:gap-5">
          <Link href="/cards/virtual" className="group rounded-[24px] border border-black/5 bg-white p-3 transition-colors hover:border-primary-70/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-70 dark:border-white/10 dark:bg-secondary-50 dark:hover:border-primary-70/50">
            <div aria-hidden="true" className="relative flex aspect-[1.6] flex-col justify-between overflow-hidden rounded-[16px] bg-gradient-to-br from-[#252333] via-[#1a1d30] to-[#101626] p-5 text-white sm:p-6">
              <div className="absolute -bottom-20 -right-12 h-48 w-48 rounded-full bg-[#ab79a7]/15 blur-3xl" />
              <div className="relative flex items-start justify-between">
                <span className="text-xl font-bold tracking-tight">Kellon</span>
                <Wifi className="h-6 w-6 rotate-90 opacity-80" />
              </div>
              <div className="relative">
                <span className="text-lg tracking-[0.2em] text-white/85">•••• •••• •••• ••••</span>
                <span className="mt-3 block text-xs font-medium uppercase tracking-[0.2em] text-white/70">Virtual card</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-4 px-2 pb-2 pt-5">
              <div>
                <h3 className="font-semibold text-cryptoNight dark:text-white">Virtual cards</h3>
                <p className="mt-1 text-sm text-gray-40">View and manage your cards</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-gray-40 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </div>
          </Link>
          <Link href="/cards/gift-cards" className="group rounded-[24px] border border-black/5 bg-white p-3 transition-colors hover:border-primary-70/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-70 dark:border-white/10 dark:bg-secondary-50 dark:hover:border-primary-70/50">
            <div aria-hidden="true" className="relative flex aspect-[1.6] items-center justify-center overflow-hidden rounded-[16px] bg-gradient-to-br from-[#ebe9ed] to-[#d9dce5] p-5 dark:from-[#2d2c3c] dark:to-[#191e30] sm:p-6">
              <div className="absolute h-24 w-36 -translate-x-14 -rotate-12 rounded-xl bg-[#272a35] p-4 text-sm font-semibold text-white shadow-lg sm:h-28 sm:w-40">Amazon</div>
              <div className="absolute h-24 w-36 translate-x-14 rotate-12 rounded-xl bg-[#d8d8dc] p-4 text-sm font-semibold text-[#252733] shadow-lg sm:h-28 sm:w-40">Apple</div>
              <div className="relative flex h-24 w-36 translate-y-4 flex-col justify-between rounded-xl border border-white/10 bg-[#343747] p-4 text-white shadow-xl sm:h-28 sm:w-40">
                <span className="text-sm font-semibold">Google Play</span>
                <span className="text-[10px] uppercase tracking-widest text-white/60">Gift card</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-4 px-2 pb-2 pt-5">
              <div>
                <h3 className="font-semibold text-cryptoNight dark:text-white">Gift cards</h3>
                <p className="mt-1 text-sm text-gray-40">Buy, sell and manage gift cards</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-gray-40 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
}
