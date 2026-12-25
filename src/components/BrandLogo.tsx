// src/components/BrandLogo.tsx
"use client";

import { useState } from "react";

interface BrandLogoProps {
  /** Optional custom logo path in public/ (supports .svg, .png, .webp, .avif, .jpg) */
  src?: string;
  alt?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const IMG_SIZE_CLASSES: Record<NonNullable<BrandLogoProps["size"]>, string> = {
  sm: "h-9 w-auto max-w-[44px]",
  md: "h-10 w-auto max-w-[52px]",
  lg: "h-11 w-auto max-w-[60px]",
};

const FALLBACK_SIZE_CLASSES: Record<
  NonNullable<BrandLogoProps["size"]>,
  string
> = {
  sm: "h-9 w-9 rounded-lg",
  md: "h-10 w-10 rounded-xl",
  lg: "h-11 w-11 rounded-xl",
};

// Optional default via env var so you can swap formats (.svg/.png/.webp) without editing JSX
const ENV_LOGO_SRC = process.env.NEXT_PUBLIC_BRAND_LOGO || "";

export default function BrandLogo({
  src,
  alt = "Gemini Education",
  size = "md",
  className = "",
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = (src ?? ENV_LOGO_SRC).trim();

  if (resolvedSrc && !imgFailed) {
    return (
      <div
        className={`relative flex shrink-0 items-center justify-center bg-transparent ${className}`}
      >
        <img
          src={resolvedSrc}
          alt={alt}
          onError={() => setImgFailed(true)}
          className={`block object-contain ${IMG_SIZE_CLASSES[size]}`}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-teal-950/10 ${FALLBACK_SIZE_CLASSES[size]} ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
      >
        <defs>
          <linearGradient
            id="margaret-brand-bg"
            x1="0"
            y1="0"
            x2="64"
            y2="64"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0F766E" />
            <stop offset="100%" stopColor="#064E3B" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#margaret-brand-bg)" />
        <path
          d="M18 27C18 19.82 24.27 14 32 14C39.73 14 46 19.82 46 27C46 34.18 39.73 40 32 40H26.5L19.5 46V37.6C18.54 34.5 18 30.88 18 27Z"
          fill="white"
          fillOpacity="0.14"
          stroke="white"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M32 33.5C32 33.5 24.5 29.2 24.5 24.4C24.5 22.1 26.3 20.5 28.4 20.5C29.8 20.5 31.1 21.3 32 22.5C32.9 21.3 34.2 20.5 35.6 20.5C37.7 20.5 39.5 22.1 39.5 24.4C39.5 29.2 32 33.5 32 33.5Z"
          fill="#99F6E4"
        />
      </svg>
    </div>
  );
}