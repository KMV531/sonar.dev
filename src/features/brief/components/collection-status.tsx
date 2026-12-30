import { GlassPanel } from "@/components/glass-panel";
import { formatCount, plural, timeAgo } from "@/lib/format";
import { NOTES_BATCH_SIZE } from "@/server/ai/prompts/score";
import { NOTES_EVERY_HOURS } from "@/server/stories/notes";

import type { CollectionStatus as Status } from "../queries";

/**
 * L'état de la collecte, à côté du brief : si elle s'arrête (quota, panne), tu le vois ici
 * avant de te demander pourquoi rien ne bouge (diagramme 5).
 */
export function CollectionStatus({ status, now }: { status: Status; now: Date }) {
  return (
    <GlassPanel as="section" aria-labelledby="collecte" className="p-4.5">
      <h2 id="collecte" className="font-heading text-base leading-tight font-semibold text-heading">
        La collecte
      </h2>
      <p className="mt-2 text-sm text-subtle">
        {status.lastCollectedAt
          ? `Dernière collecte ${timeAgo(status.lastCollectedAt, now)}, sur ${plural(status.sources, "source")}.`
          : "Pas encore de collecte."}
      </p>
      {status.down.length > 0 ? (
        <p className="mt-2 text-sm text-destructive-foreground">
          En panne : {status.down.join(", ")}. Elles sont retentées à chaque passage.
        </p>
      ) : (
        status.lastCollectedAt && <p className="mt-2 text-[13px] text-muted-foreground">Aucune source en panne.</p>
      )}
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: "articles lus", value: status.week.items },
          { label: "histoires", value: status.week.stories },
          { label: "notées par l\u2019IA", value: status.week.scored },
        ].map((stat) => (
          <div key={stat.label} className="rounded-[10px] bg-white/4 px-2.5 py-2">
            <dt className="text-[12px] text-muted-foreground">{stat.label}</dt>
            <dd className="font-heading text-lg font-semibold text-heading tabular-nums">{formatCount(stat.value)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[12px] text-muted-foreground">
        Sur les 7 derniers jours.{" "}
        {status.awaitingNotes > 0
          ? `${status.awaitingNotes > 1 ? `${formatCount(status.awaitingNotes)} histoires attendent leur note` : "1 histoire attend sa note"} : un lot part toutes les ${NOTES_EVERY_HOURS} h, ou dès que ${NOTES_BATCH_SIZE} attendent.`
          : "Toutes les histoires mûres sont notées."}
      </p>
    </GlassPanel>
  );
}
