import Link from "next/link";
import { Suspense } from "react";

import { getAppEnv } from "@/env";

import { AppHeader } from "@/components/app-header";
import { GlassPanel } from "@/components/glass-panel";
import type { Radar } from "@/generated/prisma/enums";
import { SessionRefresh } from "@/features/auth/components/session-controls";
import { VisitTracker } from "@/features/brief/components/visit-tracker";
import { getBriefSettings } from "@/features/brief/queries";
import { InstallApp } from "@/features/push/components/install-app";
import { PushSettings } from "@/features/push/components/push-settings";
import { AlertSettingsPanel } from "@/features/settings/components/alert-settings";
import { BriefSizeSettings, RadarSettings } from "@/features/settings/components/brief-settings";
import { getAlertSettings } from "@/features/settings/queries";
import { TopicsSettingsPanel } from "@/features/topics/components/topics-settings";
import { getTopicsSettings } from "@/features/topics/queries";
import { RADAR_SOURCES } from "@/server/sources/radars";
import { getCurrentUser } from "@/server/session";

// Réglages, comme l'écran de la maquette : tes sujets, les alertes et les notifications de
// cet appareil, les radars, la taille du brief, l'installation de sonar comme une appli.

export const metadata = { title: "Réglages" };

const sourceCounts = RADAR_SOURCES.reduce<Record<Radar, number>>(
  (counts, source) => ({ ...counts, [source.radar]: counts[source.radar] + 1 }),
  { WEB: 0, MOBILE: 0, AI: 0 },
);

function Section({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <GlassPanel as="section" aria-labelledby={id} className="p-5.5">
      <h2 id={id} className="font-heading text-lg leading-tight font-semibold text-heading">
        {title}
      </h2>
      <p className="mt-1.5 mb-3.5 text-[13px] text-muted-foreground">{hint}</p>
      {children}
    </GlassPanel>
  );
}

export default function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-295 flex-1 flex-col px-5 pb-12">
      <AppHeader current="settings" />
      <h1 className="mb-5.5 font-heading text-[34px] leading-[1.1] font-bold tracking-[-0.02em] text-heading">Réglages</h1>
      <Suspense fallback={<div className="h-80" aria-hidden="true" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

// Lit la session et la base au moment de la requête, derrière le <Suspense>.
async function Settings() {
  const user = await getCurrentUser();
  const [topics, brief, alerts] = await Promise.all([
    getTopicsSettings(user.id, new Date()),
    getBriefSettings(user.id),
    getAlertSettings(user.id),
  ]);
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] items-start gap-4.5">
      <Section id="topics-title" title="Tes sujets" hint="Une techno, une stack ou un thème. Ce qui les touche remonte en haut du brief.">
        <TopicsSettingsPanel settings={topics} />
      </Section>
      <div className="flex flex-col gap-4.5">
        <Section id="alerts-title" title="Alertes" hint="Le reste du temps, sonar attend que tu ouvres ton brief.">
          <AlertSettingsPanel settings={alerts} />
          <div className="mt-1.5 border-t border-white/7 pt-4">
            <PushSettings publicKey={getAppEnv().VAPID_PUBLIC_KEY} />
          </div>
        </Section>
        <Section id="radars-title" title="Radars" hint="Les domaines que sonar surveille pour ta culture générale.">
          <RadarSettings radars={brief.radars} sourceCounts={sourceCounts} />
        </Section>
        <Section id="brief-title" title="Ton brief" hint="Combien d'histoires par jour, au maximum.">
          <BriefSizeSettings size={brief.briefSize} />
          <p className="mt-1 text-[13px] text-muted-foreground">
            Résumés en français, quelle que soit la langue de la source.{" "}
            <Link href="/bienvenue">Revoir le premier lancement</Link>
          </p>
        </Section>
        <Section id="app-title" title="Application" hint="Installe sonar sur ton écran d'accueil : il s'ouvre en plein écran.">
          <InstallApp />
        </Section>
      </div>
      <SessionRefresh />
      <VisitTracker />
    </div>
  );
}
