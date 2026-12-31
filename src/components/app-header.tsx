import { SettingsIcon } from "lucide-react";
import Link from "next/link";

import { SonarLogo } from "@/components/sonar-logo";
import { SignOutButton } from "@/features/auth/components/session-controls";
import { CommandPalette } from "@/features/palette/components/command-palette";
import { cn } from "@/lib/utils";

const navLink = "inline-flex min-h-10 items-center rounded-[10px] text-sm text-subtle hover:bg-white/6 hover:text-white";

/** La barre du haut des pages connectées : le logo, la palette ⌘K, la navigation, la déconnexion. */
export function AppHeader({ current }: { current?: "brief" | "notebook" | "settings" }) {
  return (
    <header className="flex flex-wrap items-center gap-4 pt-3.5 pb-5.5">
      <Link href="/" aria-label="sonar, le brief" className="text-foreground hover:text-foreground">
        <SonarLogo />
      </Link>
      <CommandPalette />
      <nav aria-label="Navigation" className="ml-auto flex items-center gap-1">
        <Link
          href="/"
          aria-current={current === "brief" ? "page" : undefined}
          className={cn(navLink, "px-3", current === "brief" && "bg-white/8 text-white")}
        >
          Brief
        </Link>
        <Link
          href="/carnet"
          aria-current={current === "notebook" ? "page" : undefined}
          className={cn(navLink, "px-3", current === "notebook" && "bg-white/8 text-white")}
        >
          Carnet
        </Link>
        <Link
          href="/reglages"
          aria-label="Réglages"
          aria-current={current === "settings" ? "page" : undefined}
          className={cn(navLink, "w-10 justify-center", current === "settings" && "bg-white/10 text-white")}
        >
          <SettingsIcon className="size-4.5" aria-hidden="true" />
        </Link>
        <SignOutButton />
      </nav>
    </header>
  );
}
