import type { GiftSellCardType } from "@/services/api/giftcards";

type AmountRange = { min: number; max: number };

/** A named "below" limit excludes the stated amount. */
export function giftCardAmountUpperExclusive(name: string): number | null {
  const match = name.match(/\(\s*below\s+(\d+(?:\.\d+)?)\s*\)/i);
  return match ? Number(match[1]) : null;
}

/** The provider sometimes includes denomination ranges in the card type name. */
export function giftCardAmountRanges(name: string): AmountRange[] {
  const ranges: AmountRange[] = [];
  for (const group of name.matchAll(/\(([^()]*)\)/g)) {
    const text = group[1];
    // Only interpret groups made entirely of ranges, not unrelated product text.
    if (!/^\s*\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?(?:\s*(?:&|and|,)\s*\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?)*\s*$/i.test(text)) continue;
    for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)/gi)) {
      const min = Number(match[1]);
      const max = Number(match[2]);
      if (min <= max) ranges.push({ min, max });
    }
  }
  return ranges;
}

export function validateGiftCardAmount(value: string, card: GiftSellCardType | null): string {
  const input = value.trim();
  if (!input) return "Enter the card value.";
  const amount = Number(input);
  if (!/^\d+(?:\.\d{1,2})?$/.test(input) || !Number.isFinite(amount) || amount <= 0) return "Enter a valid card value with up to two decimal places.";
  if (!card) return "";
  const min = card.minAmount == null ? null : Number(card.minAmount);
  const max = card.maxAmount == null ? null : Number(card.maxAmount);
  if (min != null && Number.isFinite(min) && amount < min) return `The minimum card value is ${min} ${card.currency}.`;
  if (max != null && Number.isFinite(max) && amount > max) return `The maximum card value is ${max} ${card.currency}.`;
  const upperExclusive = giftCardAmountUpperExclusive(card.name);
  if (upperExclusive != null && amount >= upperExclusive) return `The card value must be below ${upperExclusive} ${card.currency}.`;
  const ranges = giftCardAmountRanges(card.name);
  if (ranges.length && !ranges.some((range) => amount >= range.min && amount <= range.max)) {
    return `Enter a card value within ${ranges.map((range) => `${range.min}–${range.max}`).join(" or ")} ${card.currency}.`;
  }
  return "";
}
