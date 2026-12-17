import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource/press-start-2p/400.css";
import "./globals.css";
import { asset } from "@/game/basePath";

export const metadata: Metadata = {
  title: "Rig or Die",
  description: "A retro 16-bit arcade minigame collection starring Kitty. Rig the wheel, the duel, the kick, and the poll.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#07030f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Script src={asset("/leaderboard-config.js")} strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
