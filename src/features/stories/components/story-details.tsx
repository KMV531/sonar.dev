import type { ReactNode } from "react";

import { getAppEnv } from "@/env";
import type { StoryCard } from "@/server/ai/schemas";
import { getDb } from "@/server/db";
import { getOrWriteDetails } from "@/server/stories/details";

// Le détail d'une histoire, comme l'écran Lecteur de la maquette : le chapeau, ce qui s'est
// passé avec ses sources, pourquoi ça compte, de quoi comprendre, puis les sources. Écrit à
// la première ouverture (quelques secondes, derrière un <Suspense>), gardé ensuite.

function Cite({ n }: { n: number }) {
  return (
    <a
      href={`#source-${n}`}
      className="rounded bg-primary/15 px-1 py-px font-mono text-xs font-semibold text-primary no-underline"
    >
      [{n}]
    </a>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="mt-6 mb-2.5 font-heading text-[15px] leading-tight font-semibold text-heading">{children}</h2>;
}

export async function StoryDetails({ storyId, card }: { storyId: string; card: StoryCard | null }) {
  const result = await getOrWriteDetails(getDb(), storyId, { apiKey: getAppEnv().GROQ_API_KEY, now: new Date() });

  if (result.status !== "ready") {
    return (
      <>
        {card && (
          <>
            <p className="mt-5 text-[19px] leading-normal text-white">{card.passe}</p>
            <Heading>Pourquoi ça compte</Heading>
            <p className="max-w-[62ch] text-[15px] leading-relaxed text-subtle">{card.pourquoi}</p>
          </>
        )}
        <p role="status" className="mt-5 rounded-xl border border-dashed border-input px-4 py-3 text-sm text-muted-foreground">
          {result.status === "unavailable" && result.reason === "quota"
            ? "Le détail n\u2019a pas pu être écrit : le quota gratuit de l\u2019IA est atteint pour l\u2019instant. Réessaie plus tard."
            : "Le détail n\u2019a pas pu être écrit cette fois. Recharge la page pour réessayer."}
        </p>
      </>
    );
  }

  const { details } = result;
  return (
    <>
      <p className="mt-5 text-[19px] leading-normal text-white">{details.resume}</p>

      {details.faits.length > 0 && (
        <>
          <Heading>Ce qui s&apos;est passé</Heading>
          <ul className="flex max-w-[62ch] list-disc flex-col gap-2 pl-5 text-[15px] leading-relaxed text-subtle">
            {details.faits.map((fait) => (
              <li key={fait.texte}>
                {fait.texte}
                {fait.sources.map((n) => (
                  <span key={n}>
                    {" "}
                    <Cite n={n} />
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}

      <Heading>Pourquoi ça compte</Heading>
      <p className="max-w-[62ch] text-[15px] leading-relaxed text-subtle">{details.pourquoi}</p>

      {details.glossaire.length > 0 && (
        <section aria-labelledby="pour-comprendre" className="mt-5 rounded-xl bg-white/4 px-4 py-3.5">
          <h2 id="pour-comprendre" className="mb-1.5 font-heading text-sm font-semibold text-muted-foreground">
            Pour comprendre
          </h2>
          <dl className="flex flex-col gap-1.5 text-sm leading-relaxed text-subtle">
            {details.glossaire.map((entry) => (
              <div key={entry.terme}>
                <dt className="inline font-semibold text-foreground">{entry.terme}</dt>
                <dd className="inline"> : {entry.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <Heading>Sources</Heading>
      <ol>
        {details.sources.map((source, index) => (
          <li key={source.url} id={`source-${index + 1}`} className="flex items-baseline gap-3 border-t border-white/7 py-2.5">
            <span className="flex-none">
              <Cite n={index + 1} />
            </span>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 text-sm text-foreground hover:text-primary"
            >
              {source.titre}
            </a>
            <span className="flex-none text-[13px] whitespace-nowrap text-muted-foreground">{source.nom}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[12px] text-muted-foreground">
        Écrit par l&apos;IA à partir de ces sources, à ta première ouverture. Les faits viennent des articles, vérifie-les à la source au moindre doute.
      </p>
    </>
  );
}
