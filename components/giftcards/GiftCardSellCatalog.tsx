"use client"

import type { Dispatch, SetStateAction } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { GiftCategoryArtwork } from "./GiftCategoryArtwork"

type Category = { id: string; name: string; image?: string | null }
type Props = {
  initialSale?: { categoryId: string; cardTypeId: string }
  sellSearch: string
  setSellSearch: Dispatch<SetStateAction<string>>
  categories: Category[]
  categoryId: string
  setCategoryId: Dispatch<SetStateAction<string>>
  setCardTypeId: Dispatch<SetStateAction<string>>
  setCardTypeSearch: Dispatch<SetStateAction<string>>
  setCardTypeOpen: Dispatch<SetStateAction<boolean>>
  categoriesQuery: UseQueryResult<Category[], Error>
}
const field =
  "h-11 border-gray-80 bg-white dark:border-white/10 dark:bg-secondary-50"
export function GiftCardSellCatalog({
  initialSale,
  sellSearch,
  setSellSearch,
  categories,
  categoryId,
  setCategoryId,
  setCardTypeId,
  setCardTypeSearch,
  setCardTypeOpen,
  categoriesQuery,
}: Props) {
  return (
    <>
      {!initialSale ? (
        <>
          <Input
            className={`${field} w-full`}
            aria-label="Search gift cards to sell"
            placeholder="Search gift cards"
            value={sellSearch}
            onChange={(e) => setSellSearch(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4 sm:gap-x-4">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === categoryId}
                onClick={() => {
                  setCategoryId(c.id)
                  setCardTypeId("")
                  setCardTypeSearch("")
                  setCardTypeOpen(true)
                }}
                className={`group flex min-w-0 flex-col items-center gap-2 border p-1 pb-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-70 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-secondary-50 ${c.id === categoryId ? "border-primary-60 bg-primary-70/5 ring-2 ring-primary-60/20" : "border-transparent hover:bg-gray-50 dark:hover:bg-secondary-60/50"}`}
              >
                <GiftCategoryArtwork name={c.name} imageUrl={c.image} />
                <span
                  className={`w-full break-words text-sm font-semibold ${c.id === categoryId ? "text-primary-60" : "text-cryptoNight dark:text-white"}`}
                >
                  {c.name}
                </span>
              </button>
            ))}
            {categoriesQuery.isLoading
              ? Array.from({ length: 8 }, (_, index) => (
                  <div key={index} className="space-y-3">
                    <Skeleton className="aspect-[1.45] w-full rounded-none" />
                    <Skeleton className="mx-auto h-4 w-2/3" />
                  </div>
                ))
              : null}
          </div>
          {!categoriesQuery.isLoading &&
          !categoriesQuery.isError &&
          categories.length === 0 ? (
            <p className="text-sm text-gray-30 dark:text-gray-40">
              {sellSearch.trim()
                ? "No gift cards match your search."
                : "No gift cards are currently available."}
            </p>
          ) : null}
          {categoriesQuery.isError ? (
            <div
              role="alert"
              className="space-y-3 text-sm text-gray-30 dark:text-gray-40"
            >
              <p>Couldn’t load gift card brands. Please try again.</p>
              <Button
                type="button"
                variant="flowSecondary"
                onClick={() => categoriesQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  )
}
