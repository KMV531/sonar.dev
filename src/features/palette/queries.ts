import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { Radar, UserStoryStatus } from "@/generated/prisma/enums";
import { readStoryCard } from "@/server/ai/schemas";
import { getDb } from "@/server/db";
import { MIN_IMPORTANCE } from "@/server/ranking/brief";
import { findInCatalog } from "@/server/topics/catalog";
import { cleanTopicName } from "@/server/topics/prepare";
import { findFollowedTopic } from "@/server/topics/topics";
import { RADARS } from "@/features/brief/view";
import { dayLabel } from "@/features/notebook/view";
import { timeAgo } from "@/lib/format";

import { EMPTY_SEARCH, fold, MAX_QUERY, type SearchFollow, type SearchResponse, searchWords, wordPattern } from "./view";

// La recherche de la palette ⌘K, dans Postgres et sans IA (diagramme 6). Chaque mot doit
// commencer un mot du titre, de la carte, des technos ou de ta note ; les titres qui les
// contiennent passent d'abord, puis les plus récentes. Sur ~1 100 histoires, pas d'index.

const STORIES = 5;
const NOTES = 3;
/** Un sujet tient en quelques mots : au-delà, c'est une recherche, pas un sujet à suivre. */
const FOLLOW_MAX_WORDS = 4;

// Les lettres accentuées du français et leurs voisines, repliées comme fold() dans view.ts.
const ACCENTED = "àáâãäåçèéêëìíîïñòóôõöùúûüýÿ";
const PLAIN = "aaaaaaceeeeiiiinooooouuuuyy";
const folded = (column: Prisma.Sql) => Prisma.sql`translate(lower(${column}), ${ACCENTED}, ${PLAIN})`;

type Row = {
  id: string;
  title: string;
  radar: Radar;
  firstSeenAt: Date;
  card: unknown;
  status: UserStoryStatus | null;
  note: string | null;
  keptAt: Date | null;
};

export async function search(userId: string, query: string, now: Date): Promise<SearchResponse> {
  const db = getDb();
  const typed = query.trim().slice(0, MAX_QUERY);
  const words = searchWords(typed);
  if (words.length === 0) {
    const topics = await db.topic.findMany({ where: { userId }, select: { name: true }, orderBy: { createdAt: "asc" }, take: 4 });
    return { ...EMPTY_SEARCH, query: typed, examples: topics.map((topic) => topic.name) };
  }

  const text = Prisma.sql`concat_ws(' ', s.title, s.card->>'passe', s.card->>'pourquoi', array_to_string(s.technos, ' '), us.note)`;
  const patterns = words.map(wordPattern);
  const [rows, user, followed] = await Promise.all([
    db.$queryRaw<Row[]>`
      SELECT s.id, s.title, s.radar, s."firstSeenAt", s.card, us.status, us.note, us."keptAt"
      FROM "Story" s
      LEFT JOIN "UserStory" us ON us."storyId" = s.id AND us."userId" = ${userId}
      WHERE (s.importance >= ${MIN_IMPORTANCE} OR us.status = 'KEPT')
        AND us.status IS DISTINCT FROM 'DISMISSED'
        AND ${folded(text)} ~ ALL (${patterns}::text[])
      ORDER BY (${folded(Prisma.sql`s.title`)} ~ ALL (${patterns}::text[])) DESC, s."firstSeenAt" DESC
      LIMIT 40`,
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } }),
    typed.split(/\s+/).length <= FOLLOW_MAX_WORDS ? findFollowedTopic(db, userId, typed) : Promise.resolve(null),
  ]);

  const timeZone = user.timeZone ?? "UTC";
  const radarLabel = (radar: Radar) => RADARS.find((r) => r.id === radar)?.label ?? radar;
  const name = cleanTopicName(typed);
  let follow: SearchFollow | null = null;
  if (followed) follow = { kind: "followed", name: followed.name };
  else if (name.length >= 2 && typed.split(/\s+/).length <= FOLLOW_MAX_WORDS) follow = { kind: "new", name: findInCatalog(name)?.name ?? name };

  const kept = rows.filter((row) => row.status === "KEPT");
  return {
    query: typed,
    follow,
    stories: rows.slice(0, STORIES).map((row) => ({
      id: row.id,
      title: row.title,
      radar: row.radar,
      meta: `${radarLabel(row.radar)}, ${timeAgo(row.firstSeenAt, now)}${row.status === "KEPT" ? ", gardée dans ton carnet" : ""}`,
    })),
    notes: kept.slice(0, NOTES).map((row) => {
      const noteHit = row.note && words.every((word) => new RegExp(`(^|[^\\p{L}\\p{N}_])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(fold(row.note ?? "")));
      const learned = readStoryCard(row.card)?.passe ?? "";
      return {
        id: row.id,
        title: row.title,
        text: noteHit || (row.note && !learned) ? `Ta note : ${row.note}` : learned,
        date: row.keptAt ? dayLabel(row.keptAt, timeZone) : "",
      };
    }),
    examples: [],
  };
}
