import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import CardsPage from "@/components/cards/CardsPage";
import FlowHeader from "@/components/wallet/shared/FlowHeader";
import { currentProfile } from "@/lib/current-profile";
import type { User } from "@/types/db";

export const metadata: Metadata = {
  title: "Virtual cards",
  description: "Manage your Kellon virtual cards.",
  alternates: { canonical: "/cards/virtual" },
};

export default async function VirtualCardsRoute() {
  const profile = (await currentProfile()) as User;

  if (!profile) redirect("/");

  return (
    <div className="container mx-auto w-full max-w-4xl space-y-8 px-4 pb-28 pt-4 md:px-6 md:pb-12 md:pt-20">
      <FlowHeader title="Virtual cards" backHref="/cards" backLabel="Back to cards" />
      <Suspense fallback={<div role="status" aria-label="Loading cards" className="h-40 animate-pulse rounded-2xl bg-gray-100 dark:bg-secondary-50" />}>
        <CardsPage profile={profile} />
      </Suspense>
    </div>
  );
}
