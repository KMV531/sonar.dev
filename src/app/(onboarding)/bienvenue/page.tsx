import { Suspense } from "react";

import { getAppEnv } from "@/env";
import { SessionRefresh } from "@/features/auth/components/session-controls";
import { OnboardingWizard } from "@/features/onboarding/components/onboarding-wizard";
import { getOnboardingInitial } from "@/features/onboarding/queries";
import { CATALOG } from "@/server/topics/catalog";
import { getCurrentUser } from "@/server/session";

// Le premier lancement (diagramme 3) : radars, sujets, taille du brief, alertes. Le brief y renvoie
// tant qu'il n'est pas fait ; ensuite, il reste ouvert depuis Réglages pour tout revoir.

export const metadata = { title: "Bienvenue" };

const catalogNames = CATALOG.map((entry) => entry.name);

export default function WelcomePage() {
  return (
    <Suspense fallback={<div className="mx-auto h-130 w-full max-w-190 rounded-[20px] border glass" aria-hidden="true" />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const user = await getCurrentUser();
  const initial = await getOnboardingInitial(user.id);
  return (
    <>
      <OnboardingWizard initial={initial} catalogNames={catalogNames} publicKey={getAppEnv().VAPID_PUBLIC_KEY} />
      <SessionRefresh />
    </>
  );
}
