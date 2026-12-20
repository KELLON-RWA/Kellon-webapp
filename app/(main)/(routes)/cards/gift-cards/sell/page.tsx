import type { Metadata } from "next";
import { redirect } from "next/navigation";
import GiftCardsPage from "@/components/giftcards/GiftCardsPage";
import SellGiftCardHeader from "@/components/giftcards/SellGiftCardHeader";
import { currentProfile } from "@/lib/current-profile";
import type { User } from "@/types/db";

export const metadata: Metadata = { title: "Sell gift card" };

export default async function SellGiftCardRoute({ searchParams }: { searchParams: Promise<{ category?: string; type?: string }> }) {
  const profile = (await currentProfile()) as User;
  if (!profile) redirect("/");

  const { category, type } = await searchParams;
  if (typeof category !== "string" || !category || typeof type !== "string" || !type) redirect("/cards/gift-cards?tab=sell");

  return (
    <div className="container mx-auto w-full max-w-4xl space-y-8 px-4 pb-28 pt-4 md:px-6 md:pb-12 md:pt-20">
      <SellGiftCardHeader />
      <GiftCardsPage profile={profile} initialSale={{ categoryId: category, cardTypeId: type }} />
    </div>
  );
}
