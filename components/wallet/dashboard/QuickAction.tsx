import { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface QuickActionProps {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  href?: string;
}

export default function QuickAction({
  icon,
  label,
  onClick,
  href,
}: QuickActionProps) {
  const content = (
    <>
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1 transition-colors group-hover:text-primary-50 dark:group-hover:text-primary-80",
        )}
      >
        <span className="flex shrink-0 items-center justify-center">{icon}</span>
        <span className="whitespace-nowrap text-[10px] font-medium md:hidden">
          {label}
        </span>
      </div>

      {/* Label for Desktop (Hidden on mobile to keep the mobile UI compact) */}
      <span className="mt-1 hidden text-xs font-medium md:block">
        {label}
      </span>
    </>
  );

  const containerClassName =
    "group flex min-h-[64px] w-full cursor-pointer flex-col items-center justify-center rounded-lg border border-black/10 bg-white/75 px-1 py-2 text-cryptoNight outline-none transition-colors hover:border-primary-60/40 hover:bg-primary-99 focus-visible:ring-2 focus-visible:ring-primary-60 dark:border-white/10 dark:bg-secondary-50 dark:text-white dark:hover:border-primary-70/50 dark:hover:bg-white/5 min-[1280px]:min-h-[88px] min-[1280px]:rounded-none min-[1280px]:border-0 min-[1280px]:focus-visible:ring-inset";

  if (href) {
    return (
      <Link
        href={href}
        prefetch
        onClick={onClick}
        className={containerClassName}
      >
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={containerClassName}>
      {content}
    </button>
  );
}
