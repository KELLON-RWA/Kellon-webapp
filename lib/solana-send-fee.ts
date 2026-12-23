export interface SolanaSendFee {
  asset: string
  networkFee: string
  accountFee: string
  total: string
  opensAccount: boolean
}

const round = (value: number) => Number(value.toFixed(6))

export const totalDebit = (amount: number, fee: SolanaSendFee | null) =>
  round((Number.isFinite(amount) ? amount : 0) + Number(fee?.total ?? 0))

/** The largest amount that still leaves room for the fee, or null when the balance already covers both. */
export const maxSendWithFee = (
  amount: number,
  balance: number,
  fee: SolanaSendFee | null,
): number | null => {
  if (!fee || totalDebit(amount, fee) <= balance) return null
  return Math.floor(round(Math.max(0, balance - Number(fee.total))) * 100) / 100
}

export const feeShortfallMessage = (
  amount: number,
  balance: number,
  fee: SolanaSendFee | null,
): string | null => {
  const affordable = maxSendWithFee(amount, balance, fee)
  if (affordable === null) return null
  return affordable > 0
    ? `Your balance does not cover the fee. Send ${affordable} ${fee?.asset} or less.`
    : `Your balance does not cover the ${fee?.total} ${fee?.asset} fee.`
}
