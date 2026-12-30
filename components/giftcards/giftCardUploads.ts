export const MAX_IMAGES = 6
const MAX_IMAGE_BYTES = 4 * 1024 * 1024

/** Shrinks a photo to a JPEG under the upload limit; PDFs and small images pass through. */
export const toDataUri = async (file: File): Promise<string> => {
  const read = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error("Could not read the file"))
      reader.readAsDataURL(blob)
    })
  if (file.type === "application/pdf" || file.size <= MAX_IMAGE_BYTES) {
    if (file.size > MAX_IMAGE_BYTES)
      throw new Error(`${file.name} is over 4 MB`)
    return read(file)
  }
  const bitmap = await createImageBitmap(file)
  let scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
  for (let i = 0; i < 5; i++) {
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    )
    if (blob && blob.size <= MAX_IMAGE_BYTES) return read(blob)
    scale *= 0.7
  }
  throw new Error(`${file.name} is too large`)
}
