// src/app/layout.tsx
import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Margaret — Aged-Care Communication Studio",
  description:
    "Voice-based aged-care communication simulator with adaptive persona, student distress guardrail, and Communication, Consent & Dignity feedback.",
  // Uncomment if using a custom file in public/ instead of src/app/icon.svg:
  // icons: {
  //   icon: [
  //     { url: "/favicon.svg", type: "image/svg+xml" },
  //     { url: "/favicon.png", type: "image/png" },
  //     { url: "/favicon.webp", type: "image/webp" },
  //   ],
  //   apple: "/apple-touch-icon.png",
  // },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans antialiased bg-[#F7F5F0] text-stone-900 selection:bg-teal-200 selection:text-teal-950">
        {children}
      </body>
    </html>
  );
}