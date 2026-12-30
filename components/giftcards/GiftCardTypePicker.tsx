"use client"

import type { Dispatch, SetStateAction } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { GiftSellCardType } from "@/services/api/giftcards"

type Props = {
  isDesktop: boolean
  cardTypeOpen: boolean
  setCardTypeOpen: Dispatch<SetStateAction<boolean>>
  selectedCategory?: { name: string }
  cardTypesQuery: UseQueryResult<GiftSellCardType[], Error>
  cardTypeSearch: string
  setCardTypeSearch: Dispatch<SetStateAction<string>>
  cardTypeId: string
  continueSale: (id: string) => void
}
export function GiftCardTypePicker({
  isDesktop,
  cardTypeOpen,
  setCardTypeOpen,
  selectedCategory,
  cardTypesQuery,
  cardTypeSearch,
  setCardTypeSearch,
  cardTypeId,
  continueSale,
}: Props) {
  return (
    <>
      {isDesktop ? (
        <Dialog open={cardTypeOpen} onOpenChange={setCardTypeOpen}>
          <DialogContent
            showCloseButton={false}
            className="flex max-h-[85dvh] flex-col gap-4 sm:max-w-[425px] bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 dark:bg-none dark:bg-black2 border-none rounded-[32px] outline-none"
          >
            <DialogHeader className="relative -mx-6 -mt-6 border-b border-black/10 px-6 py-6 pr-14 text-left dark:border-white/10">
              <DialogTitle className="text-xl font-bold text-black dark:text-white">
                Choose a card type
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm text-gray-500 dark:text-gray-40">
                Select the type of {selectedCategory?.name ?? "gift card"} you
                want to sell.
              </DialogDescription>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCardTypeOpen(false)}
                className="absolute right-6 top-6 text-gray-500 hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-60 dark:text-gray-40 dark:hover:text-white"
              >
                <X className="size-5" />
              </button>
            </DialogHeader>
            {cardTypesQuery.isLoading ? (
              <p role="status" className="text-sm">
                Loading card types…
              </p>
            ) : cardTypesQuery.isError ? (
              <div role="alert" className="space-y-3">
                <p>Couldn’t load card types.</p>
                <Button
                  type="button"
                  variant="flowSecondary"
                  onClick={() => cardTypesQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : (cardTypesQuery.data ?? []).length === 0 ? (
              <p className="text-sm">No card types are currently available.</p>
            ) : (
              <>
                <div className="flex min-h-0 flex-col">
                  <Input
                    aria-label="Search card types"
                    value={cardTypeSearch}
                    onChange={(event) => setCardTypeSearch(event.target.value)}
                    maxLength={80}
                    placeholder="Search..."
                    className="mb-2 h-10 rounded-xl bg-gray-95 dark:bg-secondary-60"
                  />
                  <div
                    id="gift-card-types"
                    className="max-h-[min(440px,50dvh)] overflow-y-auto"
                    role="listbox"
                    aria-label="Card type"
                  >
                    {(cardTypesQuery.data ?? [])
                      .map((t, index) => ({ t, index }))
                      .filter(({ t }) =>
                        `${t.name} ${t.country ?? ""} ${t.form ?? ""}`
                          .toLowerCase()
                          .includes(cardTypeSearch.trim().toLowerCase()),
                      )
                      .map(({ t, index }) => (
                        <button
                          key={`${t.id}-${index}`}
                          type="button"
                          role="option"
                          aria-selected={cardTypeId === t.id}
                          onClick={() => continueSale(t.id)}
                          className="flex w-full items-center justify-between rounded-lg border border-transparent px-3 py-3 text-left text-sm font-semibold text-gray-30 hover:border-primary-60/40 hover:bg-primary-70/5 hover:text-primary-60 focus-visible:border-primary-60/40 focus-visible:bg-primary-70/5 focus-visible:text-primary-60 dark:text-gray-40 dark:hover:bg-primary-70/10"
                        >
                          {t.name}
                          {t.form ? ` · ${t.form}` : ""}
                        </button>
                      ))}
                    {!(cardTypesQuery.data ?? []).some((t) =>
                      `${t.name} ${t.country ?? ""} ${t.form ?? ""}`
                        .toLowerCase()
                        .includes(cardTypeSearch.trim().toLowerCase()),
                    ) ? (
                      <p
                        className="px-3 py-4 text-sm text-gray-500"
                        role="status"
                      >
                        No matching options.
                      </p>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      ) : (
        <Drawer open={cardTypeOpen} onOpenChange={setCardTypeOpen}>
          <DrawerContent className="max-h-[85dvh] bg-linear-to-br from-violet1/10 via-gray-90 to-violet1/10 dark:bg-none dark:bg-black2 border-none rounded-t-[32px] outline-none [&>button]:hidden">
            <div className="flex min-h-0 flex-col gap-4 p-5 pb-8">
              <div className="relative -mx-5 shrink-0 border-b border-black/10 px-5 pb-5 pr-14 text-left dark:border-white/10">
                <DrawerTitle className="text-xl font-bold text-black dark:text-white">
                  Choose a card type
                </DrawerTitle>
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-40">
                  Select the type of {selectedCategory?.name ?? "gift card"} you
                  want to sell.
                </p>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setCardTypeOpen(false)}
                  className="absolute right-5 top-0 text-gray-500 hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-60 dark:text-gray-40 dark:hover:text-white"
                >
                  <X className="size-5" />
                </button>
              </div>
              {cardTypesQuery.isLoading ? (
                <p role="status" className="text-sm">
                  Loading card types…
                </p>
              ) : cardTypesQuery.isError ? (
                <div role="alert" className="space-y-3">
                  <p>Couldn’t load card types.</p>
                  <Button
                    type="button"
                    variant="flowSecondary"
                    onClick={() => cardTypesQuery.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              ) : (cardTypesQuery.data ?? []).length === 0 ? (
                <p className="text-sm">
                  No card types are currently available.
                </p>
              ) : (
                <>
                  <Input
                    aria-label="Search card types"
                    value={cardTypeSearch}
                    onChange={(event) => setCardTypeSearch(event.target.value)}
                    maxLength={80}
                    placeholder="Search..."
                    className="h-10 shrink-0 rounded-xl bg-gray-95 dark:bg-secondary-60"
                  />
                  <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain">
                    {(cardTypesQuery.data ?? [])
                      .map((t, index) => ({ t, index }))
                      .filter(({ t }) =>
                        `${t.name} ${t.country ?? ""} ${t.form ?? ""}`
                          .toLowerCase()
                          .includes(cardTypeSearch.trim().toLowerCase()),
                      )
                      .map(({ t, index }) => (
                        <button
                          key={`${t.id}-${index}`}
                          type="button"
                          className="w-full rounded-[24px] border border-black/5 bg-white p-5 text-left text-sm font-bold text-black transition-all hover:bg-gray-50 dark:border-white/10 dark:bg-secondary-60 dark:text-white dark:hover:bg-secondary-60/50"
                          onClick={() => continueSale(t.id)}
                        >
                          {t.name}
                          {t.form ? ` · ${t.form}` : ""}
                        </button>
                      ))}
                    {!(cardTypesQuery.data ?? []).some((t) =>
                      `${t.name} ${t.country ?? ""} ${t.form ?? ""}`
                        .toLowerCase()
                        .includes(cardTypeSearch.trim().toLowerCase()),
                    ) ? (
                      <p role="status" className="text-sm text-gray-500">
                        No matching options.
                      </p>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  )
}
