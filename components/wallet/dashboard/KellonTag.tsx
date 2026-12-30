"use client";

import { Copy } from "lucide-react";
import { copyToClipboard } from "@/lib/copy-to-clipboard";

export default function KellonTag({ tag }: { tag?: string | null }) {
  const value = tag?.trim().replace(/^@+/, "");
  if (!value) return null;

  const displayTag = `@${value}`;

  return (
    <button
      type="button"
      onClick={() => void copyToClipboard(displayTag, "Kellon tag copied")}
      aria-label={`Copy Kellon tag ${displayTag}`}
      title="Copy Kellon tag"
      className="inline-flex max-w-[130px] min-w-0 shrink items-center gap-1 rounded-full border border-primary-50/40 bg-primary-50/10 px-2 py-0.5 text-xs font-medium text-primary-50 transition-colors hover:bg-primary-50/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-50 dark:text-primary-80 sm:max-w-[180px]"
    >
      <span className="truncate">{displayTag}</span>
      <Copy aria-hidden="true" className="h-3 w-3 shrink-0" />
    </button>
  );
}
