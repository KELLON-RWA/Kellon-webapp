import type { Metadata } from "next";
import { redirect } from "next/navigation";
import GiftCardsPage from "@/components/giftcards/GiftCardsPage";
import FlowHeader from "@/components/wallet/shared/FlowHeader";
import { currentProfile } from "@/lib/current-profile";
import type { User } from "@/types/db";

export const metadata: Metadata = {
  title: "Gift cards",
  description: "Buy gift cards with crypto, or sell gift cards you own for USDC.",
  alternates: { canonical: "/cards/gift-cards" },
};

export default async function GiftCardsRoute({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const profile = (await currentProfile()) as User;
  const { tab } = await searchParams;

  if (!profile) redirect("/");

  return (
    <div className="container mx-auto w-full max-w-4xl space-y-8 px-4 pb-28 pt-4 md:px-6 md:pb-12 md:pt-20">
      <FlowHeader title="Gift cards" backHref="/cards" backLabel="Back to cards" />
      <GiftCardsPage profile={profile} initialTab={tab === "sell" || tab === "orders" ? tab : "buy"} />
    </div>
  );
}
