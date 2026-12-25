import { Suspense } from "react";

import { GlassPanel } from "@/components/glass-panel";
import { SonarLogo } from "@/components/sonar-logo";
import { SessionRefresh, SignOutButton } from "@/features/auth/components/session-controls";
import { getCurrentUser } from "@/server/session";

// Page provisoire de l'étape 0, réservée à toi. Le brief la remplacera à l'étape 1.
const radars = [
  { name: "Web", dot: "bg-radar-web" },
  { name: "Mobile", dot: "bg-radar-mobile" },
  { name: "IA", dot: "bg-radar-ia" },
];

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-295 flex-1 flex-col px-5 pb-12">
      <header className="flex items-center justify-between gap-4 py-6">
        <SonarLogo />
        <SignOutButton />
      </header>

      <main className="flex flex-1 flex-col gap-4">
        <GlassPanel as="section" className="max-w-2xl px-6 py-6">
          <p className="text-sm text-muted-foreground">Étape 0 · les fondations</p>
          <h1 className="mt-1 font-heading text-4xl leading-tight font-bold tracking-[-0.02em] text-heading">
            Le brief arrive bientôt.
          </h1>
          <p className="mt-3 max-w-[60ch] text-[17px] text-subtle">
            sonar lira le web, le mobile et l&apos;IA pour toi, et ne gardera que ce qui
            compte&nbsp;: ce qui touche tes sujets d&apos;abord, un peu de culture générale ensuite.
          </p>
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Les trois radars">
            {radars.map((radar) => (
              <li
                key={radar.name}
                className="inline-flex items-center gap-1.5 rounded-full border border-input px-2.5 py-1.5 text-xs leading-none text-subtle"
              >
                <span className={`size-1.75 rounded-full ${radar.dot}`} aria-hidden="true" />
                {radar.name}
              </li>
            ))}
          </ul>
          <Suspense fallback={<p className="mt-5 h-5 text-sm text-muted-foreground" />}>
            <SignedInAs />
          </Suspense>
        </GlassPanel>
      </main>
    </div>
  );
}

// Lit la session : derrière un <Suspense>, le reste de la page s'affiche sans l'attendre.
async function SignedInAs() {
  const user = await getCurrentUser();
  return (
    <>
      <p className="mt-5 text-sm text-muted-foreground">
        Connecté avec <span className="text-subtle">{user.email}</span>.
      </p>
      <SessionRefresh />
    </>
  );
}
