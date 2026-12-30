"use client"

import type { Dispatch, SetStateAction } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { GiftProduct } from "@/services/api/giftcards"
import { GiftCategoryArtwork } from "./GiftCategoryArtwork"

const field =
  "h-11 border-gray-80 bg-white dark:border-white/10 dark:bg-secondary-50"
type Props = {
  tab: string
  product: GiftProduct | null
  setProduct: Dispatch<SetStateAction<GiftProduct | null>>
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  productsQuery: UseQueryResult<GiftProduct[], Error>
  products: GiftProduct[]
  displayedProducts: GiftProduct[]
  regionOptions: GiftProduct[]
  setRegionOptions: Dispatch<SetStateAction<GiftProduct[]>>
  regionSearch: string
  setRegionSearch: Dispatch<SetStateAction<string>>
  setBuyStep: Dispatch<SetStateAction<1 | 2>>
}
export function GiftCardBuyCatalog({
  tab,
  product,
  setProduct,
  search,
  setSearch,
  productsQuery,
  products,
  displayedProducts,
  regionOptions,
  setRegionOptions,
  regionSearch,
  setRegionSearch,
  setBuyStep,
}: Props) {
  return (
    <>
      {tab === "buy" && !product && (
        <div className="space-y-4">
          <Input
            className={`${field} w-full`}
            placeholder="Search gift cards"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {productsQuery.isLoading ? (
            <div
              role="status"
              aria-label="Loading gift cards"
              className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4 sm:gap-x-4"
            >
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="space-y-3">
                  <Skeleton className="aspect-[1.45] w-full rounded-none" />
                  <Skeleton className="mx-auto h-4 w-2/3" />
                </div>
              ))}
            </div>
          ) : productsQuery.isError ? (
            <div
              role="alert"
              className="space-y-3 text-sm text-gray-30 dark:text-gray-40"
            >
              <p>Couldn’t load gift cards. Please try again.</p>
              <Button
                type="button"
                variant="flowSecondary"
                onClick={() => productsQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : products.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4 sm:gap-x-4">
              {displayedProducts.map((p) => (
                <button
                  key={p.sku}
                  type="button"
                  onClick={() => {
                    const variants = (productsQuery.data ?? []).filter(
                      (item) =>
                        item.title.trim().toLowerCase() ===
                          p.title.trim().toLowerCase() && item.country,
                    )
                    if (
                      new Set(
                        variants.map((item) => item.country?.toUpperCase()),
                      ).size > 1
                    ) {
                      setRegionSearch("")
                      setRegionOptions(variants)
                    } else {
                      setBuyStep(1)
                      setProduct(p)
                    }
                  }}
                  className="group flex min-w-0 flex-col items-center gap-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-70 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-secondary-50"
                >
                  <GiftCategoryArtwork name={p.title} imageUrl={p.imageUrl} />
                  <span className="w-full break-words text-sm font-semibold text-cryptoNight dark:text-white">
                    {p.title}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-30 dark:text-gray-40">
              {search.trim()
                ? "No gift cards match your search."
                : "No gift cards are currently available."}
            </p>
          )}
        </div>
      )}

      <Dialog
        open={regionOptions.length > 0}
        onOpenChange={(open) => {
          if (!open) setRegionOptions([])
        }}
      >
        <DialogContent className="max-h-[80dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Select region</DialogTitle>
            <DialogDescription>
              Choose where the gift card will be redeemed.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Search regions"
            placeholder="Search regions"
            value={regionSearch}
            onChange={(event) => setRegionSearch(event.target.value)}
          />
          <div className="space-y-2">
            {regionOptions
              .filter((option) =>
                `${option.title} ${option.country ?? ""}`
                  .toLowerCase()
                  .includes(regionSearch.trim().toLowerCase()),
              )
              .map((option) => (
                <button
                  key={option.sku}
                  type="button"
                  className="w-full rounded-xl border border-gray-80 p-4 text-left text-sm font-semibold text-cryptoNight hover:border-primary-60 dark:border-white/10 dark:text-white"
                  onClick={() => {
                    setBuyStep(1)
                    setProduct(option)
                    setRegionOptions([])
                  }}
                >
                  {option.title} · {option.country}
                </button>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
