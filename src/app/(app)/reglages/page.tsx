import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { GlassPanel } from "@/components/glass-panel";
import { SessionRefresh } from "@/features/auth/components/session-controls";
import { TopicsSettingsPanel } from "@/features/topics/components/topics-settings";
import { getTopicsSettings } from "@/features/topics/queries";
import { getCurrentUser } from "@/server/session";

// Réglages, comme l'écran de la maquette. L'étape 3.2 y met « Tes sujets » ; les radars et
// la taille du brief arrivent au 3.3, les alertes avec les notifications (étape 4).

export const metadata = { title: "Réglages" };

export default function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-295 flex-1 flex-col px-5 pb-12">
      <AppHeader current="settings" />
      <h1 className="mb-5.5 font-heading text-[34px] leading-[1.1] font-bold tracking-[-0.02em] text-heading">Réglages</h1>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] items-start gap-4.5">
        <GlassPanel as="section" aria-labelledby="topics-title" className="p-5.5">
          <h2 id="topics-title" className="font-heading text-lg leading-tight font-semibold text-heading">
            Tes sujets
          </h2>
          <p className="mt-1.5 mb-3.5 text-[13px] text-muted-foreground">
            Une techno, une stack ou un thème. Ce qui les touche remonte en haut du brief.
          </p>
          <Suspense fallback={<div className="h-40" aria-hidden="true" />}>
            <Topics />
          </Suspense>
        </GlassPanel>
      </div>
    </div>
  );
}

// Lit la session et la base au moment de la requête, derrière le <Suspense>.
async function Topics() {
  const user = await getCurrentUser();
  const settings = await getTopicsSettings(user.id, new Date());
  return (
    <>
      <TopicsSettingsPanel settings={settings} />
      <SessionRefresh />
    </>
  );
}
