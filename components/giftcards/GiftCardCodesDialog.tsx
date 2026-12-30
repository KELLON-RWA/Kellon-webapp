"use client";

import type { Dispatch, SetStateAction } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { GiftCode, GiftOrder } from "@/services/api/giftcards";

type CodeState = { order: GiftOrder; codes: GiftCode[] } | null;
export function GiftCardCodesDialog({ codes, setCodes }: { codes: CodeState; setCodes: Dispatch<SetStateAction<CodeState>> }) {
  return (
      <Dialog
        open={Boolean(codes)}
        onOpenChange={(open) => !open && setCodes(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {codes?.order.giftCard.title ?? "Your gift card"}
            </DialogTitle>
            <DialogDescription>
              Keep these private. Anyone with the code can spend the card.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {codes?.codes.map((c, i) => (
              <div
                key={i}
                className="space-y-1 rounded-lg bg-gray-90 p-3 text-sm dark:bg-secondary-60"
              >
                {(["cardNumber", "pin"] as const).map((k) =>
                  c[k] ? (
                    <div
                      key={k}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-xs text-gray-30 dark:text-gray-40">
                        {k === "pin" ? "PIN" : "Code"}
                      </span>
                      <button
                        type="button"
                        className="flex items-center gap-1 font-mono font-semibold text-cryptoNight dark:text-white"
                        onClick={() => {
                          navigator.clipboard.writeText(c[k]!);
                          toast.success("Copied");
                        }}
                      >
                        {c[k]} <Copy className="size-3" />
                      </button>
                    </div>
                  ) : null,
                )}
                {c.claimUrl ? (
                  <a
                    href={c.claimUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-primary-50 underline"
                  >
                    Open the card
                  </a>
                ) : null}
                {c.expiryDate ? (
                  <p className="text-xs text-gray-30 dark:text-gray-40">
                    Expires {c.expiryDate}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

  );
}
