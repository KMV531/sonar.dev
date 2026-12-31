import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { SessionRefresh } from "@/features/auth/components/session-controls";
import { VisitTracker } from "@/features/brief/components/visit-tracker";
import { NotebookView } from "@/features/notebook/components/notebook-view";
import { getNotebook } from "@/features/notebook/queries";
import { readNotebookRadar } from "@/features/notebook/view";
import { getCurrentUser } from "@/server/session";

// Le carnet (étape 5.2), comme l'écran de la maquette : ce que tu as gardé, mois par mois,
// avec tes notes. Filtré par radar comme le brief, et exportable en Markdown.

export const metadata = { title: "Ton carnet" };

export default function NotebookPage({ searchParams }: PageProps<"/carnet">) {
  return (
    <div className="mx-auto flex w-full max-w-245 flex-1 flex-col px-5 pb-12">
      <AppHeader current="notebook" />
      <Suspense fallback={<div className="h-96" aria-hidden="true" />}>
        <Notebook searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Notebook({ searchParams }: Pick<PageProps<"/carnet">, "searchParams">) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const now = new Date();
  const { entries, timeZone } = await getNotebook(user.id, now);
  return (
    <>
      <NotebookView entries={entries} timeZone={timeZone} radar={readNotebookRadar(params.radar)} now={now} />
      <SessionRefresh />
      <VisitTracker />
    </>
  );
}
