import { expect, test } from "vitest"
import { feeShortfallMessage, maxSendWithFee, totalDebit } from "./solana-send-fee"

const fee = { asset: "USDC", networkFee: "0.01", accountFee: "0.06", total: "0.07", opensAccount: true }

test("the total includes the fee, without floating point noise", () => {
  expect(totalDebit(0.1, { ...fee, total: "0.2" })).toBe(0.3)
  expect(totalDebit(5, null)).toBe(5)
})

test("a balance that misses the fee suggests what can be sent", () => {
  expect(maxSendWithFee(4.93, 5, fee)).toBeNull()
  expect(maxSendWithFee(5, 5, fee)).toBe(4.93)
  expect(feeShortfallMessage(5, 5, fee)).toContain("4.93 USDC or less")
  expect(feeShortfallMessage(0.02, 0.05, fee)).toContain("0.07 USDC fee")
  expect(feeShortfallMessage(5, 5, null)).toBeNull()
})
