"use client"

export const money = (value?: number | string | null) =>
  value === null || value === undefined || value === ""
    ? "—"
    : `$${Number(value).toFixed(2)}`

export function Chip({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
        active
          ? "border-primary-50 bg-primary-50/10 text-primary-50 dark:text-primary-80"
          : "border-gray-80 text-cryptoNight hover:border-primary-50 dark:border-white/10 dark:text-white"
      }`}
    >
      {label}
    </button>
  )
}

export function Row({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div
      className={`flex justify-between ${strong ? "pt-1 font-bold text-cryptoNight dark:text-white" : "text-gray-20 dark:text-gray-30"}`}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}
