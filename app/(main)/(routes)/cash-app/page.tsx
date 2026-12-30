import CashAppBuy from "@/components/wallet/cash-app/CashAppBuy";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Cash App | Kellon" };

export default function CashAppPage() {
  return <CashAppBuy />;
}
