import { RetryAfterError } from "inngest";

import { GroqRateLimitError } from "@/server/ai/groq";

/** Au-delà, on n'attend pas : le passage suivant, 30 min plus tard, réessaiera. */
const MAX_WAIT_SECONDS = 60;

/**
 * Le quota de Groq, dans une étape Inngest. Quota de la minute : Inngest attend le délai
 * demandé, puis réessaie l'étape. Quota du jour : on laisse tomber jusqu'au passage suivant.
 */
export async function withGroqQuota<T>(
  run: () => Promise<T>,
  warn: (message: string) => void,
): Promise<T | { status: "quota" }> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof GroqRateLimitError)) throw error;
    if (error.retryAfterSeconds <= MAX_WAIT_SECONDS) throw new RetryAfterError(error.message, `${error.retryAfterSeconds}s`);
    warn(error.message);
    return { status: "quota" };
  }
}
