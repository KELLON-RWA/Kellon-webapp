"use client"

import { useState } from "react"
import { Check, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormControl } from "@/components/ui/form"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import type { CardSecrets, VirtualCard } from "@/services/api/cards"
import { money } from "./CardFlowUI"

export function SearchableCardSelect({
  value,
  options,
  placeholder,
  onChange,
  onBlur,
}: {
  value: string
  options: { value: string; label: string }[]
  placeholder: string
  onChange: (value: string) => void
  onBlur: () => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const query = search.trim().toLocaleLowerCase()
  const matches = options.filter(
    (option) =>
      option.label.toLocaleLowerCase().includes(query) ||
      option.value.toLocaleLowerCase().includes(query),
  )
  const selected = options.find((option) => option.value === value)

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setSearch("")
          onBlur()
        }
      }}
    >
      <PopoverTrigger asChild>
        <FormControl>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="h-12 w-full justify-between rounded-2xl border-black/5 bg-gray-95 px-3 text-left text-sm font-normal text-black hover:bg-gray-95 dark:border-white/10 dark:bg-secondary-60 dark:text-white dark:hover:bg-secondary-60"
          >
            <span className="truncate">{selected?.label || placeholder}</span>
            <ChevronDown className="h-4 w-4 opacity-50" />
          </Button>
        </FormControl>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] rounded-2xl border-black/10 bg-white p-2 dark:border-white/10 dark:bg-secondary-50"
      >
        <Input
          aria-label={`Search ${placeholder.toLowerCase()}`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={80}
          placeholder="Search..."
          className="mb-2 h-10 rounded-xl bg-gray-95 dark:bg-secondary-60"
        />
        <div
          className="max-h-60 overflow-y-auto"
          role="listbox"
          aria-label={placeholder}
        >
          {matches.length ? (
            matches.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={value === option.value}
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                  setSearch("")
                  onBlur()
                }}
                className="flex w-full items-center justify-between rounded-lg border border-transparent px-3 py-2.5 text-left text-sm font-semibold text-gray-30 hover:border-primary-60/40 hover:bg-primary-70/5 hover:text-primary-60 focus-visible:border-primary-60/40 focus-visible:bg-primary-70/5 focus-visible:text-primary-60 aria-selected:border-primary-60 aria-selected:bg-primary-70/5 aria-selected:text-primary-60 dark:text-gray-40 dark:hover:bg-primary-70/10 dark:focus-visible:bg-primary-70/10 dark:aria-selected:bg-primary-70/10"
              >
                {option.label}
                {value === option.value ? <Check className="h-4 w-4" /> : null}
              </button>
            ))
          ) : (
            <p className="px-3 py-4 text-sm text-gray-500" role="status">
              No matching options.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function CardsSkeleton({
  showHeading = false,
}: {
  showHeading?: boolean
}) {
  return (
    <div role="status" aria-label="Loading cards" className="space-y-8">
      {showHeading ? <Skeleton className="h-9 w-28" /> : null}
      <div className="space-y-4 rounded-2xl border border-black/10 p-6 dark:border-white/10">
        <Skeleton className="h-5 w-24" />
        {[0, 1].map((row) => (
          <div key={row} className="flex items-center gap-4 py-3">
            <Skeleton className="h-10 w-16 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-5 w-5" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function CardFace({
  card,
  secrets,
  onClick,
  active,
}: {
  card: VirtualCard
  secrets?: CardSecrets | null
  onClick?: () => void
  active?: boolean
}) {
  const dim = card.status !== "ACTIVE"
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative isolate flex aspect-[1.586] w-full overflow-hidden flex-col justify-between rounded-2xl p-5 text-left text-white shadow-lg transition ${
        dim
          ? "bg-slate-700"
          : "bg-gradient-to-br from-[#b3479c] via-[#63265f] to-[#171a36]"
      } ${active ? "ring-2 ring-primary-50 ring-offset-2 dark:ring-offset-secondary-40" : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold tracking-widest">
          KELLON{" "}
          <span className="ml-2 font-normal tracking-normal text-white/70">
            virtual card
          </span>
        </span>
        <span className="text-xs font-bold tracking-wider">
          {card.brand.toUpperCase()}
        </span>
      </div>
      <p className="font-mono text-lg tracking-widest sm:text-xl">
        {secrets
          ? secrets.cardNumber.match(/.{1,4}/g)?.join(" ")
          : `•••• •••• •••• ${card.last4}`}
      </p>
      <div className="flex items-end justify-between text-xs">
        <div>
          <p className="text-[10px] text-white/70">BALANCE</p>
          <p className="font-semibold">{money(card.balance)}</p>
        </div>
        {secrets ? (
          <div className="text-right">
            <p className="text-[10px] text-white/70">EXP · CVV</p>
            <p className="font-semibold">
              {secrets.expiry.slice(5, 7)}/{secrets.expiry.slice(2, 4)} ·{" "}
              {secrets.cvv}
            </p>
          </div>
        ) : dim ? (
          <span className="rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-bold">
            {card.status === "TERMINATED" ? "CLOSED" : card.status}
          </span>
        ) : null}
      </div>
    </button>
  )
}
