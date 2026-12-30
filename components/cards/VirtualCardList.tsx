"use client";

import { ArrowRight, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CardProgram, VirtualCard } from "@/services/api/cards";

export function VirtualCardList({ cards, program, pendingPayment, startCardCreation, onSelect }: { cards: VirtualCard[]; program: CardProgram; pendingPayment: boolean; startCardCreation: () => void; onSelect: (id: string) => void }) {
  return (
    <>
        {cards.length === 0 ? (
          <div className="flex min-h-[56dvh] flex-col items-center justify-center text-center">
            <h2 className="text-2xl font-semibold text-black dark:text-white">You don’t have a card yet</h2>
            <p className="mt-3 max-w-sm text-sm text-gray-500 dark:text-gray-400">Create a virtual card to make online payments.</p>
            {program.issuanceEnabled ? (
              <Button variant="flow" size="flow" disabled={Boolean(pendingPayment)} className="mt-8 max-w-[260px]" onClick={startCardCreation}>
                <span className="relative z-10 flex items-center justify-center gap-2 text-sm md:text-base">Create card <ArrowRight className="h-4 w-4" /></span>
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full" />
              </Button>
            ) : <p className="mt-4 text-sm text-gray-500">Card creation is currently unavailable.</p>}
          </div>
        ) : (
        <section className="w-full max-w-3xl rounded-2xl border border-black/10 bg-white/80 p-5 dark:border-white/10 dark:bg-secondary-50 md:p-6">
          <h2 className="text-base font-semibold text-cryptoNight dark:text-white">Your cards</h2>
            <div className="mt-3 divide-y divide-black/10 dark:divide-white/10">
              {program.issuanceEnabled && cards.length < program.limits.maxCards ? (
                <button type="button" disabled={Boolean(pendingPayment)} onClick={startCardCreation} className="flex w-full items-center gap-4 py-4 text-left transition hover:bg-black/[0.02] disabled:opacity-50 dark:hover:bg-white/5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-70/10 text-primary-60 dark:text-primary-80"><Plus className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-cryptoNight dark:text-white">New card</span><span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">Create another virtual card</span></span>
                  <ChevronRight className="h-5 w-5 text-gray-400" />
                </button>
              ) : null}
              {cards.map((item) => (
                <button key={item.id} type="button" onClick={() => onSelect(item.id)} className="flex w-full items-center gap-4 py-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/5">
                  <span aria-hidden="true" className="flex h-10 w-16 shrink-0 items-start rounded-lg bg-gradient-to-br from-[#b3479c] via-[#63265f] to-[#171a36] p-1.5 text-[8px] font-bold tracking-wide text-white">KELLON</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-cryptoNight dark:text-white">{item.brand} virtual card</span><span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">•••• {item.last4} · {item.status === "FROZEN" ? "Frozen" : item.status === "ACTIVE" ? "Active" : "Inactive"}</span></span>
                  <ChevronRight className="h-5 w-5 text-gray-400" />
                </button>
              ))}
              {cards.length >= program.limits.maxCards ? <p className="py-3 text-xs text-gray-500 dark:text-gray-400">You’ve reached the limit of {program.limits.maxCards} cards.</p> : null}
            </div>
        </section>
        )}
    </>
  );
}
