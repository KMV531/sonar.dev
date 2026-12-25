import { z } from "zod";

// Les variables d'environnement, vérifiées au démarrage. Chaque étape ajoute les siennes
// ici et dans .env.example.
//
// Trois groupes, parce que Vercel et Trigger.dev n'ont pas les mêmes variables :
// - `getEnv()` : ce dont l'app ET les tâches ont besoin.
// - `getAppEnv()` : ce dont seule l'app sur Vercel a besoin (connexion, e-mails).
//   next.config.ts l'appelle, donc `next dev`, `next build` et `next start` s'arrêtent
//   si une variable manque.
// - `getTaskEnv()` : ce dont seules les tâches de fond ont besoin (collecte).
// Tous lisent process.env au premier appel, jamais à l'import : Trigger.dev importe
// les fichiers de tâches pour les indexer, sans forcément avoir les variables.

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: "doit être une URL postgresql://",
});

const sharedSchema = z.object({
  // Neon, URL poolée.
  DATABASE_URL: postgresUrl,
});

const appSchema = sharedSchema.extend({
  // Better Auth : signe les cookies de session. Au moins 32 caractères aléatoires.
  BETTER_AUTH_SECRET: z.string().min(32, { error: "doit faire au moins 32 caractères" }),
  // L'adresse de l'app : http://localhost:3000 en local, l'URL Vercel en production.
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/, error: "doit être une URL http(s)://" }),
  // La seule adresse qui peut créer un compte : la tienne. Obligatoire, jamais « vide = ouvert ».
  ALLOWED_EMAIL: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "doit être une adresse e-mail" })),
  // Resend, pour envoyer les codes.
  RESEND_API_KEY: z.string().startsWith("re_", { error: "doit commencer par re_" }),
  EMAIL_FROM: z.string().min(3, { error: "doit être un expéditeur, ex. sonar <onboarding@resend.dev>" }),
});

const taskSchema = sharedSchema.extend({
  // API GitHub en lecture seule, dépôts publics : versions et avis de sécurité.
  GITHUB_TOKEN: z
    .string()
    .regex(/^(github_pat_|ghp_)\w{20,}$/, { error: "doit être un jeton GitHub (github_pat_… ou ghp_…)" }),
});

export type Env = z.infer<typeof sharedSchema>;
export type AppEnv = z.infer<typeof appSchema>;
export type TaskEnv = z.infer<typeof taskSchema>;

function parse<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined>,
): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => {
      const name = issue.path.join(".");
      const missing = issue.code === "invalid_type" && source[name] === undefined;
      return `  - ${name} : ${missing ? "manquante" : issue.message}`;
    });
    throw new Error(
      `Variables d'environnement invalides :\n${lines.join("\n")}\n` +
        "Copie .env.example en .env et remplis les valeurs.",
    );
  }
  return result.data;
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  return parse(sharedSchema, source);
}

export function parseAppEnv(source: Record<string, string | undefined>): AppEnv {
  return parse(appSchema, source);
}

export function parseTaskEnv(source: Record<string, string | undefined>): TaskEnv {
  return parse(taskSchema, source);
}

let env: Env | undefined;

export function getEnv(): Env {
  env ??= parseEnv(process.env);
  return env;
}

let appEnv: AppEnv | undefined;

export function getAppEnv(): AppEnv {
  appEnv ??= parseAppEnv(process.env);
  return appEnv;
}

let taskEnv: TaskEnv | undefined;

export function getTaskEnv(): TaskEnv {
  taskEnv ??= parseTaskEnv(process.env);
  return taskEnv;
}
