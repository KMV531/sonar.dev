import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";

import { cn } from "@/lib/utils";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const interTight = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-inter-tight",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: { default: "sonar", template: "%s · sonar" },
  description: "Ta veille techno\u00a0: web, mobile et IA, triée pour toi.",
  // Outil personnel : rien à indexer.
  robots: { index: false, follow: false },
  // Installée sur l'écran d'accueil d'un iPhone : plein écran, barre d'état noire.
  appleWebApp: { capable: true, title: "sonar", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#050f12",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={cn(
        "dark h-full antialiased",
        inter.variable,
        interTight.variable,
        jetbrainsMono.variable,
      )}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
