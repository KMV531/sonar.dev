import Link from "next/link";

import { SonarLogo } from "@/components/sonar-logo";
import { SignOutButton } from "@/features/auth/components/session-controls";
import { cn } from "@/lib/utils";

/** La barre du haut des pages connectées : le logo, la navigation, la déconnexion. */
export function AppHeader({ current }: { current?: "brief" }) {
  return (
    <header className="flex flex-wrap items-center gap-4 pt-3.5 pb-5.5">
      <Link href="/" aria-label="sonar, le brief" className="text-foreground hover:text-foreground">
        <SonarLogo />
      </Link>
      <nav aria-label="Navigation" className="ml-auto flex items-center gap-1">
        <Link
          href="/"
          aria-current={current === "brief" ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center rounded-[10px] px-3 text-sm text-subtle hover:bg-white/6 hover:text-white",
            current === "brief" && "bg-white/8 text-white",
          )}
        >
          Brief
        </Link>
        <SignOutButton />
      </nav>
    </header>
  );
}
