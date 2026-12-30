"use client"

import type { Dispatch, SetStateAction } from "react"
import { ImagePlus, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { MAX_IMAGES } from "./giftCardUploads"

type EvidenceFile = { name: string; uri: string; kind: "card" | "receipt" }
type Props = {
  isPhysicalCard: boolean
  isElectronicCard: boolean
  receiptRequired: boolean
  uploadingEvidence: boolean
  images: EvidenceFile[]
  setImages: Dispatch<SetStateAction<EvidenceFile[]>>
  addImages: (
    files: FileList | null,
    kind?: "card" | "receipt",
  ) => Promise<unknown>
  code: string
  setCode: Dispatch<SetStateAction<string>>
  saleAttempted: boolean
  evidenceError: string
  evidenceConfirmed: boolean
  setEvidenceConfirmed: Dispatch<SetStateAction<boolean>>
}
const saleField =
  "h-12 rounded-2xl border-black/5 bg-gray-95 text-sm text-black placeholder:text-gray-400 focus-visible:ring-primary-70/20 dark:border-white/10 dark:bg-secondary-60 dark:text-white"
const saleLabel = "text-xs font-semibold text-gray-500 dark:text-gray-400"
export function GiftCardEvidence({
  isPhysicalCard,
  isElectronicCard,
  receiptRequired,
  uploadingEvidence,
  images,
  setImages,
  addImages,
  code,
  setCode,
  saleAttempted,
  evidenceError,
  evidenceConfirmed,
  setEvidenceConfirmed,
}: Props) {
  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
        {isPhysicalCard
          ? "Upload clear photos required by the terms."
          : "Add evidence required by the terms."}{" "}
        Max {MAX_IMAGES} files, 4 MB each after compression.
      </p>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/5 bg-gray-95 px-4 py-3 text-sm font-semibold text-cryptoNight hover:bg-gray-90 dark:border-white/10 dark:bg-secondary-60 dark:text-white">
        <ImagePlus className="size-4" /> Add card photos
        <input
          type="file"
          accept={
            isPhysicalCard
              ? "image/jpeg,image/png,image/webp"
              : "image/jpeg,image/png,image/webp,application/pdf"
          }
          multiple
          disabled={uploadingEvidence}
          className="sr-only"
          onChange={(e) => {
            addImages(e.target.files)
            e.target.value = ""
          }}
        />
      </label>
      {receiptRequired ? (
        <label className="ml-2 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/5 bg-gray-95 px-4 py-3 text-sm font-semibold text-cryptoNight dark:border-white/10 dark:bg-secondary-60 dark:text-white">
          <ImagePlus className="size-4" /> Add required receipt
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={uploadingEvidence}
            className="sr-only"
            onChange={(e) => {
              addImages(e.target.files, "receipt")
              e.target.value = ""
            }}
          />
        </label>
      ) : null}
      {uploadingEvidence ? (
        <p role="status" className="text-xs text-gray-500">
          Preparing your files…
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {images.map((img, i) => (
          <div
            key={`${img.name}-${i}`}
            className="w-32 overflow-hidden rounded-xl border border-black/10 bg-gray-95 p-2 text-xs dark:border-white/10 dark:bg-secondary-60"
          >
            {img.uri.startsWith("data:image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={img.uri}
                alt={`Preview of ${img.kind === "receipt" ? "receipt" : "card photo"} ${i + 1}`}
                className="mb-2 aspect-video w-full rounded-md object-contain"
              />
            ) : (
              <p className="mb-2">PDF document</p>
            )}
            <p className="break-all">
              {img.kind === "receipt" ? "Receipt: " : ""}
              {img.name}
            </p>
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-1 text-red-500"
              onClick={() => {
                setImages((list) => list.filter((_, j) => j !== i))
                setEvidenceConfirmed(false)
              }}
              aria-label={`Remove ${img.name}`}
            >
              <X className="size-3" /> Remove
            </button>
          </div>
        ))}
      </div>
      <div className="grid gap-2">
        <label htmlFor="gift-card-code" className={saleLabel}>
          Card code{" "}
          {!isElectronicCard ? (
            <span className="font-normal">(optional)</span>
          ) : null}
        </label>
        <Input
          id="gift-card-code"
          className={saleField}
          aria-invalid={Boolean(
            saleAttempted && isElectronicCard && !code.trim(),
          )}
          aria-describedby={
            saleAttempted && isElectronicCard && !code.trim()
              ? "gift-card-evidence-error"
              : undefined
          }
          maxLength={500}
          placeholder="Enter card code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      <label className="flex items-start gap-2 text-xs leading-relaxed text-gray-30 dark:text-gray-40">
        <input
          type="checkbox"
          className="mt-0.5 accent-primary-70"
          checked={evidenceConfirmed}
          aria-invalid={Boolean(
            saleAttempted && evidenceError && !evidenceConfirmed,
          )}
          aria-describedby={
            saleAttempted && evidenceError && !evidenceConfirmed
              ? "gift-card-evidence-error"
              : undefined
          }
          onChange={(event) => setEvidenceConfirmed(event.target.checked)}
        />{" "}
        <span>My evidence meets the terms of trade.</span>
      </label>
      {saleAttempted && evidenceError ? (
        <p
          id="gift-card-evidence-error"
          role="alert"
          className="text-xs text-red-500"
        >
          {evidenceError}
        </p>
      ) : null}
    </div>
  )
}
