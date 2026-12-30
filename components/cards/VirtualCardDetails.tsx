"use client";

import type { Dispatch, SetStateAction } from "react";
import { ArrowLeft, ArrowUpFromLine, ArrowDownToLine, Eye, EyeOff, Lock, LockOpen, XOctagon, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { VirtualCard, CardSecrets, CardProgram, CardActivity } from "@/services/api/cards";
import { CardFace } from "./CardDisplay";
import { money } from "./CardFlowUI";

const ACTIVITY_LABEL: Record<string, string> = {
  "transaction.authorized": "Payment",
  "transaction.settled": "Payment settled",
  "transaction.preauthorized": "Hold",
  "transaction.declined": "Declined",
  "transaction.reversed": "Reversed",
  "transaction.expired": "Hold released",
  "transaction.refund_authorized": "Refund pending",
  "transaction.refund_settled": "Refund",
  "fee.cross_border": "Cross-border fee",
  "fee.cross_border_reversed": "Fee reversed",
  "fee.contactless": "Contactless fee",
  "fee.decline": "Decline fee",
  "topup.completed": "Top-up",
  "withdrawal.completed": "Withdrawal",
  terminated: "Card closed",
};
const CREDIT_TYPES = new Set([
  "transaction.refund_settled",
  "transaction.reversed",
  "transaction.expired",
  "topup.completed",
  "fee.cross_border_reversed",
]);



type Props = { cards: VirtualCard[]; card: VirtualCard | null; secrets: CardSecrets | null; setSecrets: Dispatch<SetStateAction<CardSecrets | null>>; setSelectedId: Dispatch<SetStateAction<string | null>>; program: CardProgram; busy: boolean; openDialog: (kind: "topup" | "withdraw") => void; reveal: () => void; toggleFreeze: () => void; closeCard: () => void; activityQuery: { data?: { items: CardActivity[] } } };
export function VirtualCardDetails({ cards, card, secrets, setSecrets, setSelectedId, program, busy, openDialog, reveal, toggleFreeze, closeCard, activityQuery }: Props) {
  return (
        <div className="space-y-4">
        <button type="button" onClick={() => { setSecrets(null); setSelectedId(null); }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-cryptoNight dark:text-gray-400 dark:hover:text-white"><ArrowLeft className="h-4 w-4" /> Your cards</button>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
          <div className="space-y-4">
            {cards.map((c) => (
              <CardFace
                key={c.id}
                card={c.id === card?.id ? card : c}
                secrets={c.id === card?.id ? secrets : null}
                active={c.id === card?.id}
                onClick={() => setSelectedId(c.id)}
              />
            ))}
          </div>

          {card ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-gray-80 bg-white p-5 dark:border-white/10 dark:bg-secondary-50">
                <div>
                  <p className="text-xs text-gray-30 dark:text-gray-40">
                    Balance
                  </p>
                  <p className="text-3xl font-bold text-cryptoNight dark:text-white">
                    {money(card.balance)}
                  </p>
                  {card.withdrawableBalance != null ? (
                    <p className="text-xs text-gray-30 dark:text-gray-40">
                      {money(card.withdrawableBalance)} withdrawable
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {program.topupEnabled ? (
                    <Button onClick={() => openDialog("topup")}>
                      <ArrowUpFromLine /> Top up
                    </Button>
                  ) : null}
                  {program.withdrawEnabled ? (
                    <Button
                      variant="outline"
                      onClick={() => openDialog("withdraw")}
                    >
                      <ArrowDownToLine /> Withdraw
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={reveal} disabled={busy}>
                  {secrets ? <EyeOff /> : <Eye />}{" "}
                  {secrets ? "Hide details" : "Show details"}
                </Button>
                {secrets ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(secrets.cardNumber);
                      toast.success("Card number copied");
                    }}
                  >
                    <Copy /> Copy number
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  onClick={toggleFreeze}
                  disabled={busy}
                >
                  {card.status === "FROZEN" ? <LockOpen /> : <Lock />}{" "}
                  {card.status === "FROZEN" ? "Unfreeze" : "Freeze"}
                </Button>
                <Button
                  variant="outline"
                  onClick={closeCard}
                  disabled={busy}
                  className="text-rose-600 dark:text-rose-400"
                >
                  <XOctagon /> Close card
                </Button>
              </div>

              {secrets?.billingAddress ? (
                <div className="rounded-2xl border border-gray-80 bg-white p-4 text-sm dark:border-white/10 dark:bg-secondary-50">
                  <p className="mb-1 text-xs font-semibold text-gray-30 dark:text-gray-40">
                    Billing address · {secrets.nameOnCard}
                  </p>
                  <p className="text-cryptoNight dark:text-white">
                    {[
                      secrets.billingAddress.line1,
                      secrets.billingAddress.line2,
                      [
                        secrets.billingAddress.city,
                        secrets.billingAddress.state,
                        secrets.billingAddress.postalCode,
                      ]
                        .filter(Boolean)
                        .join(" "),
                      secrets.billingAddress.country,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              ) : null}

              <div className="rounded-2xl border border-gray-80 bg-white dark:border-white/10 dark:bg-secondary-50">
                <p className="border-b border-gray-80 px-5 py-3 text-sm font-semibold text-cryptoNight dark:border-white/10 dark:text-white">
                  Activity
                </p>
                {activityQuery.data?.items.length ? (
                  <ul className="divide-y divide-gray-80 dark:divide-white/10">
                    {activityQuery.data.items.map((item) => {
                      const credit = CREDIT_TYPES.has(item.type);
                      const declined = item.type === "transaction.declined";
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-cryptoNight dark:text-white">
                              {item.merchantName ||
                                ACTIVITY_LABEL[item.type] ||
                                item.type}
                            </p>
                            <p
                              className={`truncate text-xs ${declined ? "text-rose-600 dark:text-rose-400" : "text-gray-30 dark:text-gray-40"}`}
                            >
                              {ACTIVITY_LABEL[item.type] ?? item.type}
                              {declined && item.description
                                ? ` · ${item.description}`
                                : ""}
                              {item.time
                                ? ` · ${new Date(item.time).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}`
                                : ""}
                            </p>
                          </div>
                          {item.amount != null ? (
                            <span
                              className={`shrink-0 font-semibold ${declined ? "text-gray-30 line-through" : credit ? "text-emerald-600 dark:text-emerald-400" : "text-cryptoNight dark:text-white"}`}
                            >
                              {credit ? "+" : "−"}
                              {money(Math.abs(Number(item.amount)))}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-5 py-6 text-sm text-gray-30 dark:text-gray-40">
                    No activity yet.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
        </div>
  );
}
