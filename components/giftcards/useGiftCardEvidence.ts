"use client"

import { useState } from "react"
import { toast } from "sonner"
import { MAX_IMAGES, toDataUri } from "./giftCardUploads"

export function useGiftCardEvidence({
  isPhysicalCard,
  isElectronicCard,
  receiptRequired,
}: {
  isPhysicalCard: boolean
  isElectronicCard: boolean
  receiptRequired: boolean
}) {
  const [images, setImages] = useState<
    { name: string; uri: string; kind: "card" | "receipt" }[]
  >([])
  const [uploadingEvidence, setUploadingEvidence] = useState(false)
  const [evidenceConfirmed, setEvidenceConfirmed] = useState(false)
  const [code, setCode] = useState("")

  const evidenceError =
    isPhysicalCard &&
    !images.some(
      (image) => image.kind === "card" && image.uri.startsWith("data:image/"),
    )
      ? "Add a photo of your physical card."
      : receiptRequired && !images.some((image) => image.kind === "receipt")
        ? "Add your purchase receipt."
        : isElectronicCard && !code.trim()
          ? "Enter your e-card code."
          : !images.length && !code.trim()
            ? "Add a card photo or enter the card code."
            : !evidenceConfirmed
              ? "Confirm your evidence meets the terms of trade."
              : ""

  const addImages = async (
    files: FileList | null,
    kind: "card" | "receipt" = "card",
  ) => {
    if (!files?.length) return
    if (
      Array.from(files).some(
        (file) =>
          ![
            "image/jpeg",
            "image/png",
            "image/webp",
            ...(kind === "receipt" || !isPhysicalCard
              ? ["application/pdf"]
              : []),
          ].includes(file.type) || file.size === 0,
      )
    )
      return toast.error(
        kind === "card" && isPhysicalCard
          ? "Choose a valid JPEG, PNG, or WebP card photo."
          : "Choose a valid JPEG, PNG, WebP, or PDF file.",
      )
    const room = MAX_IMAGES - images.length
    if (room <= 0)
      return toast.error(`You can add at most ${MAX_IMAGES} photos.`)
    if (files.length > room)
      return toast.error(`You can add at most ${MAX_IMAGES} photos.`)
    setUploadingEvidence(true)
    try {
      const added = await Promise.all(
        Array.from(files)
          .slice(0, room)
          .map(async (f) => {
            const uri = await toDataUri(f)
            if (f.type.startsWith("image/")) {
              await new Promise<void>((resolve, reject) => {
                const image = new Image()
                image.onload = () => resolve()
                image.onerror = () =>
                  reject(new Error(`${f.name} is not a readable image.`))
                image.src = uri
              })
            }
            return { name: f.name, uri, kind }
          }),
      )
      setImages((current) => [...current, ...added])
      setEvidenceConfirmed(false)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add that photo",
      )
    } finally {
      setUploadingEvidence(false)
    }
  }

  return {
    images,
    setImages,
    uploadingEvidence,
    evidenceConfirmed,
    setEvidenceConfirmed,
    code,
    setCode,
    evidenceError,
    addImages,
  }
}
