import type { ReactNode } from "react";

// Le premier lancement, sans la barre du haut : il n'y a encore rien à parcourir.
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return <main className="flex flex-1 flex-col px-5 py-10 sm:py-12">{children}</main>;
}
