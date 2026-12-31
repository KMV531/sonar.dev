import "server-only";

import { type StoryView, toStoryView } from "@/features/brief/view";
import { getDb } from "@/server/db";

// La lecture d'une histoire pour sa page : ce que montre la carte du brief, en grand. Le
// détail, lui, s'écrit à part (server/stories/details.ts), derrière son <Suspense>.

export async function getStory(id: string, userId: string, now: Date): Promise<StoryView | null> {
  const story = await getDb().story.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      radar: true,
      type: true,
      firstSeenAt: true,
      card: true,
      topics: { select: { topic: { select: { name: true } } } },
      userStories: { where: { userId }, select: { status: true, reason: true } },
      items: { select: { url: true, excerpt: true, points: true, source: { select: { name: true, type: true, trust: true } } } },
    },
  });
  return story && story.items.length > 0 ? toStoryView(story, now) : null;
}
