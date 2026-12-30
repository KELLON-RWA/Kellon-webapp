"use client"

import { useState } from "react"

const GIFT_BRAND_COLORS: Record<string, [string, string]> = {
  amazon: ["#232f3e", "#ff9900"],
  steam: ["#171a21", "#66c0f4"],
  apple: ["#222222", "#d5d5d5"],
  itunes: ["#222222", "#d5d5d5"],
  googleplay: ["#292d3e", "#79c7a6"],
  walmart: ["#0071ce", "#ffc220"],
  nordstrom: ["#222222", "#eeeeee"],
  sephora: ["#151515", "#eeeeee"],
  ebay: ["#26334c", "#e5c458"],
  vanilla: ["#384151", "#c4ad81"],
  target: ["#b51a2b", "#ffffff"],
  playstation: ["#174198", "#ffffff"],
  nike: ["#252525", "#e6e6e6"],
  americanexpress: ["#1c5687", "#d7e5f3"],
  macys: ["#8e2634", "#ffffff"],
  xbox: ["#107c10", "#ffffff"],
  gamestop: ["#9b2531", "#ffffff"],
  bestbuy: ["#183d88", "#f8df54"],
  razergold: ["#2b2b28", "#d2aa55"],
  visa: ["#1a3272", "#d6e2fc"],
  mastercard: ["#292b32", "#eda34b"],
  roblox: ["#30343e", "#eeeeee"],
}

export function GiftCategoryArtwork({
  name,
  imageUrl,
}: {
  name: string
  imageUrl?: string | null
}) {
  const [failed, setFailed] = useState(false)
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "")
  const colors = Object.entries(GIFT_BRAND_COLORS).find(([brand]) =>
    key.includes(brand),
  )?.[1] ?? ["#303247", "#d5a4cc"]

  return (
    <span
      className="relative flex aspect-[1.45] w-full items-center justify-center overflow-hidden border border-black/5 dark:border-white/10"
      style={{ backgroundColor: colors[0] }}
    >
      {imageUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt=""
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 290 200"
          className="h-full w-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <rect width="290" height="200" fill={colors[0]} />
          <path
            d="M190 0h100v100zM0 120v80h100z"
            fill={colors[1]}
            opacity="0.1"
          />
          <rect
            x="18"
            y="18"
            width="254"
            height="164"
            fill="none"
            stroke={colors[1]}
            strokeOpacity="0.3"
          />
          <text
            x="145"
            y="105"
            textAnchor="middle"
            dominantBaseline="middle"
            fill="white"
            fontFamily="Arial, sans-serif"
            fontWeight="700"
            fontSize={name.length > 18 ? "17" : name.length > 12 ? "21" : "26"}
            textLength={name.length > 20 ? "230" : undefined}
            lengthAdjust="spacingAndGlyphs"
          >
            {name}
          </text>
          <text
            x="145"
            y="154"
            textAnchor="middle"
            fill={colors[1]}
            fontFamily="Arial, sans-serif"
            fontSize="9"
            letterSpacing="3"
          >
            GIFT CARD
          </text>
        </svg>
      )}
    </span>
  )
}
