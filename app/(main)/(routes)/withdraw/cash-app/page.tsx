import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentProfile } from "@/lib/current-profile";
import CashAppWithdraw from "@/components/wallet/cash-app/CashAppWithdraw";
import type { User } from "@/types/db";

export const metadata: Metadata = { title: "Send to Cash App" };

export default async function CashAppWithdrawPage() {
  const profile = (await currentProfile()) as User | null;
  if (!profile) redirect("/");
  return <CashAppWithdraw profile={profile} />;
}
