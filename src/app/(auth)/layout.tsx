import type { ReactNode } from "react";

import { GlassPanel } from "@/components/glass-panel";
import { SonarLogo } from "@/components/sonar-logo";

// Les trois pages publiques : connexion, inscription, mot de passe oublié.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-5 py-12">
      <SonarLogo />
      <GlassPanel as="section" className="w-full max-w-sm px-6 py-7">
        {children}
      </GlassPanel>
    </main>
  );
}
