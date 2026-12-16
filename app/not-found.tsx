import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Asterisk } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="min-h-dvh text-cryptoNight dark:text-[#f8f3fa]">
    <div className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col px-6 py-6 sm:px-10 lg:px-16 lg:py-8">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Kellon home" className="inline-flex items-center gap-3 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-50">
          <Image src="/logo.png" alt="" width={32} height={32} className="rounded-md" />
          <span className="text-xl font-bold">Kellon</span>
        </Link>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center py-16 text-center sm:py-20">
        <div aria-hidden="true" className="relative flex h-40 w-full max-w-[440px] items-center justify-center sm:h-64 sm:max-w-[600px] lg:h-72">
          <div className="absolute h-24 w-[95%] -rotate-12 rounded-[50%] border border-primary-50/25 sm:h-40 dark:border-primary-80/25" />
          <div className="absolute h-24 w-[95%] rotate-12 rounded-[50%] border border-primary-50/15 sm:h-40 dark:border-primary-80/15" />
          <div className="relative flex select-none items-center justify-center text-[150px] font-black leading-none sm:text-[250px] lg:text-[280px]">
            <span>4</span><span className="text-[#cc64bd]">0</span><span>4</span>
          </div>
          <Asterisk className="absolute right-[10%] top-[15%] h-5 w-5 text-primary-60 sm:h-7 sm:w-7 dark:text-primary-80" strokeWidth={1} />
          <Asterisk className="absolute bottom-[15%] left-[10%] h-4 w-4 text-primary-50/50" strokeWidth={1} />
          <span className="absolute bottom-0 right-0 hidden text-[9px] font-semibold text-gray-500 sm:block dark:text-gray-40">OFF THE MAP <span className="mx-2 text-primary-70">/</span> 404</span>
        </div>

        <p className="mt-8 inline-flex items-center gap-2 text-xs font-bold uppercase text-primary-50 dark:text-primary-80"><span className="h-1.5 w-1.5 rounded-full bg-current" />Page not found</p>
        <h1 className="mt-5 max-w-2xl text-3xl font-bold leading-tight sm:text-5xl lg:text-6xl">
          Looks like this page<br className="hidden sm:block" /> <span className="text-primary-50 dark:text-primary-80">took a detour.</span>
        </h1>
        <p className="mt-4 max-w-md text-sm leading-6 text-gray-500 dark:text-gray-40 sm:text-base">
          We couldn&apos;t find the page you&apos;re looking for. It may have moved, or the link might be out of date.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
          <Link href="/" className={buttonVariants({ variant: "flow", size: "action", className: "gap-3" })}>
            <span className="relative z-10">Back to wallet</span>
            <ArrowRight className="relative z-10 h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            <span aria-hidden="true" className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full" />
          </Link>
        </div>
      </div>

    </div>
    </main>
  );
}
