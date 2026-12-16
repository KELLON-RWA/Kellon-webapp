"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { usePrivy } from "@privy-io/react-auth";
import {
  Clock3,
  CreditCard,
  Gift,
  Home,
  Loader2,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from "lucide-react";
import SearchBar from "@/components/SearchBar";
import NotificationBell from "@/components/notification/NotificationBell";
import UserNavigation from "@/components/navigation/user-navigation/UserNavigation";
import { ActionToolTip } from "@/components/ActionTooltip";
import { Icons } from "@/components/Icons";
import { signOutAndReturnToLogin } from "@/components/auth/Signout";
import { cn } from "@/lib/utils";
import type { User } from "@/types/db";

const items = [
  { href: "/", label: "Home", icon: Home },
  { href: "/cards", label: "Cards", icon: CreditCard },
  { href: "/earn", label: "Earn", icon: Icons.Earn },
  { href: "/rewards", label: "Rewards", icon: Gift },
  { href: "/transactions", label: "Activity", icon: Clock3 },
  { href: "/settings/profile", label: "Settings", icon: Settings },
];

export default function DashboardDesktopNavigation({
  profile,
}: {
  profile: User;
}) {
  const pathname = usePathname();
  const { logout } = usePrivy();
  const [collapsed, setCollapsed] = useState(false);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    let savedCollapsed = false;
    try {
      savedCollapsed =
        window.localStorage.getItem("kellon-desktop-sidebar-collapsed") ===
        "true";
    } catch {
      // Storage can be unavailable in privacy-restricted browser contexts.
    }

    setCollapsed(savedCollapsed);
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;

    document.documentElement.style.setProperty(
      "--desktop-sidebar-width",
      collapsed ? "4.75rem" : "14rem",
    );
    try {
      window.localStorage.setItem(
        "kellon-desktop-sidebar-collapsed",
        String(collapsed),
      );
    } catch {
      // The sidebar remains usable even when its preference cannot be persisted.
    }
  }, [collapsed, hasHydrated]);

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    await signOutAndReturnToLogin(logout);
  };

  const signOutAction = (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isSigningOut}
      className={cn(
        "flex w-full cursor-pointer items-center rounded-lg py-2.5 text-sm font-medium text-red-500 transition-colors duration-200 hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-400/10 dark:focus-visible:ring-offset-secondary-50 motion-reduce:transition-none",
        collapsed ? "justify-center px-0" : "gap-3 px-3",
      )}
      aria-label={isSigningOut ? "Signing out" : "Sign out"}
    >
      {isSigningOut ? (
        <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin" />
      ) : (
        <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      )}
      <span className={collapsed ? "sr-only" : undefined}>
        {isSigningOut ? "Signing out..." : "Sign out"}
      </span>
    </button>
  );

  return (
    <>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-black/10 bg-white/80 py-5 backdrop-blur-xl transition-[width,padding] duration-200 dark:border-white/10 dark:bg-secondary-50/80 min-[1024px]:flex",
          collapsed ? "w-[4.75rem] px-2" : "w-56 px-3",
        )}
      >
        <div
          className={cn(
            "mb-8 flex",
            collapsed
              ? "flex-col items-center gap-3"
              : "items-center justify-between gap-2 px-2",
          )}
        >
          <Link
            href="/"
            className="flex items-center gap-2"
            aria-label="Kellon home"
          >
            <Image
              src="/logo.png"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 shrink-0"
              priority
            />
            {!collapsed && (
              <span className="text-xl font-semibold tracking-[-0.025em] text-cryptoNight dark:text-white">
                Kellon
              </span>
            )}
          </Link>
          <ActionToolTip
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            side="right"
          >
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              className="cursor-pointer rounded-md p-1.5 text-gray-500 transition hover:bg-primary-99 hover:text-cryptoNight dark:text-gray-40 dark:hover:bg-white/5 dark:hover:text-white"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-[18px] w-[18px]" />
              ) : (
                <PanelLeftClose className="h-[18px] w-[18px]" />
              )}
            </button>
          </ActionToolTip>
        </div>

        <nav aria-label="Dashboard navigation" className="space-y-1">
          {items.map(({ href, icon: Icon, label }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : pathname.startsWith(href.split("?")[0]);
            const link = (
              <Link
                key={label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-secondary-50 motion-reduce:transition-none",
                  collapsed ? "justify-center px-0" : "gap-3 px-3",
                  active
                    ? "bg-primary-70/15 text-primary-50 shadow-[inset_0_0_0_1px_rgba(193,92,165,0.20)] dark:bg-primary-70/25 dark:text-primary-70"
                    : "text-gray-500 hover:bg-primary-99 hover:text-primary-50 dark:text-gray-40 dark:hover:bg-primary-70/10 dark:hover:text-primary-70",
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0 text-current" aria-hidden="true" />
                <span className={collapsed ? "sr-only" : undefined}>
                  {label}
                </span>
              </Link>
            );
            return collapsed ? (
              <ActionToolTip key={label} label={label} side="right">
                {link}
              </ActionToolTip>
            ) : (
              link
            );
          })}
        </nav>

        <div className="mt-auto border-t border-black/10 pt-3 dark:border-white/10">
          {collapsed ? (
            <ActionToolTip label="Sign out" side="right">
              {signOutAction}
            </ActionToolTip>
          ) : (
            signOutAction
          )}
        </div>
      </aside>

      <header className="pointer-events-none fixed inset-x-0 top-0 z-50 hidden h-[72px] bg-transparent pr-6 min-[1024px]:flex min-[1024px]:items-center min-[1024px]:justify-end min-[1024px]:gap-6 min-[1024px]:pl-[var(--desktop-sidebar-width)]">
        <div className="pointer-events-auto relative z-50 flex items-center gap-2">
          <SearchBar profile={profile} className="w-[360px]" />
          <div className="rounded-xl border border-black/10 bg-white/70 dark:border-white/10 dark:bg-secondary-50/55">
            <NotificationBell />
          </div>
          <UserNavigation profile={profile} />
        </div>
      </header>
    </>
  );
}
