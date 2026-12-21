"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { getAvatarSeason, type AvatarSeason } from "@/lib/seasonal-avatar";

export default function SeasonalAvatarDecoration() {
  const [season, setSeason] = useState<AvatarSeason>(null);

  useEffect(() => {
    const updateSeason = () => setSeason(getAvatarSeason(new Date()));
    updateSeason();
    const timer = window.setInterval(updateSeason, 1000);
    window.addEventListener("focus", updateSeason);
    document.addEventListener("visibilitychange", updateSeason);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateSeason);
      document.removeEventListener("visibilitychange", updateSeason);
    };
  }, []);

  if (season === "christmas") {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-[9px] -top-[21px] z-10 h-[35px] w-[52px]"
      >
        <Image
          src="/images/seasonal/santa-hat.png"
          alt=""
          fill
          sizes="52px"
          className="object-contain"
        />
      </span>
    );
  }

  if (season === "new-year") {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-full"
      >
        <span className="absolute right-[12%] top-[9%] h-2 w-1 rotate-45 rounded-sm bg-amber-300" />
        <span className="absolute right-[5%] top-[30%] h-1 w-1 rotate-12 bg-violet-400" />
        <span className="absolute right-[16%] top-[4%] h-1 w-1 rounded-full bg-cyan-300" />
        <span className="absolute bottom-[12%] left-[8%] h-2 w-1 -rotate-45 rounded-sm bg-fuchsia-400" />
        <span className="absolute bottom-[5%] left-[25%] h-1 w-1 rotate-12 bg-amber-300" />
        <span className="absolute bottom-[29%] left-[5%] h-1 w-1 rounded-full bg-cyan-300" />
      </span>
    );
  }

  return null;
}
